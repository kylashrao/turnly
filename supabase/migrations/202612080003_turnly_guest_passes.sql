begin;

alter table public.entries add column if not exists turnly_guest_request uuid;
alter table public.entries add column if not exists turnly_initial_ahead integer;
create unique index if not exists turnly_guest_request_unique on public.entries (turnly_guest_request) where turnly_guest_request is not null;
create index if not exists turnly_entries_list_position on public.entries (list_id, status, created_at, ticket_number);

create or replace function public.turnly_guest_kind(value text)
returns text language sql immutable set search_path = '' as $$
  select case
    when value in ('reservation','reservations','booking','bookings') then 'reservation'
    when value in ('pickup','pickup_order','pickup_orders','order','orders') then 'pickup'
    when value in ('guest_list','guestlist') then 'guest'
    else 'queue'
  end
$$;

create or replace function public.turnly_guest_location_info(l public.locations)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', l.id, 'business', b.name, 'business_slug', b.slug, 'slug', l.slug,
    'name', l.name, 'address', l.address, 'city', l.city, 'timezone', coalesce(l.timezone,'UTC'),
    'logo', b.logo_url, 'brand_color', coalesce(nullif(b.brand_color,''), l.turnly_settings ->> 'brand_color'),
    'website', l.turnly_settings ->> 'website', 'menu', l.turnly_settings ->> 'menu_url',
    'welcome', l.turnly_settings ->> 'checkin_message', 'heading', l.turnly_settings ->> 'tv_heading'
  ) from public.businesses b where b.id = l.business_id
$$;

create or replace function public.turnly_guest_ahead(location_id_value uuid, list_id_value uuid, target public.entries)
returns table(parties integer, visitors integer) language sql stable set search_path = '' as $$
  select count(*)::integer, coalesce(sum(coalesce(e.party_size,1)),0)::integer
  from public.entries e
  where e.location_id = location_id_value and (list_id_value is null or e.list_id = list_id_value)
    and e.status in ('waiting','checked_in','pending','confirmed','scheduled','booked')
    and e.called_at is null
    and (e.scheduled_for is null or e.scheduled_for <= statement_timestamp())
    and (target.id is null or (coalesce(e.scheduled_for,e.created_at),e.ticket_number,e.id)
      < (coalesce(target.scheduled_for,target.created_at),target.ticket_number,target.id))
$$;

create or replace function public.turnly_guest_wait(visitors integer, l public.locations)
returns integer language sql immutable set search_path = '' as $$
  select (greatest(visitors,0) + greatest(coalesce(l.served_at_once,1),1) - 1)
    / greatest(coalesce(l.served_at_once,1),1) * greatest(coalesce(l.default_service_minutes,15),1)
$$;

create or replace function public.turnly_guest_location(business_slug text, location_slug text, display_mode text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  location_value public.locations;
  base jsonb;
begin
  select l.* into location_value from public.locations l join public.businesses b on b.id = l.business_id
  where l.slug = location_slug and (business_slug is null or b.slug = business_slug);
  if location_value.id is null then return null; end if;
  base := public.turnly_guest_location_info(location_value);

  if display_mode = 'tv' and location_value.turnly_settings -> 'tv_enabled' = 'true'::jsonb then
    return base || jsonb_build_object(
      'wait', (select public.turnly_guest_wait(visitors,location_value) from public.turnly_guest_ahead(location_value.id,null,null)),
      'calling', (
        select jsonb_build_object('number',e.ticket_number,'name',substring(e.guest_name from '^[[:space:]]*([^[:space:]]+)'),'area',e.area_tag)
        from public.entries e join public.lists l on l.id = e.list_id and l.is_active
        where e.location_id = location_value.id and e.status in ('called','notified','ready','serving')
          and coalesce(e.called_at,e.created_at) >= statement_timestamp() - interval '6 hours'
        order by coalesce(e.called_at,e.created_at) desc,e.ticket_number desc limit 1
      ),
      'next', coalesce((
        select jsonb_agg(jsonb_build_object('number',e.ticket_number,'name',substring(e.guest_name from '^[[:space:]]*([^[:space:]]+)'),'area',e.area_tag)
          order by coalesce(e.scheduled_for,e.created_at),e.ticket_number,e.id)
        from (
          select e.* from public.entries e join public.lists l on l.id = e.list_id and l.is_active
          where e.location_id = location_value.id and e.status in ('waiting','checked_in','pending','confirmed','scheduled','booked')
            and e.called_at is null and (e.scheduled_for is null or e.scheduled_for <= statement_timestamp())
          order by coalesce(e.scheduled_for,e.created_at),e.ticket_number,e.id limit 6
        ) e
      ),'[]'::jsonb)
    );
  end if;

  if display_mode in ('join','kiosk') and location_value.turnly_settings -> 'checkin_enabled' = 'true'::jsonb then
    return base || jsonb_build_object(
      'full', coalesce(location_value.turnly_settings -> 'marked_full' = 'true'::jsonb,false)
        or coalesce(location_value.capacity > 0 and location_value.current_occupancy >= location_value.capacity,false),
      'lists', coalesce((
        select jsonb_agg(jsonb_build_object('id',l.id,'name',l.name,'kind',public.turnly_guest_kind(l.list_type),
          'wait',public.turnly_guest_wait(a.visitors,location_value)) order by l.created_at,l.id)
        from public.lists l cross join lateral public.turnly_guest_ahead(location_value.id,l.id,null) a
        where l.location_id = location_value.id and l.is_active
          and (display_mode <> 'kiosk' or public.turnly_guest_kind(l.list_type) <> 'reservation')
      ),'[]'::jsonb),
      'services', coalesce((
        select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'duration',s.duration_minutes) order by s.name,s.id)
        from public.services s where s.location_id = location_value.id and s.is_active
      ),'[]'::jsonb)
    );
  end if;
  return null;
