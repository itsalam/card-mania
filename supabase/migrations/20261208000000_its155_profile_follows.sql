-- Profile follows (ITS-155).
--
-- seller_follows (20260910000000) already lets anyone follow anyone: nothing checks that the
-- followed user sells, so it serves profile follows as is. What was missing:
--   • counts other people can read: RLS only shows a user their own follow rows
--   • a notification to the person followed
--
-- get_follow_counts() returns only numbers and the caller's own state, never who follows whom.

-- ── Counts ──────────────────────────────────────────────────────────────────────────────────

-- Followers and following for any user, plus whether the caller follows them.
create or replace function public.get_follow_counts(p_user_id uuid)
returns table (followers bigint, following bigint, is_following boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select count(*) from public.seller_follows f where f.seller_id = p_user_id),
    (select count(*) from public.seller_follows f where f.follower_id = p_user_id),
    exists (select 1 from public.seller_follows f
             where f.follower_id = auth.uid() and f.seller_id = p_user_id);
$$;

revoke all on function public.get_follow_counts(uuid) from public;
grant execute on function public.get_follow_counts(uuid) to anon, authenticated;

-- "following" counts scan by follower_id; the primary key (follower_id, seller_id) covers it.

-- ── Notification ────────────────────────────────────────────────────────────────────────────

-- Tells the followed user who followed them. A follow, unfollow and re-follow within a day
-- sends one notification, not one per tap.
create or replace function public.notify_new_follower()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if exists (
    select 1 from public.notifications n
     where n.user_id = new.seller_id
       and n.type = 'new_follower'
       and n.payload @> jsonb_build_object('follower_id', new.follower_id)
       and n.created_at > now() - interval '24 hours'
  ) then
    return new;
  end if;

  select coalesce(nullif(up.display_name, ''), '@' || up.username, 'A collector')
    into v_name
    from public.user_profile up
   where up.user_id = new.follower_id;

  insert into public.notifications (user_id, type, category, priority, title, body, action_url, payload)
  values (new.seller_id, 'new_follower', 'social', 'normal',
          'New follower',
          coalesce(v_name, 'A collector') || ' started following you.',
          '/user/' || new.follower_id,
          jsonb_build_object('follower_id', new.follower_id));
  return new;
end;
$$;

revoke all on function public.notify_new_follower() from public, anon, authenticated;

drop trigger if exists seller_follows_notify on public.seller_follows;
create trigger seller_follows_notify
  after insert on public.seller_follows
  for each row execute function public.notify_new_follower();
