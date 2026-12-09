-- ITS-101: delete someone's uploaded photos when their account is deleted.
--
-- Uploads live in the `images` bucket under user-uploads/{user_id}/ (item photos, collection
-- backgrounds, post photos, avatar). Nothing ties those files to auth.users, so deleting an
-- account (cleanup-anon-users, the dashboard, a future self-serve delete) left them behind,
-- publicly readable and counted nowhere.
--
-- The files can't be removed from SQL: deleting storage.objects rows leaves the files in the
-- bucket. So deleting a user queues them here, and the purge-user-uploads edge function (run by
-- pg_cron, only while something is queued) removes the files through the Storage API, then
-- clears the image_cache rows that pointed at them.
--
-- Not covered: the `feedback` bucket. Feedback screenshots stay with their report for triage
-- (feedback.user_id is set to null on delete).

create table if not exists public.user_upload_purges (
  user_id uuid primary key, -- no FK: the user is already gone
  queued_at timestamptz not null default now(),
  attempts integer not null default 0,
  files_removed integer not null default 0,
  last_error text,
  done_at timestamptz
);

alter table public.user_upload_purges enable row level security;
-- No policies: written by the trigger, worked through by the service role.
revoke all on public.user_upload_purges from anon, authenticated;

create index if not exists user_upload_purges_pending_idx
  on public.user_upload_purges (queued_at) where done_at is null;

-- ── Queue on delete ────────────────────────────────────────────────────────────────────────
create or replace function public._queue_upload_purge()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_upload_purges (user_id) values (old.id)
  on conflict (user_id) do update set done_at = null, last_error = null;
  return old;
end;
$$;

revoke all on function public._queue_upload_purge() from public, anon, authenticated;

drop trigger if exists on_auth_user_deleted_purge_uploads on auth.users;
create trigger on_auth_user_deleted_purge_uploads
  after delete on auth.users
  for each row execute function public._queue_upload_purge();

-- ── Worker RPCs (service role only) ────────────────────────────────────────────────────────
/**
 * Queued users with the files still to remove, at most p_files_per_user each (Storage's remove
 * takes up to 1000 paths; anything left is picked up on the next run). Users who've failed 10
 * times are skipped; their last_error says why.
 */
create or replace function public.pending_upload_purges(p_limit integer default 20, p_files_per_user integer default 1000)
returns table (user_id uuid, paths text[])
language sql
stable
security definer
set search_path = ''
as $$
  select q.user_id,
         coalesce(
           (select array_agg(o.name)
              from (select o.name from storage.objects o
                     where o.bucket_id = 'images'
                       and o.name like 'user-uploads/' || q.user_id::text || '/%'
                     limit greatest(p_files_per_user, 1)) o),
           '{}'::text[]
         )
    from public.user_upload_purges q
   where q.done_at is null and q.attempts < 10
   order by q.queued_at
   limit greatest(coalesce(p_limit, 20), 1);
$$;

/**
 * Records a purge pass. On success, once no files remain, marks the user done and deletes the
 * image_cache rows for their uploads (nothing references them once the account's rows cascade).
 */
create or replace function public.finish_upload_purge(p_user uuid, p_removed integer, p_error text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prefix text := 'user-uploads/' || p_user::text || '/%';
begin
  if p_error is not null then
    update public.user_upload_purges
       set attempts = attempts + 1, last_error = left(p_error, 500)
     where user_id = p_user;
    return;
  end if;

  update public.user_upload_purges
     set files_removed = files_removed + coalesce(p_removed, 0), last_error = null
   where user_id = p_user;

  if not exists (select 1 from storage.objects o where o.bucket_id = 'images' and o.name like v_prefix) then
    delete from public.image_cache c
     where c.storage_path like v_prefix
       and not exists (select 1 from public.collection_item_images i where i.image_cache_id = c.id);
    update public.user_upload_purges set done_at = now() where user_id = p_user;
  end if;
end;
$$;

revoke all on function public.pending_upload_purges(integer, integer) from public, anon, authenticated;
revoke all on function public.finish_upload_purge(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.pending_upload_purges(integer, integer) to service_role;
grant execute on function public.finish_upload_purge(uuid, integer, text) to service_role;

-- ── Schedule ───────────────────────────────────────────────────────────────────────────────
select cron.unschedule('purge-user-uploads')
where exists (select 1 from cron.job where jobname = 'purge-user-uploads');

select cron.schedule(
  'purge-user-uploads',
  '*/10 * * * *',
  $$
  select net.http_post(
    url     := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
               || '/functions/v1/purge-user-uploads',
    headers := jsonb_build_object(
      'content-type',  'application/json',
      'authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'edge_token'),
      'apikey',        (select decrypted_secret from vault.decrypted_secrets where name = 'edge_token')
    )
  ) as request_id
  where exists (select 1 from public.user_upload_purges where done_at is null and attempts < 10);
  $$
);
