-- ITS-136: manual entry for cards that aren't in the catalog.
-- Decisions (Nov 28, 2026): docs/collections/manual-cards.md.
--
--   * A manual card is a row in public.cards with is_manual = true and its creator in
--     created_by. Its details (year, player, number, parallel) are columns on cards.
--   * Only its creator finds it: it's left out of catalog search, set / genre lists and the
--     ticker, and never goes to CardHedger (enrichment, price refresh, on-demand fetches).
--     Others see it only where it's shown to them: a collection, storefront or listing they
--     can already read.
--   * No market price. The owner can give an estimate per copy for the grade they hold; it's
--     stored in grades_prices under that grade's key, so Total Value, rows and gain use it like
--     a price, and the app labels it "Your estimate" (or "Seller's estimate").
--   * It can be listed for sale like any card (List for Sale requires an asking price).

-- ── 1. Columns ───────────────────────────────────────────────────────────────

alter table public.cards
  add column if not exists is_manual   boolean not null default false,
  add column if not exists created_by  uuid references auth.users (id) on delete set null,
  add column if not exists year        integer,
  add column if not exists player      text,
  add column if not exists card_number text,
  add column if not exists parallel    text,
  -- When the row was created. Existing rows stay null (unknown); new rows get now().
  add column if not exists created_at  timestamptz;
alter table public.cards alter column created_at set default now();

alter table public.cards drop constraint if exists cards_manual_fields_check;
alter table public.cards
  add constraint cards_manual_fields_check check (
    (year is null or year between 1860 and 2100)
    and (player is null or char_length(player) <= 120)
    and (card_number is null or char_length(card_number) <= 32)
    and (parallel is null or char_length(parallel) <= 80)
  );

comment on column public.cards.is_manual is
  'ITS-136: entered by a user, not from the catalog. Never sent to CardHedger; only its creator '
  'finds it in search.';
comment on column public.cards.created_by is 'ITS-136: who entered a manual card.';

create index if not exists cards_manual_created_by_idx
  on public.cards (created_by) where is_manual;
create index if not exists cards_manual_created_at_idx
  on public.cards (created_at desc) where is_manual;

-- ── 2. Who can read a manual card ───────────────────────────────────────────
-- Catalog cards stay public. A manual card is readable by its creator, and by anyone who can
-- read a collection row that holds it (collection_items RLS: public collections, storefronts,
-- offers, their own copy after buying it).

drop policy if exists "Public read cards" on public.cards;
drop policy if exists cards_read on public.cards;
create policy cards_read
  on public.cards
  for select
  to anon, authenticated
  using (
    not is_manual
    or created_by = (select auth.uid())
    or exists (select 1 from public.collection_items ci where ci.ref_id = cards.id)
  );

