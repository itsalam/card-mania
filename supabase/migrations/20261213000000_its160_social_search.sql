-- ITS-160: native search for people, collections and storefronts.
--
-- Three read-only RPCs back the People / Collections / Shops tabs of the app's search screen.
-- Each takes the typed text and returns the best matches first; with no text it returns
-- suggestions instead (followed people and sellers, recent public collections, recently listed
-- shops), so a tab is never empty before you type.
--
-- They're security definer so they can count followers and peek at items without loosening
-- RLS, and they only ever return what's already public: profiles (readable by any signed-in
-- user), collections marked Public, and listed storefronts' in-stock items.

-- Escapes LIKE wildcards so a search for "user_1" doesn't treat "_" as "any character".
create or replace function public.like_escape(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select replace(replace(replace(coalesce(p, ''), '\', '\\'), '%', '\%'), '_', '\_');
$$;

-- ── People ──────────────────────────────────────────────────────────────────────────────────

-- Matches handle or display name (a leading "@" is ignored). Exact handle first, then
-- prefix matches, then the rest, each by follower count. Never returns the caller.
create or replace function public.search_people(p_q text default '', p_limit integer default 20)
returns table (
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  is_seller boolean,
  follower_count bigint,
  is_following boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with q as (
    select nullif(ltrim(btrim(coalesce(p_q, '')), '@'), '') as raw
  ),
  pat as (
    select raw,
           '%' || public.like_escape(raw) || '%' as contains,
           public.like_escape(raw) || '%' as prefix
      from q
  ),
  people as (
    select up.user_id, up.username, up.display_name, up.avatar_url, up.is_seller,
           (select count(*) from public.seller_follows f where f.seller_id = up.user_id) as follower_count,
           case
             when pat.raw is null then 2
             when lower(up.username) = lower(pat.raw) then 0
             when up.username ilike pat.prefix or up.display_name ilike pat.prefix then 1
             else 2
           end as rank
      from public.user_profile up, pat
     where up.username is not null
       and up.user_id is distinct from auth.uid()
       and (pat.raw is null
            or up.username ilike pat.contains
            or up.display_name ilike pat.contains)
  )
  select p.user_id, p.username, p.display_name, p.avatar_url, p.is_seller, p.follower_count,
         exists (select 1 from public.seller_follows f
                  where f.follower_id = auth.uid() and f.seller_id = p.user_id)
    from people p, pat
   -- Suggestions (no text): only people worth suggesting, followed or selling.
   where pat.raw is not null or p.follower_count > 0 or p.is_seller
   order by p.rank, p.follower_count desc, p.username
   limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

-- ── Collections ─────────────────────────────────────────────────────────────────────────────

-- Public collections (the ones on profiles' Collections tab: not shop, Selling or Wishlist),
-- matched on name, description or the owner's name. Up to three card ids for thumbnails.
create or replace function public.search_collections(p_q text default '', p_limit integer default 20)
returns table (
  collection_id uuid,
  name text,
  description text,
  accent_color text,
  owner_id uuid,
  owner_username text,
  owner_display_name text,
  owner_avatar_url text,
  item_count bigint,
  preview_card_ids uuid[]
)
language sql
stable
security definer
set search_path = ''
as $$
  with q as (
    select nullif(btrim(coalesce(p_q, '')), '') as raw
  ),
  pat as (
    select raw,
           '%' || public.like_escape(raw) || '%' as contains,
           public.like_escape(raw) || '%' as prefix
      from q
  ),
  cols as (
    select c.id, c.name, c.description, c.accent_color, c.created_at,
           up.user_id, up.username, up.display_name, up.avatar_url,
           (select count(*) from public.collection_items ci
             where ci.collection_id = c.id and ci.quantity > 0) as item_count,
           array(select ci.ref_id from public.collection_items ci
                  where ci.collection_id = c.id and ci.quantity > 0 and ci.item_kind = 'card'
                  order by ci.position, ci.created_at
                  limit 3) as preview_card_ids,
           case
             when pat.raw is null then 2
             when c.name ilike pat.prefix then 0
             when c.name ilike pat.contains then 1
             else 2
           end as rank
      from public.collections c
      join public.user_profile up on up.user_id = c.user_id
      cross join pat
     where c.visibility = 'public'
       and coalesce(c.is_storefront, false) = false
       and coalesce(c.is_selling, false) = false
       and coalesce(c.is_wishlist, false) = false
       and (pat.raw is null
            or c.name ilike pat.contains
            or c.description ilike pat.contains
            or up.username ilike pat.contains
            or up.display_name ilike pat.contains)
  )
  select id, name, description, accent_color, user_id, username, display_name, avatar_url,
         item_count, preview_card_ids
    from cols
   where item_count > 0
   order by rank, item_count desc, created_at desc
   limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

-- ── Shops ───────────────────────────────────────────────────────────────────────────────────

-- Listed storefronts with something in stock, matched on the shop's title, description, tags,
-- collection names, the seller's name, or the name of a card it has in stock. matched_item_count says how many
-- in-stock cards matched, so "Charizard" can show "3 matching cards".
create or replace function public.search_storefronts(p_q text default '', p_limit integer default 20)
returns table (
  storefront_id uuid,
  seller_id uuid,
  seller_username text,
  seller_display_name text,
  seller_avatar_url text,
  title text,
  item_count bigint,
  matched_item_count bigint,
  preview_card_ids uuid[]
)
language sql
stable
security definer
set search_path = ''
as $$
  with q as (
    select nullif(btrim(coalesce(p_q, '')), '') as raw
  ),
  pat as (
    select raw,
           '%' || public.like_escape(raw) || '%' as contains,
           public.like_escape(raw) || '%' as prefix
      from q
  ),
  stock as (
    select sf.id as storefront_id, ci.ref_id as card_id, ci.position, ci.created_at, card.name,
           col.name as collection_name
      from public.storefronts sf
      join public.collections col
        on col.id = any (sf.collection_ids)
       and coalesce(col.is_storefront, false) = true
      join public.collection_items ci
        on ci.collection_id = col.id
       and ci.quantity > ci.held_quantity
       and ci.item_kind = 'card'
      left join public.cards card on card.id = ci.ref_id
     where sf.is_listed = true
  ),
  shops as (
    select sf.id, sf.title, sf.listed_at, up.user_id, up.username, up.display_name, up.avatar_url,
           count(s.card_id) as item_count,
           count(s.card_id) filter (where pat.raw is not null and s.name ilike pat.contains)
             as matched_item_count,
           (pat.raw is not null and (
              up.username ilike pat.contains
              or up.display_name ilike pat.contains
              or sf.title ilike pat.contains
              or sf.description ilike pat.contains
              or exists (select 1 from unnest(sf.tags) t where t ilike pat.contains)
              or bool_or(s.collection_name ilike pat.contains)
           )) as shop_matched,
           (pat.raw is not null and (up.username ilike pat.prefix or up.display_name ilike pat.prefix
                                     or sf.title ilike pat.prefix)) as prefix_matched,
           -- Matching cards first in the thumbnails, so the result shows why it matched.
           (array_agg(s.card_id order by (pat.raw is not null and s.name ilike pat.contains) desc,
                                         s.position, s.created_at))[1:3] as preview_card_ids,
           pat.raw
      from public.storefronts sf
      join public.user_profile up on up.user_id = sf.user_id
      join stock s on s.storefront_id = sf.id
      cross join pat
     where sf.is_listed = true
     group by sf.id, up.user_id, pat.raw, pat.contains, pat.prefix
  )
  select id, user_id, username, display_name, avatar_url, title, item_count, matched_item_count,
         preview_card_ids
    from shops
   where raw is null or shop_matched or matched_item_count > 0
   order by prefix_matched desc, shop_matched desc, matched_item_count desc,
            listed_at desc nulls last
   limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

revoke all on function public.like_escape(text) from public, anon;
revoke all on function public.search_people(text, integer) from public, anon;
revoke all on function public.search_collections(text, integer) from public, anon;
revoke all on function public.search_storefronts(text, integer) from public, anon;
grant execute on function public.like_escape(text) to authenticated;
grant execute on function public.search_people(text, integer) to authenticated;
grant execute on function public.search_collections(text, integer) to authenticated;
grant execute on function public.search_storefronts(text, integer) to authenticated;

-- "contains" matches on handles and names can't use the btree on lower(username).
create index if not exists user_profile_username_trgm
  on public.user_profile using gin (username public.gin_trgm_ops);
create index if not exists user_profile_display_name_trgm
  on public.user_profile using gin (display_name public.gin_trgm_ops);
