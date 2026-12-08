-- ITS-183: server-side marketplace filters, sorting and pagination.
--
-- The Market tab used to filter about 60 cached section items on the device (sport, set,
-- graded/ungraded). search_marketplace_listings() filters every listed item on the server, over
-- the same base query the sections use (_marketplace_base_listings), and adds:
--   * player (cards.player, falling back to the card name, which carries it)
--   * year (cards.year, falling back to release_date)
--   * grading company and minimum grade value
--   * serial-numbered copies only (collection_items.serial_number, ITS-137)
--   * price range on the price the buyer pays: the asking price, else market value (cents)
--   * distance from the viewer, in km
-- Results are paginated (limit/offset) and carry total_count for "Show N listings".
--
-- Distance privacy (ITS-156): precise coordinates live in user_profile.preferences.location and
-- are private. Only sellers who show their city on their profile (user_profile.location set)
-- can match a distance filter, and the result never includes a distance or coordinates.

-- A card's year: cards.year, else the release date, else a 4-digit year in the set name or the
-- card name ("2017 Panini Donruss Football"). cards.year is only filled for some cards.
create or replace function public.card_year(p_year integer, p_release date, p_set text, p_name text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    p_year,
    extract(year from p_release)::integer,
    substring(p_set  from '(?:^|\D)((?:19|20)\d{2})(?:\D|$)')::integer,
    substring(p_name from '(?:^|\D)((?:19|20)\d{2})(?:\D|$)')::integer
  );
$$;

