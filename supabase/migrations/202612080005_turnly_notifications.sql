begin;

alter table public.notification_logs
  add column if not exists turnly_request_key text,
  add column if not exists turnly_dry_run boolean,
  add column if not exists turnly_delivery_state text
    check (turnly_delivery_state in ('reserved','mocked','accepted','rejected','unknown')),
  add column if not exists turnly_provider text,
  add column if not exists turnly_provider_id text,
  add column if not exists turnly_credit_reserved boolean not null default false;
alter table public.notification_logs enable row level security;

create unique index if not exists turnly_notify_request
  on public.notification_logs(business_id,entry_id,channel,turnly_dry_run,turnly_request_key)
  where turnly_request_key is not null;

create or replace function public.turnly_protect_notification_accounting()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon','authenticated') then
    if tg_table_name = 'businesses' then
      if new.messaging_credits is distinct from old.messaging_credits then
        raise exception 'Messaging credits are server-managed' using errcode = '42501';
      end if;
    elsif (tg_op <> 'INSERT' and old.turnly_request_key is not null)
      or (tg_op <> 'DELETE' and new.turnly_request_key is not null) then
      raise exception 'Notification attempts are server-managed' using errcode = '42501';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end
$$;

create trigger turnly_protect_messaging_credits before update of messaging_credits on public.businesses
  for each row execute function public.turnly_protect_notification_accounting();
create trigger turnly_protect_notification_attempts before insert or update or delete on public.notification_logs
  for each row execute function public.turnly_protect_notification_accounting();
revoke all on function public.turnly_protect_notification_accounting() from public, anon, authenticated;

