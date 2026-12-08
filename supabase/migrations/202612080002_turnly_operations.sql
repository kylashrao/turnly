begin;

alter table public.locations add column if not exists turnly_settings jsonb not null default '{}';
alter table public.businesses add column if not exists turnly_plan_name text;
alter table public.businesses add column if not exists turnly_credit_allowance integer;
alter table public.entries enable row level security;
alter table public.customers enable row level security;
alter table public.feedback_items enable row level security;

grant select on public.entries, public.customers to authenticated;
create policy "Turnly owners can read location entries" on public.entries for select to authenticated using (
  exists (select 1 from public.locations l join public.businesses b on b.id = l.business_id
    where l.id = entries.location_id and b.owner_id = (select auth.uid()))
);
create policy "Turnly owners can read business customers" on public.customers for select to authenticated using (
  exists (select 1 from public.businesses b where b.id = customers.business_id and b.owner_id = (select auth.uid()))
);

create index if not exists turnly_entries_location_created on public.entries (location_id, created_at, id);
create index if not exists turnly_entries_location_schedule on public.entries (location_id, scheduled_for);
create index if not exists turnly_customers_business_email on public.customers (business_id, lower(email));
create index if not exists turnly_customers_business_phone on public.customers (business_id, phone);

do $$
declare table_name_value text;
begin
  if not exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach table_name_value in array array['entries','locations','lists'] loop
    if not exists (select 1 from pg_catalog.pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = table_name_value) then
      execute format('alter publication supabase_realtime add table public.%I', table_name_value);
    end if;
  end loop;
end
$$;

create or replace function public.turnly_insert_guest(location_value public.locations, list_value public.lists, details jsonb, public_checkin boolean)
returns integer language plpgsql set search_path = '' as $$
declare
  guest text := nullif(btrim(details ->> 'name'), '');
  email_value text := lower(nullif(btrim(details ->> 'email'), ''));
  phone_value text := nullif(regexp_replace(coalesce(details ->> 'phone', ''), '[^0-9+]', '', 'g'), '');
  area_value text := nullif(btrim(details ->> 'area'), '');
  schedule_value timestamptz;
  party integer := coalesce((details ->> 'party_size')::integer, 1);
  customer uuid;
  ticket integer;
begin
  if guest is null or char_length(guest) > 120 or party not between 1 and 100
    or char_length(email_value) > 254 or char_length(phone_value) > 32 or char_length(area_value) > 80 then
    raise exception 'Invalid guest information' using errcode = '22023';
  end if;
  if list_value.location_id <> location_value.id or not list_value.is_active then
    raise exception 'List is unavailable' using errcode = '22023';
  end if;
  if nullif(details ->> 'scheduled_local', '') is not null then
    schedule_value := (details ->> 'scheduled_local')::timestamp at time zone coalesce(location_value.timezone, 'UTC');
  elsif list_value.list_type in ('reservation', 'reservations', 'booking', 'bookings') then
    raise exception 'Choose a reservation time' using errcode = '22023';
  end if;

  -- Keep customer matching and ticket assignment consistent across concurrent check-ins.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(location_value.business_id::text, 42));
  if public_checkin and (
    select count(*) from public.entries e
    where e.location_id = location_value.id and e.created_at >= statement_timestamp() - interval '1 minute'
  ) >= 30 then
    raise exception 'Too many check-ins. Please try again shortly.' using errcode = '22023';
  end if;

  if not public_checkin and (email_value is not null or phone_value is not null) then
    select c.id into customer from public.customers c
    where c.business_id = location_value.business_id
      and ((email_value is not null and lower(c.email) = email_value)
        or (phone_value is not null and c.phone = phone_value))
    order by (lower(c.email) = email_value) desc nulls last, c.created_at, c.id
    limit 1;
  end if;
  if customer is null then
    insert into public.customers (business_id, full_name, phone, email)
    values (location_value.business_id, guest, phone_value, email_value) returning id into customer;
  else
    update public.customers set full_name = guest, email = coalesce(email, email_value),
      phone = coalesce(phone, phone_value) where id = customer;
  end if;

  select coalesce(max(e.ticket_number), 0) + 1 into ticket from public.entries e where e.location_id = location_value.id;
  insert into public.entries (
    location_id, list_id, customer_id, guest_name, guest_email, guest_phone, ticket_number, party_size, area_tag, scheduled_for, status
  ) values (
    location_value.id, list_value.id, customer, guest, email_value, phone_value, ticket, party, area_value, schedule_value, 'waiting'
  );
  return ticket;