end
$$;

create or replace function public.turnly_guest_join(business_slug text, location_slug text, list_id_value uuid, request_id uuid, details jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  location_value public.locations;
  list_value public.lists;
  entry_value public.entries;
  service_value public.services;
  ticket_value integer;
  first_ahead integer;
  kind text;
  kiosk boolean := coalesce(details -> 'kiosk' = 'true'::jsonb,false);
  phone text := nullif(btrim(details ->> 'phone'),'');
  schedule_value timestamp;
begin
  select l.* into location_value from public.locations l join public.businesses b on b.id = l.business_id
  where l.slug = location_slug and b.slug = business_slug for share of l;
  if location_value.id is null or request_id is null then raise exception 'Check-in unavailable' using errcode = '22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(location_value.business_id::text,42));
  select * into entry_value from public.entries e where e.turnly_guest_request = request_id
    and e.location_id = location_value.id and e.list_id = list_id_value;
  if entry_value.id is not null then return jsonb_build_object('id',entry_value.id,'number',entry_value.ticket_number); end if;

  if location_value.turnly_settings -> 'checkin_enabled' is distinct from 'true'::jsonb
    or location_value.turnly_settings -> 'marked_full' = 'true'::jsonb
    or (location_value.capacity > 0 and location_value.current_occupancy >= location_value.capacity)
  then raise exception 'Check-in unavailable' using errcode = '22023'; end if;

  select * into list_value from public.lists l where l.id = list_id_value and l.location_id = location_value.id and l.is_active for share;
  if list_value.id is null then raise exception 'List unavailable' using errcode = '22023'; end if;
  kind := public.turnly_guest_kind(list_value.list_type);
  if (kiosk and kind = 'reservation') or (not kiosk and phone is null)
    or (phone is not null and phone !~ '^\+[1-9][0-9]{6,14}$')
  then raise exception 'Invalid check-in details' using errcode = '22023'; end if;
  if kind = 'reservation' then
    schedule_value := nullif(details ->> 'scheduled_local','')::timestamp;
    if schedule_value is null or (schedule_value at time zone coalesce(location_value.timezone,'UTC')) <= statement_timestamp() then
      raise exception 'Select a future appointment time' using errcode = '22023';
    end if;
  end if;
  if nullif(details ->> 'service_id','') is not null then
    select * into service_value from public.services s where s.id = (details ->> 'service_id')::uuid and s.location_id = location_value.id and s.is_active;
    if service_value.id is null then raise exception 'Service unavailable' using errcode = '22023'; end if;
  end if;

  ticket_value := public.turnly_insert_guest(location_value,list_value,jsonb_build_object(
    'name',details ->> 'name', 'phone',phone, 'email',details ->> 'email',
    'party_size',case when kind = 'pickup' then '1' else details ->> 'party_size' end,
    'area',left(service_value.name,80), 'scheduled_local',schedule_value
  ),true);
  select * into strict entry_value from public.entries e where e.location_id = location_value.id and e.ticket_number = ticket_value;
  select parties into first_ahead from public.turnly_guest_ahead(location_value.id,list_id_value,entry_value);
  update public.entries set service_id = service_value.id, turnly_guest_request = request_id, turnly_initial_ahead = first_ahead
    where id = entry_value.id;
  return jsonb_build_object('id',entry_value.id,'number',ticket_value);
end
$$;

create or replace function public.turnly_guest_ticket(entry_id_value uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  e public.entries;
  l public.locations;
  ahead_value integer := 0;
  visitors_value integer := 0;
begin
  select * into e from public.entries where id = entry_id_value and turnly_guest_request is not null;
  if e.id is null then return null; end if;
  select * into l from public.locations where id = e.location_id;
  if e.status in ('waiting','checked_in','pending','confirmed','scheduled','booked') and e.called_at is null then
    select parties,visitors into ahead_value,visitors_value from public.turnly_guest_ahead(l.id,e.list_id,e);
  end if;
  return jsonb_build_object(
    'location',public.turnly_guest_location_info(l),'number',e.ticket_number,'status',e.status,
    'ahead',ahead_value,'initial_ahead',coalesce(e.turnly_initial_ahead,ahead_value),
    'wait',public.turnly_guest_wait(visitors_value,l),'scheduled',e.scheduled_for,
    'list',(select name from public.lists where id = e.list_id),
    'notifications',coalesce((
      select jsonb_agg(distinct n.channel) from public.notification_logs n
      where n.entry_id = e.id and lower(n.channel::text) in ('whatsapp','sms','email')
        and lower(n.status::text) in ('pending','queued','sent','delivered')
    ),'[]'::jsonb)
  );
end
$$;

create or replace function public.turnly_guest_leave(entry_id_value uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare e public.entries; next_status text;
begin
  select * into e from public.entries where id = entry_id_value and turnly_guest_request is not null for update;
  if e.id is null then return false; end if;
  if e.status in ('cancelled','canceled') then return true; end if;
  if e.status not in ('waiting','checked_in','pending','confirmed','scheduled','booked','called','notified','ready') then return false; end if;
  foreach next_status in array array['cancelled','canceled'] loop
    begin
      update public.entries set status = next_status, completed_at = statement_timestamp() where id = e.id;
      return true;
    exception when check_violation then
      if next_status = 'canceled' then raise; end if;
    end;
  end loop;
  return false;
end
$$;

create or replace function public.turnly_guest_broadcast()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  row_value jsonb := coalesce(to_jsonb(new),to_jsonb(old));
  location_value text;
  previous_location text;
begin
  if tg_table_name = 'notification_logs' then
    if exists (
      select 1 from public.entries where id = (row_value ->> 'entry_id')::uuid and turnly_guest_request is not null
    ) then
      perform realtime.send('{}'::jsonb,'changed','turnly:ticket:' || (row_value ->> 'entry_id'),false);
    end if;
    return null;
  end if;
  if tg_table_name = 'businesses' then
    perform realtime.send('{}'::jsonb,'changed','turnly:location:' || l.id::text,false)
      from public.locations l where l.business_id = (row_value ->> 'id')::uuid;
    return null;
  end if;
  if tg_table_name = 'locations' then
    location_value := row_value ->> 'id';
  else
    location_value := row_value ->> 'location_id';
  end if;
  if location_value is not null then
    perform realtime.send('{}'::jsonb,'changed','turnly:location:' || location_value,false);
  end if;
  if tg_op = 'UPDATE' and tg_table_name <> 'locations' then
    previous_location := to_jsonb(old) ->> 'location_id';
    if previous_location is distinct from location_value and previous_location is not null then
      perform realtime.send('{}'::jsonb,'changed','turnly:location:' || previous_location,false);
    end if;
  end if;
  if tg_table_name = 'entries' and row_value ->> 'turnly_guest_request' is not null then
    perform realtime.send('{}'::jsonb,'changed','turnly:ticket:' || (row_value ->> 'id'),false);
  end if;
  return null;
end
$$;

create trigger turnly_guest_entries after insert or update or delete on public.entries for each row execute function public.turnly_guest_broadcast();
create trigger turnly_guest_locations after insert or update or delete on public.locations for each row execute function public.turnly_guest_broadcast();
create trigger turnly_guest_lists after insert or update or delete on public.lists for each row execute function public.turnly_guest_broadcast();
create trigger turnly_guest_services after insert or update or delete on public.services for each row execute function public.turnly_guest_broadcast();
create trigger turnly_guest_notifications after insert or update or delete on public.notification_logs for each row execute function public.turnly_guest_broadcast();
create trigger turnly_guest_brand after update of name, logo_url, brand_color on public.businesses for each row execute function public.turnly_guest_broadcast();

create or replace function public.turnly_guest_links(location_id_value uuid, details jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.locations l set turnly_settings = l.turnly_settings || jsonb_build_object(
    'contact_email',left(details ->> 'contact_email',254),'phone',left(details ->> 'phone',32),
    'website',left(details ->> 'website',300),'menu_url',left(details ->> 'menu_url',300)
  )
  where l.id = location_id_value and exists (
    select 1 from public.businesses b where b.id = l.business_id and b.owner_id = auth.uid()
  );
  return found;
end
$$;
revoke all on function public.turnly_guest_links(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.turnly_guest_links(uuid,jsonb) to authenticated;

revoke all on function public.turnly_guest_kind(text), public.turnly_guest_location_info(public.locations),
  public.turnly_guest_ahead(uuid,uuid,public.entries), public.turnly_guest_wait(integer,public.locations),
  public.turnly_guest_broadcast() from public, anon, authenticated;
revoke all on function public.turnly_guest_location(text,text,text), public.turnly_guest_join(text,text,uuid,uuid,jsonb),
  public.turnly_guest_ticket(uuid), public.turnly_guest_leave(uuid) from public, anon, authenticated;
grant execute on function public.turnly_guest_location(text,text,text), public.turnly_guest_join(text,text,uuid,uuid,jsonb),
  public.turnly_guest_ticket(uuid), public.turnly_guest_leave(uuid) to anon, authenticated;

commit;
