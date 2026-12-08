-- pgTAP: server-side marketplace filters (ITS-183).
--
-- Three sellers list cards in the "Zzyx Sport" genre (so other listed items don't affect counts):
--   A (near the viewer, shows their city): Zzyx Jordan 1986 PSA 10 at market $500;
--     Zzyx Jordan 1997 ungraded, serial 12/99, asking $80.
--   B (far away, shows their city): Zzyx Bird 1980 BGS 9 at market $200.
--   C (near the viewer, hides their city): Zzyx Magic 1980 ungraded at market $40.
-- Viewer V saved a location in Toronto.

begin;
create extension if not exists pgtap with schema extensions;

select plan(22);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at)
values
  ('18300000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-ms-a@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('18300000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-ms-b@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('18300000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-ms-c@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('18300000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-ms-v@test.local', '', now(), '{}', '{}', false, false, now(), now());

-- Locations: precise coordinates in preferences (private); location = the city shown publicly.
insert into public.user_profile (user_id, username, location, preferences)
values
  ('18300000-0000-0000-0000-0000000000a1', 'zzyx_ms_a', 'Mississauga, ON', '{"location": {"latitude": 43.589, "longitude": -79.644}}'),
  ('18300000-0000-0000-0000-0000000000a2', 'zzyx_ms_b', 'Vancouver, BC',   '{"location": {"latitude": 49.283, "longitude": -123.121}}'),
  ('18300000-0000-0000-0000-0000000000a3', 'zzyx_ms_c', null,              '{"location": {"latitude": 43.700, "longitude": -79.420}}'),
  ('18300000-0000-0000-0000-0000000000b1', 'zzyx_ms_v', null,              '{"location": {"latitude": 43.653, "longitude": -79.383}}')
on conflict (user_id) do update
  set username = excluded.username, location = excluded.location, preferences = excluded.preferences;

insert into public.cards (id, name, set_name, genre, grades_prices, player, year)
values
  ('18300000-0000-0000-0000-000000000001', 'Zzyx Jordan Rookie', 'Zzyx Fleer', 'Zzyx Sport', '{"psa10": 50000, "ungraded": 9000}', 'Zzyx Jordan', 1986),
  ('18300000-0000-0000-0000-000000000002', 'Zzyx Jordan Refractor', 'Zzyx Finest', 'Zzyx Sport', '{"ungraded": 6000}', 'Zzyx Jordan', null),
  ('18300000-0000-0000-0000-000000000003', 'Zzyx Bird Base', '1980 Zzyx Topps', 'Zzyx Sport', '{"bgs9": 20000}', null, null),
  ('18300000-0000-0000-0000-000000000004', 'Zzyx Magic Base', '1980 Zzyx Topps', 'Zzyx Sport', '{"ungraded": 4000}', null, null);
-- The refractor has no cards.year; its release date gives 1997.
update public.cards set release_date = '1997-06-01' where id = '18300000-0000-0000-0000-000000000002';

insert into public.collections (id, user_id, name, is_storefront)
values
  ('18300000-0000-0000-0000-0000000000c1', '18300000-0000-0000-0000-0000000000a1', 'Zzyx A Shop', true),
  ('18300000-0000-0000-0000-0000000000c2', '18300000-0000-0000-0000-0000000000a2', 'Zzyx B Shop', true),
  ('18300000-0000-0000-0000-0000000000c3', '18300000-0000-0000-0000-0000000000a3', 'Zzyx C Shop', true);

insert into public.storefronts (user_id, is_listed, collection_ids)
values
  ('18300000-0000-0000-0000-0000000000a1', true, array['18300000-0000-0000-0000-0000000000c1']::uuid[]),
  ('18300000-0000-0000-0000-0000000000a2', true, array['18300000-0000-0000-0000-0000000000c2']::uuid[]),
  ('18300000-0000-0000-0000-0000000000a3', true, array['18300000-0000-0000-0000-0000000000c3']::uuid[])
on conflict (user_id) do update set is_listed = excluded.is_listed, collection_ids = excluded.collection_ids;

insert into public.collection_items (id, collection_id, user_id, item_kind, ref_id, quantity, grading_company, grade_condition_id, serial_number, asking_price_cents)
values
  ('18300000-0000-0000-0000-0000000000e1', '18300000-0000-0000-0000-0000000000c1', '18300000-0000-0000-0000-0000000000a1', 'card', '18300000-0000-0000-0000-000000000001', 1, 'psa',
   (select gc.id from public.grade_conditions gc join public.grading_companies co on co.id = gc.company_id where co.slug = 'psa' and gc.grade_value = 10 limit 1), null, null),
  ('18300000-0000-0000-0000-0000000000e2', '18300000-0000-0000-0000-0000000000c1', '18300000-0000-0000-0000-0000000000a1', 'card', '18300000-0000-0000-0000-000000000002', 1, null, null, '12/99', 8000),
  ('18300000-0000-0000-0000-0000000000e3', '18300000-0000-0000-0000-0000000000c2', '18300000-0000-0000-0000-0000000000a2', 'card', '18300000-0000-0000-0000-000000000003', 1, 'bgs',
   (select gc.id from public.grade_conditions gc join public.grading_companies co on co.id = gc.company_id where co.slug = 'bgs' and gc.grade_value = 9 limit 1), null, null),
  ('18300000-0000-0000-0000-0000000000e4', '18300000-0000-0000-0000-0000000000c3', '18300000-0000-0000-0000-0000000000a3', 'card', '18300000-0000-0000-0000-000000000004', 1, null, null, null, null);

-- Newest first: e4, e3, e2, e1.
update public.collection_items set created_at = now() - interval '4 days' where id = '18300000-0000-0000-0000-0000000000e1';
update public.collection_items set created_at = now() - interval '3 days' where id = '18300000-0000-0000-0000-0000000000e2';
update public.collection_items set created_at = now() - interval '2 days' where id = '18300000-0000-0000-0000-0000000000e3';
update public.collection_items set created_at = now() - interval '1 day'  where id = '18300000-0000-0000-0000-0000000000e4';

create function pg_temp.act_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;

-- Names of the Zzyx listings matching the filters, in result order.
create function pg_temp.names(
  p_grading text default 'all', p_companies text[] default null, p_grade_min numeric default null,
  p_player text default null, p_year_min integer default null, p_year_max integer default null,
  p_serial_only boolean default false, p_price_min integer default null, p_price_max integer default null,
  p_within_km integer default null, p_sort text default 'newest', p_sets text[] default null
) returns text[] language sql as $$
  select coalesce(array_agg(name), '{}') from public.search_marketplace_listings(
    p_genres => array['Zzyx Sport'], p_sets => p_sets, p_grading => p_grading, p_companies => p_companies,
    p_grade_min => p_grade_min, p_player => p_player, p_year_min => p_year_min, p_year_max => p_year_max,
    p_serial_only => p_serial_only, p_price_min_cents => p_price_min, p_price_max_cents => p_price_max,
    p_within_km => p_within_km, p_sort => p_sort, p_limit => 100)
$$;

select pg_temp.act_as('18300000-0000-0000-0000-0000000000b1');

-- ── Base, sort, genre ──
select is(pg_temp.names(),
  array['Zzyx Magic Base', 'Zzyx Bird Base', 'Zzyx Jordan Refractor', 'Zzyx Jordan Rookie'],
  'sport filter; newest listing first');
select is(pg_temp.names(p_sort => 'price_asc'),
  array['Zzyx Magic Base', 'Zzyx Jordan Refractor', 'Zzyx Bird Base', 'Zzyx Jordan Rookie'],
  'price low to high, using the asking price when set ($40, $80, $200, $500)');
select is(pg_temp.names(p_sort => 'price_desc'),
  array['Zzyx Jordan Rookie', 'Zzyx Bird Base', 'Zzyx Jordan Refractor', 'Zzyx Magic Base'],
  'price high to low');
select is(pg_temp.names(p_sets => array['1980 Zzyx Topps']),
  array['Zzyx Magic Base', 'Zzyx Bird Base'], 'set filter');

-- ── Grading ──
select is(pg_temp.names(p_grading => 'graded'),
  array['Zzyx Bird Base', 'Zzyx Jordan Rookie'], 'graded only');
select is(pg_temp.names(p_grading => 'ungraded'),
  array['Zzyx Magic Base', 'Zzyx Jordan Refractor'], 'ungraded only');
select is(pg_temp.names(p_companies => array['psa']),
  array['Zzyx Jordan Rookie'], 'grading company');
select is(pg_temp.names(p_grade_min => 9.5),
  array['Zzyx Jordan Rookie'], 'minimum grade 9.5 keeps the PSA 10, drops the BGS 9');
select is(pg_temp.names(p_grade_min => 9),
  array['Zzyx Bird Base', 'Zzyx Jordan Rookie'], 'minimum grade 9 keeps both graded copies');

-- ── Player, year, serial ──
select is(pg_temp.names(p_player => 'jordan'),
  array['Zzyx Jordan Refractor', 'Zzyx Jordan Rookie'], 'player, case-insensitive');
select is(pg_temp.names(p_player => 'magic'),
  array['Zzyx Magic Base'], 'player falls back to the card name when cards.player is empty');
select is(pg_temp.names(p_player => '%'),
  '{}'::text[], 'player text is matched literally (no wildcards)');
select is(pg_temp.names(p_year_min => 1985, p_year_max => 1990),
  array['Zzyx Jordan Rookie'], 'year range on cards.year');
select is(pg_temp.names(p_year_min => 1997, p_year_max => 1997),
  array['Zzyx Jordan Refractor'], 'year falls back to the release date');
select is(pg_temp.names(p_year_max => 1980),
  array['Zzyx Magic Base', 'Zzyx Bird Base'], 'year falls back to the year in the set name');
select is(pg_temp.names(p_serial_only => true),
  array['Zzyx Jordan Refractor'], 'serial-numbered copies only');

-- ── Price ──
select is(pg_temp.names(p_price_min => 5000, p_price_max => 20000),
  array['Zzyx Bird Base', 'Zzyx Jordan Refractor'], 'price range in cents, on the asking price when set');

-- ── Distance ──
select is(pg_temp.names(p_within_km => 50),
  array['Zzyx Jordan Refractor', 'Zzyx Jordan Rookie'],
  'within 50 km: the nearby seller who shows their city; not the one who hides it, not Vancouver');
select is(pg_temp.names(p_within_km => 5000),
  array['Zzyx Bird Base', 'Zzyx Jordan Refractor', 'Zzyx Jordan Rookie'],
  'within 5000 km reaches Vancouver; a hidden location never matches');

-- ── Pagination ──
select is(
  (select array_agg(name) from public.search_marketplace_listings(
     p_genres => array['Zzyx Sport'], p_limit => 2, p_offset => 2)),
  array['Zzyx Jordan Refractor', 'Zzyx Jordan Rookie'], 'limit and offset page through results');
select is(
  (select distinct total_count from public.search_marketplace_listings(
     p_genres => array['Zzyx Sport'], p_limit => 1)),
  4::bigint, 'total_count counts every match, not just the page');

-- ── Access ──
reset role;
select ok(
  not has_function_privilege('anon', 'public.search_marketplace_listings(text[], text[], text, text[], numeric, text, integer, integer, boolean, integer, integer, integer, text, integer, integer)', 'execute'),
  'signed-out users cannot call it'
);

select * from finish();
rollback;