end
$$;
revoke all on function public.turnly_insert_guest(public.locations, public.lists, jsonb, boolean) from public, anon, authenticated;

create or replace function public.turnly_operate(operation text, details jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  business_value uuid := nullif(details ->> 'business_id', '')::uuid;
  location_value public.locations;
  list_value public.lists;
  entry_value public.entries;
  new_id uuid;
  name_value text := nullif(btrim(details ->> 'name'), '');
  timezone_value text := coalesce(nullif(details ->> 'timezone', ''), 'UTC');
  candidates text[];
  candidate text;
  settings_patch jsonb := coalesce(details -> 'settings', '{}');
  edit_section text := details ->> 'section';
begin
  if uid is null then raise exception 'Sign-in required' using errcode = '42501'; end if;

  if operation in ('add_location', 'feedback') then
    if not exists (select 1 from public.businesses b where b.id = business_value and b.owner_id = uid) then
      raise exception 'Workspace unavailable' using errcode = '42501';
    end if;
    if operation = 'feedback' then
      if coalesce(char_length(btrim(details ->> 'comment')), 0) not between 1 and 2000 then
        raise exception 'Enter feedback' using errcode = '22023';
      end if;
      foreach candidate in array array['support', 'feedback', 'other', 'general'] loop
        begin
          insert into public.feedback_items (business_id, user_id, comment, category)
          values (business_value, uid, btrim(details ->> 'comment'), candidate);
          return 'true'::jsonb;
        exception when check_violation then
          if candidate = 'general' then raise; end if;
        end;
      end loop;
    end if;
    if name_value is null or char_length(name_value) > 120 or not exists (
      select 1 from pg_catalog.pg_timezone_names z where z.name = timezone_value
    ) then raise exception 'Invalid location' using errcode = '22023'; end if;
    new_id := gen_random_uuid();
    insert into public.locations (id,business_id,name,slug,address,city,timezone)
    values (new_id,business_value,name_value,
      coalesce(nullif(trim(both '-' from regexp_replace(lower(left(name_value,30)), '[^a-z0-9]+', '-', 'g')), ''), 'location')
        || '-' || replace(new_id::text, '-', ''),
      left(nullif(btrim(details ->> 'address'), ''),240),left(nullif(btrim(details ->> 'city'), ''),120),timezone_value);
    return to_jsonb(new_id);
  end if;

  select l.* into location_value from public.locations l join public.businesses b on b.id = l.business_id
  where l.id = (details ->> 'location_id')::uuid and b.owner_id = uid;
  if location_value.id is null then raise exception 'Location unavailable' using errcode = '42501'; end if;

  case operation
    when 'edit_location' then
      case edit_section
        when 'General' then
          if name_value is null or char_length(name_value) > 120 or not exists (
            select 1 from pg_catalog.pg_timezone_names z where z.name = timezone_value
          ) then raise exception 'Invalid location' using errcode = '22023'; end if;
          update public.locations set name = name_value, timezone = timezone_value,
            address = left(nullif(btrim(details ->> 'address'), ''),240), city = left(nullif(btrim(details ->> 'city'), ''),120)
          where id = location_value.id;
        when 'Location capacity' then
          if (details ->> 'capacity')::integer not between 0 and 100000
            or (details ->> 'current_occupancy')::integer not between 0 and 100000
            or (details ->> 'served_at_once')::integer not between 1 and 100000
            or (details ->> 'default_service_minutes')::integer not between 1 and 1440
            or not (details ?& array['capacity','current_occupancy','served_at_once','default_service_minutes'])
          then raise exception 'Invalid capacity or service timing' using errcode = '22023'; end if;
          update public.locations set capacity = (details ->> 'capacity')::integer,
            current_occupancy = (details ->> 'current_occupancy')::integer,
            served_at_once = (details ->> 'served_at_once')::integer,
            default_service_minutes = (details ->> 'default_service_minutes')::integer
          where id = location_value.id;
        else
          case edit_section
            when 'Working hours' then settings_patch := jsonb_build_object('hours', left(settings_patch ->> 'hours', 2000));
            when 'Branding' then
              if coalesce(settings_patch ->> 'brand_color', '') !~ '^#[0-9a-fA-F]{6}$' then
                raise exception 'Invalid brand color' using errcode = '22023';
              end if;
              settings_patch := jsonb_build_object('brand_color', settings_patch ->> 'brand_color');
            when 'Contact & links' then settings_patch := jsonb_build_object(
              'contact_email', left(settings_patch ->> 'contact_email',254), 'phone', left(settings_patch ->> 'phone',32),
              'website', left(settings_patch ->> 'website',300));
            when 'Check-in' then settings_patch := jsonb_build_object(
              'checkin_enabled', coalesce(settings_patch -> 'checkin_enabled' = 'true'::jsonb, false),
              'checkin_message', left(settings_patch ->> 'checkin_message',500));
            when 'TV display' then settings_patch := jsonb_build_object(
              'tv_enabled', coalesce(settings_patch -> 'tv_enabled' = 'true'::jsonb, false),
              'tv_heading', left(settings_patch ->> 'tv_heading',120));
            else raise exception 'Unknown location section' using errcode = '22023';
          end case;
          update public.locations set turnly_settings = turnly_settings || settings_patch where id = location_value.id;
      end case;
      return 'true'::jsonb;
    when 'mark_full' then
      update public.locations set turnly_settings = turnly_settings
        || jsonb_build_object('marked_full', coalesce(details -> 'full' = 'true'::jsonb, false))
      where id = location_value.id;
      return 'true'::jsonb;
    when 'create_list' then
      if name_value is null or char_length(name_value) > 120 then raise exception 'Invalid list name' using errcode = '22023'; end if;
      case details ->> 'type'
        when 'waitlist' then candidates := array['waitlist','queue'];
        when 'reservations' then candidates := array['reservations','reservation','booking'];
        when 'pickup' then candidates := array['pickup','pickup_orders','pickup_order','order'];
        when 'guest_list' then candidates := array['guest_list','guestlist'];
        else raise exception 'Unknown list type' using errcode = '22023';
      end case;
      foreach candidate in array candidates loop
        begin
          insert into public.lists(location_id,name,list_type,is_active)
          values(location_value.id,name_value,candidate,true) returning id into new_id;
          return to_jsonb(new_id);
        exception when check_violation then
          if candidate = candidates[cardinality(candidates)] then raise; end if;
        end;
      end loop;
    when 'add_entry' then
      select * into list_value from public.lists where id = (details ->> 'list_id')::uuid and location_id = location_value.id;
      if list_value.id is null then raise exception 'List unavailable' using errcode = '42501'; end if;
      return to_jsonb(public.turnly_insert_guest(location_value,list_value,details,false));
    when 'entry_action' then
      select * into entry_value from public.entries
      where id = (details ->> 'entry_id')::uuid and location_id = location_value.id for update;
      if entry_value.id is null then raise exception 'Entry unavailable' using errcode = '42501'; end if;
      if entry_value.status is distinct from details ->> 'current_status' then
        raise exception 'Entry was updated by another operator' using errcode = '40001';
      end if;
      if entry_value.status not in ('waiting','called','ready','serving','checked_in','confirmed','pending') then
        raise exception 'This entry has already been resolved' using errcode = '22023';
      end if;
      case details ->> 'action'
        when 'call' then candidates := array['called','serving'];
        when 'ready' then candidates := array['ready','called','serving'];
        when 'showed' then candidates := array['showed','completed','served','seated','collected'];
        when 'no_show' then candidates := array['no_show','no-show','noshow'];
        when 'cancelled' then candidates := array['cancelled','canceled'];
        else raise exception 'Unknown action' using errcode = '22023';
      end case;
      foreach candidate in array candidates loop
        begin
          update public.entries set status = candidate,
            called_at = case when details ->> 'action' in ('call','ready') then coalesce(called_at,statement_timestamp()) else called_at end,
            completed_at = case when details ->> 'action' in ('showed','no_show','cancelled') then statement_timestamp() else completed_at end
          where id = entry_value.id;
          return 'true'::jsonb;
        exception when check_violation then
          if candidate = candidates[cardinality(candidates)] then raise; end if;
        end;
      end loop;
    else raise exception 'Unknown operation' using errcode = '22023';
  end case;
  raise exception 'Operation could not be completed' using errcode = '22023';
end
$$;
revoke all on function public.turnly_operate(text,jsonb) from public, anon, authenticated;
grant execute on function public.turnly_operate(text,jsonb) to authenticated;

create or replace function public.turnly_public_location(location_slug text, display_mode text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare location_value public.locations;
begin
  select * into location_value from public.locations where slug = location_slug;
  if display_mode not in ('check-in','kiosk','tv') or location_value.id is null then return null; end if;
  if display_mode = 'tv' and location_value.turnly_settings -> 'tv_enabled' = 'true'::jsonb then
    return jsonb_build_object('name', location_value.name,
      'heading', location_value.turnly_settings ->> 'tv_heading',
      'brand_color', location_value.turnly_settings ->> 'brand_color',
      'tickets', coalesce((select jsonb_agg(jsonb_build_object('number', e.ticket_number, 'list', l.name) order by e.called_at desc)
        from (select * from public.entries where location_id = location_value.id
          and status in ('called','ready','serving') and called_at > statement_timestamp() - interval '6 hours'
          order by called_at desc limit 12) e join public.lists l on l.id = e.list_id), '[]'::jsonb));
  end if;
  if display_mode in ('check-in','kiosk') and location_value.turnly_settings -> 'checkin_enabled' = 'true'::jsonb then
    return jsonb_build_object('name', location_value.name,
      'message', location_value.turnly_settings ->> 'checkin_message',
      'brand_color', location_value.turnly_settings ->> 'brand_color',
      'full', coalesce(location_value.turnly_settings -> 'marked_full' = 'true'::jsonb
        or (location_value.capacity > 0 and location_value.current_occupancy >= location_value.capacity), false),
      'lists', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name) order by l.created_at)
        from public.lists l where l.location_id = location_value.id and l.is_active
        and l.list_type not in ('reservation','reservations','booking','bookings')), '[]'::jsonb));
  end if;
  return null;
