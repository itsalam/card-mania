-- ITS-138: filters for a collection's cards (grade, category, listing status, value range), the
-- options and counts the filter sheet shows, and one search predicate shared by both.
--
-- Filters are a jsonb object; every key is optional and an empty or missing key doesn't filter:
--   grades     text[]  'raw', 'graded' and/or company slugs ('psa', 'bgs', ...); a copy matches
--                      any one of them
--   genres     text[]  cards.genre values
--   listing    text    'listed' or 'unlisted'
--   min_value  int     cents; copies with no price for their grade never match a value bound
--   max_value  int     cents
-- A card shows when any of its copies matches every filter. "Listed" means the copy is for
-- sale: a Vault/Selling mirror of a listing, or any copy in Selling or a storefront collection.

create or replace function public._card_search_match(p_search text, p_name text, p_set_name text)
returns boolean
language sql
stable
set search_path to 'public'
as $$
  select p_name % p_search
      or p_set_name % p_search
      or word_similarity(p_search, p_name)     > (select trgm_word_similarity_threshold from public.search_config where id = 1)
      or word_similarity(p_search, p_set_name) > (select trgm_word_similarity_threshold from public.search_config where id = 1)
$$;

-- Every copy in Selling or a storefront collection is for sale.
create or replace function public._collection_all_listed(p_collection_id uuid)
returns boolean
language sql
stable
set search_path to 'public'
as $$
  select coalesce((select col.is_selling or col.is_storefront from public.collections col where col.id = p_collection_id), false)
$$;

create or replace function public._collection_item_filter_match(
  p_filters jsonb,
  p_is_raw boolean,
  p_company text,
  p_genre text,
  p_value integer,
  p_listed boolean
)
returns boolean
language sql
immutable
set search_path to 'public'
as $$
  select
    (
      coalesce(jsonb_array_length(p_filters -> 'grades'), 0) = 0
      or (p_is_raw and p_filters -> 'grades' ? 'raw')
      or (not p_is_raw and p_filters -> 'grades' ? 'graded')
      or (not p_is_raw and p_company is not null and p_filters -> 'grades' ? p_company)
    )
    and (
      coalesce(jsonb_array_length(p_filters -> 'genres'), 0) = 0
      or (p_genre is not null and p_filters -> 'genres' ? p_genre)
    )
    and (
      coalesce(p_filters ->> 'listing', '') = ''
      or (p_filters ->> 'listing' = 'listed' and p_listed)
      or (p_filters ->> 'listing' = 'unlisted' and not p_listed)
    )
    and (p_filters ->> 'min_value' is null or (p_value > 0 and p_value >= (p_filters ->> 'min_value')::int))
    and (p_filters ->> 'max_value' is null or (p_value > 0 and p_value <= (p_filters ->> 'max_value')::int))
$$;

drop function if exists public.collection_item_query(uuid, timestamptz, text, integer, boolean, integer, text, integer);
create function public.collection_item_query(p_collection_id uuid, p_page_param timestamp with time zone DEFAULT NULL::timestamp with time zone, p_search text DEFAULT NULL::text, p_page_size integer DEFAULT 20, p_group boolean DEFAULT false, p_page_position integer DEFAULT NULL::integer, p_sort text DEFAULT NULL::text, p_page_offset integer DEFAULT NULL::integer, p_filters jsonb DEFAULT NULL::jsonb)
 RETURNS TABLE(collection_item_id uuid, collection_id uuid, collection_ref uuid, user_id uuid, item_kind item_kind, ref_id uuid, grade_condition_id uuid, grading_company text, "position" integer, quantity integer, variants text[], created_at timestamp with time zone, updated_at timestamp with time zone, id uuid, name text, set_name text, latest_price numeric, grades_prices jsonb, genre text, last_updated timestamp with time zone, front_id text, back_id text, extras text[], price_key text, collection_item_value integer, primary_image_cache_id uuid, primary_image_storage_path text, primary_image_width integer, primary_image_height integer, sort_position integer, sort_created_at timestamp with time zone, held_quantity integer, asking_price_cents integer, mirror_of uuid, is_manual boolean, card_quantity integer, card_value bigint, card_single_grade boolean)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
