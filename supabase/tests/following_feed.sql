-- pgTAP: following feed (ITS-159).
--
-- B follows A. A, B and C each post. B's feed has A's posts and B's own, newest first, and
-- never C's. A's listed card shows as for sale only while A's storefront is listed.

begin;
create extension if not exists pgtap with schema extensions;

select plan(10);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at)
values
  ('15900000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-ff-a@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('15900000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-ff-b@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('15900000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-ff-c@test.local', '', now(), '{}', '{}', false, false, now(), now());

insert into public.cards (id, name, set_name, genre)
values ('15900000-0000-0000-0000-00000000cad1', 'Zzyx Feed Dragon', 'Zzyx Base Set', 'pokemon');

-- A lists the card in a For Sale collection; the storefront starts unlisted.
insert into public.collections (id, user_id, name, visibility, is_storefront)
values ('15900000-0000-0000-0000-00000000c011', '15900000-0000-0000-0000-0000000000a1', 'Zzyx for sale', 'private', true);
insert into public.collection_items (id, collection_id, user_id, ref_id, quantity, asking_price_cents)
values ('15900000-0000-0000-0000-00000000e001', '15900000-0000-0000-0000-00000000c011', '15900000-0000-0000-0000-0000000000a1', '15900000-0000-0000-0000-00000000cad1', 1, 4500);
insert into public.storefronts (user_id, is_listed, collection_ids)
values ('15900000-0000-0000-0000-0000000000a1', false, array['15900000-0000-0000-0000-00000000c011'::uuid])
on conflict (user_id) do update set is_listed = false, collection_ids = excluded.collection_ids;

insert into public.seller_follows (follower_id, seller_id)
values ('15900000-0000-0000-0000-0000000000b1', '15900000-0000-0000-0000-0000000000a1');

-- Posts are written directly (as the owner of the tables) with fixed times, oldest first.
insert into public.posts (id, user_id, caption, collection_item_id, card_id, created_at)
values
  ('15900000-0000-0000-0000-0000000000f1', '15900000-0000-0000-0000-0000000000a1', 'A old',  null, null, now() - interval '3 hours'),
  ('15900000-0000-0000-0000-0000000000f2', '15900000-0000-0000-0000-0000000000c1', 'C post', null, null, now() - interval '2 hours'),
  ('15900000-0000-0000-0000-0000000000f3', '15900000-0000-0000-0000-0000000000b1', 'B own',  null, null, now() - interval '1 hour'),
  ('15900000-0000-0000-0000-0000000000f4', '15900000-0000-0000-0000-0000000000a1', 'A listing',
     '15900000-0000-0000-0000-00000000e001', '15900000-0000-0000-0000-00000000cad1', now());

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

-- Only this test's posts (the local DB may hold others).
create function pg_temp.feed(p_before timestamptz default null, p_limit int default 30)
returns setof text language sql as $$
  select caption from public.get_posts(p_following := true, p_before := p_before, p_limit := p_limit)
   where user_id::text like '15900000-%'
$$;

-- ── B follows A ──
select pg_temp.act_as('15900000-0000-0000-0000-0000000000b1');

select results_eq($$ select * from pg_temp.feed() $$,
  $$ values ('A listing'::text), ('B own'), ('A old') $$,
  'B sees A''s posts and their own, newest first, and not C''s');

select results_eq($$ select * from pg_temp.feed(p_limit := 1) $$,
  $$ values ('A listing'::text) $$, 'The limit applies');

select results_eq(
  $$ select * from pg_temp.feed(p_before := (select created_at from public.posts where id = '15900000-0000-0000-0000-0000000000f3')) $$,
  $$ values ('A old'::text) $$, 'p_before pages back from a post');

select results_eq(
  $$ select (card ->> 'for_sale')::boolean, (card ->> 'listing_item_id')::uuid
       from public.get_posts(p_post_id := '15900000-0000-0000-0000-0000000000f4') $$,
  $$ values (false, '15900000-0000-0000-0000-00000000e001'::uuid) $$,
  'While A''s storefront is unlisted, the card isn''t for sale');

reset role;
update public.storefronts set is_listed = true where user_id = '15900000-0000-0000-0000-0000000000a1';
select pg_temp.act_as('15900000-0000-0000-0000-0000000000b1');

select results_eq(
  $$ select (card ->> 'for_sale')::boolean, (card ->> 'asking_price_cents')::int
       from public.get_posts(p_post_id := '15900000-0000-0000-0000-0000000000f4') $$,
  $$ values (true, 4500) $$,
  'Once the storefront is listed, it''s for sale at the asking price');

-- ── C follows no one ──
select pg_temp.act_as('15900000-0000-0000-0000-0000000000c1');
select results_eq($$ select * from pg_temp.feed() $$,
  $$ values ('C post'::text) $$, 'Following no one, C sees only their own posts');

-- ── Unfollow ──
select pg_temp.act_as('15900000-0000-0000-0000-0000000000b1');
delete from public.seller_follows where seller_id = '15900000-0000-0000-0000-0000000000a1';
select results_eq($$ select * from pg_temp.feed() $$,
  $$ values ('B own'::text) $$, 'After unfollowing A, B''s feed drops A''s posts');

-- ── Signed out ──
select pg_temp.act_as_anon();
select is((select count(*) from public.get_posts(p_following := true)), 0::bigint,
  'Signed out, the feed is empty');
select is((select count(*) from public.get_posts()), 0::bigint,
  'With no user, post or feed, nothing is listed');

-- ── Home section ──
reset role;
select ok(
  (select sort_order from public.home_feed_section_meta where key = 'following')
    > (select sort_order from public.home_feed_section_meta where key = 'wishlist_hits'),
  'The Following section sits after Wishlist Hits');

select * from finish();
rollback;