end
$$;
revoke all on function public.turnly_public_location(text,text) from public, anon, authenticated;
grant execute on function public.turnly_public_location(text,text) to anon, authenticated;

create or replace function public.turnly_public_checkin(location_slug text, list_id_value uuid, guest_name text, party_size_value integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare location_value public.locations; list_value public.lists;
begin
  select * into location_value from public.locations where slug = location_slug
    and turnly_settings -> 'checkin_enabled' = 'true'::jsonb for share;
  if location_value.id is null or location_value.turnly_settings -> 'marked_full' = 'true'::jsonb
    or (location_value.capacity > 0 and location_value.current_occupancy >= location_value.capacity)
  then raise exception 'Check-in unavailable' using errcode = '22023'; end if;
  select * into list_value from public.lists where id = list_id_value and location_id = location_value.id
    and is_active and list_type not in ('reservation','reservations','booking','bookings');
  if list_value.id is null then raise exception 'Check-in unavailable' using errcode = '22023'; end if;
  return public.turnly_insert_guest(location_value,list_value,
    jsonb_build_object('name',guest_name,'party_size',party_size_value),true);
end
$$;
revoke all on function public.turnly_public_checkin(text,uuid,text,integer) from public, anon, authenticated;
grant execute on function public.turnly_public_checkin(text,uuid,text,integer) to anon, authenticated;

commit;
