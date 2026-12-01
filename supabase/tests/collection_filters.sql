-- pgTAP: collection filters and facets (ITS-138).
--
-- A's Vault holds four cards:
--   r  raw only, Basketball, $50 raw
--   p  PSA 10 only, Football, $2,000 at PSA 10
--   m  a raw copy (no raw price) and a BGS 9.5 copy ($80), Basketball
--   s  raw, Baseball, $30 raw, with its one copy listed for sale (so the Vault row is a mirror)
-- B is another user. Covers each filter, combining them, search, sort and paging with filters,
-- the facet counts, and that filters don't widen what a viewer can read.

begin;
create extension if not exists pgtap with schema extensions;

select plan(28);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at)
values
  ('13800000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-cf-a@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('13800000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-cf-b@test.local', '', now(), '{}', '{}', false, false, now(), now());

select public.ensure_default_collections_for_user(u)
  from unnest(array['13800000-0000-0000-0000-0000000000a1', '13800000-0000-0000-0000-0000000000b1']::uuid[]) as u;

create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated;
insert into ids values
  ('psa10', (select gc.id from public.grade_conditions gc join public.grading_companies co on co.id = gc.company_id
              where co.slug = 'psa' and gc.grade_value = 10 limit 1)),
  ('bgs95', (select gc.id from public.grade_conditions gc join public.grading_companies co on co.id = gc.company_id
              where co.slug = 'bgs' and gc.grade_value = 9.5 limit 1)),
  ('vault', (select id from public.collections where user_id = '13800000-0000-0000-0000-0000000000a1' and is_vault)),
  ('r', '13800000-0000-0000-0000-0000000000c1'),
  ('p', '13800000-0000-0000-0000-0000000000c2'),
  ('m', '13800000-0000-0000-0000-0000000000c3'),
  ('s', '13800000-0000-0000-0000-0000000000c4');

insert into public.cards (id, name, set_name, genre, grades_prices) values
  ('13800000-0000-0000-0000-0000000000c1', 'Zzyxfilt Morant', 'Zzyxfilt Set', 'Basketball', '{"ungraded": 5000}'),
  ('13800000-0000-0000-0000-0000000000c2', 'Zzyxfilt Mahomes', 'Zzyxfilt Set', 'Football',   '{"psa10": 200000}'),
  ('13800000-0000-0000-0000-0000000000c3', 'Zzyxfilt Doncic', 'Zzyxfilt Set', 'Basketball', '{"bgs9_5": 8000}'),
  ('13800000-0000-0000-0000-0000000000c4', 'Zzyxfilt Mantle', 'Zzyxfilt Set', 'Baseball', '{"ungraded": 3000}');

insert into public.collection_items (collection_id, user_id, item_kind, ref_id, grade_condition_id, grading_company, quantity)
values
  ((select id from ids where k = 'vault'), '13800000-0000-0000-0000-0000000000a1', 'card', '13800000-0000-0000-0000-0000000000c1', null, null, 1),
  ((select id from ids where k = 'vault'), '13800000-0000-0000-0000-0000000000a1', 'card', '13800000-0000-0000-0000-0000000000c2', (select id from ids where k = 'psa10'), 'psa', 1),
  ((select id from ids where k = 'vault'), '13800000-0000-0000-0000-0000000000a1', 'card', '13800000-0000-0000-0000-0000000000c3', null, null, 1),
  ((select id from ids where k = 'vault'), '13800000-0000-0000-0000-0000000000a1', 'card', '13800000-0000-0000-0000-0000000000c3', (select id from ids where k = 'bgs95'), 'bgs', 1),
  ((select id from ids where k = 'vault'), '13800000-0000-0000-0000-0000000000a1', 'card', '13800000-0000-0000-0000-0000000000c4', null, null, 1);

create function pg_temp.act_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;

-- The card keys (r, p, m, s) a query shows, sorted by key, e.g. 'm,r'.
create function pg_temp.shown(p_filters jsonb, p_search text default null) returns text language sql as $$
  select coalesce(string_agg(i.k, ',' order by i.k), '')
    from public.collection_item_query((select id from ids where k = 'vault'),
           p_search => p_search, p_page_size => 50, p_group => true, p_page_offset => 0, p_filters => p_filters) q
    join ids i on i.id = q.ref_id
$$;

-- s's one copy goes on sale: it moves to the For Sale storefront, and its Vault row becomes
-- the listing's mirror.
select pg_temp.act_as('13800000-0000-0000-0000-0000000000a1');
select public.list_for_sale(
  (select ci.id from public.collection_items ci
    where ci.collection_id = (select id from ids where k = 'vault') and ci.ref_id = '13800000-0000-0000-0000-0000000000c4'),
  1, 3500);

select ok((select mirror_of is not null from public.collection_items
            where collection_id = (select id from ids where k = 'vault') and ref_id = '13800000-0000-0000-0000-0000000000c4'),
  'setup: the listed copy''s Vault row is a mirror');

-- ── each filter ──────────────────────────────────────────────────────────────

select is(pg_temp.shown(null), 'm,p,r,s', 'no filters: every card');
select is(pg_temp.shown('{}'), 'm,p,r,s', 'an empty filter object: every card');
select is(pg_temp.shown('{"grades": [], "genres": []}'), 'm,p,r,s', 'empty lists don''t filter');
select is(pg_temp.shown('{"grades": ["raw"]}'), 'm,r,s', 'raw: cards with a raw copy');
select is(pg_temp.shown('{"grades": ["graded"]}'), 'm,p', 'graded: cards with any graded copy');
select is(pg_temp.shown('{"grades": ["psa"]}'), 'p', 'a grading company');
select is(pg_temp.shown('{"grades": ["raw", "psa"]}'), 'm,p,r,s', 'grade choices are alternatives');
select is(pg_temp.shown('{"genres": ["Basketball"]}'), 'm,r', 'category');
select is(pg_temp.shown('{"genres": ["Football", "Baseball"]}'), 'p,s', 'categories are alternatives');
select is(pg_temp.shown('{"listing": "listed"}'), 's', 'listed for sale');
select is(pg_temp.shown('{"listing": "unlisted"}'), 'm,p,r', 'not listed');
select is(pg_temp.shown('{"min_value": 100000}'), 'p', 'minimum value (cents)');
select is(pg_temp.shown('{"max_value": 6000}'), 'r,s', 'maximum value; copies with no price never match a bound');
select is(pg_temp.shown('{"min_value": 4000, "max_value": 9000}'), 'm,r', 'a value range (m by its BGS copy)');

-- ── combined, with search, sort and paging ───────────────────────────────────

select is(pg_temp.shown('{"grades": ["raw"], "genres": ["Basketball"]}'), 'm,r', 'filters combine (and)');
select is(pg_temp.shown('{"grades": ["graded"], "max_value": 9000}'), 'm',
  'filters apply per copy: m''s BGS copy is graded and under $90');
select is(pg_temp.shown('{"grades": ["raw"], "min_value": 4000}'), 'r',
  '... and m''s raw copy has no price, so m drops out');
select is(pg_temp.shown('{"genres": ["Basketball"]}', 'Doncic'), 'm', 'search and filters together');

select is((select string_agg(i.k, ',' order by q.ordinality)
             from public.collection_item_query((select id from ids where k = 'vault'), p_page_size => 50, p_group => true,
                    p_page_offset => 0, p_sort => 'price_desc', p_filters => '{"grades": ["graded"]}') with ordinality q
             join ids i on i.id = q.ref_id),
  'p,m', 'sorting still applies to the filtered cards');
select is((select string_agg(i.k, ',')
             from public.collection_item_query((select id from ids where k = 'vault'), p_page_size => 1, p_group => true,
                    p_page_offset => 1, p_sort => 'price_desc', p_filters => '{"grades": ["graded"]}') q
             join ids i on i.id = q.ref_id),
  'm', 'paging walks the filtered cards');

-- ── per-card totals (grid tiles) ─────────────────────────────────────────────

select is((select card_quantity || '/' || card_value || '/' || card_single_grade
             from public.collection_item_query((select id from ids where k = 'vault'), p_page_size => 50, p_group => true,
                    p_page_offset => 0) where ref_id = (select id from ids where k = 'm')),
  '2/8000/false', 'a card''s copies, their total value and whether they share a grade');
select is((select card_quantity || '/' || card_value || '/' || card_single_grade
             from public.collection_item_query((select id from ids where k = 'vault'), p_page_size => 50, p_group => true,
                    p_page_offset => 0, p_filters => '{"grades": ["graded"]}') where ref_id = (select id from ids where k = 'm')),
  '1/8000/true', '... counting only the copies that match the filters');

-- ── facets ───────────────────────────────────────────────────────────────────

select is(
  (select f - 'max_value' from public.collection_item_facets((select id from ids where k = 'vault')) f),
  '{"total": 4, "matching": 4, "raw": 3, "graded": 2,
    "companies": [{"slug": "bgs", "name": "Beckett Grading Services (BGS)", "count": 1},
                  {"slug": "psa", "name": "PSA (Professional Sports Authenticator)", "count": 1}],
    "genres": [{"value": "Basketball", "count": 2}, {"value": "Baseball", "count": 1}, {"value": "Football", "count": 1}],
    "listed": 1, "unlisted": 3}'::jsonb,
  'facets: what the sheet offers, counted in cards');
select is((public.collection_item_facets((select id from ids where k = 'vault')) ->> 'max_value')::int, 200000,
  'facets: the highest copy value, for the value placeholder');
select is((public.collection_item_facets((select id from ids where k = 'vault'), null, '{"grades": ["raw"], "genres": ["Basketball"]}') ->> 'matching')::int, 2,
  'facets: how many cards the filters match');
select is((public.collection_item_facets((select id from ids where k = 'vault'), 'Doncic', null) ->> 'total')::int, 1,
  'facets: counted within the search');

-- ── access ───────────────────────────────────────────────────────────────────

select pg_temp.act_as('13800000-0000-0000-0000-0000000000b1');
select is((public.collection_item_facets((select id from ids where k = 'vault')) ->> 'total')::int, 0,
  'another user sees nothing of a private Vault through the facets');

select * from finish();
rollback;