with settings as (
    select case
             when p_page_offset is null then 'custom'
             else coalesce(
               p_sort,
               (select col.item_sort from public.collections col where col.id = p_collection_id),
               'custom')
           end as sort
),
raw as (
    select
        ci.id              as collection_item_id,
        ci.collection_id,
        ci.collection_ref,
        ci.user_id,
        ci.item_kind,
        ci.ref_id,
        ci.grade_condition_id,
        ci.grading_company,
        ci.position        as "position",
        ci.quantity,
        ci.held_quantity,
        ci.asking_price_cents,
        ci.mirror_of,
        ci.variants,
        ci.created_at,
        ci.updated_at,
        c.id,
        c.name,
        c.set_name,
        c.latest_price,
        c.grades_prices,
        c.genre,
        c.last_updated,
        c.front_id,
        c.back_id,
        c.extras,
        coalesce(c.is_manual, false) as is_manual,
        gc.slug            as filter_company,
        (ci.mirror_of is not null or (select public._collection_all_listed(p_collection_id))) as filter_listed,
        coalesce(public.grade_key(gc.slug, gcnd.grade_value), 'ungraded') as price_key,
        cii.image_cache_id as primary_image_cache_id,
        cii.storage_path   as primary_image_storage_path,
        cii.width          as primary_image_width,
        cii.height         as primary_image_height
    from
        public.collection_items ci
        left join public.cards c
            on ci.item_kind = 'card'::public.item_kind and ci.ref_id = c.id
        left join public.grade_conditions gcnd on gcnd.id = ci.grade_condition_id
        left join public.grading_companies gc  on gc.id  = gcnd.company_id
        left join public.collection_item_images cii
            on cii.collection_item_id = ci.id and cii.is_primary
    where
        ci.collection_id = p_collection_id
        and (
            p_search is null
            or p_search = ''
            or (ci.item_kind = 'card'::public.item_kind and public._card_search_match(p_search, c.name, c.set_name))
        )
),
valued as (
    select *, coalesce((grades_prices ->> price_key)::int, 0) as item_value
    from raw
),
-- ITS-138: the viewer's filters. Applied per copy, so a card shows if any copy matches.
matched as (
    select *
    from valued
    where public._collection_item_filter_match(
        p_filters, grade_condition_id is null, filter_company, genre, item_value, filter_listed)
),
base as (
    select
        v.*,
        max(v.created_at) over (partition by v.ref_id) as ref_latest_created_at,
        min(v.created_at) over (partition by v.ref_id) as ref_first_created_at,
        min(v."position") over (partition by v.ref_id) as ref_position,
        max(v.item_value) over (partition by v.ref_id) as ref_max_value,
        -- ITS-138: the card's copies (that match the filters) as a whole, for grid tiles.
        sum(v.quantity) over (partition by v.ref_id)::integer                as ref_quantity,
        sum(v.item_value::bigint * v.quantity) over (partition by v.ref_id)  as ref_total_value,
        (min(v.price_key) over (partition by v.ref_id)
          = max(v.price_key) over (partition by v.ref_id))                   as ref_single_grade,
        row_number() over (
            partition by v.ref_id
            order by v.created_at desc
        )                                                as ref_rownum
    from matched v
),
-- Scores only when sorting by popularity; otherwise an empty lookup.
pop as (
    select p.ref_id, p.score
    from public.card_popularity(
        case when (select sort from settings) = 'popular'
             then array(select distinct b.ref_id from base b where b.item_kind = 'card'::public.item_kind)
             else '{}'::uuid[] end
    ) p
),
keyed as (
    select
        b.*,
        case when p_group then b.ref_position else b."position" end                  as k_position,
        case when p_group then b.ref_latest_created_at else b.created_at end         as k_created_at,
        case when p_group then b.ref_first_created_at else b.created_at end          as k_first_created_at,
        -- 0 means no price for this grade: sort it last either way.
        nullif(case when p_group then b.ref_max_value else b.item_value end, 0)      as k_value,
        coalesce(pop.score, 0)                                                       as k_popularity
    from base b
    left join pop on pop.ref_id = b.ref_id
    where p_group = false or b.ref_rownum = 1
),
filtered as (
    select *
    from keyed
    where
        -- Legacy cursor paging (custom sort only).
        p_page_offset is not null
        or p_page_param is null
        or k_position > coalesce(p_page_position, 0)
        or (k_position = coalesce(p_page_position, 0) and k_created_at < p_page_param)
)
select
    r.collection_item_id,
    r.collection_id,
    r.collection_ref,
    r.user_id,
    r.item_kind,
    r.ref_id,
    r.grade_condition_id,
    r.grading_company,
    r."position",
    r.quantity,
    r.variants,
    r.created_at,
    r.updated_at,
    r.id,
    r.name,
    r.set_name,
    r.latest_price,
    r.grades_prices,
    r.genre,
    r.last_updated,
    r.front_id,
    r.back_id,
    r.extras,
    r.price_key,
    r.item_value as collection_item_value,
    r.primary_image_cache_id,
    r.primary_image_storage_path,
    r.primary_image_width,
    r.primary_image_height,
    r.k_position   as sort_position,
    r.k_created_at as sort_created_at,
    r.held_quantity,
    r.asking_price_cents,
    r.mirror_of,
    r.is_manual,
    r.ref_quantity     as card_quantity,
    r.ref_total_value  as card_value,
    r.ref_single_grade as card_single_grade
