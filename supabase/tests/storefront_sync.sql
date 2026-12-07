-- pgTAP: collections.is_storefront keeps public.storefronts in sync (ITS-102).
--
-- Seller S creates collections the way the app does (a plain insert as the signed-in user).
-- Covers creating a collection as a storefront, which used to leave the shop unlisted, plus
-- the existing toggle on/off behaviour and the "For Sale" listing default.

begin;
create extension if not exists pgtap with schema extensions;

select plan(10);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at)
values ('10200000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-sync-s@test.local', '', now(), '{}', '{}', false, false, now(), now());

create function pg_temp.act_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;

create function pg_temp.shop() returns table (collection_ids uuid[], is_listed boolean) language sql as $$
  select collection_ids, is_listed from public.storefronts
  where user_id = '10200000-0000-0000-0000-0000000000a1'
$$;

select pg_temp.act_as('10200000-0000-0000-0000-0000000000a1');

-- ── Created as a storefront ──
insert into public.collections (id, user_id, name, is_storefront)
values ('10200000-0000-0000-0000-0000000000c1', '10200000-0000-0000-0000-0000000000a1', 'Zzyx Shop 1', true);

reset role;

select results_eq(
  $$ select collection_ids, is_listed from pg_temp.shop() $$,
  $$ values (array['10200000-0000-0000-0000-0000000000c1']::uuid[], true) $$,
  'a collection created as a storefront lists the shop straight away'
);

select pg_temp.act_as('10200000-0000-0000-0000-0000000000a1');
insert into public.collections (id, user_id, name, is_storefront)
values ('10200000-0000-0000-0000-0000000000c2', '10200000-0000-0000-0000-0000000000a1', 'Zzyx Shop 2', true),
       ('10200000-0000-0000-0000-0000000000c3', '10200000-0000-0000-0000-0000000000a1', 'Zzyx PC', false);
reset role;

select results_eq(
  $$ select array(select unnest(collection_ids) order by 1) from pg_temp.shop() $$,
  $$ values (array['10200000-0000-0000-0000-0000000000c1', '10200000-0000-0000-0000-0000000000c2']::uuid[]) $$,
  'a second storefront collection is added; a plain collection is not'
);

-- ── Toggling still works ──
select pg_temp.act_as('10200000-0000-0000-0000-0000000000a1');
update public.collections set is_storefront = false where id = '10200000-0000-0000-0000-0000000000c1';
reset role;

select results_eq(
  $$ select collection_ids, is_listed from pg_temp.shop() $$,
  $$ values (array['10200000-0000-0000-0000-0000000000c2']::uuid[], true) $$,
  'turning one storefront off removes it and the shop stays listed'
);

select pg_temp.act_as('10200000-0000-0000-0000-0000000000a1');
update public.collections set is_storefront = false where id = '10200000-0000-0000-0000-0000000000c2';
reset role;

select results_eq(
  $$ select collection_ids, is_listed from pg_temp.shop() $$,
  $$ values ('{}'::uuid[], false) $$,
  'turning the last storefront off unlists the shop'
);

select pg_temp.act_as('10200000-0000-0000-0000-0000000000a1');
update public.collections set is_storefront = true where id = '10200000-0000-0000-0000-0000000000c3';
reset role;

select results_eq(
  $$ select collection_ids, is_listed from pg_temp.shop() $$,
  $$ values (array['10200000-0000-0000-0000-0000000000c3']::uuid[], true) $$,
  'turning an existing collection into a storefront relists the shop'
);

select pg_temp.act_as('10200000-0000-0000-0000-0000000000a1');
update public.collections set name = 'Zzyx PC renamed' where id = '10200000-0000-0000-0000-0000000000c3';
reset role;

select results_eq(
  $$ select collection_ids from pg_temp.shop() $$,
  $$ values (array['10200000-0000-0000-0000-0000000000c3']::uuid[]) $$,
  'other edits to a storefront collection leave the shop alone'
);

-- ── Created with is_storefront = false, then not touched ──
select pg_temp.act_as('10200000-0000-0000-0000-0000000000a1');
insert into public.collections (id, user_id, name)
values ('10200000-0000-0000-0000-0000000000c4', '10200000-0000-0000-0000-0000000000a1', 'Zzyx default');
reset role;

select ok(
  not exists (select 1 from public.storefronts where '10200000-0000-0000-0000-0000000000c4' = any (collection_ids)),
  'a collection created without is_storefront is not listed'
);

-- ── "For Sale" listing default (ITS-134) ──
select lives_ok(
  $$ select public._listing_default_collection('10200000-0000-0000-0000-0000000000a1') $$,
  'creating the For Sale collection still works with the insert trigger'
);

select is(
  (select count(*)::int from public.storefronts s, unnest(s.collection_ids) as cid
   where s.user_id = '10200000-0000-0000-0000-0000000000a1'
     and cid = (select id from public.collections
                where user_id = '10200000-0000-0000-0000-0000000000a1' and is_listing_default)),
  1,
  'the For Sale collection is listed once, not twice'
);

-- ── Backfill left nothing behind ──
select ok(
  not exists (
    select 1 from public.collections c
    where c.is_storefront
      and c.user_id <> '10200000-0000-0000-0000-0000000000a1'
      and not exists (select 1 from public.storefronts s
                      where s.user_id = c.user_id and c.id = any (s.collection_ids))
  ),
  'every existing storefront collection is in its owner''s storefront'
);

select * from finish();
rollback;
