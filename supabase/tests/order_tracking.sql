-- pgTAP: carrier + tracking on ship, the delivered step and the auto-confirm deadline (ITS-227).
--
-- Seller S lists three cards in a listed storefront. Buyer B buys each in its own offer:
--   o1: shipped with tracking → seller marks delivered → buyer confirms
--   o2: shipped untracked → seller can't mark delivered, buyer can → buyer disputes
--   o3: shipped with only p_offer_id (the current app's call) → buyer confirms from shipped

begin;
create extension if not exists pgtap with schema extensions;

select plan(32);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at)
values
  ('22700000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-trk-s@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('22700000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-trk-b@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('22700000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-trk-x@test.local', '', now(), '{}', '{}', false, false, now(), now());

select public.ensure_default_collections_for_user(u)
  from unnest(array['22700000-0000-0000-0000-0000000000a1', '22700000-0000-0000-0000-0000000000b1', '22700000-0000-0000-0000-0000000000c1']::uuid[]) as u;

insert into public.cards (id, name, set_name, genre, grades_prices)
values ('22700000-0000-0000-0000-000000000001', 'Zzyx TRK Card 1', 'S', 'Baseball', '{"ungraded": 1000}'),
       ('22700000-0000-0000-0000-000000000002', 'Zzyx TRK Card 2', 'S', 'Baseball', '{"ungraded": 1000}'),
       ('22700000-0000-0000-0000-000000000003', 'Zzyx TRK Card 3', 'S', 'Baseball', '{"ungraded": 1000}');

insert into public.collections (id, user_id, name, is_storefront)
values ('22700000-0000-0000-0000-0000000000d1', '22700000-0000-0000-0000-0000000000a1', 'Zzyx TRK SF', true);
insert into public.storefronts (id, user_id, is_listed, collection_ids)
values ('22700000-0000-0000-0000-0000000000f1', '22700000-0000-0000-0000-0000000000a1', true,
        array['22700000-0000-0000-0000-0000000000d1']::uuid[])
on conflict (user_id) do update set id = excluded.id, is_listed = excluded.is_listed, collection_ids = excluded.collection_ids;
insert into public.collection_items (id, collection_id, user_id, item_kind, ref_id, quantity)
select ('22700000-0000-0000-0000-0000000000e' || n)::uuid, '22700000-0000-0000-0000-0000000000d1',
       '22700000-0000-0000-0000-0000000000a1', 'card', ('22700000-0000-0000-0000-00000000000' || n)::uuid, 1
  from generate_series(1, 3) n;

create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated;

create function pg_temp.act_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;

create function pg_temp.tx(p_key text) returns public.transactions language sql as $$
  select t.* from public.transactions t where t.offer_id = (select id from ids where k = p_key)
$$;

-- Three accepted offers.
select pg_temp.act_as('22700000-0000-0000-0000-0000000000b1');
insert into ids select 'o' || n, (public.create_offer('22700000-0000-0000-0000-0000000000a1',
  jsonb_build_array(jsonb_build_object('collection_item_id', '22700000-0000-0000-0000-0000000000e' || n,
                                       'quantity', 1, 'offered_price_per_unit', 10)))).id
  from generate_series(1, 3) n;
select pg_temp.act_as('22700000-0000-0000-0000-0000000000a1');
select public.accept_offer(id) from ids where k like 'o%';

-- ── settings ─────────────────────────────────────────────────────────────────

reset role;
select is(public.platform_setting_int('resolution_window_days', 0), 3, 'resolution window placeholder is 3 days');
select is(public.platform_setting_int('delivery_allowance_days', 0), 14, 'delivery allowance is 14 days');

-- ── shipping ─────────────────────────────────────────────────────────────────

select pg_temp.act_as('22700000-0000-0000-0000-0000000000b1');
select throws_ok(
  $$ select public.mark_transaction_shipped((select id from ids where k = 'o1'), 'canada_post', '1234567890123456') $$,
  '42501', 'Only the seller can ship this transaction', 'buyer can''t ship');

select pg_temp.act_as('22700000-0000-0000-0000-0000000000a1');
select throws_ok(
  $$ select public.mark_transaction_shipped((select id from ids where k = 'o1'), 'pigeon', '1234567890') $$,
  '22023', 'Unknown carrier pigeon', 'unknown carrier is refused');
select throws_ok(
  $$ select public.mark_transaction_shipped((select id from ids where k = 'o1'), null, '1234567890') $$,
  '22023', 'Choose a carrier for the tracking number', 'tracking without a carrier is refused');
select throws_ok(
  $$ select public.mark_transaction_shipped((select id from ids where k = 'o1'), 'ups', '12#4') $$,
  '22023', 'That tracking number doesn''t look right', 'malformed tracking number is refused');
select is((pg_temp.tx('o1')).status, 'pending', 'refused ships leave the order pending');

select lives_ok(
  $$ select public.mark_transaction_shipped((select id from ids where k = 'o1'), 'Canada_Post', '1234 5678-9012 3456') $$,
  'seller ships with carrier and tracking');
select is((pg_temp.tx('o1')).status, 'shipped', 'o1 is shipped');
select is((pg_temp.tx('o1')).carrier, 'canada_post', 'carrier is normalised');
select is((pg_temp.tx('o1')).tracking_number, '1234567890123456', 'tracking number drops spaces and dashes');
select is((pg_temp.tx('o1')).tracking_url,
  'https://www.canadapost-postescanada.ca/track-reperage/en#/search?searchFor=1234567890123456', 'tracking URL is built');
select ok((pg_temp.tx('o1')).shipped_at is not null, 'shipped_at is set');
select is((pg_temp.tx('o1')).auto_confirm_at, (pg_temp.tx('o1')).shipped_at + interval '17 days',
  'auto-confirm on ship = shipped_at + allowance + window');

select throws_ok(
  $$ select public.mark_transaction_shipped((select id from ids where k = 'o1'), 'ups', '1Z999AA10123456784') $$,
  '22023', 'Cannot ship a transaction that is shipped', 'can''t ship twice');

select lives_ok($$ select public.mark_transaction_shipped((select id from ids where k = 'o2'), 'other', null) $$,
  'seller ships untracked');
select is((pg_temp.tx('o2')).tracking_url, null, 'untracked order has no tracking URL');

select lives_ok($$ select public.mark_transaction_shipped((select id from ids where k = 'o3')) $$,
  'the one-argument call still works');
select is((pg_temp.tx('o3')).carrier, null, 'one-argument ship has no carrier');

-- ── delivered ────────────────────────────────────────────────────────────────

select pg_temp.act_as('22700000-0000-0000-0000-0000000000c1');
select throws_ok($$ select public.mark_transaction_delivered((select id from ids where k = 'o1')) $$,
  'P0002', 'Transaction not found', 'a stranger can''t mark delivered');

select pg_temp.act_as('22700000-0000-0000-0000-0000000000a1');
select throws_ok($$ select public.mark_transaction_delivered((select id from ids where k = 'o2')) $$,
  '42501', 'Add tracking to mark this order delivered, or wait for the buyer to confirm',
  'seller can''t mark an untracked order delivered');
select lives_ok($$ select public.mark_transaction_delivered((select id from ids where k = 'o1')) $$,
  'seller marks a tracked order delivered');
select is((pg_temp.tx('o1')).status, 'delivered', 'o1 is delivered');
select is((pg_temp.tx('o1')).auto_confirm_at, (pg_temp.tx('o1')).delivered_at + interval '3 days',
  'auto-confirm on deliver = delivered_at + window');
select throws_ok($$ select public.mark_transaction_delivered((select id from ids where k = 'o1')) $$,
  '22023', 'Cannot mark delivered a transaction that is delivered', 'can''t deliver twice');

select pg_temp.act_as('22700000-0000-0000-0000-0000000000b1');
select lives_ok($$ select public.mark_transaction_delivered((select id from ids where k = 'o2')) $$,
  'buyer marks an untracked order delivered');

-- ── confirm / dispute ────────────────────────────────────────────────────────

select lives_ok($$ select public.confirm_transaction_receipt((select id from ids where k = 'o1')) $$,
  'buyer confirms a delivered order');
select is((pg_temp.tx('o1')).status || '/' || ((pg_temp.tx('o1')).completed_at is not null) || '/' || coalesce((pg_temp.tx('o1')).auto_confirm_at::text, 'null'),
  'completed/true/null', 'confirm sets completed_at and clears the deadline');
select isnt((pg_temp.tx('o1')).transferred_at, null, 'confirming still moves the card to the buyer');

select lives_ok($$ select public.dispute_transaction((select id from ids where k = 'o2')) $$,
  'buyer disputes a delivered order');
select is((pg_temp.tx('o2')).status || '/' || coalesce((pg_temp.tx('o2')).auto_confirm_at::text, 'null'),
  'disputed/null', 'a disputed order has no auto-confirm deadline');

select lives_ok($$ select public.confirm_transaction_receipt((select id from ids where k = 'o3')) $$,
  'buyer can still confirm straight from shipped');

select * from finish();
rollback;
