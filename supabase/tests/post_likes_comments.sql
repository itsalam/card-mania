-- pgTAP: likes and comments on posts (ITS-158), and the notifications they send.
--
-- A posts. B likes, unlikes and likes again (one notification), and comments. A likes and
-- comments on their own post (no notification). C can't delete B's comment; A (the post's
-- author) and B can.

begin;
create extension if not exists pgtap with schema extensions;

select plan(21);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at)
values
  ('15800000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-lc-a@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('15800000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-lc-b@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('15800000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-lc-c@test.local', '', now(), '{}', '{}', false, false, now(), now());

insert into public.user_profile (user_id, username, display_name)
values ('15800000-0000-0000-0000-0000000000b1', 'zzyx_lc_b', 'Zzyx Bravo')
on conflict (user_id) do update set username = excluded.username, display_name = excluded.display_name;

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

create function pg_temp.reset_role() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated, anon;

select pg_temp.act_as('15800000-0000-0000-0000-0000000000a1');
insert into ids values ('post', public.create_post('Zzyx test post',
  '[{"path":"user-uploads/15800000-0000-0000-0000-0000000000a1/posts/p/0.jpg","width":100,"height":100}]', null));

-- ── Likes ──
select pg_temp.act_as('15800000-0000-0000-0000-0000000000b1');
select results_eq(
  $$ select liked, like_count from public.toggle_post_like((select id from ids where name = 'post')) $$,
  $$ values (true, 1::bigint) $$, 'B likes the post');
select results_eq(
  $$ select liked, like_count from public.toggle_post_like((select id from ids where name = 'post')) $$,
  $$ values (false, 0::bigint) $$, 'B unlikes it');
select results_eq(
  $$ select liked, like_count from public.toggle_post_like((select id from ids where name = 'post')) $$,
  $$ values (true, 1::bigint) $$, 'B likes it again');

select throws_ok(
  $$ insert into public.post_likes (post_id, user_id) values ((select id from ids where name = 'post'), '15800000-0000-0000-0000-0000000000b1') $$,
  '42501', null, 'Likes can''t be inserted directly');
select throws_ok($$ select public.toggle_post_like('15800000-0000-0000-0000-00000000ffff') $$,
  'P0002', 'Post not found', 'Liking a missing post fails');

select pg_temp.act_as('15800000-0000-0000-0000-0000000000a1');
select results_eq(
  $$ select liked, like_count from public.toggle_post_like((select id from ids where name = 'post')) $$,
  $$ values (true, 2::bigint) $$, 'A likes their own post');

-- ── Comments ──
select pg_temp.act_as('15800000-0000-0000-0000-0000000000b1');
select lives_ok($$
  insert into ids values ('b_comment', public.add_post_comment((select id from ids where name = 'post'),
    '  What a pull! ' || repeat('x', 100)))
$$, 'B comments');
select throws_ok($$ select public.add_post_comment((select id from ids where name = 'post'), '   ') $$,
  '22023', 'Write a comment first', 'An empty comment is refused');
select throws_ok($$ select public.add_post_comment((select id from ids where name = 'post'), repeat('x', 1001)) $$,
  '22001', 'Comment is too long', 'Comments are capped at 1000 characters');
select throws_ok(
  $$ insert into public.post_comments (post_id, user_id, body) values ((select id from ids where name = 'post'), '15800000-0000-0000-0000-0000000000b1', 'direct') $$,
  '42501', null, 'Comments can''t be inserted directly');

select pg_temp.act_as('15800000-0000-0000-0000-0000000000a1');
insert into ids values ('a_comment', public.add_post_comment((select id from ids where name = 'post'), 'Thanks!'));

-- ── Reading, signed out ──
select pg_temp.act_as_anon();
select results_eq(
  $$ select like_count, comment_count, liked_by_me from public.get_posts(p_post_id := (select id from ids where name = 'post')) $$,
  $$ values (2::bigint, 2::bigint, false) $$, 'Signed-out visitors see the counts');
select results_eq(
  $$ select left(body, 13), user_id from public.get_post_comments((select id from ids where name = 'post')) $$,
  $$ values ('What a pull! '::text, '15800000-0000-0000-0000-0000000000b1'::uuid), ('Thanks!'::text, '15800000-0000-0000-0000-0000000000a1'::uuid) $$,
  'Comments come oldest first, trimmed, with the author');

select pg_temp.act_as('15800000-0000-0000-0000-0000000000b1');
select is((select liked_by_me from public.get_posts(p_post_id := (select id from ids where name = 'post'))),
  true, 'B sees that they liked it');

-- ── Notifications to A ──
select pg_temp.reset_role();
select is((select count(*) from public.notifications
            where user_id = '15800000-0000-0000-0000-0000000000a1' and type = 'post_like'),
  1::bigint, 'A is told about B''s like once, not for the re-like or their own like');
select results_eq(
  $$ select body, action_url, category from public.notifications
      where user_id = '15800000-0000-0000-0000-0000000000a1' and type = 'post_like' $$,
  $$ values ('Zzyx Bravo liked your post.'::text, '/post/' || (select id from ids where name = 'post'), 'social'::text) $$,
  'The like notification names B and links to the post');
select is((select count(*) from public.notifications
            where user_id = '15800000-0000-0000-0000-0000000000a1' and type = 'post_comment'),
  1::bigint, 'A is told about B''s comment, not their own');
select ok((select body like 'Zzyx Bravo commented: “What a pull! x%…”' and char_length(body) < 120
             from public.notifications
            where user_id = '15800000-0000-0000-0000-0000000000a1' and type = 'post_comment'),
  'The comment notification quotes a shortened comment');

-- ── Deleting comments ──
select pg_temp.act_as('15800000-0000-0000-0000-0000000000c1');
delete from public.post_comments where id = (select id from ids where name = 'b_comment');
select is((select count(*) from public.post_comments where id = (select id from ids where name = 'b_comment')),
  1::bigint, 'C can''t delete B''s comment');

select pg_temp.act_as('15800000-0000-0000-0000-0000000000a1');
delete from public.post_comments where id = (select id from ids where name = 'b_comment');
select is((select count(*) from public.post_comments where id = (select id from ids where name = 'b_comment')),
  0::bigint, 'The post''s author can delete any comment on it');

select pg_temp.act_as('15800000-0000-0000-0000-0000000000b1');
select is((select comment_count from public.get_posts(p_post_id := (select id from ids where name = 'post'))),
  1::bigint, 'The count drops');

-- Deleting the post takes its likes and comments with it.
select pg_temp.act_as('15800000-0000-0000-0000-0000000000a1');
delete from public.posts where id = (select id from ids where name = 'post');
select pg_temp.reset_role();
select is((select count(*) from public.post_likes l join ids on ids.id = l.post_id)
        + (select count(*) from public.post_comments c join ids on ids.id = c.post_id),
  0::bigint, 'Deleting the post removes its likes and comments');

select * from finish();
rollback;
