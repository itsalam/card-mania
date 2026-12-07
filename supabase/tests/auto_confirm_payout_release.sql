-- pgTAP: auto-confirm after the resolution window, and the payout release queue (ITS-223).
--
-- Seller S sells four cards to buyer B, one offer each, all shipped:
--   o1: deadline passed → auto-confirmed
--   o2: deadline not reached → stays shipped
--   o3: delivered, deadline passed, then disputed → never auto-confirmed
--   o4: deadline passed, funds held (as ITS-148 will set) → auto-confirmed, then queued for release

begin;
create extension if not exists pgtap with schema extensions;

select plan(26);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at)
values
  ('22300000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-ac-s@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('22300000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-ac-b@test.local', '', now(), '{}', '{}', false, false, now(), now());

select public.ensure_default_collections_for_user(u)
  from unnest(array['22300000-0000-0000-0000-0000000000a1', '22300000-0000-0000-0000-0000000000b1']::uuid[]) as u;

insert into public.cards (id, name, set_name, genre, grades_prices)
select ('22300000-0000-0000-0000-00000000000' || n)::uuid, 'Zzyx AC Card ' || n, 'S', 'Baseball', '{"ungraded": 1000}'
  from generate_series(1, 4) n;

insert into public.collections (id, user_id, name, is_storefront)
values ('22300000-0000-0000-0000-0000000000d1', '22300000-0000-0000-0000-0000000000a1', 'Zzyx AC SF', true);
insert into public.storefronts (id, user_id, is_listed, collection_ids)
values ('22300000-0000-0000-0000-0000000000f1', '22300000-0000-0000-0000-0000000000a1', true,
        array['22300000-0000-0000-0000-0000000000d1']::uuid[])
on conflict (user_id) do update set id = excluded.id, is_listed = excluded.is_listed, collection_ids = excluded.collection_ids;
insert into public.collection_items (id, collection_id, user_id, item_kind, ref_id, quantity)
select ('22300000-0000-0000-0000-0000000000e' || n)::uuid, '22300000-0000-0000-0000-0000000000d1',
       '22300000-0000-0000-0000-0000000000a1', 'card', ('22300000-0000-0000-0000-00000000000' || n)::uuid, 1
  from generate_series(1, 4) n;

create temp table ids (k text primary key, id uuid);
grant all on ids to authenticated, service_role;

create function pg_temp.act_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;

create function pg_temp.act_as_service() returns void language plpgsql as $$
begin
  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
end $$;

create function pg_temp.tx(p_key text) returns public.transactions language sql as $$
  select t.* from public.transactions t where t.offer_id = (select id from ids where k = p_key)
$$;

select pg_temp.act_as('22300000-0000-0000-0000-0000000000b1');
insert into ids select 'o' || n, (public.create_offer('22300000-0000-0000-0000-0000000000a1',
  jsonb_build_array(jsonb_build_object('collection_item_id', '22300000-0000-0000-0000-0000000000e' || n,
                                       'quantity', 1, 'offered_price_per_unit', 10)))).id
  from generate_series(1, 4) n;
select pg_temp.act_as('22300000-0000-0000-0000-0000000000a1');
select public.accept_offer(id) from ids where k like 'o%';
select public.mark_transaction_shipped(id, 'canada_post', '1234567890123456') from ids where k like 'o%';
select public.mark_transaction_delivered((select id from ids where k = 'o3'));

-- Move deadlines: o1, o3, o4 past; o2 in the future. o4's funds are held.
reset role;
update public.transactions set auto_confirm_at = now() - interval '1 minute'
 where offer_id in (select id from ids where k in ('o1', 'o3', 'o4'));
update public.transactions set payout_status = 'held', seller_amount_cents = 1000
 where offer_id = (select id from ids where k = 'o4');

-- o3: the buyer disputes before the job runs.
select pg_temp.act_as('22300000-0000-0000-0000-0000000000b1');
select public.dispute_transaction((select id from ids where k = 'o3'));

-- ── access ───────────────────────────────────────────────────────────────────

select throws_ok($$ select public.auto_confirm_due_transactions() $$, '42501', null,
  'users can''t run auto-confirm');
select throws_ok($$ select public.claim_due_payout_releases() $$, '42501', null,
  'users can''t claim payout releases');
select throws_ok($$ select public.record_payout_release_attempt('22300000-0000-0000-0000-000000000000', 'released') $$,
  '42501', null, 'users can''t write the release ledger');
select throws_ok($$ select count(*) from public.payout_release_attempts $$, '42501', null,
  'users can''t read the release ledger');

-- ── auto-confirm ─────────────────────────────────────────────────────────────

select pg_temp.act_as_service();
select is(public.auto_confirm_due_transactions(), 2, 'auto-confirm completes the two due, undisputed orders');

reset role;
select is((pg_temp.tx('o1')).status || '/' || (pg_temp.tx('o1')).completed_by, 'completed/auto', 'o1: completed by auto-confirm');
select ok((pg_temp.tx('o1')).completed_at is not null and (pg_temp.tx('o1')).auto_confirm_at is null,
  'o1: completed_at set, deadline cleared');
select is((select status from public.offers where id = (select id from ids where k = 'o1')), 'completed', 'o1: offer completed');
select isnt((pg_temp.tx('o1')).transferred_at, null, 'o1: card moved to the buyer');
select is((pg_temp.tx('o2')).status, 'shipped', 'o2: not due, still shipped');
select is((pg_temp.tx('o3')).status, 'disputed', 'o3: disputed order is never auto-confirmed');
select is((pg_temp.tx('o4')).status || '/' || (pg_temp.tx('o4')).completed_by, 'completed/auto', 'o4: completed by auto-confirm');

select pg_temp.act_as_service();
select is(public.auto_confirm_due_transactions(), 0, 'running again completes nothing');

-- Buyer confirmation records who completed it.
select pg_temp.act_as('22300000-0000-0000-0000-0000000000b1');
select public.confirm_transaction_receipt((select id from ids where k = 'o2'));
reset role;
select is((pg_temp.tx('o2')).completed_by, 'buyer', 'o2: buyer confirmation records completed_by = buyer');

-- ── payout release queue ─────────────────────────────────────────────────────

select pg_temp.act_as_service();
select is(array(select public.claim_due_payout_releases()), array[(pg_temp.tx('o4')).id],
  'only the completed order with held funds is claimed');
select is(array(select public.claim_due_payout_releases()), '{}'::uuid[],
  'a claimed order isn''t claimed again by an overlapping run');

select public.record_payout_release_attempt((pg_temp.tx('o4')).id, 'funds_not_available',
  '{"available_cents": 0, "needed_cents": 1000}', now() + interval '12 hours');
reset role;
select is((select count(*) from public.payout_release_attempts where transaction_id = (pg_temp.tx('o4')).id),
  1::bigint, 'the attempt is in the ledger');
select is((pg_temp.tx('o4')).payout_release_after, now() + interval '12 hours', 'next attempt is scheduled');

select pg_temp.act_as_service();
select is(array(select public.claim_due_payout_releases()), '{}'::uuid[], 'not claimed before its retry time');

-- Admin view: members only.
reset role;
insert into admin.members (user_id, role) values ('22300000-0000-0000-0000-0000000000a1', 'ops');
select pg_temp.act_as('22300000-0000-0000-0000-0000000000b1');
select throws_ok($$ select * from admin.payout_releases_pending() $$, '42501', null,
  'admin view: non-members are denied');
select pg_temp.act_as('22300000-0000-0000-0000-0000000000a1');
select is((select attempts || '/' || last_outcome from admin.payout_releases_pending()
            where transaction_id = (select t.id from public.transactions t
                                     where t.offer_id = (select id from ids where k = 'o4'))),
  '1/funds_not_available', 'admin view: lists the held order with its attempts and last outcome');

reset role;
update public.transactions set payout_release_after = now() - interval '1 second' where id = (pg_temp.tx('o4')).id;
select pg_temp.act_as_service();
select is(array(select public.claim_due_payout_releases()), array[(pg_temp.tx('o4')).id], 'claimed again once due');

-- Released: payout_status leaves 'held' (the function sets it), and no retry is scheduled.
reset role;
update public.transactions set payout_status = 'pending', stripe_payout_id = 'po_test' where id = (pg_temp.tx('o4')).id;
select pg_temp.act_as_service();
select public.record_payout_release_attempt((pg_temp.tx('o4')).id, 'released', '{"payout_id": "po_test"}', null);
reset role;
select is((pg_temp.tx('o4')).payout_release_after, null, 'released: nothing scheduled');
select pg_temp.act_as_service();
select is(array(select public.claim_due_payout_releases()), '{}'::uuid[], 'released order is not claimed');

-- ── cron ─────────────────────────────────────────────────────────────────────

reset role;
select is((select schedule from cron.job where jobname = 'order-auto-confirm'), '*/15 * * * *', 'auto-confirm cron is scheduled');
select ok((select command like '%stripe-payout-release%' from cron.job where jobname = 'payout-release'), 'payout-release cron calls the function');

select * from finish();
rollback;