create or replace function public.search_marketplace_listings(
  p_genres          text[]  default null,
  p_sets            text[]  default null,
  p_grading         text    default 'all',     -- all | graded | ungraded
  p_companies       text[]  default null,      -- grading company slugs, e.g. {psa,bgs}
  p_grade_min       numeric default null,
  p_player          text    default null,
  p_year_min        integer default null,
  p_year_max        integer default null,
  p_serial_only     boolean default false,
  p_price_min_cents integer default null,
  p_price_max_cents integer default null,
  p_within_km       integer default null,
  p_sort            text    default 'newest',  -- newest | price_asc | price_desc | popular
  p_limit           integer default 30,
  p_offset          integer default 0
)
returns table (
  collection_item_id uuid,
  collection_id uuid,
  storefront_id uuid,
  seller_id uuid,
  seller_username text,
  seller_display_name text,
  seller_avatar_url text,
  item_kind public.item_kind,
  ref_id uuid,
  grade_condition_id uuid,
  grading_company text,
  quantity integer,
  variants text[],
  listed_at timestamptz,
  name text,
  set_name text,
  latest_price numeric,
  grades_prices jsonb,
  genre text,
  front_id text,
  back_id text,
  price_key text,
  market_value integer,
  popularity_score numeric,
  sealed boolean,
  asking_price_cents integer,
  player text,
  year integer,
  serial_number text,
  grade_value numeric,
  price_cents integer,
  total_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with
  me as (
    select (up.preferences -> 'location' ->> 'latitude')::float8  as lat,
           (up.preferences -> 'location' ->> 'longitude')::float8 as lng
    from public.user_profile up
    where up.user_id = auth.uid()
  ),
  listing_rows as (
    select
      b.*,
      c.player,
      public.card_year(c.year, c.release_date, c.set_name, c.name) as year,
      ci.serial_number,
      gcnd.grade_value,
      coalesce(gco.slug, lower(b.grading_company))                  as company_slug,
      case when coalesce(b.asking_price_cents, 0) > 0 then b.asking_price_cents
           else greatest(0, coalesce(b.market_value, 0)) end         as price_cents,
      ci.created_at                                                  as item_created_at,
      sp.location                                                    as seller_shown_location,
      (sp.preferences -> 'location' ->> 'latitude')::float8          as s_lat,
      (sp.preferences -> 'location' ->> 'longitude')::float8         as s_lng
    from public._marketplace_base_listings() b
    join public.collection_items ci on ci.id = b.collection_item_id
    left join public.cards c
      on b.item_kind = 'card'::public.item_kind and c.id = b.ref_id
    left join public.grade_conditions gcnd on gcnd.id = b.grade_condition_id
    left join public.grading_companies gco on gco.id = gcnd.company_id
    left join public.user_profile sp on sp.user_id = b.seller_id
  ),
  filtered as (
    select r.*
    from listing_rows r
    left join me on true
    where (coalesce(cardinality(p_genres), 0) = 0 or r.genre = any (p_genres))
      and (coalesce(cardinality(p_sets), 0) = 0 or r.set_name = any (p_sets))
      and (coalesce(p_grading, 'all') = 'all'
           or (p_grading = 'graded'   and r.grading_company is not null)
           or (p_grading = 'ungraded' and r.grading_company is null))
      and (coalesce(cardinality(p_companies), 0) = 0 or r.company_slug = any (p_companies))
      and (p_grade_min is null or r.grade_value >= p_grade_min)
      and (nullif(btrim(p_player), '') is null
           or coalesce(r.player, r.name) ilike '%' || public.like_escape(btrim(p_player)) || '%')
      and (p_year_min is null or r.year >= p_year_min)
      and (p_year_max is null or r.year <= p_year_max)
      and (not coalesce(p_serial_only, false) or r.serial_number is not null)
      and (p_price_min_cents is null or r.price_cents >= p_price_min_cents)
      and (p_price_max_cents is null or r.price_cents <= p_price_max_cents)
      and (p_within_km is null or (
            r.seller_shown_location is not null
            and me.lat is not null and r.s_lat is not null
            and 2 * 6371 * asin(sqrt(
                  power(sin(radians(r.s_lat - me.lat) / 2), 2)
                + cos(radians(me.lat)) * cos(radians(r.s_lat))
                  * power(sin(radians(r.s_lng - me.lng) / 2), 2)
                )) <= p_within_km
          ))
  )
  select
    f.collection_item_id, f.collection_id, f.storefront_id, f.seller_id, f.seller_username,
    f.seller_display_name, f.seller_avatar_url, f.item_kind, f.ref_id, f.grade_condition_id,
    f.grading_company, f.quantity, f.variants, f.listed_at, f.name, f.set_name, f.latest_price,
    f.grades_prices, f.genre, f.front_id, f.back_id, f.price_key, f.market_value,
    f.popularity_score, f.sealed, f.asking_price_cents,
    f.player, f.year, f.serial_number, f.grade_value, f.price_cents,
    count(*) over () as total_count
  from filtered f
  order by
    case when p_sort = 'price_asc'  then f.price_cents end asc,
    case when p_sort = 'price_desc' then f.price_cents end desc,
    case when p_sort = 'popular'    then f.popularity_score end desc nulls last,
    f.item_created_at desc,
    f.collection_item_id
  limit least(greatest(coalesce(p_limit, 30), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke all on function public.search_marketplace_listings(
  text[], text[], text, text[], numeric, text, integer, integer, boolean, integer, integer,
  integer, text, integer, integer
) from public, anon;
grant execute on function public.search_marketplace_listings(
  text[], text[], text, text[], numeric, text, integer, integer, boolean, integer, integer,
  integer, text, integer, integer
) to authenticated;

-- Option lists for the filter sheet, from every listed item (not just the cached sections).
create or replace function public.get_marketplace_filter_options()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with listing_rows as (
    select b.genre, b.set_name,
           public.card_year(c.year, c.release_date, c.set_name, c.name) as year,
           coalesce(gco.slug, lower(b.grading_company))                  as company_slug
    from public._marketplace_base_listings() b
    left join public.cards c
      on b.item_kind = 'card'::public.item_kind and c.id = b.ref_id
    left join public.grade_conditions gcnd on gcnd.id = b.grade_condition_id
    left join public.grading_companies gco on gco.id = gcnd.company_id
  )
  select jsonb_build_object(
    'genres', coalesce((
      select jsonb_agg(jsonb_build_object('value', genre, 'count', n) order by n desc, genre)
      from (select genre, count(*) as n from listing_rows where genre is not null group by genre) g
    ), '[]'::jsonb),
    'sets', coalesce((
      select jsonb_agg(jsonb_build_object('value', set_name, 'count', n) order by n desc, set_name)
      from (select set_name, count(*) as n from listing_rows where set_name is not null group by set_name) s
    ), '[]'::jsonb),
    'companies', coalesce((
      select jsonb_agg(jsonb_build_object('value', company_slug, 'count', n) order by n desc, company_slug)
      from (select company_slug, count(*) as n from listing_rows where company_slug is not null group by company_slug) co
    ), '[]'::jsonb),
    'year_min', (select min(year) from listing_rows),
    'year_max', (select max(year) from listing_rows)
  );
$$;

revoke all on function public.get_marketplace_filter_options() from public, anon;
grant execute on function public.get_marketplace_filter_options() to authenticated;