-- ── 3. Keep manual cards out of the catalog jobs and the ticker ─────────────
CREATE OR REPLACE FUNCTION public.claim_cards_for_backfill_enrichment(p_limit integer, p_lease_seconds integer DEFAULT 600)
 RETURNS TABLE(id uuid, name text, set_name text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  return query
  update public.cards c
  set enrichment_locked_at = now()
  from (
    select cc.id
    from public.cards cc
    where cc.enriched_at is null
      and not cc.is_manual -- ITS-136: manual cards never go to CardHedger
      and (cc.enrichment_locked_at is null
           or cc.enrichment_locked_at < now() - make_interval(secs => p_lease_seconds))
    order by cc.last_updated asc
    limit p_limit
    for update skip locked
  ) claimed
  where c.id = claimed.id
  returning c.id, c.name, c.set_name;
end;
$function$;

CREATE OR REPLACE FUNCTION public.claim_cards_for_price_refresh(p_limit integer, p_lease_seconds integer DEFAULT 600, p_stale_hours integer DEFAULT 24, p_unresolved_retry_hours integer DEFAULT 168)
 RETURNS TABLE(id uuid, name text, set_name text, genre text, cardhedge_id text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  return query
  with claimed as (
    update public.cards c
    set price_refresh_locked_at = now()
    from (
      select cc.id
      from public.cards cc
      where not cc.is_manual -- ITS-136: manual cards never go to CardHedger
        and exists (
              select 1 from public.collection_items ci
               where ci.item_kind = 'card'::public.item_kind
                 and ci.ref_id = cc.id
                 and (ci.quantity is null or ci.quantity > 0))
        and (cc.price_refresh_locked_at is null
             or cc.price_refresh_locked_at < now() - make_interval(secs => p_lease_seconds))
        and coalesce(cc.price_refresh_attempted_at, cc.prices_refreshed_at, '-infinity'::timestamptz)
            < now() - make_interval(hours => case cc.price_refresh_status
                                               when 'unresolved' then p_unresolved_retry_hours
                                               when 'error' then 1
                                               else p_stale_hours end)
      order by
        exists (select 1 from public.collection_items ci
                  join public.collections col on col.id = ci.collection_id and col.is_wishlist
                 where ci.item_kind = 'card'::public.item_kind and ci.ref_id = cc.id) desc,
        cc.prices_refreshed_at asc nulls first,
        cc.id
      limit p_limit
      for update of cc skip locked
    ) picked
    where c.id = picked.id
    returning c.id, c.name, c.set_name, c.genre
  )
  select cl.id, cl.name, cl.set_name, cl.genre,
         (select er.external_id from public.external_refs er
           where er.card_id = cl.id and er.provider = 'cardhedge'
           order by er.external_id limit 1)
  from claimed cl;
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_ticker_items(p_limit integer DEFAULT 20, p_days integer DEFAULT 7)
 RETURNS TABLE(ref_id uuid, name text, set_name text, price_key text, source text, current_cents integer, past_cents integer, change_pct numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with tracked as (
    select distinct on (ci.ref_id, public.grade_condition_price_key(ci.grade_condition_id))
           ci.ref_id,
           public.grade_condition_price_key(ci.grade_condition_id) as price_key,
           case when col.is_wishlist then 'watching' else 'owned' end as source
      from public.collection_items ci
      join public.collections col on col.id = ci.collection_id
     where ci.user_id = auth.uid()
       and ci.item_kind = 'card'::public.item_kind
       and (ci.quantity is null or ci.quantity > 0)
     order by ci.ref_id, public.grade_condition_price_key(ci.grade_condition_id),
              col.is_wishlist asc -- owned first
  ),
  priced as (
    select t.*, c.name, c.set_name,
           nullif(round((c.grades_prices ->> t.price_key)::numeric), 0)::int as current_cents,
           (select h.price_cents
              from public.card_price_history h
             where h.card_id = t.ref_id and h.grade = t.price_key
               and h.recorded_date <= current_date - greatest(p_days, 1)
             order by h.recorded_at desc
             limit 1) as past_cents
      from tracked t
      join public.cards c on c.id = t.ref_id
     -- ITS-136: an owner's estimate isn't a market price change.
     where not c.is_manual
  )
  select p.ref_id, p.name, p.set_name, p.price_key, p.source, p.current_cents, p.past_cents,
         case when p.past_cents > 0
              then round((p.current_cents - p.past_cents)::numeric / p.past_cents * 100, 1) end
    from priced p
   where p.current_cents is not null
   order by (p.source = 'owned') desc,
            abs(case when p.past_cents > 0
                     then (p.current_cents - p.past_cents)::numeric / p.past_cents end) desc nulls last,
            p.name
   limit greatest(coalesce(p_limit, 20), 0)
$function$;

CREATE OR REPLACE FUNCTION public.ensure_card_stub(p_id uuid, p_name text, p_set_name text DEFAULT ''::text, p_genre text DEFAULT 'trading_card'::text, p_provider text DEFAULT NULL::text, p_external_id text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  -- ITS-136: never touch a manual card (its fields and estimate belong to its owner).
  if exists (select 1 from public.cards where id = p_id and is_manual) then
    return;
  end if;

  insert into public.cards (id, name, set_name, genre)
  values (p_id, p_name, coalesce(p_set_name, ''), coalesce(p_genre, 'trading_card'))
  on conflict (id) do nothing;

  if p_provider is not null and p_external_id is not null then
    insert into public.external_refs (provider, external_id, card_id, suggested_uuid)
    values (p_provider, p_external_id, p_id, p_id)
    on conflict (provider, external_id) do nothing;
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.ensure_card_stub(p_id uuid, p_name text, p_set_name text DEFAULT ''::text, p_genre text DEFAULT 'trading_card'::text, p_grades_prices jsonb DEFAULT '{}'::jsonb, p_latest_price numeric DEFAULT NULL::numeric, p_image_url text DEFAULT NULL::text, p_provider text DEFAULT NULL::text, p_external_id text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_image_id uuid;
begin
  -- ITS-136: never touch a manual card (its fields and estimate belong to its owner).
  if exists (select 1 from public.cards where id = p_id and is_manual) then
    return;
  end if;

  insert into public.cards (id, name, set_name, genre, grades_prices, latest_price)
  values (
    p_id,
    p_name,
    coalesce(p_set_name, ''),
    coalesce(p_genre, 'trading_card'),
    coalesce(p_grades_prices, '{}'),
    p_latest_price
  )
  on conflict (id) do update set
    -- Only overwrite grades_prices when the caller actually supplies prices (an empty object
    -- means "no data") and the server hasn't refreshed this card itself.
    grades_prices = case
      when excluded.grades_prices = '{}'::jsonb or cards.prices_refreshed_at is not null
        then cards.grades_prices
      else excluded.grades_prices
    end,
    -- Preserve an existing latest_price when the caller passes null or the server owns it.
    latest_price  = case
      when cards.prices_refreshed_at is not null then cards.latest_price
      else coalesce(excluded.latest_price, cards.latest_price)
    end,
    last_updated  = now();

  if p_image_url is not null then
    if not exists (
      select 1 from public.card_images where card_id = p_id and is_primary
    ) then
      insert into public.card_images (card_id, source_url, status, kind, is_primary)
      values (p_id, p_image_url, 'READY', 'front', true)
      returning id into v_image_id;
    end if;

    update public.cards
      set front_image_id = coalesce(
        v_image_id,
        (select id from public.card_images where card_id = p_id and is_primary limit 1)
      )
    where id = p_id and front_image_id is null;
  end if;

  if p_provider is not null and p_external_id is not null then
    insert into public.external_refs (provider, external_id, card_id, suggested_uuid)
    values (p_provider, p_external_id, p_id, p_id)
    on conflict (provider, external_id) do nothing;
  end if;
end;
$function$;

-- ── 4. Creating and editing a manual card ───────────────────────────────────

-- Shared checks; returns the cleaned genre.
create or replace function public._manual_card_check(
  p_name text, p_genre text, p_year integer, p_set_name text, p_player text,
  p_card_number text, p_parallel text, p_estimate_cents integer
)
returns text
language plpgsql
stable -- reads now() for the year check
set search_path = ''
as $$
declare
  v_genre text := public.canonical_genre(p_genre);
begin
  if char_length(coalesce(btrim(p_name), '')) = 0 then
    raise exception 'Give the card a title' using errcode = '22023';
  end if;
  if char_length(btrim(p_name)) > 200 or char_length(coalesce(btrim(p_set_name), '')) > 200 then
    raise exception 'Title and set are at most 200 characters' using errcode = '22023';
  end if;
  if v_genre not in ('Baseball', 'Basketball', 'Football', 'Hockey', 'Soccer', 'Wrestling',
                     'Multi-Sport', 'Pokemon', 'Other') then
    raise exception 'Pick a category' using errcode = '22023';
  end if;
  if p_year is not null and (p_year < 1860 or p_year > extract(year from now())::int + 1) then
    raise exception 'Year must be between 1860 and next year' using errcode = '22023';
  end if;
  if char_length(coalesce(btrim(p_player), '')) > 120
     or char_length(coalesce(btrim(p_card_number), '')) > 32
     or char_length(coalesce(btrim(p_parallel), '')) > 80 then
    raise exception 'Player, number or parallel is too long' using errcode = '22023';
  end if;
  if p_estimate_cents is not null and (p_estimate_cents <= 0 or p_estimate_cents > 100000000) then
    raise exception 'The estimate must be between $0.01 and $1,000,000' using errcode = '22023';
  end if;
  return v_genre;
end;
$$;

revoke all on function public._manual_card_check(text, text, integer, text, text, text, text, integer) from public, anon, authenticated;

-- Creates a manual card and puts p_quantity copies of it in one of the caller's collections.
create or replace function public.create_manual_card(
  p_collection_id uuid,
  p_name text,
  p_genre text,
  p_year integer,
  p_set_name text,
  p_player text,
  p_card_number text,
  p_parallel text,
  p_grade_condition_id uuid,
  p_quantity integer,
  p_estimate_cents integer
)
returns table (card_id uuid, item_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_collection public.collections;
  v_genre text;
  v_grading_company text;
  v_card uuid;
  v_item uuid;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  select * into v_collection from public.collections where id = p_collection_id and user_id = v_uid;
  if not found then
    raise exception 'Collection not found' using errcode = 'P0002';
  end if;
  if coalesce(v_collection.is_storefront, false) then
    raise exception 'Add it to your collection, then use List for Sale to set an asking price'
      using errcode = '22023';
  end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 999 then
    raise exception 'Quantity must be between 1 and 999' using errcode = '22023';
  end if;

  v_genre := public._manual_card_check(p_name, p_genre, p_year, p_set_name, p_player,
                                       p_card_number, p_parallel, p_estimate_cents);

  if p_grade_condition_id is not null then
    select co.slug into v_grading_company
      from public.grade_conditions gc
      join public.grading_companies co on co.id = gc.company_id
     where gc.id = p_grade_condition_id;
    if not found then
      raise exception 'Unknown grade' using errcode = '22023';
    end if;
  end if;

  insert into public.cards (
    name, set_name, genre, is_manual, created_by, year, player, card_number, parallel,
    grades_prices, latest_price, enriched_at
  )
  values (
    btrim(p_name), coalesce(btrim(p_set_name), ''), v_genre, true, v_uid, p_year,
    nullif(btrim(p_player), ''), nullif(btrim(p_card_number), ''), nullif(btrim(p_parallel), ''),
    case when p_estimate_cents is null then '{}'::jsonb
         else jsonb_build_object(public.grade_condition_price_key(p_grade_condition_id), p_estimate_cents) end,
    -- The card's headline price (cents), as the catalog's latest_price is.
    p_estimate_cents,
    -- Nothing to enrich: keeps it out of "unenriched" views as well as the claim.
    now()
  )
  returning id into v_card;

  insert into public.collection_items (
    collection_id, user_id, item_kind, ref_id, quantity, grade_condition_id, grading_company
  )
  values (
    p_collection_id, v_uid, 'card', v_card, p_quantity, p_grade_condition_id, v_grading_company
  )
  returning id into v_item;

  return query select v_card, v_item;
end;
$$;

-- Edits a manual card's details, and the estimate for one grade (null removes it). Creator only.
create or replace function public.update_manual_card(
  p_card_id uuid,
  p_name text,
  p_genre text,
  p_year integer,
  p_set_name text,
  p_player text,
  p_card_number text,
  p_parallel text,
  p_grade_condition_id uuid,
  p_estimate_cents integer
)
returns public.cards
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_genre text;
  v_key text := public.grade_condition_price_key(p_grade_condition_id);
  v_row public.cards;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if not exists (select 1 from public.cards where id = p_card_id and is_manual and created_by = v_uid) then
    raise exception 'Only the person who added this card can edit it' using errcode = '42501';
  end if;

  v_genre := public._manual_card_check(p_name, p_genre, p_year, p_set_name, p_player,
                                       p_card_number, p_parallel, p_estimate_cents);

  update public.cards
     set name          = btrim(p_name),
         set_name      = coalesce(btrim(p_set_name), ''),
         genre         = v_genre,
         year          = p_year,
         player        = nullif(btrim(p_player), ''),
         card_number   = nullif(btrim(p_card_number), ''),
         parallel      = nullif(btrim(p_parallel), ''),
         grades_prices = case when p_estimate_cents is null then grades_prices - v_key
                              else grades_prices || jsonb_build_object(v_key, p_estimate_cents) end,
         latest_price  = case when p_estimate_cents is not null then p_estimate_cents
                              when (grades_prices - v_key) = '{}'::jsonb then null
                              else latest_price end,
         last_updated  = now()
   where id = p_card_id
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.create_manual_card(uuid, text, text, integer, text, text, text, text, uuid, integer, integer) from public, anon;
revoke all on function public.update_manual_card(uuid, text, text, integer, text, text, text, text, uuid, integer) from public, anon;
grant execute on function public.create_manual_card(uuid, text, text, integer, text, text, text, text, uuid, integer, integer) to authenticated;
grant execute on function public.update_manual_card(uuid, text, text, integer, text, text, text, text, uuid, integer) to authenticated;


-- ── 5. Collection rows say whether a card is manual ─────────────────────────
-- Same as 20261128000000_its134_list_for_sale.sql, plus is_manual, so rows can label the
-- price as an estimate without fetching each card.

drop function if exists public.collection_item_query(uuid, timestamptz, text, integer, boolean, integer, text, integer);
create function public.collection_item_query(p_collection_id uuid, p_page_param timestamp with time zone DEFAULT NULL::timestamp with time zone, p_search text DEFAULT NULL::text, p_page_size integer DEFAULT 20, p_group boolean DEFAULT false, p_page_position integer DEFAULT NULL::integer, p_sort text DEFAULT NULL::text, p_page_offset integer DEFAULT NULL::integer)
 RETURNS TABLE(collection_item_id uuid, collection_id uuid, collection_ref uuid, user_id uuid, item_kind item_kind, ref_id uuid, grade_condition_id uuid, grading_company text, "position" integer, quantity integer, variants text[], created_at timestamp with time zone, updated_at timestamp with time zone, id uuid, name text, set_name text, latest_price numeric, grades_prices jsonb, genre text, last_updated timestamp with time zone, front_id text, back_id text, extras text[], price_key text, collection_item_value integer, primary_image_cache_id uuid, primary_image_storage_path text, primary_image_width integer, primary_image_height integer, sort_position integer, sort_created_at timestamp with time zone, held_quantity integer, asking_price_cents integer, mirror_of uuid, is_manual boolean)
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
            or (
                ci.item_kind = 'card'::public.item_kind
                and (
                    c.name % p_search
                    or c.set_name % p_search
                    or word_similarity(p_search, c.name)     > (select trgm_word_similarity_threshold from public.search_config where id = 1)
                    or word_similarity(p_search, c.set_name) > (select trgm_word_similarity_threshold from public.search_config where id = 1)
                )
            )
        )
),
valued as (
    select *, coalesce((grades_prices ->> price_key)::int, 0) as item_value
    from raw
),
base as (
    select
        v.*,
        max(v.created_at) over (partition by v.ref_id) as ref_latest_created_at,
        min(v.created_at) over (partition by v.ref_id) as ref_first_created_at,
        min(v."position") over (partition by v.ref_id) as ref_position,
        max(v.item_value) over (partition by v.ref_id) as ref_max_value,
        row_number() over (
            partition by v.ref_id
            order by v.created_at desc
        )                                                as ref_rownum
    from valued v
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
    r.is_manual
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

grant execute on function public.collection_item_query(uuid, timestamptz, text, integer, boolean, integer, text, integer)
  to anon, authenticated, service_role;


-- ── 6. Ops metrics ──────────────────────────────────────────────────────────
-- For the admin console's ops dashboards (docs/admin-console.md). How much manual entry is
-- used, what it holds, and where the catalog falls short: the sets people type in most, and
-- manual cards that look like a catalog card (candidates to merge later).

create or replace function admin.manual_cards_overview(p_days int default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days int := least(greatest(coalesce(p_days, 30), 1), 365);
  v_since timestamptz := now() - make_interval(days => v_days);
begin
  perform admin._require_role('ops');
  return jsonb_build_object(
    'days', v_days,
    'totals', (
      select jsonb_build_object(
               'cards', count(*)::int,
               'creators', count(distinct c.created_by)::int,
               'with_estimate', count(*) filter (where c.grades_prices <> '{}'::jsonb)::int,
               'created_in_window', count(*) filter (where c.created_at > v_since)::int)
        from public.cards c
       where c.is_manual),
    -- Copies in Vaults (what people own), and what their estimates add to Total Value.
    'holdings', (
      select jsonb_build_object(
               'copies', coalesce(sum(ci.quantity), 0)::int,
               'owners', count(distinct ci.user_id)::int,
               'estimated_value_cents',
                 coalesce(sum(public._collection_item_value_cents(ci.item_kind, ci.ref_id, ci.grade_condition_id, ci.quantity)), 0)::bigint)
        from public.collection_items ci
        join public.collections col on col.id = ci.collection_id and coalesce(col.is_vault, false)
        join public.cards c on c.id = ci.ref_id and c.is_manual
       where ci.item_kind = 'card'::public.item_kind and ci.quantity > 0),
    'listed_cards', (
      select count(distinct ci.ref_id)::int
        from public.collection_items ci
        join public.collections col on col.id = ci.collection_id and coalesce(col.is_storefront, false)
        join public.cards c on c.id = ci.ref_id and c.is_manual
       where ci.quantity > 0),
    -- Completed sales. A sold-out listing is deleted, so fall back to the offer's snapshot.
    'sold', (
      select jsonb_build_object('sales', count(*)::int, 'copies', coalesce(sum(oi.quantity), 0)::int)
        from public.offer_items oi
        join public.transactions t on t.offer_id = oi.offer_id and t.status = 'completed'
        join public.cards c
          on c.is_manual
         and c.id = coalesce((select ci.ref_id from public.collection_items ci where ci.id = oi.collection_item_id),
                             nullif(oi.card_snapshot ->> 'card_id', '')::uuid)),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.day, 'created', coalesce(x.created, 0), 'creators', coalesce(x.creators, 0))
                       order by d.day)
        from generate_series((now() - make_interval(days => v_days - 1))::date, now()::date, interval '1 day') as d(day)
        left join (
          select c.created_at::date as day, count(*)::int as created, count(distinct c.created_by)::int as creators
            from public.cards c
           where c.is_manual and c.created_at > v_since
           group by 1
        ) x on x.day = d.day::date), '[]'::jsonb),
    'by_category', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.cards desc, x.genre)
        from (select c.genre, count(*)::int as cards
                from public.cards c where c.is_manual group by c.genre) x), '[]'::jsonb),
    -- The sets people enter by hand most: where the catalog is thin.
    'top_sets', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.cards desc, x.set_name)
        from (select min(btrim(c.set_name)) as set_name, count(*)::int as cards,
                     count(distinct c.created_by)::int as creators
                from public.cards c
               where c.is_manual and btrim(c.set_name) <> ''
               group by lower(btrim(c.set_name))
               order by count(*) desc
               limit 25) x), '[]'::jsonb),
    -- Recent manual cards whose title closely matches a catalog card.
    'catalog_matches', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.similarity desc)
        from (select m.id as manual_card_id, m.name as manual_name, m.set_name as manual_set,
                     best.id as catalog_card_id, best.name as catalog_name, best.set_name as catalog_set,
                     round(best.sim::numeric, 2) as similarity
                from (select c.id, c.name, c.set_name
                        from public.cards c
                       where c.is_manual
                       order by c.created_at desc nulls last
                       limit 200) m
                cross join lateral (
                  select c2.id, c2.name, c2.set_name, public.similarity(c2.name, m.name) as sim
                    from public.cards c2
                   where not c2.is_manual and c2.name operator(public.%) m.name
                   order by public.similarity(c2.name, m.name) desc
                   limit 1
                ) best
               where best.sim >= 0.5
               order by best.sim desc
               limit 25) x), '[]'::jsonb),
    'recent', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc nulls last)
        from (select c.id, c.name, c.set_name, c.genre, c.year, c.player, c.created_by, c.created_at,
                     c.grades_prices <> '{}'::jsonb as has_estimate
                from public.cards c
               where c.is_manual
               order by c.created_at desc nulls last
               limit 20) x), '[]'::jsonb)
  );
end;
$$;

revoke all on function admin.manual_cards_overview(int) from public, anon;
grant execute on function admin.manual_cards_overview(int) to authenticated, service_role;
