-- pgTAP: posts (ITS-157): creating, reading with the attached card, and deleting.
--
-- A owns a card in a private collection and posts it with two photos. B and signed-out
-- visitors can read the post, but not the private item; B can't post A's card or photos.

begin;
create extension if not exists pgtap with schema extensions;

select plan(20);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at)
values
  ('15700000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-po-a@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('15700000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-po-b@test.local', '', now(), '{}', '{}', false, false, now(), now());

insert into public.user_profile (user_id, username, display_name)
values ('15700000-0000-0000-0000-0000000000a1', 'zzyx_po_a', 'Zzyx Poster')
on conflict (user_id) do update set username = excluded.username, display_name = excluded.display_name;

insert into public.cards (id, name, set_name, genre)
values ('15700000-0000-0000-0000-00000000cad1', 'Zzyx Dragon', 'Zzyx Base Set', 'pokemon');

insert into public.collections (id, user_id, name, visibility)
values ('15700000-0000-0000-0000-00000000c011', '15700000-0000-0000-0000-0000000000a1', 'Zzyx private', 'private'),
       ('15700000-0000-0000-0000-00000000c012', '15700000-0000-0000-0000-0000000000a1', 'Zzyx wishlist', 'private');
update public.collections set is_wishlist = true where id = '15700000-0000-0000-0000-00000000c012';

insert into public.collection_items (id, collection_id, user_id, ref_id, quantity)
values ('15700000-0000-0000-0000-00000000e001', '15700000-0000-0000-0000-00000000c011', '15700000-0000-0000-0000-0000000000a1', '15700000-0000-0000-0000-00000000cad1', 1),
       ('15700000-0000-0000-0000-00000000e002', '15700000-0000-0000-0000-00000000c012', '15700000-0000-0000-0000-0000000000a1', '15700000-0000-0000-0000-00000000cad1', 1);

-- A listing and its mirror chain: For Sale listing ← Selling mirror ← Vault mirror.
insert into public.collections (id, user_id, name, visibility, is_storefront)
values ('15700000-0000-0000-0000-00000000c013', '15700000-0000-0000-0000-0000000000a1', 'Zzyx for sale', 'private', true),
       ('15700000-0000-0000-0000-00000000c014', '15700000-0000-0000-0000-0000000000a1', 'Zzyx selling', 'private', null);
insert into public.collection_items (id, collection_id, user_id, ref_id, quantity, asking_price_cents, mirror_of)
values ('15700000-0000-0000-0000-00000000e003', '15700000-0000-0000-0000-00000000c013', '15700000-0000-0000-0000-0000000000a1', '15700000-0000-0000-0000-00000000cad1', 1, 4500, null);
insert into public.collection_items (id, collection_id, user_id, ref_id, quantity, asking_price_cents, mirror_of)
values ('15700000-0000-0000-0000-00000000e004', '15700000-0000-0000-0000-00000000c014', '15700000-0000-0000-0000-0000000000a1', '15700000-0000-0000-0000-00000000cad1', 1, 4500, '15700000-0000-0000-0000-00000000e003');
insert into public.collection_items (id, collection_id, user_id, ref_id, quantity, asking_price_cents, mirror_of)
values ('15700000-0000-0000-0000-00000000e005', '15700000-0000-0000-0000-00000000c011', '15700000-0000-0000-0000-0000000000a1', '15700000-0000-0000-0000-00000000cad1', 1, 4500, '15700000-0000-0000-0000-00000000e004');
-- A's storefront is listed with the For Sale collection, so the listing can be bought (ITS-159).
insert into public.storefronts (user_id, is_listed, collection_ids)
values ('15700000-0000-0000-0000-0000000000a1', true, array['15700000-0000-0000-0000-00000000c013'::uuid])
on conflict (user_id) do update set is_listed = true, collection_ids = excluded.collection_ids;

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

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated, anon;

-- ── Create ──
select pg_temp.act_as('15700000-0000-0000-0000-0000000000a1');

select lives_ok($$
  insert into ids values ('post', public.create_post(
    '  Pulled this today!  ',
    '[{"path":"user-uploads/15700000-0000-0000-0000-0000000000a1/posts/p1/0.jpg","width":1080,"height":1350},
      {"path":"user-uploads/15700000-0000-0000-0000-0000000000a1/posts/p1/1.jpg","width":1080,"height":1080}]',
    '15700000-0000-0000-0000-00000000e001'))
$$, 'A posts two photos with a card from a private collection');

select lives_ok($$
  insert into ids values ('card_only', public.create_post('', '[]', '15700000-0000-0000-0000-00000000e001'))
$$, 'A card without photos is a valid post');

