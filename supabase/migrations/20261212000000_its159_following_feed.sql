-- Following feed (ITS-159).
--
--   • get_posts() gains p_following: posts by the people the caller follows, plus their own,
--     newest first. Same row shape as a profile's posts, so the app renders them the same way.
--   • The attached card's "for sale" now also needs the seller's storefront to be listed, the
--     same rule create_offer() applies; otherwise a post could offer a Buy button that fails.
--   • A "Following" section on Home, right after Wishlist Hits.

drop function if exists public.get_posts(uuid, uuid, timestamptz, int);

create function public.get_posts(
  p_user_id uuid default null,
  p_post_id uuid default null,
  p_before timestamptz default null,
  p_limit int default 30,
  p_following boolean default false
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
      -- For sale: a listed storefront holds the item and copies are left (create_offer's rule).
      'for_sale', coalesce(listed.ok and ci.quantity - ci.held_quantity > 0, false),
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
  left join lateral (
    select coalesce(c.is_storefront, false) and exists (
      select 1 from public.storefronts sf
       where sf.user_id = ci.user_id and sf.is_listed and c.id = any (sf.collection_ids)
    ) as ok
  ) listed on true
  where (p_post_id is null or p.id = p_post_id)
    and (p_user_id is null or p.user_id = p_user_id)
    and (p_post_id is not null or p_user_id is not null or p_following)
    and (not p_following or (
      auth.uid() is not null and (
        p.user_id = auth.uid()
        or exists (select 1 from public.seller_follows f
                    where f.follower_id = auth.uid() and f.seller_id = p.user_id))))
    and (p_before is null or p.created_at < p_before)
  order by p.created_at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 100);
$$;

revoke all on function public.get_posts(uuid, uuid, timestamptz, int, boolean) from public;
grant execute on function public.get_posts(uuid, uuid, timestamptz, int, boolean)
  to anon, authenticated;

-- The feed reads posts by author, newest first: posts_user_created_idx (ITS-157) covers it.

-- ── Home section ────────────────────────────────────────────────────────────────────────────

-- Right after Wishlist Hits: everything at or after its slot moves down one.
do $$
declare
  v_after int;
begin
  if exists (select 1 from public.home_feed_section_meta where key = 'following') then
    return;
  end if;
  select coalesce((select sort_order from public.home_feed_section_meta
                    where key = 'wishlist_hits'), 0) into v_after;
  update public.home_feed_section_meta set sort_order = sort_order + 1
   where sort_order > v_after;
  insert into public.home_feed_section_meta (key, title, icon, sort_order, result_limit, layout)
  values ('following', 'Following', 'users', v_after + 1, 10, '{}'::jsonb);
end $$;
