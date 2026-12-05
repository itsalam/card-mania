-- pgTAP: profile follows (ITS-155): public counts and the new-follower notification.
--
-- A follows C, B follows C, C follows A. A then unfollows and re-follows C (one notification).

begin;
create extension if not exists pgtap with schema extensions;

select plan(15);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at)
values
  ('15500000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-pf-a@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('15500000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-pf-b@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('15500000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-pf-c@test.local', '', now(), '{}', '{}', false, false, now(), now());

insert into public.user_profile (user_id, username, display_name)
values ('15500000-0000-0000-0000-0000000000a1', 'zzyx_pf_a', 'Zzyx Alpha'),
       ('15500000-0000-0000-0000-0000000000b1', 'zzyx_pf_b', null)
on conflict (user_id) do update set username = excluded.username, display_name = excluded.display_name;
-- C has neither a display name nor a handle.
update public.user_profile set display_name = null, username = null
 where user_id = '15500000-0000-0000-0000-0000000000c1';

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

-- ── Follows ──
select pg_temp.act_as('15500000-0000-0000-0000-0000000000a1');
select is((select is_following from public.toggle_seller_follow('15500000-0000-0000-0000-0000000000c1')),
          true, 'A follows C');
select pg_temp.act_as('15500000-0000-0000-0000-0000000000b1');
select is((select is_following from public.toggle_seller_follow('15500000-0000-0000-0000-0000000000c1')),
          true, 'B follows C');
select pg_temp.act_as('15500000-0000-0000-0000-0000000000c1');
select is((select is_following from public.toggle_seller_follow('15500000-0000-0000-0000-0000000000a1')),
          true, 'C follows A');

-- ── Counts, as someone else ──
select pg_temp.act_as('15500000-0000-0000-0000-0000000000b1');
select results_eq(
  $$ select followers, following, is_following from public.get_follow_counts('15500000-0000-0000-0000-0000000000c1') $$,
  $$ values (2::bigint, 1::bigint, true) $$,
  'B sees C: 2 followers, 1 following, and that B follows C');
select results_eq(
  $$ select followers, following, is_following from public.get_follow_counts('15500000-0000-0000-0000-0000000000a1') $$,
  $$ values (1::bigint, 1::bigint, false) $$,
  'B sees A: 1 follower, 1 following, B does not follow A');
select is((select count(*) from public.seller_follows), 1::bigint,
          'RLS still hides other people''s follow rows (B sees only its own)');

select pg_temp.act_as_anon();
select results_eq(
  $$ select followers, following, is_following from public.get_follow_counts('15500000-0000-0000-0000-0000000000c1') $$,
  $$ values (2::bigint, 1::bigint, false) $$,
  'Signed-out visitors can read counts');

-- ── Notifications ──
select pg_temp.reset_role();
select results_eq(
  $$ select body, action_url, category from public.notifications
      where user_id = '15500000-0000-0000-0000-0000000000c1' and type = 'new_follower'
        and payload ->> 'follower_id' = '15500000-0000-0000-0000-0000000000a1' $$,
  $$ values ('Zzyx Alpha started following you.', '/user/15500000-0000-0000-0000-0000000000a1', 'social') $$,
  'C is told A followed, by display name, linking to A''s profile');
select is(
  (select body from public.notifications
    where user_id = '15500000-0000-0000-0000-0000000000c1' and type = 'new_follower'
      and payload ->> 'follower_id' = '15500000-0000-0000-0000-0000000000b1'),
  '@zzyx_pf_b started following you.',
  'Without a display name, the handle is used');
select is(
  (select body from public.notifications
    where user_id = '15500000-0000-0000-0000-0000000000a1' and type = 'new_follower'),
  'A collector started following you.',
  'Without a name or handle, a generic name is used');

-- Unfollow, then follow again: no second notification within a day.
select pg_temp.act_as('15500000-0000-0000-0000-0000000000a1');
select is((select is_following from public.toggle_seller_follow('15500000-0000-0000-0000-0000000000c1')),
          false, 'A unfollows C');
select is((select is_following from public.toggle_seller_follow('15500000-0000-0000-0000-0000000000c1')),
          true, 'A follows C again');
select pg_temp.reset_role();
select is(
  (select count(*) from public.notifications
    where user_id = '15500000-0000-0000-0000-0000000000c1' and type = 'new_follower'
      and payload ->> 'follower_id' = '15500000-0000-0000-0000-0000000000a1'),
  1::bigint, 'Re-following within a day does not notify again');

-- Unfollowing lowers the count.
select pg_temp.act_as('15500000-0000-0000-0000-0000000000b1');
select is((select is_following from public.toggle_seller_follow('15500000-0000-0000-0000-0000000000c1')),
          false, 'B unfollows C');
select is((select followers from public.get_follow_counts('15500000-0000-0000-0000-0000000000c1')),
          1::bigint, 'After B unfollows, C has 1 follower');

select * from finish();
rollback;
