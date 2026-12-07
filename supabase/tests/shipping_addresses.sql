-- pgTAP suite for saved shipping addresses (20261204000000, ITS-151).
--
-- Fixtures: seller S lists L1 in a listed storefront; buyer B; another user O.

begin;
create extension if not exists pgtap with schema extensions;

select plan(26);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at)
values
  ('15100000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-addr-s@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('15100000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-addr-b@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('15100000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-addr-o@test.local', '', now(), '{}', '{}', false, false, now(), now());

insert into public.cards (id, name, set_name, genre, grades_prices)
values ('15100000-0000-0000-0000-000000000001', 'Zzyx Addr Card', 'S', 'Baseball', '{"ungraded": 1000}');
insert into public.collections (id, user_id, name, is_storefront)
values ('15100000-0000-0000-0000-0000000000d1', '15100000-0000-0000-0000-0000000000a1', 'Zzyx Addr SF', true);
insert into public.collection_items (id, collection_id, user_id, item_kind, ref_id, quantity)
values ('15100000-0000-0000-0000-0000000000e1', '15100000-0000-0000-0000-0000000000d1', '15100000-0000-0000-0000-0000000000a1', 'card', '15100000-0000-0000-0000-000000000001', 1);
insert into public.storefronts (id, user_id, is_listed, collection_ids)
values ('15100000-0000-0000-0000-0000000000f1', '15100000-0000-0000-0000-0000000000a1', true,
        array['15100000-0000-0000-0000-0000000000d1']::uuid[])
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

-- ── adding addresses ─────────────────────────────────────────────────────────

select pg_temp.act_as('15100000-0000-0000-0000-0000000000b1');

with x as (
  insert into public.shipping_addresses (label, recipient_name, line1, city, province, postal_code)
  values ('Home', 'Bea Buyer', ' 100 Main St ', 'Vancouver', 'british columbia', 'v6b1a1')
  returning id
) insert into ids select 'home', id from x;

select is((select is_default from public.shipping_addresses where id = (select id from ids where k = 'home')),
  true, 'the first address becomes the default');
select is((select postal_code from public.shipping_addresses where id = (select id from ids where k = 'home')),
  'V6B 1A1', 'postal code is stored as A1A 1A1');
select is((select province from public.shipping_addresses where id = (select id from ids where k = 'home')),
  'BC', 'province names become codes');
select is((select line1 from public.shipping_addresses where id = (select id from ids where k = 'home')),
  '100 Main St', 'fields are trimmed');
select is((select user_id from public.shipping_addresses where id = (select id from ids where k = 'home')),
  '15100000-0000-0000-0000-0000000000b1'::uuid, 'user_id defaults to the signed-in user');

with x as (
  insert into public.shipping_addresses (label, recipient_name, line1, city, province, postal_code)
  values ('Work', 'Bea Buyer', '200 King St W', 'Toronto', 'ON', 'M5H 1J9')
  returning id
) insert into ids select 'work', id from x;
select is((select is_default from public.shipping_addresses where id = (select id from ids where k = 'work')),
  false, 'later addresses are not the default');

-- ── validation ───────────────────────────────────────────────────────────────

select throws_ok(
  $$ insert into public.shipping_addresses (recipient_name, line1, city, province, postal_code)
     values ('Bea', '1 A St', 'Seattle', 'WA', '98101') $$,
  '23514', null, 'non-Canadian provinces are rejected'
);
select throws_ok(
  $$ insert into public.shipping_addresses (recipient_name, line1, city, province, postal_code)
     values ('Bea', '1 A St', 'Toronto', 'ON', 'D1A 1A1') $$,
  '23514', null, 'invalid postal codes are rejected'
);
select throws_ok(
  $$ insert into public.shipping_addresses (recipient_name, line1, city, province, postal_code, country)
     values ('Bea', '1 A St', 'Toronto', 'ON', 'M5H 1J9', 'US') $$,
  '23514', null, 'country must be CA'
);
select throws_ok(
  $$ insert into public.shipping_addresses (user_id, recipient_name, line1, city, province, postal_code)
     values ('15100000-0000-0000-0000-0000000000c1', 'X', '1 A St', 'Toronto', 'ON', 'M5H 1J9') $$,
  '42501', null, 'cannot add an address for someone else'
);

-- ── defaults ─────────────────────────────────────────────────────────────────

update public.shipping_addresses set is_default = true where id = (select id from ids where k = 'work');
select is(
  (select array_agg(label order by label) from public.shipping_addresses where is_default),
  array['Work'], 'choosing a new default clears the old one'
);

update public.shipping_addresses set is_default = false where id = (select id from ids where k = 'work');
select is((select is_default from public.shipping_addresses where id = (select id from ids where k = 'work')),
  true, 'the default cannot be unset directly');

update public.shipping_addresses set user_id = '15100000-0000-0000-0000-0000000000c1'
 where id = (select id from ids where k = 'home');
select is((select user_id from public.shipping_addresses where id = (select id from ids where k = 'home')),
  '15100000-0000-0000-0000-0000000000b1'::uuid, 'addresses cannot move to another user');

delete from public.shipping_addresses where id = (select id from ids where k = 'work');
select is((select is_default from public.shipping_addresses where id = (select id from ids where k = 'home')),
  true, 'deleting the default promotes the remaining address');

-- ── limit ────────────────────────────────────────────────────────────────────

insert into public.shipping_addresses (recipient_name, line1, city, province, postal_code)
select 'Bea', g || ' Filler Rd', 'Calgary', 'AB', 'T2P 1J9' from generate_series(1, 9) g;
select throws_like(
  $$ insert into public.shipping_addresses (recipient_name, line1, city, province, postal_code)
     values ('Bea', '11 Filler Rd', 'Calgary', 'AB', 'T2P 1J9') $$,
  'You can save up to 10 addresses', 'at most 10 addresses per user'
);
delete from public.shipping_addresses where line1 like '% Filler Rd';

-- ── privacy ──────────────────────────────────────────────────────────────────

select pg_temp.act_as('15100000-0000-0000-0000-0000000000c1');
select is((select count(*)::int from public.shipping_addresses), 0, 'other users see none of B''s addresses');
update public.shipping_addresses set city = 'Hacked';
select pg_temp.act_as('15100000-0000-0000-0000-0000000000b1');
select is((select city from public.shipping_addresses where id = (select id from ids where k = 'home')),
  'Vancouver', 'other users cannot edit B''s addresses');

select pg_temp.as_postgres();
set local role anon;
select throws_ok($$ select * from public.shipping_addresses $$, '42501', null, 'anon has no access');
select pg_temp.as_postgres();

-- ── legacy user_profile.shipping_address ─────────────────────────────────────

select pg_temp.act_as('15100000-0000-0000-0000-0000000000c1');
update public.user_profile
   set display_name = 'Olly Other',
       shipping_address = '{"street": "5 Rue Saint-Paul", "city": "Montréal", "state": "Quebec", "postal_code": "h2y1z4", "country": "Canada"}'
 where user_id = '15100000-0000-0000-0000-0000000000c1';
select is((select shipping_address from public.user_profile where user_id = '15100000-0000-0000-0000-0000000000c1'),
  null, 'an old app''s profile address is not stored in the public profile');
select is(
  (select recipient_name || ' / ' || province || ' / ' || postal_code || ' / ' || is_default::text
     from public.shipping_addresses),
  'Olly Other / QC / H2Y 1Z4 / true',
  'it is saved as the user''s address instead'
);
update public.user_profile
   set shipping_address = '{"street": "5 Rue Saint-Paul", "city": "Montréal", "state": "QC", "postal_code": "H2Y 1Z4", "country": "Canada"}'
 where user_id = '15100000-0000-0000-0000-0000000000c1';
select is((select count(*)::int from public.shipping_addresses), 1, 'the same address is not saved twice');
update public.user_profile
   set shipping_address = '{"street": "1 Pine St", "city": "Seattle", "state": "WA", "postal_code": "98101", "country": "USA"}'
 where user_id = '15100000-0000-0000-0000-0000000000c1';
select is((select count(*)::int from public.shipping_addresses), 1,
  'a non-Canadian legacy address is dropped without an error');

-- ── order copy from a saved address ──────────────────────────────────────────

select pg_temp.as_postgres();
insert into ids select 'other', id from public.shipping_addresses
 where user_id = '15100000-0000-0000-0000-0000000000c1';

select pg_temp.act_as('15100000-0000-0000-0000-0000000000b1');
insert into ids select 'o1', (public.create_offer(
  '15100000-0000-0000-0000-0000000000a1',
  '[{"collection_item_id": "15100000-0000-0000-0000-0000000000e1", "quantity": 1, "offered_price_per_unit": 1000}]',
  'offer'
)).id;
select pg_temp.act_as('15100000-0000-0000-0000-0000000000a1');
select public.accept_offer((select id from ids where k = 'o1'));

select pg_temp.act_as('15100000-0000-0000-0000-0000000000b1');
select public.set_transaction_shipping_address_from_saved(
  (select id from ids where k = 'o1'), (select id from ids where k = 'home'));
select is(
  (select buyer_shipping_address - 'address_id' from public.transactions where offer_id = (select id from ids where k = 'o1')),
  '{"name": "Bea Buyer", "street": "100 Main St", "city": "Vancouver", "state": "BC", "postal_code": "V6B 1A1", "country": "Canada"}'::jsonb,
  'the order gets a copy of the saved address'
);

update public.shipping_addresses set line1 = '999 Changed Ave' where id = (select id from ids where k = 'home');
select is(
  (select buyer_shipping_address->>'street' from public.transactions where offer_id = (select id from ids where k = 'o1')),
  '100 Main St', 'editing the saved address does not change the order'
);

select throws_ok(
  format($$ select public.set_transaction_shipping_address_from_saved(%L, %L) $$,
    (select id from ids where k = 'o1'),
    (select id from ids where k = 'other')),
  'P0002', null, 'cannot use someone else''s address'
);

select pg_temp.act_as('15100000-0000-0000-0000-0000000000a1');
select throws_ok(
  format($$ select public.set_transaction_shipping_address_from_saved(%L, %L) $$,
    (select id from ids where k = 'o1'), (select id from ids where k = 'home')),
  '42501', null, 'the seller cannot set the buyer''s address'
);

select * from finish();
rollback;
