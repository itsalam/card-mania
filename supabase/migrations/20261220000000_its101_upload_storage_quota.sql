-- ITS-101: per-user storage quota for uploaded photos.
--
-- Everything a person uploads lands in the public `images` bucket under their own folder,
-- user-uploads/{user_id}/...: collection item photos, collection backgrounds, post photos and
-- their avatar. Usage is the sum of those objects' sizes as Storage recorded them
-- (storage.objects.metadata->>'size'), leaving out the avatar folder, so it can't drift from what's actually stored or be
-- understated by the client.
--
-- The limit is flat for everyone (platform_settings.upload_quota_bytes, 200 MB to start), with an
-- optional per-person override set from the admin console (public.user_upload_quotas), which is
-- also where plan tiers would plug in later. Each card's photos (user-uploads/{user_id}/{item_id}/)
-- also have their own limit, 5 MB to start (upload_card_quota_bytes), so one card can't take a
-- large share of someone's storage.
--
-- Enforcement is in the storage insert policy: once someone has reached their limit, or a card
-- has reached its own, new uploads there are refused. Storage records a file's size only after
-- that check, so the upload that crosses the line still goes through; someone (or a card) can end
-- up over by at most one file (the bucket caps a file at 10 MB; the app sends JPEGs of about
-- 0.4 MB, and checks a card's room with the photo's exact size first, so through the app a card
-- stays within its limit). Avatars are exempt and don't count:
-- there's only ever one, and replacing it shouldn't be blocked.

-- ── Settings ───────────────────────────────────────────────────────────────────────────────
insert into public.platform_settings (key, value, description) values
  ('upload_quota_bytes', '209715200'::jsonb,
   'ITS-101: storage each person may use for their uploads (photos, collection backgrounds, posts), in bytes. Per-person overrides: public.user_upload_quotas.'),
  ('upload_card_quota_bytes', '5242880'::jsonb,
   'ITS-101: storage the photos of one card (one collection item) may use, in bytes.'),
  ('upload_quota_warn_percent', '80'::jsonb,
   'ITS-101: the app warns once someone has used this share of their upload storage.')
on conflict (key) do nothing;

