-- pgTAP: per-user upload storage quota (ITS-101).
--
-- User U has 3 files under user-uploads/U/ (one an avatar, which doesn't count), user V has one,
-- and a file of U's in another bucket doesn't count. Covers the usage sum, the default and per-person limit,
-- the storage insert policy at and under the limit (avatars exempt), the per-card limit, and the
-- admin RPCs.

begin;
create extension if not exists pgtap with schema extensions;

select plan(22);

-- The images bucket comes from config.toml, which `supabase start` creates locally but the
-- fresh database in the deploy workflow doesn't have. Create it here; the rollback removes it.
insert into storage.buckets (id, name, public)
values ('images', 'images', false)
on conflict (id) do nothing;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at)
values
  ('10100000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-quota-u@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('10100000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-quota-v@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('10100000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-quota-a@test.local', '', now(), '{}', '{}', false, false, now(), now());

insert into admin.members (user_id, role) values ('10100000-0000-0000-0000-0000000000c1', 'ops');

insert into storage.objects (bucket_id, name, owner_id, metadata) values
  ('images', 'user-uploads/10100000-0000-0000-0000-0000000000a1/item-1/a.jpg', '10100000-0000-0000-0000-0000000000a1', '{"size": 400000}'),
  ('images', 'user-uploads/10100000-0000-0000-0000-0000000000a1/posts/p1/0.jpg', '10100000-0000-0000-0000-0000000000a1', '{"size": 500000}'),
  ('images', 'user-uploads/10100000-0000-0000-0000-0000000000a1/avatar/me.jpg', '10100000-0000-0000-0000-0000000000a1', '{"size": 100000}'),
  ('images', 'user-uploads/10100000-0000-0000-0000-0000000000b1/item-2/b.jpg', '10100000-0000-0000-0000-0000000000b1', '{"size": 250000}'),
  ('feedback', '10100000-0000-0000-0000-0000000000a1/shot.jpg', '10100000-0000-0000-0000-0000000000a1', '{"size": 9000000}');

create function pg_temp.act_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;

create function pg_temp.upload(p_path text) returns void language sql as $$
  insert into storage.objects (bucket_id, name, owner_id, metadata)
  values ('images', p_path, auth.uid()::text, '{"size": 1}');
$$;

-- ── Usage ───────────────────────────────────────────────────────────────────────────────────

set local role anon;
select throws_ok($$ select * from public.my_upload_usage() $$, '42501', null, 'signed-out callers have no usage');

select pg_temp.act_as('10100000-0000-0000-0000-0000000000a1');
select is(
  (select row(used_bytes, quota_bytes, file_count, warn_percent)::text from public.my_upload_usage()),
  '(900000,209715200,2,80)',
  'usage sums only the caller''s own images/user-uploads folder, leaving out their avatar; default 200 MB limit and 80% warning'
);
select throws_ok($$ select * from public._upload_usage('10100000-0000-0000-0000-0000000000b1') $$,
  '42501', null, 'nobody can read another person''s usage directly');

-- ── Enforcement ─────────────────────────────────────────────────────────────────────────────

select lives_ok($$ select pg_temp.upload('user-uploads/10100000-0000-0000-0000-0000000000a1/item-1/c.jpg') $$,
  'under the limit, an upload goes through');
select throws_ok($$ select pg_temp.upload('user-uploads/10100000-0000-0000-0000-0000000000b1/item-1/x.jpg') $$,
  '42501', null, 'still no uploading into someone else''s folder');

reset role;
insert into public.user_upload_quotas (user_id, quota_bytes) values ('10100000-0000-0000-0000-0000000000a1', 900000);

select pg_temp.act_as('10100000-0000-0000-0000-0000000000a1');
select throws_ok($$ select pg_temp.upload('user-uploads/10100000-0000-0000-0000-0000000000a1/item-1/d.jpg') $$,
  '42501', null, 'at the limit, a new upload is refused');
select throws_ok($$ select pg_temp.upload('user-uploads/10100000-0000-0000-0000-0000000000a1/collections/bg.jpg') $$,
  '42501', null, 'the limit covers every upload folder, not just item photos');
select lives_ok($$ select pg_temp.upload('user-uploads/10100000-0000-0000-0000-0000000000a1/avatar/new.jpg') $$,
  'an avatar can still be replaced at the limit');
select is((select quota_bytes from public.my_upload_usage()), 900000::bigint, 'a per-person override replaces the default');

select pg_temp.act_as('10100000-0000-0000-0000-0000000000b1');
select lives_ok($$ select pg_temp.upload('user-uploads/10100000-0000-0000-0000-0000000000b1/item-2/c.jpg') $$,
  'someone else''s override doesn''t affect you');

-- ── Per-card limit ──────────────────────────────────────────────────────────────────────────
-- V's card 20000000-…-d1 already holds 300000 bytes; the per-card limit is lowered to match.

reset role;
insert into storage.objects (bucket_id, name, owner_id, metadata) values
  ('images', 'user-uploads/10100000-0000-0000-0000-0000000000b1/20000000-0000-0000-0000-0000000000d1/z.jpg',
   '10100000-0000-0000-0000-0000000000b1', '{"size": 300000}');
update public.platform_settings set value = '300000'::jsonb where key = 'upload_card_quota_bytes';

select pg_temp.act_as('10100000-0000-0000-0000-0000000000b1');
select throws_ok(
  $$ select pg_temp.upload('user-uploads/10100000-0000-0000-0000-0000000000b1/20000000-0000-0000-0000-0000000000d1/y.jpg') $$,
  '42501', null, 'a card at its own limit takes no more photos, even with account room left');
select lives_ok(
  $$ select pg_temp.upload('user-uploads/10100000-0000-0000-0000-0000000000b1/20000000-0000-0000-0000-0000000000d2/y.jpg') $$,
  'another card still takes photos');
select lives_ok(
  $$ select pg_temp.upload('user-uploads/10100000-0000-0000-0000-0000000000b1/posts/p9/0.jpg') $$,
  'post photos aren''t a card, so the per-card limit doesn''t apply');
select is(
  (select row(used_bytes, quota_bytes)::text
     from public.my_card_upload_usage('20000000-0000-0000-0000-0000000000d1')),
  '(300000,300000)', 'a card''s usage and limit, for the app''s pre-upload check');

-- ── Admin console ───────────────────────────────────────────────────────────────────────────

select throws_ok($$ select * from admin.list_upload_usage() $$, '42501', 'not authorized', 'a non-admin cannot list usage');
select throws_ok($$ select admin.set_upload_quota('10100000-0000-0000-0000-0000000000b1', 1) $$,
  '42501', 'not authorized', 'a non-admin cannot set a limit');

select pg_temp.act_as('10100000-0000-0000-0000-0000000000c1');
select is(
  (select user_email || ':' || used_bytes || ':' || has_override
     from admin.list_upload_usage() where user_email like 'zzyx-quota-%' order by used_bytes desc limit 1),
  'zzyx-quota-u@test.local:900001:true',
  'usage lists the heaviest user first, with their override'
);

select lives_ok(
  $$ select admin.set_upload_quota('10100000-0000-0000-0000-0000000000b1', 5368709120, 'Pro seller trial') $$,
  'ops can raise someone''s limit'
);
select is(
  (select row(quota_bytes, has_override, override_reason)::text
     from admin.list_upload_usage() where user_email = 'zzyx-quota-v@test.local'),
  '(5368709120,t,"Pro seller trial")',
  'the new limit and its reason show in the list'
);
reset role;
select is(
  (select after ->> 'quota_bytes' from admin.audit_log
    where action = 'upload_quota.set' and target_id = '10100000-0000-0000-0000-0000000000b1'
    order by created_at desc limit 1),
  '5368709120', 'setting a limit is audited'
);

select pg_temp.act_as('10100000-0000-0000-0000-0000000000c1');
select admin.set_upload_quota('10100000-0000-0000-0000-0000000000a1', null);
select is(
  (select quota_bytes from admin.list_upload_usage() where user_email = 'zzyx-quota-u@test.local'),
  209715200::bigint, 'clearing an override goes back to the default'
);
select throws_ok($$ select admin.set_upload_quota('10100000-0000-0000-0000-0000000000b1', -1) $$,
  '22023', null, 'a negative limit is rejected');

select * from finish();
rollback;
