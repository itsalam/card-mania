-- ITS-176: where people drop off in the core flows.
--
-- The app records each attempt at a flow as a run (run_id): `started` when the flow opens,
-- `step` as it moves through it, `failed` when a submit errors (the person may retry), then
-- `completed`, or `abandoned` when it's closed without completing. A run with no ending (the
-- app was killed or backgrounded for good) counts as abandoned once it's older than
-- _workflow_lost_after().
--
-- Flows: add_item, list_for_sale, make_offer, checkout (cart → Make Offer today; Buy Now when
-- ITS-148 lands), ship.
--
-- First-party on purpose: no analytics vendor is chosen yet (ITS-174). A vendor SDK can mirror
-- the same events later. The admin console reads the funnel (docs/admin-console.md).

create table public.workflow_events (
  id bigint generated always as identity primary key,
  run_id uuid not null,
  user_id uuid references auth.users (id) on delete set null,
  flow text not null check (flow in ('add_item', 'list_for_sale', 'make_offer', 'checkout', 'ship')),
  event text not null check (event in ('started', 'step', 'failed', 'completed', 'abandoned')),
  step text check (step is null or char_length(step) <= 64),
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index workflow_events_run_idx on public.workflow_events (run_id, created_at);
create index workflow_events_flow_created_idx on public.workflow_events (flow, created_at desc);

-- No policies: the app writes through track_workflow_event, admins read through admin.*.
alter table public.workflow_events enable row level security;
revoke all on public.workflow_events from anon, authenticated;

-- Runs without an ending count as abandoned after this long.
create or replace function public._workflow_lost_after()
returns interval
language sql
immutable
set search_path = ''
as $$ select interval '30 minutes' $$;

-- Fire-and-forget from the app. Bad input is dropped quietly (returns false) rather than
-- raised, so tracking can never surface an error to the person.
create or replace function public.track_workflow_event(
  p_run_id uuid,
  p_flow text,
  p_event text,
  p_step text default null,
  p_meta jsonb default '{}'::jsonb
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_owner uuid;
begin
  if v_uid is null or p_run_id is null
     or p_flow not in ('add_item', 'list_for_sale', 'make_offer', 'checkout', 'ship')
     or p_event not in ('started', 'step', 'failed', 'completed', 'abandoned')
     or char_length(coalesce(p_step, '')) > 64 then
    return false;
  end if;

  -- A run belongs to whoever started it, and has one flow.
  select e.user_id into v_owner
    from public.workflow_events e
   where e.run_id = p_run_id
   order by e.id
   limit 1;
  if found and (v_owner is distinct from v_uid
                or exists (select 1 from public.workflow_events e
                            where e.run_id = p_run_id and e.flow <> p_flow)) then
    return false;
  end if;
  if not found and p_event <> 'started' then
    return false;
  end if;

  insert into public.workflow_events (run_id, user_id, flow, event, step, meta)
  values (
    p_run_id, v_uid, p_flow, p_event, nullif(btrim(p_step), ''),
    case
      when jsonb_typeof(p_meta) = 'object' and pg_column_size(p_meta) <= 2048 then p_meta
      else '{}'::jsonb
    end
  );
  return true;
end;
$$;

revoke all on function public.track_workflow_event(uuid, text, text, text, jsonb) from public, anon;
grant execute on function public.track_workflow_event(uuid, text, text, text, jsonb) to authenticated;
revoke all on function public._workflow_lost_after() from public, anon, authenticated;

-- ── Admin console ──────────────────────────────────────────────────────────────────────────

-- One row per run started in the window: its outcome, the last step reached, whether a submit
-- failed along the way, the last error, and how long it took.
--   outcome: completed | abandoned | lost (no ending, older than _workflow_lost_after) | open
create or replace function admin._workflow_runs(p_hours integer)
returns table (
  run_id uuid,
  flow text,
  user_id uuid,
  started_at timestamptz,
  ended_at timestamptz,
  outcome text,
  last_step text,
  had_failure boolean,
  last_error text
)
language sql
stable
security definer
set search_path = ''
as $$
  with runs as (
    select e.run_id,
           min(e.flow) as flow,
           min(e.user_id::text)::uuid as user_id,
           min(e.created_at) filter (where e.event = 'started') as started_at,
           max(e.created_at) filter (where e.event in ('completed', 'abandoned')) as ended_at,
           bool_or(e.event = 'completed') as completed,
           bool_or(e.event = 'abandoned') as abandoned,
           bool_or(e.event = 'failed') as had_failure
      from public.workflow_events e
     group by e.run_id
  )
  select r.run_id, r.flow, r.user_id, r.started_at, r.ended_at,
         case
           when r.completed then 'completed'
           when r.abandoned then 'abandoned'
           when r.started_at < now() - public._workflow_lost_after() then 'lost'
           else 'open'
         end,
         (select e.step from public.workflow_events e
           where e.run_id = r.run_id and e.step is not null
           order by e.id desc limit 1),
         r.had_failure,
         (select e.meta ->> 'error' from public.workflow_events e
           where e.run_id = r.run_id and e.event = 'failed'
           order by e.id desc limit 1)
    from runs r
   where r.started_at > now() - make_interval(hours => least(greatest(coalesce(p_hours, 168), 1), 2160));
$$;

revoke all on function admin._workflow_runs(integer) from public, anon, authenticated;

-- Per flow: runs started, completed, dropped (abandoned + lost), runs where a submit failed,
-- the completion rate over finished runs, and the median time to complete.
create or replace function admin.workflow_funnel(p_hours integer default 168)
returns table (
  flow text,
  started bigint,
  completed bigint,
  abandoned bigint,
  lost bigint,
  open bigint,
  with_failure bigint,
  completion_rate numeric,
  median_seconds_to_complete numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform admin._require_role('ops');
  return query
    select r.flow,
           count(*),
           count(*) filter (where r.outcome = 'completed'),
           count(*) filter (where r.outcome = 'abandoned'),
           count(*) filter (where r.outcome = 'lost'),
           count(*) filter (where r.outcome = 'open'),
           count(*) filter (where r.had_failure),
           round(
             count(*) filter (where r.outcome = 'completed')::numeric
             / nullif(count(*) filter (where r.outcome <> 'open'), 0), 3),
           round((percentile_cont(0.5) within group (
             order by extract(epoch from (r.ended_at - r.started_at)))
             filter (where r.outcome = 'completed'))::numeric, 1)
      from admin._workflow_runs(p_hours) r
     group by r.flow
     order by r.flow;
end;
$$;

-- Where runs of one flow stop: dropped runs grouped by the last step they reached (null =
-- right after opening), with how many had a failed submit and the most common last error.
create or replace function admin.workflow_dropoffs(p_flow text, p_hours integer default 168)
returns table (
  last_step text,
  dropped bigint,
  with_failure bigint,
  top_error text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform admin._require_role('ops');
  return query
    select r.last_step,
           count(*),
           count(*) filter (where r.had_failure),
           mode() within group (order by r.last_error)
      from admin._workflow_runs(p_hours) r
     where r.flow = p_flow and r.outcome in ('abandoned', 'lost')
     group by r.last_step
     order by count(*) desc;
end;
$$;

-- Recent runs of a flow, newest first, for following one person's attempt.
create or replace function admin.list_workflow_runs(
  p_flow text default null,
  p_outcome text default null,
  p_hours integer default 168,
  p_limit integer default 100
)
returns table (
  run_id uuid,
  flow text,
  outcome text,
  last_step text,
  had_failure boolean,
  last_error text,
  started_at timestamptz,
  ended_at timestamptz,
  user_id uuid,
  user_email text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform admin._require_role('ops');
  return query
    select r.run_id, r.flow, r.outcome, r.last_step, r.had_failure, r.last_error,
           r.started_at, r.ended_at, r.user_id, u.email::text
      from admin._workflow_runs(p_hours) r
      left join auth.users u on u.id = r.user_id
     where (p_flow is null or r.flow = p_flow)
       and (p_outcome is null or r.outcome = p_outcome)
     order by r.started_at desc
     limit least(greatest(coalesce(p_limit, 100), 1), 500);
end;
$$;

revoke all on function admin.workflow_funnel(integer) from public, anon;
revoke all on function admin.workflow_dropoffs(text, integer) from public, anon;
revoke all on function admin.list_workflow_runs(text, text, integer, integer) from public, anon;
grant execute on function admin.workflow_funnel(integer) to authenticated;
grant execute on function admin.workflow_dropoffs(text, integer) to authenticated;
grant execute on function admin.list_workflow_runs(text, text, integer, integer) to authenticated;