from filtered r
cross join settings s
order by
    case when s.sort = 'custom'     then r.k_position end asc,
    case when s.sort = 'oldest'     then r.k_first_created_at end asc,
    case when s.sort = 'price_desc' then r.k_value end desc nulls last,
    case when s.sort = 'price_asc'  then r.k_value end asc nulls last,
    case when s.sort = 'popular'    then r.k_popularity end desc,
    -- custom and newest, and the tie-break for everything else: newest first.
    r.k_created_at desc,
    r.ref_id,
    r.collection_item_id
limit coalesce(p_page_size, 20)
offset coalesce(p_page_offset, 0);
$function$;

grant execute on function public.collection_item_query(uuid, timestamptz, text, integer, boolean, integer, text, integer, jsonb)
  to anon, authenticated, service_role;

-- What the filter sheet offers for one collection, with card counts (cards, not copies, as the
-- grouped list shows them), and how many cards the current search + filters match.
create or replace function public.collection_item_facets(
  p_collection_id uuid,
  p_search text default null,
  p_filters jsonb default null
)
returns jsonb
language sql
stable
set search_path to 'public'
as $$
with copies as (
    select
        ci.ref_id,
        ci.grade_condition_id is null as is_raw,
        gc.slug as company,
        gc.name as company_name,
        c.genre,
        coalesce((c.grades_prices ->> coalesce(public.grade_key(gc.slug, gcnd.grade_value), 'ungraded'))::int, 0) as value,
        (ci.mirror_of is not null or (select public._collection_all_listed(p_collection_id))) as listed
    from public.collection_items ci
    left join public.cards c
        on ci.item_kind = 'card'::public.item_kind and ci.ref_id = c.id
    left join public.grade_conditions gcnd on gcnd.id = ci.grade_condition_id
    left join public.grading_companies gc  on gc.id  = gcnd.company_id
    where ci.collection_id = p_collection_id
      and (
          p_search is null
          or p_search = ''
          or (ci.item_kind = 'card'::public.item_kind and public._card_search_match(p_search, c.name, c.set_name))
      )
)
select jsonb_build_object(
    'total',    (select count(distinct ref_id) from copies),
    'matching', (select count(distinct ref_id) from copies
                  where public._collection_item_filter_match(p_filters, is_raw, company, genre, value, listed)),
    'raw',      (select count(distinct ref_id) from copies where is_raw),
    'graded',   (select count(distinct ref_id) from copies where not is_raw),
    'companies', coalesce((
        select jsonb_agg(jsonb_build_object('slug', company, 'name', company_name, 'count', n) order by n desc, company)
        from (select company, min(company_name) as company_name, count(distinct ref_id) as n
              from copies where company is not null group by company) x), '[]'::jsonb),
    'genres', coalesce((
        select jsonb_agg(jsonb_build_object('value', genre, 'count', n) order by n desc, genre)
        from (select genre, count(distinct ref_id) as n
              from copies where coalesce(genre, '') <> '' group by genre) x), '[]'::jsonb),
    'listed',   (select count(distinct ref_id) from copies where listed),
    'unlisted', (select count(distinct ref_id) from copies where not listed),
    'max_value', (select coalesce(max(value), 0) from copies)
)
$$;

grant execute on function public._card_search_match(text, text, text) to anon, authenticated, service_role;
grant execute on function public._collection_all_listed(uuid) to anon, authenticated, service_role;
grant execute on function public._collection_item_filter_match(jsonb, boolean, text, text, integer, boolean) to anon, authenticated, service_role;
grant execute on function public.collection_item_facets(uuid, text, jsonb) to anon, authenticated, service_role;
