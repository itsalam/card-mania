-- pgTAP suite for seller payout onboarding and the sale gate (20261203000000, ITS-149).
--
-- Fixtures: seller S lists L1 (qty 1) and L2 (qty 1) in a listed storefront; buyer B.

begin;
create extension if not exists pgtap with schema extensions;

select plan(16);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at)
values
  ('14900000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-pay-s@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('14900000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-pay-b@test.local', '', now(), '{}', '{}', false, false, now(), now());

insert into public.cards (id, name, set_name, genre, grades_prices)
values ('14900000-0000-0000-0000-000000000001', 'Zzyx Pay Card 1', 'S', 'Baseball', '{"ungraded": 1000}'),
       ('14900000-0000-0000-0000-000000000002', 'Zzyx Pay Card 2', 'S', 'Baseball', '{"ungraded": 1000}');

insert into public.collections (id, user_id, name, is_storefront)
values ('14900000-0000-0000-0000-0000000000d1', '14900000-0000-0000-0000-0000000000a1', 'Zzyx Pay SF', true);
insert into public.collection_items (id, collection_id, user_id, item_kind, ref_id, quantity)
values
  ('14900000-0000-0000-0000-0000000000e1', '14900000-0000-0000-0000-0000000000d1', '14900000-0000-0000-0000-0000000000a1', 'card', '14900000-0000-0000-0000-000000000001', 1),
  ('14900000-0000-0000-0000-0000000000e2', '14900000-0000-0000-0000-0000000000d1', '14900000-0000-0000-0000-0000000000a1', 'card', '14900000-0000-0000-0000-000000000002', 1);
insert into public.storefronts (id, user_id, is_listed, collection_ids)
values ('14900000-0000-0000-0000-0000000000f1', '14900000-0000-0000-0000-0000000000a1', true,
        array['14900000-0000-0000-0000-0000000000d1']::uuid[])
on conflict (user_id) do update set id = excluded.id, is_listed = excluded.is_listed, collection_ids = excluded.collection_ids;

create function pg_temp.act_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;

create function pg_temp.as_postgres() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated;

-- ── schema ───────────────────────────────────────────────────────────────────

select has_table('public', 'seller_payment_accounts', 'seller_payment_accounts exists');
select has_table('public', 'stripe_events', 'stripe_events exists');
select has_column('public', 'transactions', 'payout_status', 'transactions.payout_status exists');
select is(public.platform_flag('require_seller_payouts'), false, 'the sale gate ships off');

-- ── offers for the two listings ──────────────────────────────────────────────

select pg_temp.act_as('14900000-0000-0000-0000-0000000000b1');
insert into ids select 'o1', (public.create_offer(
  '14900000-0000-0000-0000-0000000000a1',
  '[{"collection_item_id": "14900000-0000-0000-0000-0000000000e1", "quantity": 1, "offered_price_per_unit": 1000}]',
  'offer 1'
)).id;
insert into ids select 'o2', (public.create_offer(
  '14900000-0000-0000-0000-0000000000a1',
  '[{"collection_item_id": "14900000-0000-0000-0000-0000000000e2", "quantity": 1, "offered_price_per_unit": 1000}]',
  'offer 2'
)).id;

-- ── gate off: an un-onboarded seller can still sell ──────────────────────────

select pg_temp.act_as('14900000-0000-0000-0000-0000000000a1');
select is(public.seller_payouts_ready('14900000-0000-0000-0000-0000000000a1'), false,
  'seller without an account is not ready');
select lives_ok(
  $$ select public.accept_offer((select id from ids where k = 'o1')) $$,
  'gate off: accept works without payout setup'
);
select is(
  (select payout_status from public.transactions where offer_id = (select id from ids where k = 'o1')),
  'none', 'new transactions start with payout_status none'
);

-- ── gate on: blocked until payouts are active ────────────────────────────────

select pg_temp.as_postgres();
update public.platform_flags set enabled = true where key = 'require_seller_payouts';

select pg_temp.act_as('14900000-0000-0000-0000-0000000000a1');
select throws_like(
  $$ select public.accept_offer((select id from ids where k = 'o2')) $$,
  'SELLER_PAYOUTS_REQUIRED%',
  'gate on: accept is blocked until the seller finishes payout setup'
);

select pg_temp.as_postgres();
insert into public.seller_payment_accounts (user_id, stripe_account_id, details_submitted, transfers_active, payouts_active)
values ('14900000-0000-0000-0000-0000000000a1', 'acct_zzyx_test', true, true, false);

select pg_temp.act_as('14900000-0000-0000-0000-0000000000a1');
select is(public.seller_payouts_ready('14900000-0000-0000-0000-0000000000a1'), false,
  'payouts not active yet: still not ready');
select throws_like(
  $$ select public.accept_offer((select id from ids where k = 'o2')) $$,
  'SELLER_PAYOUTS_REQUIRED%',
  'gate on: still blocked while payouts are inactive'
);

select pg_temp.as_postgres();
update public.seller_payment_accounts set payouts_active = true
 where user_id = '14900000-0000-0000-0000-0000000000a1';

select pg_temp.act_as('14900000-0000-0000-0000-0000000000a1');
select is(public.seller_payouts_ready('14900000-0000-0000-0000-0000000000a1'), true,
  'onboarded seller is ready');
select lives_ok(
  $$ select public.accept_offer((select id from ids where k = 'o2')) $$,
  'gate on: an onboarded seller can accept'
);

-- ── RLS: sellers read their own row and can't write ──────────────────────────

select is(
  (select count(*)::int from public.seller_payment_accounts),
  1, 'seller sees their own payment account'
);
select throws_ok(
  $$ update public.seller_payment_accounts set payouts_active = false $$,
  '42501', null, 'sellers cannot change their own payout status'
);

select pg_temp.act_as('14900000-0000-0000-0000-0000000000b1');
select is(
  (select count(*)::int from public.seller_payment_accounts),
  0, 'other users cannot see the seller''s payment account'
);

-- ── admin: payouts nearing the 90-day limit is admin-only ────────────────────

select throws_ok(
  $$ select * from admin.payouts_nearing_hold_limit() $$,
  '42501', null, 'non-admins cannot list held payouts'
);

select * from finish();
rollback;