create or replace function public.platform_setting_bigint(p_key text, p_default bigint)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select (value #>> '{}')::bigint from public.platform_settings where key = p_key), p_default);
$$;

revoke all on function public.platform_setting_bigint(text, bigint) from public, anon, authenticated;

-- ── Per-person overrides ───────────────────────────────────────────────────────────────────
create table if not exists public.user_upload_quotas (
  user_id uuid primary key references auth.users(id) on delete cascade,
  quota_bytes bigint not null check (quota_bytes >= 0),
  reason text,
  set_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.user_upload_quotas enable row level security;
-- No policies: read and written only through the functions below.
revoke all on public.user_upload_quotas from anon, authenticated;

-- ── Usage and limit ────────────────────────────────────────────────────────────────────────
/** Bytes and files stored under someone's upload folder, not counting their avatar. */
create or replace function public._upload_usage(p_user uuid)
returns table (used_bytes bigint, file_count integer)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint, count(*)::integer
    from storage.objects o
   where o.bucket_id = 'images'
     and o.name like 'user-uploads/' || p_user::text || '/%'
     and o.name not like 'user-uploads/' || p_user::text || '/avatar/%';
$$;

/** Someone's limit: their override, else the platform default. */
create or replace function public._upload_quota(p_user uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select q.quota_bytes from public.user_upload_quotas q where q.user_id = p_user),
    public.platform_setting_bigint('upload_quota_bytes', 209715200)
  );
$$;

/**
 * The folder under someone's uploads that holds one card's photos: the third path segment when
 * it isn't one of the other upload folders (avatar, collection backgrounds, posts). Null for
 * anything else.
 */
create or replace function public._upload_card_folder(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when (storage.foldername(p_name))[1] = 'user-uploads'
     and array_length(storage.foldername(p_name), 1) = 3
     and (storage.foldername(p_name))[3] not in ('avatar', 'collections', 'posts')
    then (storage.foldername(p_name))[3]
  end;
$$;

/** Bytes stored for one card's photos (`p_folder` is its folder, the collection item id). */
create or replace function public._card_upload_usage(p_user uuid, p_folder text)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint
    from storage.objects o
   where o.bucket_id = 'images'
     and o.name like 'user-uploads/' || p_user::text || '/' || p_folder || '/%';
$$;

/**
 * Whether the signed-in person may store another file at `p_name` (the storage insert policy's
 * check). Takes no user id, so nobody can ask about someone else's usage.
 */
create or replace function public._upload_allowed(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
     and (
       (storage.foldername(p_name))[3] = 'avatar'
       or (
         (select u.used_bytes from public._upload_usage(auth.uid()) u) < public._upload_quota(auth.uid())
         and (
           public._upload_card_folder(p_name) is null
           or public._card_upload_usage(auth.uid(), public._upload_card_folder(p_name))
              < public.platform_setting_bigint('upload_card_quota_bytes', 5242880)
         )
       )
     );
$$;

revoke all on function public._upload_usage(uuid) from public, anon, authenticated;
revoke all on function public._upload_quota(uuid) from public, anon, authenticated;
revoke all on function public._card_upload_usage(uuid, text) from public, anon, authenticated;
revoke all on function public._upload_allowed(text) from public, anon;
-- The storage policy runs as the uploader, so they need to be able to call the check.
grant execute on function public._upload_allowed(text) to authenticated;

/** The signed-in person's usage, for Settings and the pre-upload check. */
create or replace function public.my_upload_usage()
returns table (used_bytes bigint, quota_bytes bigint, file_count integer, warn_percent integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  return query
    select u.used_bytes, public._upload_quota(v_uid), u.file_count,
           public.platform_setting_int('upload_quota_warn_percent', 80)
      from public._upload_usage(v_uid) u;
end;
$$;

revoke all on function public.my_upload_usage() from public, anon;
grant execute on function public.my_upload_usage() to authenticated;

/** One of the signed-in person's cards: bytes its photos use and the per-card limit. */
create or replace function public.my_card_upload_usage(p_collection_item_id uuid)
returns table (used_bytes bigint, quota_bytes bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  return query
    select public._card_upload_usage(v_uid, p_collection_item_id::text),
           public.platform_setting_bigint('upload_card_quota_bytes', 5242880);
end;
$$;

revoke all on function public.my_card_upload_usage(uuid) from public, anon;
grant execute on function public.my_card_upload_usage(uuid) to authenticated;

-- ── Enforcement ────────────────────────────────────────────────────────────────────────────
drop policy if exists "user_uploads_owner_write" on storage.objects;
create policy "user_uploads_owner_write"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'images'
    and (storage.foldername(name))[1] = 'user-uploads'
    and (storage.foldername(name))[2] = auth.uid()::text
    and public._upload_allowed(name)
  );

-- ── Admin console ──────────────────────────────────────────────────────────────────────────
/** The people using the most upload storage, with their limit. */
create or replace function admin.list_upload_usage(p_limit integer default 50)
returns table (
  user_id uuid,
  user_email text,
  used_bytes bigint,
  file_count integer,
  quota_bytes bigint,
  has_override boolean,
  override_reason text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform admin._require_role('ops');
  return query
    with usage as (
      select (storage.foldername(o.name))[2] as uid,
             sum((o.metadata ->> 'size')::bigint)::bigint as bytes,
             count(*)::integer as files
        from storage.objects o
       where o.bucket_id = 'images' and o.name like 'user-uploads/%'
         and (storage.foldername(o.name))[3] is distinct from 'avatar'
       group by 1
    )
    select u.id, u.email::text, us.bytes, us.files, public._upload_quota(u.id),
           q.user_id is not null, q.reason
      from usage us
      join auth.users u on u.id::text = us.uid
      left join public.user_upload_quotas q on q.user_id = u.id
     order by us.bytes desc nulls last
     limit least(greatest(coalesce(p_limit, 50), 1), 500);
end;
$$;

/** Sets someone's limit, or clears their override with p_quota_bytes = null. Audited. */
create or replace function admin.set_upload_quota(
  p_user uuid,
  p_quota_bytes bigint,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := admin._require_role('ops');
  v_before jsonb;
begin
  if not exists (select 1 from auth.users where id = p_user) then
    raise exception 'user not found' using errcode = 'P0002';
  end if;
  if p_quota_bytes is not null and p_quota_bytes < 0 then
    raise exception 'quota must be zero or more bytes' using errcode = '22023';
  end if;

  select to_jsonb(q) - 'user_id' into v_before from public.user_upload_quotas q where q.user_id = p_user;

  if p_quota_bytes is null then
    delete from public.user_upload_quotas where user_id = p_user;
  else
    insert into public.user_upload_quotas (user_id, quota_bytes, reason, set_by, updated_at)
    values (p_user, p_quota_bytes, nullif(trim(p_reason), ''), v_actor, now())
    on conflict (user_id) do update
      set quota_bytes = excluded.quota_bytes, reason = excluded.reason,
          set_by = excluded.set_by, updated_at = now();
  end if;

  perform admin._audit(
    'upload_quota.set', 'user', p_user::text, v_before,
    case when p_quota_bytes is null then null
         else jsonb_build_object('quota_bytes', p_quota_bytes, 'reason', nullif(trim(p_reason), '')) end
  );
end;
$$;

revoke all on function admin.list_upload_usage(integer) from public, anon;
revoke all on function admin.set_upload_quota(uuid, bigint, text) from public, anon;
grant execute on function admin.list_upload_usage(integer) to authenticated;
grant execute on function admin.set_upload_quota(uuid, bigint, text) to authenticated;
