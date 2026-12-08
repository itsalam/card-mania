-- pgTAP: in-app feedback (ITS-179).
--
-- User U sends feedback; admin A (ops) triages it; user V is neither. Covers validation, the
-- own-screenshot rule, the hourly limit, that the table isn't readable directly, the admin
-- RPCs and their audit trail, and who can read screenshots in the private bucket.

begin;
create extension if not exists pgtap with schema extensions;

select plan(17);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at)
values
  ('17900000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-fb-u@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('17900000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-fb-v@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('17900000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-fb-a@test.local', '', now(), '{}', '{}', false, false, now(), now());

insert into admin.members (user_id, role) values ('17900000-0000-0000-0000-0000000000c1', 'ops');

-- Screenshots uploaded by U and V.
insert into storage.objects (bucket_id, name, owner_id)
values
  ('feedback', '17900000-0000-0000-0000-0000000000a1/shot.jpg', '17900000-0000-0000-0000-0000000000a1'),
  ('feedback', '17900000-0000-0000-0000-0000000000b1/shot.jpg', '17900000-0000-0000-0000-0000000000b1');

create function pg_temp.act_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;

-- ── Sending ─────────────────────────────────────────────────────────────────────────────────

set local role anon;
select throws_ok(
  $$ select public.submit_feedback('bug', 'x') $$,
  '42501', null, 'signed-out callers cannot send feedback'
);

select pg_temp.act_as('17900000-0000-0000-0000-0000000000a1');
select throws_ok(
  $$ select public.submit_feedback('rant', 'x') $$,
  '22023', 'Pick bug, idea or other', 'unknown kinds are rejected'
);
select throws_ok(
  $$ select public.submit_feedback('bug', '   ') $$,
  '22023', 'Tell us what happened', 'an empty message is rejected'
);
select throws_ok(
  format($$ select public.submit_feedback('idea', %L) $$, repeat('x', 2001)),
  '22023', 'Keep it to 2000 characters', 'messages over 2000 characters are rejected'
);
select throws_ok(
  $$ select public.submit_feedback('bug', 'see shot', '17900000-0000-0000-0000-0000000000b1/shot.jpg') $$,
  '42501', 'Screenshot must be your own upload', 'someone else''s screenshot cannot be attached'
);
select lives_ok(
  $$ select public.submit_feedback('bug', '  Offer sheet would not close.  ',
       '17900000-0000-0000-0000-0000000000a1/shot.jpg',
       '{"os": "ios", "os_version": "26.0", "app_version": "1.0.0"}') $$,
  'a bug report with a screenshot and device info is accepted'
);
select throws_ok(
  $$ select * from public.feedback $$,
  '42501', null, 'the feedback table is not readable directly'
);

-- ── Hourly limit ────────────────────────────────────────────────────────────────────────────

select lives_ok(
  $$ select public.submit_feedback('idea', 'idea ' || g) from generate_series(1, 9) g $$,
  'nine more reports in the hour are accepted (ten in all)'
);
select throws_ok(
  $$ select public.submit_feedback('idea', 'one too many') $$,
  '54000', null, 'the eleventh report in an hour is rejected'
);

-- ── Screenshots in the private bucket ───────────────────────────────────────────────────────

select is(
  (select count(*)::int from storage.objects where bucket_id = 'feedback'),
  1, 'the sender sees only their own screenshot'
);

select pg_temp.act_as('17900000-0000-0000-0000-0000000000b1');
select is(
  (select count(*)::int from storage.objects
    where bucket_id = 'feedback' and name like '17900000-0000-0000-0000-0000000000a1/%'),
  0, 'another user cannot see the sender''s screenshot'
);
select throws_ok(
  $$ select * from admin.list_feedback() $$,
  '42501', 'not authorized', 'a non-admin cannot list feedback'
);

-- ── Admin console ───────────────────────────────────────────────────────────────────────────

select pg_temp.act_as('17900000-0000-0000-0000-0000000000c1');
select is(
  (select count(*)::int from storage.objects where bucket_id = 'feedback'),
  2, 'an admin can see every screenshot'
);
select is(
  (select message || ' | ' || user_email || ' | ' || (context ->> 'os')
     from admin.list_feedback('new', 'bug')),
  'Offer sheet would not close. | zzyx-fb-u@test.local | ios',
  'the admin sees the trimmed message, the sender''s email and the device info'
);
select is(
  admin.feedback_counts() - 'triaged' - 'closed',
  '{"new": 10, "new_bugs": 1}'::jsonb, 'counts by status'
);

select lives_ok(
  $$ select admin.set_feedback_status(
       (select id from admin.list_feedback('new', 'bug')), 'triaged', 'ITS-999') $$,
  'the admin triages the bug with a note'
);
reset role;
select is(
  (select action || ':' || (after ->> 'status') || ':' || (after ->> 'admin_note')
     from admin.audit_log where target_type = 'feedback' order by id desc limit 1),
  'feedback.status:triaged:ITS-999', 'the status change is in the audit log'
);

select * from finish();
rollback;
