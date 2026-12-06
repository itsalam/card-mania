-- Likes and comments on posts (ITS-158).
--
--   • post_likes / post_comments are public to read, like posts.
--   • Likes are toggled with toggle_post_like(); comments are added with add_post_comment()
--     and deleted by their author or by the post's author.
--   • get_posts() now also returns like and comment counts, and whether the caller liked it.
--   • The post's author is notified ('social' category, so push follows their preferences):
--     once per person per post for likes, and for every comment. Nobody is notified about
--     their own likes or comments.

-- ── Tables ──────────────────────────────────────────────────────────────────────────────────

create table if not exists public.post_likes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists post_likes_user_idx on public.post_likes (user_id);

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  -- clock_timestamp(): comments added in one transaction still keep their order.
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists post_comments_post_created_idx
  on public.post_comments (post_id, created_at);
create index if not exists post_comments_user_idx on public.post_comments (user_id);

alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;

drop policy if exists post_likes_public_read on public.post_likes;
create policy post_likes_public_read on public.post_likes
  for select to anon, authenticated using (true);

drop policy if exists post_comments_public_read on public.post_comments;
create policy post_comments_public_read on public.post_comments
  for select to anon, authenticated using (true);

-- The comment's author, or the author of the post it's on.
drop policy if exists post_comments_delete on public.post_comments;
create policy post_comments_delete on public.post_comments
  for delete to authenticated using (
    user_id = (select auth.uid())
    or exists (select 1 from public.posts p
                where p.id = post_comments.post_id and p.user_id = (select auth.uid()))
  );

-- Writes go through the functions below.
revoke insert, update, delete on public.post_likes from anon, authenticated;
revoke insert, update on public.post_comments from anon, authenticated;

-- ── Notifications ───────────────────────────────────────────────────────────────────────────

-- "Zzyx Alpha", "@zzyx", or "A collector".
create or replace function public.social_display_name(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select coalesce(nullif(up.display_name, ''), '@' || nullif(up.username, ''))
       from public.user_profile up where up.user_id = p_user_id),
    'A collector');
$$;
revoke all on function public.social_display_name(uuid) from public, anon, authenticated;

-- ── Likes ───────────────────────────────────────────────────────────────────────────────────

