-- pgTAP: platform fee quote, per-order fee ledger and the pricing admin RPCs (ITS-150).
--
-- Reference numbers are the $100 row of the cost table in docs/payments/provider-decision.md:
-- card processing $3.20, payout $0.50, platform fee $1.50, net to platform −$2.20 when the
-- platform absorbs Stripe's costs.

begin;
create extension if not exists pgtap with schema extensions;

select plan(33);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at)
values
  ('15000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-fee-s@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('15000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-fee-b@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('15000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-fee-owner@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('15000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-fee-ops@test.local', '', now(), '{}', '{}', false, false, now(), now());

insert into admin.members (user_id, role) values
  ('15000000-0000-0000-0000-0000000000c1', 'owner'),
  ('15000000-0000-0000-0000-0000000000c2', 'ops');

-- Two $100 orders (offers.total_amount holds cents). o1 gets priced; o2 is priced and then paid.
insert into public.offers (id, buyer_id, seller_id, status, total_amount) values
  ('15000000-0000-0000-0000-0000000000e1', '15000000-0000-0000-0000-0000000000b1', '15000000-0000-0000-0000-0000000000a1', 'accepted', 10000.00),
  ('15000000-0000-0000-0000-0000000000e2', '15000000-0000-0000-0000-0000000000b1', '15000000-0000-0000-0000-0000000000a1', 'accepted', 10000.00);
insert into public.transactions (id, offer_id) values
  ('15000000-0000-0000-0000-0000000000f1', '15000000-0000-0000-0000-0000000000e1'),
  ('15000000-0000-0000-0000-0000000000f2', '15000000-0000-0000-0000-0000000000e2');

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
create function pg_temp.q(p_item integer, p_ship integer default 0, p_tax integer default 0, p_key text default null)
returns integer language sql as $$
  select (public.quote_order_pricing(p_item, p_ship, p_tax) ->> p_key)::integer
$$;
create function pg_temp.set(p_key text, p_value jsonb) returns void language sql as $$
  update public.platform_settings set value = p_value where key = p_key
$$;

-- ── Defaults: seller pays 1.5%, platform absorbs Stripe ───────────────────────────────────
-- The cost table predates Stripe Tax, so compare without it first; it's checked further down.
select pg_temp.set('collect_tax', 'false');
select is(pg_temp.q(10000, 0, 0, 'buyer_total_cents'), 10000, 'default: buyer pays the item price');
select is(pg_temp.q(10000, 0, 0, 'seller_amount_cents'), 9850, 'default: seller gets the price minus 1.5%');
select is(pg_temp.q(10000, 0, 0, 'processing_fee_estimate_cents'), 320, 'default: card processing 2.9% + 30¢');
select is(pg_temp.q(10000, 0, 0, 'payout_fee_estimate_cents'), 50, 'default: payout 0.25% + 25¢');
select is(pg_temp.q(10000, 0, 0, 'platform_net_estimate_cents'), -220, 'default: platform nets −$2.20, as in the cost table');

-- ── Buyer covers processing ───────────────────────────────────────────────────────────────
select pg_temp.set('processing_fee_payer', '"buyer"');
select is(pg_temp.q(10000, 0, 0, 'buyer_total_cents'), 10382, 'buyer pays processing: charge grossed up');
select is(pg_temp.q(10000, 0, 0, 'buyer_service_fee_cents'), 382, 'buyer pays processing: service fee is the gross-up');
select is(pg_temp.q(10000, 0, 0, 'seller_amount_cents'), 9850, 'buyer pays processing: seller still gets price minus 1.5%');
select ok(pg_temp.q(10000, 0, 0, 'platform_net_estimate_cents') between 150 and 152,
          'buyer pays processing: platform keeps about the platform fee');

-- ── Seller covers processing ──────────────────────────────────────────────────────────────
select pg_temp.set('processing_fee_payer', '"seller"');
select is(pg_temp.q(10000, 0, 0, 'buyer_total_cents'), 10000, 'seller pays processing: buyer pays the item price');
select is(pg_temp.q(10000, 0, 0, 'seller_amount_cents'), 9481, 'seller pays processing: payout minus 1.5%, processing and payout fee');
select is(pg_temp.q(10000, 0, 0, 'platform_net_estimate_cents'), 150, 'seller pays processing: platform keeps exactly the platform fee');

-- ── Platform fee paid by the buyer, and the fee base ──────────────────────────────────────
select pg_temp.set('processing_fee_payer', '"platform"');
select pg_temp.set('platform_fee_payer', '"buyer"');
select is(pg_temp.q(10000, 0, 0, 'buyer_total_cents'), 10150, 'buyer pays the platform fee: added to the total');
select is(pg_temp.q(10000, 0, 0, 'seller_amount_cents'), 10000, 'buyer pays the platform fee: seller gets the full price');
select pg_temp.set('platform_fee_payer', '"seller"');

select pg_temp.set('platform_fee_base', '"item_shipping"');
select is(pg_temp.q(10000, 500, 0, 'platform_fee_cents'), 158, 'base item_shipping: 1.5% of $105, rounded');
select pg_temp.set('platform_fee_base', '"item"');
select is(pg_temp.q(10000, 500, 0, 'platform_fee_cents'), 150, 'base item: shipping not included');

-- ── Tax stays with the platform ───────────────────────────────────────────────────────────
select is(pg_temp.q(10000, 0, 1300, 'seller_amount_cents'), 9850, 'tax: not paid to the seller');
select is(pg_temp.q(10000, 0, 1300, 'application_fee_cents'), 1450, 'tax: kept with the platform fee as the application fee');

-- ── Input checks and access ───────────────────────────────────────────────────────────────
-- ── Stripe Tax fee ────────────────────────────────────────────────────────────────────────
select pg_temp.set('collect_tax', 'true');
select is(pg_temp.q(2000, 0, 260, 'tax_fee_estimate_cents'), 50, 'tax fee: 50¢ minimum on a small order');
select is(pg_temp.q(30000, 0, 0, 'tax_fee_estimate_cents'), 150, 'tax fee: 0.5% on a larger order');
select pg_temp.set('processing_fee_payer', '"seller"');
select is(pg_temp.q(10000, 0, 0, 'platform_net_estimate_cents'), 150, 'tax fee: covered by whoever covers processing');
select pg_temp.set('processing_fee_payer', '"platform"');
select pg_temp.set('collect_tax', 'false');

select throws_ok($$ select public.quote_order_pricing(0) $$, '22023', null, 'item must be positive');
select pg_temp.set('processing_fee_payer', '"nobody"');
select is(pg_temp.q(10000, 0, 0, 'platform_net_estimate_cents'), -220, 'unknown setting value falls back to the default');
select pg_temp.set('processing_fee_payer', '"platform"');

select pg_temp.act_as('15000000-0000-0000-0000-0000000000b1');
select lives_ok($$ select public.quote_order_pricing(2000) $$, 'signed-in users can get a quote');
select throws_ok($$ select public._price_transaction('15000000-0000-0000-0000-0000000000f1') $$,
                 '42501', null, 'users can''t price an order');
select pg_temp.reset_role();

-- ── Pricing an order ──────────────────────────────────────────────────────────────────────
select public._price_transaction('15000000-0000-0000-0000-0000000000f1', 500, 0);
select results_eq(
  $$ select item_amount_cents, shipping_amount_cents, buyer_total_cents, seller_amount_cents,
            platform_fee_payer, processing_fee_payer, pricing ->> 'buyer_total_cents'
       from public.transactions where id = '15000000-0000-0000-0000-0000000000f1' $$,
  $$ values (10000, 500, 10500, 10350, 'seller'::text, 'platform'::text, '10500'::text) $$,
  'order priced: amounts, payers and the quote snapshot stored'
);

select pg_temp.act_as('15000000-0000-0000-0000-0000000000a1');
select throws_ok(
  $$ update public.transactions set seller_amount_cents = 99999 where id = '15000000-0000-0000-0000-0000000000f1' $$,
  '42501', null, 'the seller can''t change the stored price'
);
select pg_temp.reset_role();

select public._price_transaction('15000000-0000-0000-0000-0000000000f2');
update public.transactions set paid_at = now(), stripe_fee_cents = 330, status = 'completed'
 where id = '15000000-0000-0000-0000-0000000000f2';
select throws_ok($$ select public._price_transaction('15000000-0000-0000-0000-0000000000f2') $$,
                 '22023', null, 'a paid order can''t be re-priced');

-- ── Admin ─────────────────────────────────────────────────────────────────────────────────
select pg_temp.act_as('15000000-0000-0000-0000-0000000000c2');
select throws_ok($$ select admin.set_pricing_setting('processing_fee_payer', '"buyer"', 'try') $$,
                 '42501', null, 'ops can''t change pricing');
select is((select count(*)::integer from admin.pricing_settings()), 11, 'any admin can read the pricing settings');

select pg_temp.act_as('15000000-0000-0000-0000-0000000000c1');
select throws_ok($$ select admin.set_pricing_setting('processing_fee_payer', '"everyone"', 'try') $$,
                 '22023', null, 'owner: invalid value refused');
select admin.set_pricing_setting('processing_fee_payer', '"buyer"', 'Experiment: buyer service fee');
select pg_temp.reset_role();
select ok(
  (select value = '"buyer"'::jsonb from public.platform_settings where key = 'processing_fee_payer')
  and exists (select 1 from admin.audit_log where action = 'pricing_setting.set' and target_id = 'processing_fee_payer'),
  'owner: setting changed and audited'
);

select pg_temp.act_as('15000000-0000-0000-0000-0000000000c2');
select results_eq(
  $$ select orders, completed_orders, gmv_cents, stripe_fees_cents, platform_net_cents
       from admin.fee_summary(now() - interval '1 day', now() + interval '1 day')
      where processing_fee_payer = 'platform' and platform_fee_payer = 'seller' $$,
  $$ values (1::bigint, 1::bigint, 10000::bigint, 330::bigint, (150 - 330 - 50)::bigint) $$,
  'fee summary: paid orders only, Stripe''s actual fee used when recorded'
);
select pg_temp.reset_role();

select * from finish();
rollback;
