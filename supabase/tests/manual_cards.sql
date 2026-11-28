-- pgTAP: manual cards (ITS-136).
--
-- A enters a card that isn't in the catalog. B is another user. Covers creation, the owner's
-- estimate backing Total Value, who can read and find it, keeping it away from CardHedger and
-- the ticker, editing, validation, and listing it for sale.

begin;
create extension if not exists pgtap with schema extensions;

select plan(39);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at)
values
  ('13600000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-mc-a@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('13600000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-mc-b@test.local', '', now(), '{}', '{}', false, false, now(), now());

select public.ensure_default_collections_for_user(u)
  from unnest(array['13600000-0000-0000-0000-0000000000a1', '13600000-0000-0000-0000-0000000000b1']::uuid[]) as u;

create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated;
insert into ids values
  ('grade',   (select gc.id from public.grade_conditions gc join public.grading_companies co on co.id = gc.company_id
                where co.slug = 'psa' and gc.grade_value = 10 limit 1)),
  ('a_vault', (select id from public.collections where user_id = '13600000-0000-0000-0000-0000000000a1' and is_vault));

insert into public.collections (id, user_id, name, visibility)
values ('13600000-0000-0000-0000-0000000000d1', '13600000-0000-0000-0000-0000000000a1', 'Zzyx MC Public', 'public'),
       ('13600000-0000-0000-0000-0000000000d2', '13600000-0000-0000-0000-0000000000a1', 'Zzyx MC Shop', 'private');
update public.collections set is_storefront = true where id = '13600000-0000-0000-0000-0000000000d2';

insert into public.cards (id, name, set_name, genre) values ('13600000-0000-0000-0000-00000000000c', 'Zzyx MC Catalog', 'S', 'Baseball');
-- A catalog card that looks like the manual card A enters, for the ops "catalog matches".
insert into public.cards (id, name, set_name, genre) values ('13600000-0000-0000-0000-0000000000cc', 'Zzyxqa Morant Silver Prizm', 'Prizm', 'Basketball');
-- C runs ops; E is an editor (no ops access).
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at)
values
  ('13600000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-mc-ops@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('13600000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-mc-ed@test.local', '', now(), '{}', '{}', false, false, now(), now());
insert into admin.members (user_id, role) values
  ('13600000-0000-0000-0000-0000000000c1', 'ops'),
  ('13600000-0000-0000-0000-0000000000e1', 'editor');

create function pg_temp.act_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;

-- ── create ───────────────────────────────────────────────────────────────────

select pg_temp.act_as('13600000-0000-0000-0000-0000000000a1');
insert into ids
select 'card', card_id from public.create_manual_card(
  (select id from ids where k = 'a_vault'), '  Zzyxqa Morant Silver  ', 'basketball', 2019, 'Zzyxqa Prizm',
  ' Ja Morant ', '#249', 'Silver', (select id from ids where k = 'grade'), 2, 15000);

reset role;
select is((select is_manual || '/' || created_by || '/' || name || '/' || genre || '/' || year || '/' || player || '/' || card_number || '/' || parallel
             from public.cards where id = (select id from ids where k = 'card')),
  'true/13600000-0000-0000-0000-0000000000a1/Zzyxqa Morant Silver/Basketball/2019/Ja Morant/#249/Silver',
  'create: a manual card with its details, trimmed, and the canonical category');
select is((select grades_prices from public.cards where id = (select id from ids where k = 'card')),
  '{"psa10": 15000}'::jsonb, 'create: the estimate is stored for the grade held');
select is((select latest_price from public.cards where id = (select id from ids where k = 'card')),
  15000::numeric, 'create: ... and is its headline price');
select is((select quantity || '/' || grading_company || '/' || (grade_condition_id = (select id from ids where k = 'grade'))
             from public.collection_items where ref_id = (select id from ids where k = 'card')),
  '2/psa/true', 'create: 2 copies at PSA 10 in the Vault');
select is((select total_cents from public.collection_totals where collection_id = (select id from ids where k = 'a_vault')),
  30000, 'the estimate backs Total Value (2 x $150)');

-- ── who can read and find it ─────────────────────────────────────────────────

select pg_temp.act_as('13600000-0000-0000-0000-0000000000a1');
select is((select count(*) from public.cards where id = (select id from ids where k = 'card')), 1::bigint,
  'the creator can read it');
select ok(exists (select 1 from public.search_cards_blended('Zzyxqa', 20, null, null, null, null, null) where id = (select id from ids where k = 'card')),
  'the creator finds it in search');

select pg_temp.act_as('13600000-0000-0000-0000-0000000000b1');
select is((select count(*) from public.cards where id = (select id from ids where k = 'card')), 0::bigint,
  'another user can''t read it while it''s only in a private collection');
select ok(not exists (select 1 from public.search_cards_blended('Zzyxqa', 20, null, null, null, null, null) where id = (select id from ids where k = 'card')),
  'another user doesn''t find it in search');
select ok(not exists (select 1 from public.list_card_sets('Basketball') where set_name = 'Zzyxqa Prizm'),
  'its set doesn''t show up in another user''s set list');
select is((select count(*) from public.cards where id = '13600000-0000-0000-0000-00000000000c'), 1::bigint,
  'catalog cards stay readable to everyone');

-- ── kept away from CardHedger and the ticker ─────────────────────────────────

reset role;
update public.cards set enriched_at = null where id = (select id from ids where k = 'card');
select ok(not exists (select 1 from public.claim_cards_for_backfill_enrichment(100000) where id = (select id from ids where k = 'card')),
  'never claimed for enrichment');
select ok(not exists (select 1 from public.claim_cards_for_price_refresh(100000, 600, 0, 0) where id = (select id from ids where k = 'card')),
  'never claimed for a price refresh');
select ok((select enrichment_locked_at is null and price_refresh_locked_at is null from public.cards where id = (select id from ids where k = 'card')),
  '... and never locked by either job');

select pg_temp.act_as('13600000-0000-0000-0000-0000000000a1');
select ok(not exists (select 1 from public.get_ticker_items(50, 7) where ref_id = (select id from ids where k = 'card')),
  'the ticker leaves out an estimate');

select pg_temp.act_as('13600000-0000-0000-0000-0000000000b1');
select lives_ok($$ select public.ensure_card_stub((select id from ids where k = 'card'), 'Hijacked', 'X', 'Other',
                    '{"psa10": 1}'::jsonb, 1, null, null, null) $$, 'ensure_card_stub on a manual card...');
reset role;
select is((select name || '/' || (grades_prices ->> 'psa10') from public.cards where id = (select id from ids where k = 'card')),
  'Zzyxqa Morant Silver/15000', '... changes nothing');

-- ── editing ──────────────────────────────────────────────────────────────────

select pg_temp.act_as('13600000-0000-0000-0000-0000000000b1');
select throws_ok(
  $$ select public.update_manual_card((select id from ids where k = 'card'), 'X', 'Other', null, '', null, null, null, null, 100) $$,
  '42501', null, 'another user can''t edit it');

select pg_temp.act_as('13600000-0000-0000-0000-0000000000a1');
select is((select (grades_prices ->> 'psa10') || '/' || parallel
             from public.update_manual_card((select id from ids where k = 'card'), 'Zzyxqa Morant Silver', 'Basketball', 2019,
                                            'Zzyxqa Prizm', 'Ja Morant', '#249', 'Silver Prizm', (select id from ids where k = 'grade'), 20000)),
  '20000/Silver Prizm', 'the creator edits details and the estimate');
reset role;
select is((select total_cents from public.collection_totals where collection_id = (select id from ids where k = 'a_vault')),
  40000, 'Total Value follows the new estimate');

select pg_temp.act_as('13600000-0000-0000-0000-0000000000a1');
select is((select grades_prices from public.update_manual_card((select id from ids where k = 'card'), 'Zzyxqa Morant Silver', 'Basketball', 2019,
                                            'Zzyxqa Prizm', 'Ja Morant', '#249', 'Silver Prizm', (select id from ids where k = 'grade'), null)),
  '{}'::jsonb, 'clearing the estimate leaves no price');
reset role;
select is((select latest_price from public.cards where id = (select id from ids where k = 'card')),
  null, '... and no headline price');
reset role;
select is((select total_cents from public.collection_totals where collection_id = (select id from ids where k = 'a_vault')),
  0, '... so it counts as $0 (ITS-133)');

-- ── validation ───────────────────────────────────────────────────────────────

select pg_temp.act_as('13600000-0000-0000-0000-0000000000a1');
select throws_ok($$ select * from public.create_manual_card((select id from ids where k = 'a_vault'), '  ', 'Baseball', null, null, null, null, null, null, 1, null) $$,
  '22023', 'Give the card a title', 'a title is required');
select throws_ok($$ select * from public.create_manual_card((select id from ids where k = 'a_vault'), 'X', 'Cooking', null, null, null, null, null, null, 1, null) $$,
  '22023', 'Pick a category', 'the category must be one of the app''s');
select throws_ok($$ select * from public.create_manual_card((select id from ids where k = 'a_vault'), 'X', 'Baseball', 1700, null, null, null, null, null, 1, null) $$,
  '22023', null, 'the year is checked');
select throws_ok($$ select * from public.create_manual_card((select id from ids where k = 'a_vault'), 'X', 'Baseball', null, null, null, null, null, null, 0, null) $$,
  '22023', null, 'at least one copy');
select throws_ok($$ select * from public.create_manual_card('13600000-0000-0000-0000-0000000000d2', 'X', 'Baseball', null, null, null, null, null, null, 1, null) $$,
  '22023', null, 'not straight into a storefront (List for Sale sets the asking price)');
select pg_temp.act_as('13600000-0000-0000-0000-0000000000b1');
select throws_ok($$ select * from public.create_manual_card((select id from ids where k = 'a_vault'), 'X', 'Baseball', null, null, null, null, null, null, 1, null) $$,
  'P0002', null, 'not into someone else''s collection');

-- ── shown to others where the owner shows it ─────────────────────────────────

select pg_temp.act_as('13600000-0000-0000-0000-0000000000a1');
insert into ids
select 'pub_card', card_id from public.create_manual_card('13600000-0000-0000-0000-0000000000d1', 'Zzyxqa Public Card', 'Other',
  null, null, null, null, null, null, 1, null);
select pg_temp.act_as('13600000-0000-0000-0000-0000000000b1');
select is((select count(*) from public.cards where id = (select id from ids where k = 'pub_card')), 1::bigint,
  'another user can read a manual card in a public collection');

select pg_temp.act_as('13600000-0000-0000-0000-0000000000a1');
select lives_ok($$ select public.list_for_sale((select id from public.collection_items where ref_id = (select id from ids where k = 'card')), 1, 25000) $$,
  'a manual card can be listed for sale');
select pg_temp.act_as('13600000-0000-0000-0000-0000000000b1');
select is((select count(*) from public.cards where id = (select id from ids where k = 'card')), 1::bigint,
  'once listed, other users can read it');

-- ── ops metrics ──────────────────────────────────────────────────────────────

reset role;
create temp table expected as
  select (select count(*) from public.cards where is_manual)::int as cards,
         (select count(distinct ci.ref_id) from public.collection_items ci
            join public.collections col on col.id = ci.collection_id and col.is_storefront
            join public.cards c on c.id = ci.ref_id and c.is_manual
           where ci.quantity > 0)::int as listed;
grant select on expected to authenticated;

select pg_temp.act_as('13600000-0000-0000-0000-0000000000e1');
select throws_ok($$ select admin.manual_cards_overview() $$, '42501', null, 'ops metrics: an editor is denied');
select pg_temp.act_as('13600000-0000-0000-0000-0000000000b1');
select throws_ok($$ select admin.manual_cards_overview() $$, '42501', null, 'ops metrics: a non-member is denied');

select pg_temp.act_as('13600000-0000-0000-0000-0000000000c1');
select is((admin.manual_cards_overview(30) -> 'totals' ->> 'cards')::int, (select cards from expected),
  'ops metrics: counts every manual card');
select is((admin.manual_cards_overview(30) ->> 'listed_cards')::int, (select listed from expected),
  'ops metrics: counts manual cards listed for sale');
select ok(exists (select 1 from jsonb_array_elements(admin.manual_cards_overview(30) -> 'top_sets') e
                   where e ->> 'set_name' = 'Zzyxqa Prizm' and (e ->> 'cards')::int = 1),
  'ops metrics: sets entered by hand are listed');
select ok(exists (select 1 from jsonb_array_elements(admin.manual_cards_overview(30) -> 'catalog_matches') e
                   where e ->> 'manual_card_id' = (select id::text from ids where k = 'card')
                     and e ->> 'catalog_card_id' = '13600000-0000-0000-0000-0000000000cc'),
  'ops metrics: a manual card that looks like a catalog card is flagged');
select is(jsonb_array_length(admin.manual_cards_overview(7) -> 'daily'), 7,
  'ops metrics: one row per day in the window');

select * from finish();
rollback;
