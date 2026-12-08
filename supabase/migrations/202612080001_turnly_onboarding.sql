begin;

alter table public.businesses add column if not exists turnly_onboarding_details jsonb;
alter table public.businesses enable row level security;
alter table public.locations enable row level security;
alter table public.lists enable row level security;
alter table public.staff_members enable row level security;

grant select on public.businesses, public.locations, public.lists to authenticated;

create policy "Turnly owners can read their businesses" on public.businesses
  for select to authenticated using (owner_id = (select auth.uid()));

create policy "Turnly owners can read their locations" on public.locations
  for select to authenticated using (exists (
    select 1 from public.businesses b
    where b.id = locations.business_id and b.owner_id = (select auth.uid())
  ));

create policy "Turnly owners can read their lists" on public.lists
  for select to authenticated using (exists (
    select 1 from public.locations l
    join public.businesses b on b.id = l.business_id
    where l.id = lists.location_id and b.owner_id = (select auth.uid())
  ));

create or replace function public.complete_turnly_onboarding(details jsonb)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  owner_id_value uuid := auth.uid();
  owner_email text := auth.jwt() ->> 'email';
  business_id_value uuid;
  location_id_value uuid;
  business_name text := btrim(details ->> 'name');
  business_category text := details ->> 'category';
  country_code text := details ->> 'country';
  location_address text := btrim(details ->> 'address');
  location_city text := btrim(details ->> 'city');
  location_timezone text := details ->> 'timezone';
  logo text := details ->> 'logo';
  owner_name text := btrim(details ->> 'owner_name');
  slug_base text;
  guest_type text;
  list_name text;
  list_type_value text;
  type_candidates text[];
begin
  if owner_id_value is null then
    raise exception 'Sign-in required' using errcode = '42501';
  end if;

  -- Serialize onboarding retries for the same account.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_id_value::text, 0));

  select l.id into location_id_value
  from public.businesses b join public.locations l on l.business_id = b.id
  where b.owner_id = owner_id_value
  order by b.created_at, b.id, l.created_at, l.id limit 1;
  if location_id_value is not null then
    return location_id_value;
  end if;
  if exists (select 1 from public.businesses b where b.owner_id = owner_id_value) then
    raise exception 'Existing business has no location';
  end if;

  if not coalesce(
    char_length(business_name) between 1 and 30
    and business_category in (
      'Restaurant', 'Barbershop', 'Café & Bakery', 'Clinic', 'Events', 'Hair & Nail Salon', 'Hotel',
      'Public services', 'Retail', 'Spa & Wellness', 'University', 'Other'
    )
    and country_code ~ '^[A-Z]{2}$'
    and char_length(location_address) between 1 and 240
    and char_length(location_city) between 1 and 120
    and exists (select 1 from pg_catalog.pg_timezone_names z where z.name = location_timezone)
    and char_length(owner_name) between 1 and 120
    and details ->> 'extra_locations' in ('None', '1–4', '5–19', '20 or more')
    and details ->> 'referral_source' in ('Google', 'Social media', 'A recommendation', 'An AI assistant', 'Other')
    and details -> 'terms_accepted' = 'true'::jsonb
    and (logo is null or (
      char_length(logo) <= 2796230
      and logo ~ '^data:image/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$'
    )), false
  ) then
    raise exception 'Invalid onboarding details' using errcode = '22023';
  end if;

  if jsonb_typeof(details -> 'guest_types') is distinct from 'array' then
    raise exception 'Choose at least one guest option' using errcode = '22023';
  end if;
  if jsonb_array_length(details -> 'guest_types') not between 1 and 4
    or exists (
      select 1 from jsonb_array_elements_text(details -> 'guest_types') as option(value)
      where value is null or value not in ('waitlist', 'reservations', 'pickup', 'guest_list')
    ) then
    raise exception 'Invalid guest options' using errcode = '22023';
  end if;

  business_id_value := gen_random_uuid();
  location_id_value := gen_random_uuid();
  slug_base := coalesce(nullif(trim(both '-' from regexp_replace(lower(business_name), '[^a-z0-9]+', '-', 'g')), ''), 'turnly');

  insert into public.businesses (id, owner_id, name, slug, category, country, logo_url, turnly_onboarding_details)
  values (
    business_id_value, owner_id_value, business_name, slug_base || '-' || replace(business_id_value::text, '-', ''),
    business_category, country_code, logo,
    jsonb_build_object(
      'extra_locations', details ->> 'extra_locations',
      'referral_source', details ->> 'referral_source',
      'terms_accepted_at', statement_timestamp()
    )
  );

  insert into public.locations (id, business_id, name, slug, address, city, timezone)
  values (
    location_id_value, business_id_value, business_name, slug_base || '-' || replace(location_id_value::text, '-', ''),
    location_address, location_city, location_timezone
  );

  insert into public.staff_members (business_id, user_id, full_name, email, role)
  values (business_id_value, owner_id_value, owner_name, owner_email, 'owner');

  for guest_type in select distinct value from jsonb_array_elements_text(details -> 'guest_types') as option(value)
  loop
    -- Existing deployments may constrain list_type to singular names or to queue.
    case guest_type
      when 'waitlist' then list_name := 'Queue'; type_candidates := array['waitlist', 'queue'];
      when 'reservations' then list_name := 'Reservations'; type_candidates := array['reservations', 'reservation'];
      when 'pickup' then list_name := 'Pickup orders'; type_candidates := array['pickup', 'pickup_orders', 'pickup_order'];
      when 'guest_list' then list_name := 'Guest list'; type_candidates := array['guest_list', 'guestlist'];
    end case;
    foreach list_type_value in array type_candidates
    loop
      begin
        insert into public.lists (location_id, name, list_type, is_active)
        values (location_id_value, list_name, list_type_value, true);
        exit;
      exception when check_violation then
        if list_type_value = type_candidates[cardinality(type_candidates)] then raise; end if;
      end;
    end loop;
  end loop;

  return location_id_value;
end;
$$;

revoke all on function public.complete_turnly_onboarding(jsonb) from public, anon, authenticated;
grant execute on function public.complete_turnly_onboarding(jsonb) to authenticated;

commit;