create or replace function public.turnly_reserve_notification(
  actor_id uuid, business_id_value uuid, entry_id_value uuid, channel_value text,
  request_key text, dry_run boolean, provider_name text
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  business_value public.businesses;
  entry_value public.entries;
  location_value public.locations;
  log_value public.notification_logs;
  typed_log public.notification_logs;
  destination text;
  charge boolean;
begin
  if actor_id is null or not coalesce(channel_value in ('sms','whatsapp','email'),false)
    or not coalesce(request_key ~ '^[A-Za-z0-9._:-]{1,128}$',false) or dry_run is null
    or not coalesce(provider_name in ('mock','twilio','whatsapp_cloud','resend'),false)
    or (provider_name = 'mock') is distinct from dry_run
  then return jsonb_build_object('state','invalid'); end if;

  -- Serializing on the business row keeps duplicate requests and concurrent debits consistent.
  select * into business_value from public.businesses b
  where b.id = business_id_value and b.owner_id = actor_id for update;
  if business_value.id is null then return jsonb_build_object('state','not_found'); end if;
  select e.* into entry_value from public.entries e join public.locations l on l.id = e.location_id
  where e.id = entry_id_value and l.business_id = business_value.id;
  if entry_value.id is null then return jsonb_build_object('state','not_found'); end if;

  select * into log_value from public.notification_logs n
  where n.business_id = business_value.id and n.entry_id = entry_value.id
    and n.channel::text = channel_value and n.turnly_dry_run = dry_run and n.turnly_request_key = request_key;
  if log_value.id is not null then
    return jsonb_build_object('state',log_value.turnly_delivery_state,'id',log_value.id,'replayed',true);
  end if;

  if entry_value.status in ('cancelled','canceled','showed','completed','served','seated','collected','no_show','no-show','noshow') then
    return jsonb_build_object('state','entry_closed');
  end if;
  select * into location_value from public.locations where id = entry_value.location_id;

  if channel_value = 'email' then
    select coalesce(nullif(btrim(entry_value.guest_email),''),
      (select nullif(btrim(c.email),'') from public.customers c where c.id = entry_value.customer_id and c.business_id = business_value.id))
    into destination;
    if not coalesce(char_length(destination) <= 254 and destination ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$',false) then
      return jsonb_build_object('state','invalid_recipient');
    end if;
  else
    select coalesce(nullif(btrim(entry_value.guest_phone),''),
      (select nullif(btrim(c.phone),'') from public.customers c where c.id = entry_value.customer_id and c.business_id = business_value.id))
    into destination;
    destination := regexp_replace(destination,'[[:space:]().-]','','g');
    if not coalesce(destination ~ '^\+[1-9][0-9]{6,14}$',false) then
      return jsonb_build_object('state','invalid_recipient');
    end if;
  end if;

  charge := not dry_run and channel_value in ('sms','whatsapp');
  if charge then
    update public.businesses set messaging_credits = messaging_credits - 1
    where id = business_value.id and messaging_credits >= 1;
    if not found then return jsonb_build_object('state','insufficient_credits'); end if;
  end if;

  typed_log := jsonb_populate_record(null::public.notification_logs,jsonb_build_object('channel',channel_value,'status','pending'));
  if dry_run then
    begin
      typed_log := jsonb_populate_record(typed_log,jsonb_build_object('status','mocked'));
      insert into public.notification_logs (
        business_id,entry_id,recipient,channel,status,turnly_request_key,turnly_dry_run,turnly_delivery_state,turnly_provider
      ) values (
        business_value.id,entry_value.id,destination,typed_log.channel,typed_log.status,request_key,true,'mocked','mock'
      ) returning * into log_value;
    exception when check_violation or invalid_text_representation then
      -- Older notification status constraints permit only production statuses.
      insert into public.notification_logs (
        business_id,entry_id,recipient,channel,status,turnly_request_key,turnly_dry_run,turnly_delivery_state,turnly_provider
      ) values (
        business_value.id,entry_value.id,destination,typed_log.channel,'failed',request_key,true,'mocked','mock'
      ) returning * into log_value;
    end;
    return jsonb_build_object('state','mocked','id',log_value.id,'replayed',false);
  end if;

  insert into public.notification_logs (
    business_id,entry_id,recipient,channel,status,turnly_request_key,turnly_dry_run,
    turnly_delivery_state,turnly_provider,turnly_credit_reserved
  ) values (
    business_value.id,entry_value.id,destination,typed_log.channel,typed_log.status,request_key,false,
    'reserved',provider_name,charge
  ) returning * into log_value;

  return jsonb_build_object('state','reserved','id',log_value.id,'replayed',false,
    'recipient',destination,'business',business_value.name,'location',location_value.name,'ticket',entry_value.ticket_number);
end
$$;

create or replace function public.turnly_finish_notification(log_id_value uuid, outcome text, provider_reference text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  log_value public.notification_logs;
  typed_log public.notification_logs;
begin
  if not coalesce(outcome in ('accepted','rejected','unknown'),false)
  then raise exception 'Invalid notification outcome' using errcode = '22023'; end if;

  select * into log_value from public.notification_logs n
  where n.id = log_id_value and n.turnly_dry_run = false for update;
  if log_value.id is null then return jsonb_build_object('state','not_found'); end if;
  if log_value.turnly_delivery_state not in ('reserved','unknown') then
    return jsonb_build_object('state',log_value.turnly_delivery_state);
  end if;

  if outcome = 'rejected' and log_value.turnly_credit_reserved then
    update public.businesses set messaging_credits = coalesce(messaging_credits,0) + 1
      where id = log_value.business_id;
  end if;
  typed_log := jsonb_populate_record(null::public.notification_logs,jsonb_build_object(
    'status',case when outcome = 'accepted' then 'sent' else 'failed' end));
  update public.notification_logs
  set status = typed_log.status, turnly_delivery_state = outcome,
    turnly_provider_id = coalesce(nullif(left(provider_reference,200),''),turnly_provider_id),
    turnly_credit_reserved = outcome = 'unknown' and turnly_credit_reserved
  where id = log_value.id;
  return jsonb_build_object('state',outcome);
end
$$;

revoke all on function public.turnly_reserve_notification(uuid,uuid,uuid,text,text,boolean,text),
  public.turnly_finish_notification(uuid,text,text) from public, anon, authenticated;
grant execute on function public.turnly_reserve_notification(uuid,uuid,uuid,text,text,boolean,text),
  public.turnly_finish_notification(uuid,text,text) to service_role;

commit;
