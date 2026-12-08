begin;

alter table public.staff_members alter column user_id drop not null;
alter table public.businesses add column if not exists turnly_integrations jsonb not null default '{}';
alter table public.businesses add column if not exists turnly_allowances jsonb not null default '{}';

create table if not exists public.turnly_service_categories (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  is_active boolean not null default true
);
create unique index if not exists turnly_service_category_name on public.turnly_service_categories (business_id, lower(name));
alter table public.turnly_service_categories enable row level security;
alter table public.services add column if not exists turnly_category_id uuid references public.turnly_service_categories(id) on delete set null;

create table if not exists public.turnly_billing_activity (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  kind text not null check (kind in ('plan_request','credit_request','payment')),
  description text not null,
  status text not null default 'Pending',
  amount numeric,
  currency text not null,
  created_at timestamptz not null default statement_timestamp()
);
alter table public.turnly_billing_activity enable row level security;

create index if not exists turnly_billing_by_business on public.turnly_billing_activity (business_id, created_at desc);
create index if not exists turnly_customer_entries on public.entries (customer_id, created_at desc);
create index if not exists turnly_notification_entry on public.notification_logs (entry_id, channel, status);
create index if not exists turnly_staff_business_email on public.staff_members (business_id, lower(email));

create or replace function public.turnly_admin_analytics(business_value uuid, days integer, location_filter uuid)
returns jsonb language sql stable set search_path = '' as $$
  with locations as (
    select id, coalesce(timezone,'UTC') as tz, (statement_timestamp() at time zone coalesce(timezone,'UTC'))::date as local_today
    from public.locations where business_id = business_value and (location_filter is null or id = location_filter)
  ), raw as (
    select e.id, e.status, e.party_size, e.called_at, e.completed_at, e.created_at, e.scheduled_for,
      coalesce(e.scheduled_for,e.created_at) at time zone l.tz as local_visit
    from locations l join public.entries e on e.location_id = l.id
    where coalesce(e.scheduled_for,e.created_at) >= (l.local_today - (days - 1))::timestamp at time zone l.tz
      and coalesce(e.scheduled_for,e.created_at) <= statement_timestamp()
  ), measured as (
    select *, greatest(0,extract(epoch from
      (coalesce(called_at,case when status in ('showed','completed','served','seated','collected') then completed_at end)
        - coalesce(scheduled_for,created_at)))/60) as wait_value
    from raw
  ), calendar as (
    select extract(isodow from (local_today - d.day))::integer as weekday, count(distinct (local_today - d.day)) as day_count
    from (select distinct local_today from locations) l cross join generate_series(0,days - 1) as d(day)
    group by 1
  ), weekdays as (
    select extract(isodow from local_visit)::integer as weekday,
      round(avg(wait_value) filter (where called_at is not null or
        (status in ('showed','completed','served','seated','collected') and completed_at is not null)),1) as wait_value,
      sum(coalesce(party_size,1)) as visitors
    from measured group by 1
  ), hours as (
    select extract(hour from local_visit)::integer as hour, count(*) as visits from raw group by 1
  )
  select jsonb_build_object(
    'total',(select count(*) from raw),
    'average_wait',(select round(avg(wait_value) filter (where called_at is not null or
      (status in ('showed','completed','served','seated','collected') and completed_at is not null)),1) from measured),
    'hours',(select jsonb_agg(coalesce(h.visits,0) order by i.hour) from generate_series(0,23) i(hour) left join hours h on h.hour = i.hour),
    'weekdays',(select jsonb_agg(jsonb_build_object('day',i.day,'wait',w.wait_value,
      'visitors',coalesce(round(w.visitors::numeric / nullif(c.day_count,0),1),0)) order by i.day)
      from generate_series(1,7) i(day) left join weekdays w on w.weekday = i.day left join calendar c on c.weekday = i.day),
    'funnel',(select jsonb_build_object(
      'joined',count(*),
      'notified',count(*) filter (where called_at is not null or status in ('called','notified','ready') or exists (
        select 1 from public.notification_logs n where n.entry_id = raw.id and lower(n.status::text) in ('sent','delivered')
      )),
      'served',count(*) filter (where status in ('showed','completed','served','seated','collected')),
      'walk_away',count(*) filter (where status in ('cancelled','canceled','walk_away','left')),
      'not_served',count(*) filter (where status in ('no_show','no-show','noshow','not_served'))
    ) from raw)
  )
$$;
revoke all on function public.turnly_admin_analytics(uuid,integer,uuid) from public, anon, authenticated;

create or replace function public.turnly_crm_identity(phone_value text, email_value text, customer_id_value uuid)
returns text language sql immutable set search_path = '' as $$
  select coalesce(
    'phone:' || nullif(regexp_replace(coalesce(phone_value,''),'[^0-9]','','g'),''),
    'email:' || nullif(lower(btrim(email_value)),''),
    'customer:' || customer_id_value::text
  )
