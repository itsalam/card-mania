-- pgTAP: the shadowbx.io waitlist (ITS-238).
--
-- Covers who can touch it, email clean-up, repeat sign-ups, re-subscribing, bad input and the
-- hourly cap.

begin;
create extension if not exists pgtap with schema extensions;

select plan(12);

-- ── Access ──────────────────────────────────────────────────────────────────────────────────

set local role anon;
select throws_ok($$ select * from public.waitlist_signups $$, '42501', null, 'anon cannot read the list');
select throws_ok(
  $$ insert into public.waitlist_signups (email, consent_text) values ('a@test.local', 'x') $$,
  '42501', null, 'anon cannot write to the list'
);
select throws_ok($$ select public.join_waitlist('a@test.local', 'x') $$, '42501', null, 'anon cannot call join_waitlist');
set local role authenticated;
select throws_ok($$ select * from public.waitlist_signups $$, '42501', null, 'signed-in users cannot read the list');
select throws_ok($$ select public.join_waitlist('a@test.local', 'x') $$, '42501', null, 'signed-in users cannot call join_waitlist');

-- ── Joining ─────────────────────────────────────────────────────────────────────────────────

set local role service_role;
select lives_ok($$ select public.join_waitlist('  Zzyx-WL@Test.local ', 'v1') $$, 'the service role can add an email');
select is(
  (select consent_text from public.waitlist_signups where email = 'zzyx-wl@test.local'),
  'v1', 'the email is trimmed and lowercased, with the consent text kept'
);
select lives_ok($$ select public.join_waitlist('zzyx-wl@test.local', 'v1') $$, 'joining twice is not an error');

update public.waitlist_signups set unsubscribed_at = now() where email = 'zzyx-wl@test.local';
select public.join_waitlist('ZZYX-WL@test.local', 'v2');
select results_eq(
  $$ select consent_text, unsubscribed_at is null from public.waitlist_signups where email = 'zzyx-wl@test.local' $$,
  $$ values ('v2', true) $$, 'joining again after leaving re-subscribes the same row'
);
select throws_ok($$ select public.join_waitlist('not-an-email', 'v1') $$, '23514', null, 'a malformed email is refused');

-- ── Hourly cap ──────────────────────────────────────────────────────────────────────────────

insert into public.waitlist_signups (email, consent_text)
select 'zzyx-cap-' || n || '@test.local', 'v1' from generate_series(1, 500) n;
select throws_ok($$ select public.join_waitlist('zzyx-late@test.local', 'v1') $$, 'P0001', 'waitlist_busy', 'new emails stop at the hourly cap');
select lives_ok($$ select public.join_waitlist('zzyx-wl@test.local', 'v1') $$, 'someone already on the list is unaffected by the cap');

select * from finish();
rollback;
