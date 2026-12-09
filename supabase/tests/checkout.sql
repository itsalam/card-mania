-- pgTAP: Buy Now orders, waiting for payment, expiry and the paid hook (ITS-148).
--
-- Seller S (payouts ready) lists a card at C$45 (4500 cents), 3 copies. Buyer B buys.
-- Seller U has no payouts set up. Offers' total_amount holds cents.

begin;
create extension if not exists pgtap with schema extensions;

select plan(34);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at)
values
  ('14800000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-co-s@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('14800000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-co-u@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('14800000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-co-b@test.local', '', now(), '{}', '{}', false, false, now(), now());

select public.ensure_default_collections_for_user(u)
  from unnest(array['14800000-0000-0000-0000-0000000000a1', '14800000-0000-0000-0000-0000000000a2',
                    '14800000-0000-0000-0000-0000000000b1']::uuid[]) as u;

insert into public.seller_payment_accounts (user_id, stripe_account_id, details_submitted, transfers_active, payouts_active)
values ('14800000-0000-0000-0000-0000000000a1', 'acct_zzyx_co', true, true, true);

insert into public.cards (id, name, set_name, genre, grades_prices)
values ('14800000-0000-0000-0000-000000000001', 'Zzyx CO Card', 'S', 'Baseball', '{"ungraded": 1000}');

-- Storefronts: S and U each list one storefront collection.
insert into public.collections (id, user_id, name, is_storefront) values
  ('14800000-0000-0000-0000-0000000000d1', '14800000-0000-0000-0000-0000000000a1', 'Zzyx CO SF', true),
  ('14800000-0000-0000-0000-0000000000d2', '14800000-0000-0000-0000-0000000000a2', 'Zzyx CO SF U', true);
insert into public.storefronts (id, user_id, is_listed, collection_ids) values
  ('14800000-0000-0000-0000-0000000000f1', '14800000-0000-0000-0000-0000000000a1', true, array['14800000-0000-0000-0000-0000000000d1']::uuid[]),
  ('14800000-0000-0000-0000-0000000000f2', '14800000-0000-0000-0000-0000000000a2', true, array['14800000-0000-0000-0000-0000000000d2']::uuid[])
on conflict (user_id) do update set id = excluded.id, is_listed = excluded.is_listed, collection_ids = excluded.collection_ids;

insert into public.collection_items (id, collection_id, user_id, item_kind, ref_id, quantity, asking_price_cents) values
  ('14800000-0000-0000-0000-0000000000e1', '14800000-0000-0000-0000-0000000000d1', '14800000-0000-0000-0000-0000000000a1', 'card', '14800000-0000-0000-0000-000000000001', 3, 4500),
  ('14800000-0000-0000-0000-0000000000e2', '14800000-0000-0000-0000-0000000000d1', '14800000-0000-0000-0000-0000000000a1', 'card', '14800000-0000-0000-0000-000000000001', 1, null),
  ('14800000-0000-0000-0000-0000000000e3', '14800000-0000-0000-0000-0000000000d2', '14800000-0000-0000-0000-0000000000a2', 'card', '14800000-0000-0000-0000-000000000001', 1, 2000);

create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated, service_role;

create function pg_temp.act_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;
create function pg_temp.reset_role() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create function pg_temp.held() returns integer language sql as $$
  select held_quantity from public.collection_items where id = '14800000-0000-0000-0000-0000000000e1'
$$;

-- ── CAD ───────────────────────────────────────────────────────────────────────────────────
select is((select asking_currency from public.collection_items where id = '14800000-0000-0000-0000-0000000000e1'),
          'CAD', 'listings are CAD');

-- ── Buy Now ───────────────────────────────────────────────────────────────────────────────
select pg_temp.act_as('14800000-0000-0000-0000-0000000000b1');
insert into ids select 'tx1', t.id from public.buy_now('14800000-0000-0000-0000-0000000000e1', 1, '{"title":"Zzyx CO Card"}') t;
select pg_temp.reset_role();
insert into ids select 'o1', offer_id from public.transactions where id = (select id from ids where k = 'tx1');

select results_eq(
  $$ select t.payment_status, t.status, o.status, o.kind, o.total_amount
       from public.transactions t join public.offers o on o.id = t.offer_id
      where t.id = (select id from ids where k = 'tx1') $$,
  $$ values ('awaiting_payment'::text, 'pending'::text, 'accepted'::text, 'buy_now'::text, 4500.00::numeric) $$,
  'buy now: accepted buy_now offer at the asking price, order awaiting payment'
);
select ok(
  (select payment_due_at between now() + interval '29 minutes' and now() + interval '31 minutes'
     from public.transactions where id = (select id from ids where k = 'tx1')),
  'buy now: 30 minutes to pay'
);
select is(pg_temp.held(), 1, 'buy now: one copy held');
select is((select card_snapshot ->> 'listing_price' from public.offer_items where offer_id = (select id from ids where k = 'o1')),
          '4500', 'buy now: snapshot records the asking price');
select is((select count(*)::integer from public.notifications
            where user_id = '14800000-0000-0000-0000-0000000000a1' and type = 'offer_received'),
          0, 'buy now: the seller isn''t told about an unpaid order');

select pg_temp.act_as('14800000-0000-0000-0000-0000000000a1');
select throws_ok($$ select public.buy_now('14800000-0000-0000-0000-0000000000e1') $$,
                 '22023', 'You cannot buy your own listing', 'buy now: not your own listing');
select pg_temp.act_as('14800000-0000-0000-0000-0000000000b1');
select throws_ok($$ select public.buy_now('14800000-0000-0000-0000-0000000000e2') $$,
                 '22023', null, 'buy now: needs an asking price');
select throws_ok($$ select public.buy_now('14800000-0000-0000-0000-0000000000e1', 3) $$,
                 '22023', 'Only 2 of this card are available', 'buy now: held copies aren''t available');
select throws_ok($$ select public.buy_now('14800000-0000-0000-0000-0000000000e3') $$,
                 '22023', 'SELLER_PAYOUTS_REQUIRED: the seller needs to finish payout setup before this sale can go ahead',
                 'buy now: seller must have payouts set up');
select pg_temp.reset_role();
select throws_ok($$ set local role anon; select public.buy_now('14800000-0000-0000-0000-0000000000e1') $$,
                 '42501', null, 'buy now: not for anonymous callers');
reset role;

-- ── Unpaid orders can't move ──────────────────────────────────────────────────────────────
select pg_temp.act_as('14800000-0000-0000-0000-0000000000a1');
select throws_ok($$ select public.mark_transaction_shipped((select id from ids where k = 'o1')) $$,
                 '22023', 'ORDER_UNPAID: this order hasn''t been paid yet', 'unpaid: seller can''t ship');
select pg_temp.act_as('14800000-0000-0000-0000-0000000000b1');
select throws_ok($$ select public.dispute_transaction((select id from ids where k = 'o1')) $$,
                 '22023', 'ORDER_UNPAID: this order hasn''t been paid yet', 'unpaid: buyer can''t dispute');
select throws_ok(
  $$ update public.transactions set payment_status = 'paid' where id = (select id from ids where k = 'tx1') $$,
  '42501', null, 'unpaid: buyer can''t mark it paid');
select pg_temp.reset_role();

-- ── Paid ──────────────────────────────────────────────────────────────────────────────────
select is((public._price_transaction((select id from ids where k = 'tx1'), 0, 585) ->> 'buyer_total_cents')::integer,
          5085, 'priced: C$45 + C$5.85 tax');
select is(public._mark_transaction_paid('pi_zzyx_1', (select id from ids where k = 'tx1'), 5000, 150),
          'amount_mismatch', 'paid: wrong amount is reported, not applied');
select is(public._mark_transaction_paid('pi_zzyx_1', (select id from ids where k = 'tx1'), 5085, 177),
          'paid', 'paid: right amount marks it paid');
select results_eq(
  $$ select payment_status, payout_status, stripe_payment_intent_id, stripe_fee_cents, payment_due_at is null
       from public.transactions where id = (select id from ids where k = 'tx1') $$,
  $$ values ('paid'::text, 'held'::text, 'pi_zzyx_1'::text, 177, true) $$,
  'paid: funds held for the seller, Stripe fee recorded'
);
select is((select count(*)::integer from public.notifications
            where user_id = '14800000-0000-0000-0000-0000000000a1' and type = 'transaction_paid'),
          1, 'paid: the seller is told to ship');
select is(public._mark_transaction_paid('pi_zzyx_1', (select id from ids where k = 'tx1'), 5085, 177),
          'already_paid', 'paid: a repeat webhook is a no-op');

select pg_temp.act_as('14800000-0000-0000-0000-0000000000a1');
select lives_ok($$ select public.mark_transaction_shipped((select id from ids where k = 'o1')) $$,
                'paid: seller can ship');
select pg_temp.reset_role();

-- ── Buyer cancels before paying ───────────────────────────────────────────────────────────
select pg_temp.act_as('14800000-0000-0000-0000-0000000000b1');
insert into ids select 'tx2', t.id from public.buy_now('14800000-0000-0000-0000-0000000000e1') t;
select pg_temp.reset_role();
insert into ids select 'o2', offer_id from public.transactions where id = (select id from ids where k = 'tx2');
select is(pg_temp.held(), 2, 'second buy now: two copies held');

select pg_temp.act_as('14800000-0000-0000-0000-0000000000a1');
select throws_ok($$ select public.cancel_unpaid_transaction((select id from ids where k = 'o2')) $$,
                 'P0002', null, 'cancel: only the buyer');
select pg_temp.act_as('14800000-0000-0000-0000-0000000000b1');
select lives_ok($$ select public.cancel_unpaid_transaction((select id from ids where k = 'o2')) $$, 'cancel: buyer cancels');
select throws_ok($$ select public.cancel_unpaid_transaction((select id from ids where k = 'o1')) $$,
                 '22023', null, 'cancel: not a paid order');
select pg_temp.reset_role();
select results_eq(
  $$ select t.payment_status, t.status, o.status from public.transactions t join public.offers o on o.id = t.offer_id
      where t.id = (select id from ids where k = 'tx2') $$,
  $$ values ('expired'::text, 'canceled'::text, 'cancelled'::text) $$,
  'cancel: order canceled, offer cancelled'
);
select is(pg_temp.held(), 1, 'cancel: hold released');

-- ── Expiry ────────────────────────────────────────────────────────────────────────────────
select pg_temp.act_as('14800000-0000-0000-0000-0000000000b1');
insert into ids select 'tx3', t.id from public.buy_now('14800000-0000-0000-0000-0000000000e1') t;
select pg_temp.reset_role();
update public.transactions set payment_due_at = now() - interval '1 minute' where id = (select id from ids where k = 'tx3');
select is(public.expire_unpaid_transactions(), 1, 'expiry: one unpaid order past due');
select results_eq(
  $$ select t.payment_status, t.status, o.status from public.transactions t join public.offers o on o.id = t.offer_id
      where t.id = (select id from ids where k = 'tx3') $$,
  $$ values ('expired'::text, 'canceled'::text, 'expired'::text) $$,
  'expiry: order canceled, offer expired'
);
select is(pg_temp.held(), 1, 'expiry: hold released');
select is((select count(*)::integer from public.notifications
            where user_id = '14800000-0000-0000-0000-0000000000a1' and type in ('offer_expired', 'offer_cancelled')),
          0, 'expiry: the seller isn''t told about Buy Now orders that never paid');
select is(public._mark_transaction_paid('pi_zzyx_3', (select id from ids where k = 'tx3'), 4500, 100),
          'expired', 'expiry: a late payment is reported for refund');

-- ── Accepted offers wait for payment when require_payment is on ───────────────────────────
update public.platform_flags set enabled = true where key = 'require_payment';
select pg_temp.act_as('14800000-0000-0000-0000-0000000000b1');
insert into ids select 'o4', o.id from public.create_offer(
  '14800000-0000-0000-0000-0000000000a1',
  '[{"collection_item_id":"14800000-0000-0000-0000-0000000000e1","quantity":1,"offered_price_per_unit":4000}]'
) o;
select pg_temp.act_as('14800000-0000-0000-0000-0000000000a1');
select public.accept_offer((select id from ids where k = 'o4'));
select pg_temp.reset_role();
select ok(
  (select payment_status = 'awaiting_payment'
          and payment_due_at between now() + interval '47 hours' and now() + interval '49 hours'
     from public.transactions where offer_id = (select id from ids where k = 'o4')),
  'require_payment: accepted offer waits 48 hours for payment'
);
update public.platform_flags set enabled = false where key = 'require_payment';

-- With the flag off (today), offers work as before.
select pg_temp.act_as('14800000-0000-0000-0000-0000000000b1');
insert into ids select 'o5', o.id from public.create_offer(
  '14800000-0000-0000-0000-0000000000a1',
  '[{"collection_item_id":"14800000-0000-0000-0000-0000000000e1","quantity":1,"offered_price_per_unit":4000}]'
) o;
select pg_temp.act_as('14800000-0000-0000-0000-0000000000a1');
select public.accept_offer((select id from ids where k = 'o5'));
select lives_ok($$ select public.mark_transaction_shipped((select id from ids where k = 'o5')) $$,
                'flag off: accepted offers ship without payment, as before');
select pg_temp.reset_role();

select * from finish();
rollback;
