-- pgTAP: workflow drop-off tracking (ITS-176).
--
-- User U runs the make_offer flow four times: one completes after a failed submit, one is
-- abandoned at the amount step, one has no ending and is old enough to count as lost, one is
-- still open. Admin A (ops) reads the funnel. Covers the tracking RPC's guards (it drops bad
-- input instead of raising) and the admin outcome maths.

begin;
create extension if not exists pgtap with schema extensions;

select plan(15);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at)
values
  ('17600000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-wf-u@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('17600000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-wf-v@test.local', '', now(), '{}', '{}', false, false, now(), now()),
  ('17600000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zzyx-wf-a@test.local', '', now(), '{}', '{}', false, false, now(), now());

insert into admin.members (user_id, role) values ('17600000-0000-0000-0000-0000000000c1', 'ops');

create function pg_temp.act_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;

create function pg_temp.track(p_run text, p_event text, p_step text default null, p_meta jsonb default '{}')
returns boolean language sql as $$
  select public.track_workflow_event(('17600000-0000-0000-0000-00000000f' || p_run)::uuid, 'make_offer', p_event, p_step, p_meta)
$$;

-- ── Guards ──────────────────────────────────────────────────────────────────────────────────

set local role anon;
select throws_ok(
  $$ select public.track_workflow_event(gen_random_uuid(), 'make_offer', 'started') $$,
  '42501', null, 'signed-out callers cannot track'
);

select pg_temp.act_as('17600000-0000-0000-0000-0000000000a1');
select is(
  public.track_workflow_event(gen_random_uuid(), 'teleport', 'started'),
  false, 'an unknown flow is dropped'
);
select is(pg_temp.track('001', 'step', 'amount'), false, 'a run cannot begin without started');

-- Run 1: started → amount → failed submit → completed.
select ok(pg_temp.track('001', 'started'), 'run 1 starts');
select ok(pg_temp.track('001', 'step', 'amount'), 'run 1 reaches the amount step');
select ok(pg_temp.track('001', 'failed', 'submit', '{"error": "Item is no longer listed"}'), 'run 1 records a failed submit');
select ok(pg_temp.track('001', 'completed'), 'run 1 completes on retry');
select is(
  public.track_workflow_event('17600000-0000-0000-0000-00000000f001', 'ship', 'step', 'x'),
  false, 'a run keeps its flow'
);

-- Run 2: abandoned at the amount step, with the same error once.
select pg_temp.track('002', 'started');
select pg_temp.track('002', 'step', 'amount');
select pg_temp.track('002', 'failed', 'submit', '{"error": "Item is no longer listed"}');
select pg_temp.track('002', 'abandoned');

-- Run 3: started, never ended (made old below). Run 4: started just now.
select pg_temp.track('003', 'started');
select pg_temp.track('004', 'started');

select pg_temp.act_as('17600000-0000-0000-0000-0000000000b1');
select is(pg_temp.track('002', 'completed'), false, 'someone else cannot add to a run');
select throws_ok(
  $$ select * from public.workflow_events $$,
  '42501', null, 'the events table is not readable directly'
);
select throws_ok(
  $$ select * from admin.workflow_funnel() $$,
  '42501', 'not authorized', 'a non-admin cannot read the funnel'
);

reset role;
update public.workflow_events set created_at = now() - interval '2 hours'
 where run_id = '17600000-0000-0000-0000-00000000f003';

-- ── Admin console ───────────────────────────────────────────────────────────────────────────

select pg_temp.act_as('17600000-0000-0000-0000-0000000000c1');
select is(
  (select row(started, completed, abandoned, lost, open, with_failure, completion_rate)::text
     from admin.workflow_funnel(24) where flow = 'make_offer'),
  '(4,1,1,1,1,2,0.333)',
  'make_offer: 4 started, 1 completed, 1 abandoned, 1 lost, 1 open, 2 with a failed submit, 1/3 completed'
);
select is(
  (select array_agg(coalesce(last_step, '(opened)') || ':' || dropped || ':' || coalesce(top_error, '-')
                    order by last_step nulls first)
     from admin.workflow_dropoffs('make_offer', 24)),
  array['(opened):1:-', 'submit:1:Item is no longer listed'],
  'drop-offs group by the last step reached, with the most common error'
);
select is(
  (select outcome || ':' || user_email from admin.list_workflow_runs('make_offer', 'completed', 24)),
  'completed:zzyx-wf-u@test.local',
  'runs list with outcome and the person''s email'
);
select is(
  (select count(*)::int from admin.list_workflow_runs(null, null, 1)),
  3, 'a 1-hour window leaves out the 2-hour-old run'
);

select * from finish();
rollback;