select throws_ok($$ select public.create_post('Nothing here', '[]', null) $$,
  '22023', 'Add a photo or a card', 'A post needs a photo or a card');

select throws_ok($$ select public.create_post('', '[{"path":"user-uploads/15700000-0000-0000-0000-0000000000b1/posts/x.jpg"}]', null) $$,
  '42501', 'Photos must be your own uploads', 'Someone else''s upload is refused');

select throws_ok($$ select public.create_post('', '[{"path":"https://example.com/x.jpg"}]', null) $$,
  '42501', 'Photos must be your own uploads', 'An outside URL is refused');

select throws_ok($$ select public.create_post('', '[]', '15700000-0000-0000-0000-00000000e002') $$,
  '42501', 'That card isn''t in your collection', 'A wishlist card can''t be attached');

select throws_ok($$ select public.create_post(repeat('x', 2201), '[]', '15700000-0000-0000-0000-00000000e001') $$,
  '22001', 'Caption is too long', 'Captions are capped at 2200 characters');

select throws_ok($$ insert into public.posts (user_id, caption) values ('15700000-0000-0000-0000-0000000000a1', 'direct') $$,
  '42501', null, 'Posts can''t be inserted directly');

select results_eq(
  $$ select collection_item_id, for_sale from public.get_postable_items(null) order by 1 $$,
  $$ values ('15700000-0000-0000-0000-00000000e001'::uuid, false), ('15700000-0000-0000-0000-00000000e003'::uuid, true) $$,
  'The picker lists A''s own cards once each: no wishlist, no mirrors');

select is((select collection_item_id from public.get_postable_items(null, '15700000-0000-0000-0000-00000000e005')),
  '15700000-0000-0000-0000-00000000e003'::uuid, 'Looking up a Vault mirror finds its listing');

select lives_ok($$
  insert into ids values ('listed', public.create_post('For trade or sale', '[]', '15700000-0000-0000-0000-00000000e005'))
$$, 'A posts from the Vault mirror of a listing');

-- ── Read, as B ──
select pg_temp.act_as('15700000-0000-0000-0000-0000000000b1');

select throws_ok($$ select public.create_post('', '[]', '15700000-0000-0000-0000-00000000e001') $$,
  '42501', 'That card isn''t in your collection', 'B can''t attach A''s card');

select is((select count(*) from public.collection_items where id = '15700000-0000-0000-0000-00000000e001'),
  0::bigint, 'The private item itself stays hidden from B');

select results_eq(
  $$ select caption, jsonb_array_length(images), images -> 1 ->> 'path', card ->> 'name', (card ->> 'for_sale')::boolean, author ->> 'display_name'
       from public.get_posts(p_post_id := (select id from ids where name = 'post')) $$,
  $$ values ('Pulled this today!'::text, 2, 'user-uploads/15700000-0000-0000-0000-0000000000a1/posts/p1/1.jpg'::text, 'Zzyx Dragon'::text, false, 'Zzyx Poster'::text) $$,
  'B reads the post: trimmed caption, photos in order, the card and the author');

select is((select count(*) from public.get_posts(p_user_id := '15700000-0000-0000-0000-0000000000a1')),
  3::bigint, 'B sees all of A''s posts');

select results_eq(
  $$ select (card ->> 'for_sale')::boolean, (card ->> 'asking_price_cents')::int, (card ->> 'listing_item_id')::uuid
       from public.get_posts(p_post_id := (select id from ids where name = 'listed')) $$,
  $$ values (true, 4500, '15700000-0000-0000-0000-00000000e003'::uuid) $$,
  'The mirror''s post points at the listing, for sale at its asking price');

select is((select count(*) from public.get_posts()), 0::bigint, 'With no user or post, nothing is listed');

-- ── Read, signed out ──
select pg_temp.act_as_anon();
select is((select count(*) from public.get_posts(p_user_id := '15700000-0000-0000-0000-0000000000a1')),
  3::bigint, 'Signed-out visitors can read posts');

-- ── Delete ──
select pg_temp.act_as('15700000-0000-0000-0000-0000000000b1');
delete from public.posts where id = (select id from ids where name = 'post');
select pg_temp.act_as('15700000-0000-0000-0000-0000000000a1');
select is((select count(*) from public.posts where id = (select id from ids where name = 'post')),
  1::bigint, 'B can''t delete A''s post');

delete from public.posts where id = (select id from ids where name = 'post');
select is((select count(*) from public.post_images
            where storage_path like 'user-uploads/15700000-0000-0000-0000-0000000000a1/posts/p1/%'),
  0::bigint, 'A deletes the post, and its photos go with it');

select * from finish();
rollback;