$$;
revoke all on function public.turnly_crm_identity(text,text,uuid) from public, anon, authenticated;

create or replace function public.turnly_workspace_admin(business_id_value uuid, action text, details jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  b public.businesses;
  record_id uuid := nullif(details ->> 'id','')::uuid;
  location_value uuid := nullif(details ->> 'location_id','')::uuid;
  category_value uuid := nullif(details ->> 'category_id','')::uuid;
  label text := nullif(btrim(details ->> 'name'),'');
  email_value text := lower(nullif(btrim(details ->> 'email'),''));
  value text;
  role_value text;
  active_value boolean := coalesce(details -> 'active' = 'true'::jsonb,false);
  page_offset integer := greatest(0,least(coalesce((details ->> 'offset')::integer,0),100000));
  needle text := lower(left(btrim(coalesce(details ->> 'search','')),120));
  currency_value text;
  logo text := nullif(details ->> 'logo_url','');
  duration_value integer;
  days integer;
  cycle_start timestamptz;
  payload jsonb;
begin
  select * into b from public.businesses where id = business_id_value and owner_id = auth.uid();
  if b.id is null then raise exception 'Workspace unavailable' using errcode = '42501'; end if;
  currency_value := coalesce(nullif(b.currency,''),'INR');

  case action
    when 'business' then
      return jsonb_build_object('name',b.name,'slug',b.slug,'country',b.country,'category',b.category,
        'logo_url',b.logo_url,'brand_color',b.brand_color,'currency',currency_value,'time_format',coalesce(b.time_format,'12h'));
    when 'save_business' then
      value := lower(btrim(details ->> 'slug'));
      if not coalesce(char_length(label) between 1 and 30 and char_length(value) between 2 and 64
        and value ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
        and (details ->> 'country') ~ '^[A-Z]{2}$'
        and char_length(details ->> 'category') between 1 and 80
        and (details ->> 'brand_color') ~ '^#[0-9a-fA-F]{6}$'
        and (details ->> 'currency') ~ '^[A-Z]{3}$'
        and details ->> 'time_format' in ('12h','24h'),false)
      then raise exception 'Check the business name, settings, and link slug.' using errcode = '22023'; end if;
      if logo is distinct from b.logo_url and logo is not null and (
        char_length(logo) > 2796230 or logo !~ '^data:image/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+={0,2}$'
      ) then raise exception 'Choose a supported logo up to 2 MB.' using errcode = '22023'; end if;
      update public.businesses set name = label, slug = value, country = details ->> 'country',
        category = details ->> 'category', currency = details ->> 'currency', time_format = details ->> 'time_format',
        brand_color = upper(details ->> 'brand_color'), logo_url = logo where id = b.id;
      return 'true';
    when 'staff' then
      return coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'full_name',s.full_name,'email',s.email,'role',s.role,
        'status',case when lower(coalesce(s.status::text,'')) = 'invited' or (s.user_id is null and s.role <> 'owner') then 'Invited' else 'Active' end)
        order by case when s.role = 'owner' then 0 else 1 end,s.full_name,s.id)
        from public.staff_members s where s.business_id = b.id),'[]'::jsonb);
    when 'invite_staff' then
      role_value := details ->> 'role';
      if not coalesce(email_value ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
        and char_length(email_value) <= 254 and role_value in ('manager','staff'),false)
      then raise exception 'Enter a valid email and select a team role.' using errcode = '22023'; end if;
      perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(b.id::text,34));
      if exists (select 1 from public.staff_members s where s.business_id = b.id and lower(s.email) = email_value)
      then raise exception 'This email already belongs to your team.' using errcode = '22023'; end if;
      begin
        insert into public.staff_members (business_id,email,full_name,role,status)
        values (b.id,email_value,coalesce(left(label,120),split_part(email_value,'@',1)),role_value,'invited');
      exception when check_violation then
        if role_value <> 'staff' then raise; end if;
        insert into public.staff_members (business_id,email,full_name,role,status)
        values (b.id,email_value,coalesce(left(label,120),split_part(email_value,'@',1)),'agent','invited');
      end;
      return 'true';
    when 'integrations' then
      return b.turnly_integrations;
    when 'save_integration' then
      value := details ->> 'id_key';
      if value is null or value not in ('calendar','website','odoo','stripe','zapier','make','api','claude','chatgpt')
      then raise exception 'Unknown integration.' using errcode = '22023'; end if;
      if coalesce(details ->> 'endpoint','') <> '' and details ->> 'endpoint' !~ '^https://[^[:space:]]+$'
      then raise exception 'Enter a valid HTTPS URL.' using errcode = '22023'; end if;
      update public.businesses set turnly_integrations = turnly_integrations || jsonb_build_object(value,jsonb_build_object(
        'enabled',active_value,'endpoint',left(btrim(details ->> 'endpoint'),300),
        'reference',left(btrim(details ->> 'reference'),120))) where id = b.id;
      return 'true';
    when 'billing' then
      select date_trunc('month',statement_timestamp() at time zone coalesce(timezone,'UTC')) at time zone coalesce(timezone,'UTC')
        into cycle_start from public.locations where business_id = b.id order by created_at,id limit 1;
      return jsonb_build_object(
        'plan',b.turnly_plan_name,'trial_ends_at',b.trial_ends_at,
        'allowances',(select jsonb_agg(jsonb_build_object('label',item.label,'usage',item.usage,'limit',item.limit_value,
          'unlimited',item.unlimited,'remaining',item.remaining) order by item.seq) from (values
          (1,'Locations',(select count(*) from public.locations where business_id = b.id), (b.turnly_allowances ->> 'locations')::integer,false,false),
          (2,'Staff accounts',(select count(*) from public.staff_members where business_id = b.id), (b.turnly_allowances ->> 'staff')::integer,false,false),
          (3,'Customer visits',(select count(*) from public.entries e join public.locations l on l.id = e.location_id where l.business_id = b.id and e.created_at >= cycle_start),null::integer,true,false),
          (4,'Queues',(select count(*) from public.lists q join public.locations l on l.id = q.location_id where l.business_id = b.id and q.is_active and q.list_type in ('queue','waitlist')),null::integer,true,false),
          (5,'Email notified customers',(select count(distinct coalesce(e.customer_id,e.id)) from public.notification_logs n join public.entries e on e.id = n.entry_id join public.locations l on l.id = e.location_id where l.business_id = b.id and n.created_at >= cycle_start and lower(n.channel::text) = 'email' and lower(n.status::text) in ('sent','delivered')), (b.turnly_allowances ->> 'email')::integer,false,false),
          (6,'Messaging credits',coalesce(b.messaging_credits,0)::bigint,b.turnly_credit_allowance,false,true)
        ) as item(seq,label,usage,limit_value,unlimited,remaining)),
        'payments',coalesce((select jsonb_agg(to_jsonb(p) - 'business_id' order by p.created_at desc,p.id desc)
          from (select * from public.turnly_billing_activity where business_id = b.id order by created_at desc,id desc limit 100) p),'[]'::jsonb)
      );
    when 'request_billing' then
      value := details ->> 'kind';
      if value = 'plan_request' and details ->> 'plan' in ('Starter','Growth','Pro') then
        label := details ->> 'plan' || ' plan request';
      elsif value = 'credit_request' and (details ->> 'credits')::integer between 100 and 100000 then
        label := (details ->> 'credits')::integer::text || ' messaging credits request';
      else raise exception 'Choose a valid plan or credit quantity.' using errcode = '22023';
      end if;
      perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(b.id::text,35));
      if not exists (select 1 from public.turnly_billing_activity p where p.business_id = b.id
        and p.kind = value and p.description = label and p.status = 'Pending') then
        insert into public.turnly_billing_activity (business_id,kind,description,currency) values (b.id,value,label,currency_value);
      end if;
      return 'true';
    when 'services' then
      return jsonb_build_object(
        'categories',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'is_active',c.is_active)
          order by c.name,c.id) from public.turnly_service_categories c where c.business_id = b.id),'[]'::jsonb),
        'services',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'location_id',s.location_id,
          'category_id',s.turnly_category_id,'duration_minutes',s.duration_minutes,'is_active',s.is_active) order by s.name,s.id)
          from public.services s join public.locations l on l.id = s.location_id where l.business_id = b.id),'[]'::jsonb)
      );
    when 'save_category' then
      if label is null or char_length(label) > 80 then raise exception 'Enter a category name.' using errcode = '22023'; end if;
      if record_id is null then
        insert into public.turnly_service_categories (business_id,name,is_active) values (b.id,label,active_value);
      else
        update public.turnly_service_categories set name = label,is_active = active_value where id = record_id and business_id = b.id;
        if not found then raise exception 'Category unavailable' using errcode = '42501'; end if;
        if not active_value then update public.services set is_active = false where turnly_category_id = record_id; end if;
      end if;
      return 'true';
    when 'save_service' then
      duration_value := (details ->> 'duration_minutes')::integer;
      if label is null or char_length(label) > 120 or not coalesce(duration_value between 1 and 1440,false)
      then raise exception 'Enter a name and duration from 1 to 1,440 minutes.' using errcode = '22023'; end if;
      if not exists (select 1 from public.locations where id = location_value and business_id = b.id)
      then raise exception 'Location unavailable' using errcode = '42501'; end if;
      if category_value is not null then
        perform 1 from public.turnly_service_categories where id = category_value and business_id = b.id
          and (not active_value or is_active) for share;
        if not found then raise exception 'Choose an active category before enabling this service.' using errcode = '22023'; end if;
      end if;
      if record_id is null then
        insert into public.services (location_id,name,duration_minutes,is_active,turnly_category_id)
          values (location_value,label,duration_value,active_value,category_value);
      else
        update public.services s set location_id = location_value,name = label,duration_minutes = duration_value,
          is_active = active_value,turnly_category_id = category_value
        where s.id = record_id and exists (select 1 from public.locations l where l.id = s.location_id and l.business_id = b.id);
        if not found then raise exception 'Service unavailable' using errcode = '42501'; end if;
      end if;
      return 'true';
    when 'customers' then
      value := details ->> 'sort';
      return (
        with contacts as (
          select c.*,public.turnly_crm_identity(c.phone,c.email,c.id) as identity
          from public.customers c where c.business_id = b.id
        ), grouped as (
          select identity,(array_agg(id order by created_at,id))[1] as canonical_id,
            sum(coalesce(total_visits,0)) as recorded_visits,max(last_visit_at) as recorded_last_visit
          from contacts group by identity
          having needle = '' or bool_or(strpos(lower(coalesce(full_name,'')),needle) > 0
            or strpos(lower(coalesce(email,'')),needle) > 0 or strpos(coalesce(phone,''),needle) > 0)
        ), visits as (
          select c.identity,count(*) as visit_count,max(coalesce(e.scheduled_for,e.created_at)) as latest
          from contacts c join grouped g on g.identity = c.identity join public.entries e on e.customer_id = c.id
            join public.locations l on l.id = e.location_id
          where l.business_id = b.id and coalesce(e.scheduled_for,e.created_at) <= statement_timestamp()
          group by c.identity
        )
        select coalesce(jsonb_agg(to_jsonb(result)),'[]'::jsonb) from (
          select c.id,c.full_name,c.email,c.phone,c.notes,
            greatest(g.recorded_visits,coalesce(v.visit_count,0)) as total_visits,
            greatest(g.recorded_last_visit,v.latest) as last_visit_at
          from grouped g join contacts c on c.id = g.canonical_id left join visits v on v.identity = g.identity
          where greatest(g.recorded_visits,coalesce(v.visit_count,0)) >= 2
          order by case when value = 'name' then lower(c.full_name) end asc,
            case when value = 'visits' then greatest(g.recorded_visits,coalesce(v.visit_count,0)) end desc,
            case when value not in ('name','visits') or value is null then greatest(g.recorded_last_visit,v.latest) end desc nulls last,
            lower(c.full_name),c.id limit 26 offset page_offset
        ) result
      );
    when 'customer_visits' then
      select public.turnly_crm_identity(c.phone,c.email,c.id) into value
        from public.customers c where c.id = record_id and c.business_id = b.id;
      if value is null then raise exception 'Customer unavailable' using errcode = '42501'; end if;
      return coalesce((select jsonb_agg(to_jsonb(e)) from (
        select e.id,l.name as location,q.name as list,public.turnly_guest_kind(q.list_type) as kind,e.status,
          coalesce(e.scheduled_for,e.created_at) as visit_at,e.ticket_number
        from public.entries e join public.locations l on l.id = e.location_id join public.lists q on q.id = e.list_id
          join public.customers c on c.id = e.customer_id and c.business_id = b.id
        where public.turnly_crm_identity(c.phone,c.email,c.id) = value and l.business_id = b.id
          and coalesce(e.scheduled_for,e.created_at) <= statement_timestamp()
        order by coalesce(e.scheduled_for,e.created_at) desc,e.id desc limit 26 offset page_offset
      ) e),'[]'::jsonb);
    when 'save_customer_notes' then
      update public.customers set notes = nullif(left(btrim(details ->> 'notes'),4000),'') where id = record_id and business_id = b.id;
      if not found then raise exception 'Customer unavailable' using errcode = '42501'; end if;
      return 'true';
    when 'analytics' then
      days := (details ->> 'days')::integer;
      if days is null or days not in (7,30,90) then raise exception 'Select a valid period.' using errcode = '22023'; end if;
      if location_value is not null and not exists (select 1 from public.locations where id = location_value and business_id = b.id)
      then raise exception 'Location unavailable' using errcode = '42501'; end if;
      payload := public.turnly_admin_analytics(b.id,days,location_value);
      return payload;
    else raise exception 'Unknown workspace action.' using errcode = '22023';
  end case;
end
$$;

revoke all on function public.turnly_workspace_admin(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.turnly_workspace_admin(uuid,text,jsonb) to authenticated;

commit;
