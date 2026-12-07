-- pgTAP: order chain notifications (ITS-224).
--
-- Seller S sells to buyer B (time zone America/Vancouver), one card per offer:
--   o1: shipped with Canada Post tracking, buyer marks delivered, buyer confirms
--   o2: shipped untracked, then auto-confirmed
--   o3: shipped with tracking, seller marks delivered
--   o4: shipped, deadline inside the reminder window → reminded once; deadline moves → reminded again
--   o5: shipped, deadline far out → no reminder

begin;
create extension if not exists pgtap with schema extensions;

select plan(30);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at)
values
  ('22400000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-on-s@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('22400000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-on-b@test.local', '', now(), '{}', '{}', false, false, now(), now());

select public.ensure_default_collections_for_user(u)
  from unnest(array['22400000-0000-0000-0000-0000000000a1', '22400000-0000-0000-0000-0000000000b1']::uuid[]) as u;

update public.user_profile set timezone = 'America/Vancouver'
 where user_id = '22400000-0000-0000-0000-0000000000b1';

insert into public.cards (id, name, set_name, genre, grades_prices)
select ('22400000-0000-0000-0000-00000000000' || n)::uuid, 'Zzyx ON Card ' || n, 'S', 'Baseball', '{"ungraded": 1000}'
  from generate_series(1, 5) n;

insert into public.collections (id, user_id, name, is_storefront)
values ('22400000-0000-0000-0000-0000000000d1', '22400000-0000-0000-0000-0000000000a1', 'Zzyx ON SF', true);
insert into public.storefronts (id, user_id, is_listed, collection_ids)
values ('22400000-0000-0000-0000-0000000000f1', '22400000-0000-0000-0000-0000000000a1', true,
        array['22400000-0000-0000-0000-0000000000d1']::uuid[])
on conflict (user_id) do update set id = excluded.id, is_listed = excluded.is_listed, collection_ids = excluded.collection_ids;
insert into public.collection_items (id, collection_id, user_id, item_kind, ref_id, quantity)
select ('22400000-0000-0000-0000-0000000000e' || n)::uuid, '22400000-0000-0000-0000-0000000000d1',
       '22400000-0000-0000-0000-0000000000a1', 'card', ('22400000-0000-0000-0000-00000000000' || n)::uuid, 1
  from generate_series(1, 5) n;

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

-- Notifications for one offer, of one type, to one user.
create function pg_temp.notes(p_key text, p_type text, p_user uuid) returns setof public.notifications
language sql as $$
  select n.* from public.notifications n
   where n.payload ->> 'offer_id' = (select id from ids where k = p_key)::text
     and n.type = p_type and n.user_id = p_user
$$;

select pg_temp.act_as('22400000-0000-0000-0000-0000000000b1');
insert into ids select 'o' || n, (public.create_offer('22400000-0000-0000-0000-0000000000a1',
  jsonb_build_array(jsonb_build_object('collection_item_id', '22400000-0000-0000-0000-0000000000e' || n,
                                       'quantity', 1, 'offered_price_per_unit', 10)))).id
  from generate_series(1, 5) n;
select pg_temp.act_as('22400000-0000-0000-0000-0000000000a1');
select public.accept_offer(id) from ids where k like 'o%';

select public.mark_transaction_shipped((select id from ids where k = 'o1'), 'canada_post', '7023 4567 8901 2345');
select public.mark_transaction_shipped((select id from ids where k = 'o2'), 'other', null);
select public.mark_transaction_shipped(id, 'ups', '1Z999AA10123456784') from ids where k in ('o3', 'o4', 'o5');

-- ── shipped ──────────────────────────────────────────────────────────────────

reset role;
select is((select count(*)::int from pg_temp.notes('o1', 'transaction_shipped', '22400000-0000-0000-0000-0000000000b1')),
  1, 'shipping notifies the buyer once');
select is((select count(*)::int from pg_temp.notes('o1', 'transaction_shipped', '22400000-0000-0000-0000-0000000000a1')),
  0, 'the seller isn''t told about their own shipment');
select is((select body from pg_temp.notes('o1', 'transaction_shipped', '22400000-0000-0000-0000-0000000000b1')),
  'Canada Post · Tracking # 7023456789012345. Follow it from the order.', 'body names the carrier and tracking number');
select is((select payload ->> 'tracking_url' from pg_temp.notes('o1', 'transaction_shipped', '22400000-0000-0000-0000-0000000000b1')),
  'https://www.canadapost-postescanada.ca/track-reperage/en#/search?searchFor=7023456789012345', 'payload carries the tracking link');
select is((select action_url from pg_temp.notes('o1', 'transaction_shipped', '22400000-0000-0000-0000-0000000000b1')),
  '/transactions/' || (select id from ids where k = 'o1'), 'tapping it opens the order');
select is((select body from pg_temp.notes('o2', 'transaction_shipped', '22400000-0000-0000-0000-0000000000b1')),
  'Shipped without tracking. Mark it delivered when it arrives.', 'untracked "other" shipment says so');
select is((select priority from pg_temp.notes('o1', 'transaction_shipped', '22400000-0000-0000-0000-0000000000b1')),
  'high', 'shipped is high priority');
select is((select count(*)::int from public.push_outbox p
             join public.notifications n on n.id = p.notification_id
            where n.type = 'transaction_shipped' and n.user_id = '22400000-0000-0000-0000-0000000000b1'),
  5, 'every shipped notification is queued for push');

-- ── delivered ────────────────────────────────────────────────────────────────

-- o1: the buyer marks it.
select pg_temp.act_as('22400000-0000-0000-0000-0000000000b1');
select public.mark_transaction_delivered((select id from ids where k = 'o1'));
-- o3: the seller marks it (tracked).
select pg_temp.act_as('22400000-0000-0000-0000-0000000000a1');
select public.mark_transaction_delivered((select id from ids where k = 'o3'));
reset role;

select is((select count(*)::int from pg_temp.notes('o1', 'transaction_delivered', '22400000-0000-0000-0000-0000000000a1')),
  1, 'buyer marks delivered: the seller is told');
select is((select count(*)::int from pg_temp.notes('o1', 'transaction_delivered', '22400000-0000-0000-0000-0000000000b1')),
  0, 'buyer marks delivered: the buyer isn''t');
select is((select count(*)::int from pg_temp.notes('o3', 'transaction_delivered', '22400000-0000-0000-0000-0000000000b1')),
  1, 'seller marks delivered: the buyer is told');
select is((select count(*)::int from pg_temp.notes('o3', 'transaction_delivered', '22400000-0000-0000-0000-0000000000a1')),
  0, 'seller marks delivered: the seller isn''t');
select is((select body from pg_temp.notes('o3', 'transaction_delivered', '22400000-0000-0000-0000-0000000000b1')),
  'Check the cards, then confirm receipt. It completes automatically on '
    || to_char((select auto_confirm_at from public.transactions where offer_id = (select id from ids where k = 'o3'))
               at time zone 'America/Vancouver', 'Mon FMDD') || '.',
  'the buyer''s date is in their own time zone');
select is((select (payload ->> 'auto_confirm_at')::timestamptz from pg_temp.notes('o1', 'transaction_delivered', '22400000-0000-0000-0000-0000000000a1')),
  (select auto_confirm_at from public.transactions where offer_id = (select id from ids where k = 'o1')),
  'payload carries the deadline');

-- ── completed ────────────────────────────────────────────────────────────────

select pg_temp.act_as('22400000-0000-0000-0000-0000000000b1');
select public.confirm_transaction_receipt((select id from ids where k = 'o1'));
reset role;
update public.transactions set auto_confirm_at = now() - interval '1 minute'
 where offer_id = (select id from ids where k = 'o2');
select pg_temp.act_as_service();
select public.auto_confirm_due_transactions();
reset role;

select is((select count(*)::int from pg_temp.notes('o1', 'transaction_completed', '22400000-0000-0000-0000-0000000000a1')),
  1, 'buyer confirms: the seller gets "Deal Complete"');
select is((select count(*)::int from pg_temp.notes('o1', 'transaction_auto_confirmed', '22400000-0000-0000-0000-0000000000a1')),
  0, 'buyer confirms: no auto-confirm notice');
select is((select count(*)::int from pg_temp.notes('o2', 'transaction_auto_confirmed', '22400000-0000-0000-0000-0000000000b1')),
  1, 'auto-confirm: the buyer is told');
select is((select count(*)::int from pg_temp.notes('o2', 'transaction_auto_confirmed', '22400000-0000-0000-0000-0000000000a1')),
  1, 'auto-confirm: the seller is told');
select is((select count(*)::int from pg_temp.notes('o2', 'transaction_completed', '22400000-0000-0000-0000-0000000000a1')),
  0, 'auto-confirm doesn''t claim the buyer confirmed');

-- ── reminder ─────────────────────────────────────────────────────────────────

-- o4 inside the 48h window, o5 well outside it (still at shipped + 17 days).
update public.transactions set auto_confirm_at = now() + interval '30 hours'
 where offer_id = (select id from ids where k = 'o4');

select pg_temp.act_as('22400000-0000-0000-0000-0000000000b1');
select throws_ok($$ select public.send_auto_confirm_reminders() $$, '42501', null,
  'users can''t send reminders');

select pg_temp.act_as_service();
-- o3 (delivered by the seller, deadline now + 3 days) is outside the window too.
select is(public.send_auto_confirm_reminders(), 1, 'one order is due a reminder');
select is(public.send_auto_confirm_reminders(), 0, 'a second run sends nothing');
reset role;

select is((select count(*)::int from pg_temp.notes('o4', 'transaction_auto_confirm_reminder', '22400000-0000-0000-0000-0000000000b1')),
  1, 'the buyer is reminded');
select is((select count(*)::int from pg_temp.notes('o4', 'transaction_auto_confirm_reminder', '22400000-0000-0000-0000-0000000000a1')),
  0, 'the seller isn''t');
select is((select count(*)::int from pg_temp.notes('o5', 'transaction_auto_confirm_reminder', '22400000-0000-0000-0000-0000000000b1')),
  0, 'a far-off deadline isn''t reminded');
select ok((select auto_confirm_reminded_for = auto_confirm_at from public.transactions
            where offer_id = (select id from ids where k = 'o4')), 'the reminded deadline is recorded');

-- The deadline moves (the buyer marks it delivered): a fresh reminder is due once it's close.
select pg_temp.act_as('22400000-0000-0000-0000-0000000000b1');
select public.mark_transaction_delivered((select id from ids where k = 'o4'));
reset role;
update public.transactions set auto_confirm_at = now() + interval '20 hours'
 where offer_id = (select id from ids where k = 'o4');
select pg_temp.act_as_service();
select is(public.send_auto_confirm_reminders(), 1, 'a moved deadline gets its own reminder');
reset role;
select is((select count(*)::int from pg_temp.notes('o4', 'transaction_auto_confirm_reminder', '22400000-0000-0000-0000-0000000000b1')),
  2, 'two reminders in all for o4');

-- Closed orders are never reminded.
update public.transactions set auto_confirm_at = now() + interval '1 hour', auto_confirm_reminded_for = null
 where offer_id = (select id from ids where k = 'o1');
select pg_temp.act_as_service();
select is(public.send_auto_confirm_reminders(), 0, 'completed orders aren''t reminded');
reset role;

select ok(exists (select 1 from cron.job where jobname = 'order-auto-confirm-reminder'),
  'the reminder job is scheduled');

select * from finish();
rollback;