create or replace function public.toggle_post_like(p_post_id uuid)
returns table (liked boolean, like_count bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_liked boolean;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  select p.user_id into v_owner from public.posts p where p.id = p_post_id;
  if v_owner is null then
    raise exception 'Post not found' using errcode = 'P0002';
  end if;

  delete from public.post_likes l where l.post_id = p_post_id and l.user_id = v_uid;
  v_liked := not found;
  if v_liked then
    insert into public.post_likes (post_id, user_id) values (p_post_id, v_uid);

    -- Once per person per post: unliking and liking again doesn't notify twice.
    if v_owner <> v_uid and not exists (
      select 1 from public.notifications n
       where n.user_id = v_owner and n.type = 'post_like'
         and n.payload @> jsonb_build_object('post_id', p_post_id, 'liker_id', v_uid)
    ) then
      insert into public.notifications (user_id, type, category, priority, title, body, action_url, payload)
      values (v_owner, 'post_like', 'social', 'low', 'New like',
              public.social_display_name(v_uid) || ' liked your post.',
              '/post/' || p_post_id,
              jsonb_build_object('post_id', p_post_id, 'liker_id', v_uid));
    end if;
  end if;

  return query
    select v_liked, (select count(*) from public.post_likes l where l.post_id = p_post_id);
end;
$$;

revoke all on function public.toggle_post_like(uuid) from public, anon;
grant execute on function public.toggle_post_like(uuid) to authenticated;

-- ── Comments ────────────────────────────────────────────────────────────────────────────────

create or replace function public.add_post_comment(p_post_id uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_body text := btrim(coalesce(p_body, ''));
  v_owner uuid;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if v_body = '' then
    raise exception 'Write a comment first' using errcode = '22023';
  end if;
  if char_length(v_body) > 1000 then
    raise exception 'Comment is too long' using errcode = '22001';
  end if;
  select p.user_id into v_owner from public.posts p where p.id = p_post_id;
  if v_owner is null then
    raise exception 'Post not found' using errcode = 'P0002';
  end if;

  insert into public.post_comments (post_id, user_id, body)
  values (p_post_id, v_uid, v_body)
  returning id into v_id;

  if v_owner <> v_uid then
    insert into public.notifications (user_id, type, category, priority, title, body, action_url, payload)
    values (v_owner, 'post_comment', 'social', 'normal', 'New comment',
            public.social_display_name(v_uid) || ' commented: “'
              || case when char_length(v_body) > 80 then left(v_body, 79) || '…' else v_body end
              || '”',
            '/post/' || p_post_id,
            jsonb_build_object('post_id', p_post_id, 'comment_id', v_id, 'commenter_id', v_uid));
  end if;

  return v_id;
end;
$$;

revoke all on function public.add_post_comment(uuid, text) from public, anon;
grant execute on function public.add_post_comment(uuid, text) to authenticated;

-- A post's comments, oldest first, with each author's name and photo.
create or replace function public.get_post_comments(
  p_post_id uuid,
  p_after timestamptz default null,
  p_limit int default 50
)
returns table (id uuid, user_id uuid, body text, created_at timestamptz, author jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.user_id, c.body, c.created_at,
         jsonb_build_object('username', up.username, 'display_name', up.display_name,
                            'avatar_url', up.avatar_url)
    from public.post_comments c
    left join public.user_profile up on up.user_id = c.user_id
   where c.post_id = p_post_id
     and (p_after is null or c.created_at > p_after)
   order by c.created_at, c.id
   limit least(greatest(coalesce(p_limit, 50), 1), 200);
$$;

revoke all on function public.get_post_comments(uuid, timestamptz, int) from public;
grant execute on function public.get_post_comments(uuid, timestamptz, int) to anon, authenticated;

-- ── Posts, now with counts ──────────────────────────────────────────────────────────────────

drop function if exists public.get_posts(uuid, uuid, timestamptz, int);

create function public.get_posts(
  p_user_id uuid default null,
  p_post_id uuid default null,
  p_before timestamptz default null,
  p_limit int default 30
)
returns table (
  id uuid,
  user_id uuid,
  caption text,
  created_at timestamptz,
  author jsonb,
  images jsonb,
  card jsonb,
  like_count bigint,
  comment_count bigint,
  liked_by_me boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id, p.user_id, p.caption, p.created_at,
    jsonb_build_object('username', up.username, 'display_name', up.display_name,
                       'avatar_url', up.avatar_url),
    coalesce((select jsonb_agg(jsonb_build_object('path', i.storage_path, 'width', i.width,
                                                  'height', i.height) order by i.position)
                from public.post_images i where i.post_id = p.id), '[]'::jsonb),
    case when cd.id is null then null else jsonb_build_object(
      'card_id', cd.id,
      'name', cd.name,
      'set_name', cd.set_name,
      'grade_label', p.grade_label,
      -- For sale: the item is a storefront listing with copies left.
      'for_sale', coalesce(c.is_storefront and ci.quantity - ci.held_quantity > 0, false),
      'asking_price_cents', case when c.is_storefront then ci.asking_price_cents end,
      'listing_item_id', case when c.is_storefront then ci.id end,
      'listing_collection_id', case when c.is_storefront then c.id end
    ) end,
    (select count(*) from public.post_likes l where l.post_id = p.id),
    (select count(*) from public.post_comments pc where pc.post_id = p.id),
    exists (select 1 from public.post_likes l where l.post_id = p.id and l.user_id = auth.uid())
  from public.posts p
  left join public.user_profile up on up.user_id = p.user_id
  left join public.cards cd on cd.id = p.card_id
  left join public.collection_items ci on ci.id = p.collection_item_id
  left join public.collections c on c.id = ci.collection_id
  where (p_post_id is null or p.id = p_post_id)
    and (p_user_id is null or p.user_id = p_user_id)
    and (p_post_id is not null or p_user_id is not null)
    and (p_before is null or p.created_at < p_before)
  order by p.created_at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 100);
$$;

revoke all on function public.get_posts(uuid, uuid, timestamptz, int) from public;
grant execute on function public.get_posts(uuid, uuid, timestamptz, int) to anon, authenticated;
