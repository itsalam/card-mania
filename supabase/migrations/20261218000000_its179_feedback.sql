-- ITS-179: in-app feedback and bug reports, triaged in the admin console.
--
-- The app sends a kind (bug / idea / other), a message, an optional screenshot and device info
-- through public.submit_feedback. Admins see and triage them with admin.list_feedback and
-- admin.set_feedback_status (Retool, like Client errors).
--
-- Screenshots go in a private `feedback` bucket, not the public `images` bucket: they can show
-- addresses, orders or messages. Only the sender and admin members can read them; the console
-- gets a signed URL with the admin's own token.

-- ── Storage ────────────────────────────────────────────────────────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('feedback', 'feedback', false, 5242880, array['image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- Path: feedback/{user_id}/{uuid}.jpg
drop policy if exists "feedback_owner_insert" on storage.objects;
create policy "feedback_owner_insert"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'feedback'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "feedback_owner_or_admin_select" on storage.objects;
create policy "feedback_owner_or_admin_select"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'feedback'
    and ((storage.foldername(name))[1] = auth.uid()::text or admin.has_role())
  );

-- ── Table ──────────────────────────────────────────────────────────────────────────────────

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  kind text not null check (kind in ('bug', 'idea', 'other')),
  message text not null check (char_length(message) between 1 and 2000),
  -- Object path inside the feedback bucket, e.g. '{user_id}/{uuid}.jpg'.
  screenshot_path text,
  -- Device model, OS and version, app version and build. Set by the app.
  context jsonb not null default '{}'::jsonb,
  status text not null default 'new' check (status in ('new', 'triaged', 'closed')),
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index feedback_status_created_idx on public.feedback (status, created_at desc);
create index feedback_user_created_idx on public.feedback (user_id, created_at desc);

-- No policies: the app writes through submit_feedback, admins read through admin.*.
alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;

-- ── App ────────────────────────────────────────────────────────────────────────────────────

-- Most reports a person can send in an hour.
create or replace function public._feedback_hourly_limit()
returns integer
language sql
immutable
set search_path = ''
as $$ select 10 $$;

create or replace function public.submit_feedback(
  p_kind text,
  p_message text,
  p_screenshot_path text default null,
  p_context jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_message text := btrim(coalesce(p_message, ''));
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Sign in to send feedback' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('bug', 'idea', 'other') then
    raise exception 'Pick bug, idea or other' using errcode = '22023';
  end if;
  if v_message = '' then
    raise exception 'Tell us what happened' using errcode = '22023';
  end if;
  if char_length(v_message) > 2000 then
    raise exception 'Keep it to 2000 characters' using errcode = '22023';
  end if;
  -- Only the sender's own upload can be attached.
  if p_screenshot_path is not null
     and split_part(p_screenshot_path, '/', 1) <> v_uid::text then
    raise exception 'Screenshot must be your own upload' using errcode = '42501';
  end if;
  if (select count(*) from public.feedback f
       where f.user_id = v_uid and f.created_at > now() - interval '1 hour')
     >= public._feedback_hourly_limit() then
    raise exception 'You''ve sent a lot of feedback this hour. Try again later.'
      using errcode = '54000';
  end if;

  insert into public.feedback (user_id, kind, message, screenshot_path, context)
  values (v_uid, p_kind, v_message, p_screenshot_path,
          case when jsonb_typeof(p_context) = 'object' then p_context else '{}'::jsonb end)
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.submit_feedback(text, text, text, jsonb) from public, anon;
grant execute on function public.submit_feedback(text, text, text, jsonb) to authenticated;

-- ── Admin console ──────────────────────────────────────────────────────────────────────────

-- Newest first. p_status null = all; p_kind null = all.
create or replace function admin.list_feedback(
  p_status text default 'new',
  p_kind text default null,
  p_limit integer default 100
)
returns table (
  id uuid,
  created_at timestamptz,
  kind text,
  status text,
  message text,
  screenshot_path text,
  context jsonb,
  admin_note text,
  updated_at timestamptz,
  user_id uuid,
  user_email text,
  username text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform admin._require_role('ops');
  return query
    select f.id, f.created_at, f.kind, f.status, f.message, f.screenshot_path, f.context,
           f.admin_note, f.updated_at, f.user_id, u.email::text, up.username
      from public.feedback f
      left join auth.users u on u.id = f.user_id
      left join public.user_profile up on up.user_id = f.user_id
     where (p_status is null or f.status = p_status)
       and (p_kind is null or f.kind = p_kind)
     order by f.created_at desc
     limit least(greatest(coalesce(p_limit, 100), 1), 500);
end;
$$;

-- Counts per status and kind, for the tab badge.
create or replace function admin.feedback_counts()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  perform admin._require_role('ops');
  select jsonb_build_object(
    'new', count(*) filter (where status = 'new'),
    'triaged', count(*) filter (where status = 'triaged'),
    'closed', count(*) filter (where status = 'closed'),
    'new_bugs', count(*) filter (where status = 'new' and kind = 'bug'))
  into v from public.feedback;
  return v;
end;
$$;

create or replace function admin.set_feedback_status(
  p_id uuid,
  p_status text,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before public.feedback;
begin
  perform admin._require_role('ops');
  if p_status is null or p_status not in ('new', 'triaged', 'closed') then
    raise exception 'status must be new, triaged or closed' using errcode = '22023';
  end if;

  select * into v_before from public.feedback where id = p_id for update;
  if not found then
    raise exception 'feedback not found' using errcode = 'P0002';
  end if;

  update public.feedback
     set status = p_status,
         admin_note = coalesce(nullif(btrim(p_note), ''), admin_note),
         updated_at = now()
   where id = p_id;

  perform admin._audit('feedback.status', 'feedback', p_id::text,
    jsonb_build_object('status', v_before.status, 'admin_note', v_before.admin_note),
    jsonb_build_object('status', p_status, 'admin_note',
      coalesce(nullif(btrim(p_note), ''), v_before.admin_note)));
end;
$$;

revoke all on function public._feedback_hourly_limit() from public, anon, authenticated;
revoke all on function admin.list_feedback(text, text, integer) from public, anon;
revoke all on function admin.feedback_counts() from public, anon;
revoke all on function admin.set_feedback_status(uuid, text, text) from public, anon;
grant execute on function admin.list_feedback(text, text, integer) to authenticated;
grant execute on function admin.feedback_counts() to authenticated;
grant execute on function admin.set_feedback_status(uuid, text, text) to authenticated;
