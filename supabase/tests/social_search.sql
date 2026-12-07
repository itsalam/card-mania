-- pgTAP: search for people, collections and shops (ITS-160).
--
-- A (the searcher) follows B. B ("Zzyx Breaker", a seller) has a public collection, a private
-- one, and a listed shop with a Zzyx Dragon in stock. C ("zzyx_c_1") has no display name.

begin;
create extension if not exists pgtap with schema extensions;

select plan(21);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at)
values
  ('16000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-ss-a@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('16000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-ss-b@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('16000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-ss-c@test.local', '', now(), '{}', '{}', false, false, now(), now());

insert into public.user_profile (user_id, username, display_name, is_seller)
values ('16000000-0000-0000-0000-0000000000a1', 'zzyx_ss_searcher', 'Zzyx Searcher', false),
       ('16000000-0000-0000-0000-0000000000b1', 'zzyx_breaker', 'Zzyx Breaker', true),
       ('16000000-0000-0000-0000-0000000000c1', 'zzyx_c_1', null, false)
on conflict (user_id) do update
  set username = excluded.username, display_name = excluded.display_name, is_seller = excluded.is_seller;

insert into public.seller_follows (follower_id, seller_id)
values ('16000000-0000-0000-0000-0000000000a1', '16000000-0000-0000-0000-0000000000b1');

insert into public.cards (id, name, set_name, genre)
values ('16000000-0000-0000-0000-00000000cad1', 'Zzyx Dragon', 'Zzyx Base Set', 'pokemon'),
       ('16000000-0000-0000-0000-00000000cad2', 'Zzyx Golem', 'Zzyx Base Set', 'pokemon');

insert into public.collections (id, user_id, name, description, visibility)
values ('16000000-0000-0000-0000-00000000c011', '16000000-0000-0000-0000-0000000000b1', 'Zzyx Vintage Holos', 'Old shiny ones', 'public'),
       ('16000000-0000-0000-0000-00000000c012', '16000000-0000-0000-0000-0000000000b1', 'Zzyx Secret Stash', null, 'private'),
       ('16000000-0000-0000-0000-00000000c013', '16000000-0000-0000-0000-0000000000b1', 'Zzyx Empty', null, 'public');
insert into public.collections (id, user_id, name, visibility, is_storefront)
values ('16000000-0000-0000-0000-00000000c014', '16000000-0000-0000-0000-0000000000b1', 'Zzyx Shop Case', 'public', true);

insert into public.collection_items (collection_id, user_id, ref_id, quantity, held_quantity)
values ('16000000-0000-0000-0000-00000000c011', '16000000-0000-0000-0000-0000000000b1', '16000000-0000-0000-0000-00000000cad2', 1, 0),
       ('16000000-0000-0000-0000-00000000c012', '16000000-0000-0000-0000-0000000000b1', '16000000-0000-0000-0000-00000000cad1', 1, 0),
       ('16000000-0000-0000-0000-00000000c014', '16000000-0000-0000-0000-0000000000b1', '16000000-0000-0000-0000-00000000cad2', 1, 0),
       ('16000000-0000-0000-0000-00000000c014', '16000000-0000-0000-0000-0000000000b1', '16000000-0000-0000-0000-00000000cad1', 1, 0);

delete from public.storefronts where user_id = '16000000-0000-0000-0000-0000000000b1';
insert into public.storefronts (id, user_id, title, is_listed, collection_ids, listed_at)
values ('16000000-0000-0000-0000-0000000005f1', '16000000-0000-0000-0000-0000000000b1', null, true,
        array['16000000-0000-0000-0000-00000000c014']::uuid[], now())
on conflict (user_id) do update set id = excluded.id, title = excluded.title, is_listed = excluded.is_listed, collection_ids = excluded.collection_ids, listed_at = excluded.listed_at;

create function pg_temp.act_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;

create function pg_temp.act_as_anon() returns void language plpgsql as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
end $$;

select pg_temp.act_as('16000000-0000-0000-0000-0000000000a1');

-- ── People ──
select results_eq(
  $$ select username, follower_count, is_following from public.search_people('zzyx_b') $$,
  $$ values ('zzyx_breaker'::text, 1::bigint, true) $$,
  'Handle prefix finds B, with follower count and that A follows B');
select results_eq(
  $$ select username from public.search_people('breaker') $$,
  $$ values ('zzyx_breaker'::text) $$,
  'Display name matches too');
select results_eq(
  $$ select username from public.search_people('@zzyx_breaker') $$,
  $$ values ('zzyx_breaker'::text) $$,
  'A leading @ is ignored');
select is((select count(*) from public.search_people('zzyx') where username = 'zzyx_ss_searcher'),
          0::bigint, 'The searcher never finds themselves');
select is((select count(*) from public.search_people('zzyx_c_')), 1::bigint,
          '"_" is matched literally, not as a wildcard');
select is((select count(*) from public.search_people('zzyx%c')), 0::bigint,
          '"%" is matched literally, not as a wildcard');
select is((select username from public.search_people('zzyx') limit 1), 'zzyx_breaker',
          'Among equal matches, the most-followed comes first');
select ok(exists (select 1 from public.search_people('') where username = 'zzyx_breaker'),
          'With no text, sellers are suggested');
select ok(not exists (select 1 from public.search_people('') where username = 'zzyx_c_1'),
          'With no text, people with no followers who don''t sell aren''t suggested');

-- ── Collections ──
select results_eq(
  $$ select name, owner_username, item_count, preview_card_ids from public.search_collections('vintage') $$,
  $$ values ('Zzyx Vintage Holos'::text, 'zzyx_breaker'::text, 1::bigint,
             array['16000000-0000-0000-0000-00000000cad2']::uuid[]) $$,
  'A public collection is found by name, with owner, count and thumbnails');
select is((select count(*) from public.search_collections('secret stash')), 0::bigint,
          'Private collections are never returned');
select is((select count(*) from public.search_collections('shop case')), 0::bigint,
          'Shop collections are left out (the Shops tab covers them)');
select is((select count(*) from public.search_collections('zzyx empty')), 0::bigint,
          'Empty collections are left out');
select is((select count(*) from public.search_collections('zzyx_breaker')), 1::bigint,
          'Searching the owner''s handle finds their public collections');

-- ── Shops ──
select results_eq(
  $$ select seller_username, item_count, matched_item_count, preview_card_ids[1]
       from public.search_storefronts('dragon') $$,
  $$ values ('zzyx_breaker'::text, 2::bigint, 1::bigint, '16000000-0000-0000-0000-00000000cad1'::uuid) $$,
  'A card in stock finds the shop, counting matches and showing the match first');
select is((select matched_item_count from public.search_storefronts('zzyx breaker')),
          0::bigint, 'The seller''s name finds the shop too');
select is((select count(*) from public.search_storefronts('shop case')), 1::bigint,
          'A shop collection''s name finds the shop');

-- A card that's on hold (sold, awaiting shipping) doesn't count as in stock.
reset role;
update public.collection_items set held_quantity = 1
 where collection_id = '16000000-0000-0000-0000-00000000c014'
   and ref_id = '16000000-0000-0000-0000-00000000cad1';
select pg_temp.act_as('16000000-0000-0000-0000-0000000000a1');
select is((select count(*) from public.search_storefronts('dragon')), 0::bigint,
          'Held cards don''t match');

reset role;
update public.storefronts set is_listed = false where id = '16000000-0000-0000-0000-0000000005f1';
select pg_temp.act_as('16000000-0000-0000-0000-0000000000a1');
select is((select count(*) from public.search_storefronts('zzyx breaker')), 0::bigint,
          'Unlisted shops are never returned');

-- ── Signed out ──
select pg_temp.act_as_anon();
select throws_ok($$ select * from public.search_people('zzyx') $$, '42501', null,
                 'Signed-out callers can''t search people');

-- ITS-228: shops are public on the web, so signed-out visitors can search them.
reset role;
update public.storefronts set is_listed = true where id = '16000000-0000-0000-0000-0000000005f1';
select pg_temp.act_as_anon();
select is((select seller_username from public.search_storefronts('zzyx breaker')),
          'zzyx_breaker', 'Signed-out callers can search listed shops');

select * from finish();
rollback;
