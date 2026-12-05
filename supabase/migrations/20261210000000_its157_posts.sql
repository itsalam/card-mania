-- Posts (ITS-157): photos and a caption, optionally attached to a card in the poster's
-- collection (which may be listed for sale).
--
--   • posts / post_images are public to read, like profiles.
--   • Posts are created only through create_post(), which checks the photos are the caller's
--     uploads and the attached item is theirs. The owner can delete; nobody edits (yet).
--   • A post keeps card_id as well as collection_item_id, so it still shows the card after
--     the item is sold or removed (collection_item_id is then set null).
--   • get_posts() reads posts with the attached card. The item itself may sit in a private
--     collection, so it returns only what posting it made public: the card, its grade, and
--     whether it's for sale (storefront listings are public already).

-- ── Tables ──────────────────────────────────────────────────────────────────────────────────

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  caption text not null default '' check (char_length(caption) <= 2200),
  collection_item_id uuid references public.collection_items (id) on delete set null,
  card_id uuid references public.cards (id) on delete set null,
  grade_label text,
  created_at timestamptz not null default now()
);

create index if not exists posts_user_created_idx on public.posts (user_id, created_at desc);
create index if not exists posts_collection_item_idx on public.posts (collection_item_id)
  where collection_item_id is not null;
create index if not exists posts_card_idx on public.posts (card_id) where card_id is not null;

create table if not exists public.post_images (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  storage_path text not null,
  width integer,
  height integer,
  position smallint not null default 0,
  unique (post_id, position)
);

alter table public.posts enable row level security;
alter table public.post_images enable row level security;

drop policy if exists posts_public_read on public.posts;
create policy posts_public_read on public.posts
  for select to anon, authenticated using (true);

drop policy if exists posts_owner_delete on public.posts;
create policy posts_owner_delete on public.posts
  for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists post_images_public_read on public.post_images;
create policy post_images_public_read on public.post_images
  for select to anon, authenticated using (true);

revoke insert, update on public.posts, public.post_images from anon, authenticated;

-- ── Create ──────────────────────────────────────────────────────────────────────────────────

-- The listing a mirror stands for. Mirrors chain (Vault → Selling → For Sale listing), so follow
-- mirror_of to the end; a row that mirrors nothing is its own root.
create or replace function public.collection_item_root(p_item_id uuid)
returns uuid
language sql
stable
set search_path = ''
as $$
  with recursive chain(id, mirror_of, depth) as (
    select ci.id, ci.mirror_of, 0 from public.collection_items ci where ci.id = p_item_id
    union all
    select ci.id, ci.mirror_of, chain.depth + 1
      from chain join public.collection_items ci on ci.id = chain.mirror_of
     where chain.depth < 5
  )
  select id from chain where mirror_of is null limit 1;
$$;

revoke all on function public.collection_item_root(uuid) from public, anon;
grant execute on function public.collection_item_root(uuid) to authenticated;

-- p_images: [{ "path": "user-uploads/<uid>/posts/...", "width": 1080, "height": 1350 }, ...]
-- A post needs at least one photo or an attached card (the card's art stands in for a photo).
create or replace function public.create_post(
  p_caption text,
  p_images jsonb default '[]'::jsonb,
  p_collection_item_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_caption text := btrim(coalesce(p_caption, ''));
  v_count int := coalesce(jsonb_array_length(p_images), 0);
  v_item_id uuid;
  v_card_id uuid;
  v_grade text;
  v_post_id uuid;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if char_length(v_caption) > 2200 then
    raise exception 'Caption is too long' using errcode = '22001';
  end if;
  if v_count > 10 then
    raise exception 'A post can have up to 10 photos' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_images) e
     where coalesce(e ->> 'path', '') not like 'user-uploads/' || v_uid::text || '/posts/%'
  ) then
    raise exception 'Photos must be your own uploads' using errcode = '42501';
  end if;

  if p_collection_item_id is not null then
    -- A Selling / Vault mirror stands for its storefront listing.
    select ci.id, ci.ref_id, gc.label
      into v_item_id, v_card_id, v_grade
      from public.collection_items ci
      join public.collections c on c.id = ci.collection_id
      left join public.grade_conditions gc on gc.id = ci.grade_condition_id
     where ci.id = public.collection_item_root(p_collection_item_id)
       and ci.user_id = v_uid
       and not c.is_wishlist;
    if v_item_id is null then
      raise exception 'That card isn''t in your collection' using errcode = '42501';
    end if;
  end if;

  if v_count = 0 and v_item_id is null then
    raise exception 'Add a photo or a card' using errcode = '22023';
  end if;

  insert into public.posts (user_id, caption, collection_item_id, card_id, grade_label)
  values (v_uid, v_caption, v_item_id, v_card_id, v_grade)
  returning id into v_post_id;

  insert into public.post_images (post_id, storage_path, width, height, position)
  select v_post_id, e.value ->> 'path', (e.value ->> 'width')::int, (e.value ->> 'height')::int,
         (e.ordinality - 1)::smallint
    from jsonb_array_elements(p_images) with ordinality e;

  return v_post_id;
end;
$$;

revoke all on function public.create_post(text, jsonb, uuid) from public, anon;
grant execute on function public.create_post(text, jsonb, uuid) to authenticated;

-- ── Read ────────────────────────────────────────────────────────────────────────────────────

-- One user's posts (newest first, keyset-paged by created_at), or a single post by id.
create or replace function public.get_posts(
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
  card jsonb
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
    ) end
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

-- Cards the caller can attach: their own non-wishlist items (listings once, not their mirrors).
-- p_item_id looks up one item, or the listing it mirrors (the composer opened from its menu).
create or replace function public.get_postable_items(
  p_search text default null,
  p_item_id uuid default null
)
returns table (
  collection_item_id uuid,
  card_id uuid,
  name text,
  set_name text,
  grade_label text,
  quantity integer,
  for_sale boolean,
  asking_price_cents integer,
  collection_name text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select ci.id, cd.id, cd.name, cd.set_name, gc.label, ci.quantity,
         coalesce(c.is_storefront, false), ci.asking_price_cents, c.name
    from public.collection_items ci
    join public.collections c on c.id = ci.collection_id
    join public.cards cd on cd.id = ci.ref_id
    left join public.grade_conditions gc on gc.id = ci.grade_condition_id
   where ci.user_id = auth.uid()
     and ci.mirror_of is null
     and ci.quantity > 0
     and not c.is_wishlist
     and (p_item_id is null or ci.id = public.collection_item_root(p_item_id))
     and (nullif(btrim(p_search), '') is null
          or cd.name ilike '%' || btrim(p_search) || '%'
          or cd.set_name ilike '%' || btrim(p_search) || '%')
   order by ci.updated_at desc
   limit 60;
$$;

revoke all on function public.get_postable_items(text, uuid) from public, anon;
grant execute on function public.get_postable_items(text, uuid) to authenticated;
