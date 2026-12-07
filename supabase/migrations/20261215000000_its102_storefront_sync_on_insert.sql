-- ITS-102: list the storefront when a collection is created as a storefront.
--
-- trg_sync_collection_to_storefront only fired AFTER UPDATE OF is_storefront, so a collection
-- inserted with is_storefront = true (the app's "create collection" upsert) never got a
-- storefronts row: the shop stayed unlisted and get_activation_status() missed it.
--
-- 1. The sync function now handles INSERT as well as UPDATE.
-- 2. A new AFTER INSERT trigger runs it for rows created as storefronts.
-- 3. Backfill: storefront collections that are missing from their owner's storefront.

create or replace function public.sync_collection_to_storefront()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- On UPDATE, only act when is_storefront actually changes.
  if tg_op = 'UPDATE' and new.is_storefront is not distinct from old.is_storefront then
    return new;
  end if;

  if coalesce(new.is_storefront, false) then
    -- Collection is a storefront: upsert the owner's storefront row and add this collection.
    insert into public.storefronts (user_id, collection_ids, is_listed, listed_at)
    values (new.user_id, array[new.id], true, now())
    on conflict (user_id) do update
      set collection_ids = (
            select array_agg(distinct col_id)
            from unnest(public.storefronts.collection_ids || array[new.id]) as col_id
          ),
          is_listed  = true,
          listed_at  = coalesce(public.storefronts.listed_at, now()),
          updated_at = now();
  elsif tg_op = 'UPDATE' then
    -- Collection is no longer a storefront: remove it from the owner's collection_ids.
    update public.storefronts
      set collection_ids = array_remove(collection_ids, new.id),
          updated_at     = now()
    where user_id = new.user_id;

    -- If no storefront collections remain, unlist the storefront.
    update public.storefronts
      set is_listed  = false,
          updated_at = now()
    where user_id = new.user_id
      and cardinality(collection_ids) = 0;
  end if;

  return new;
end;
$$;

create trigger trg_sync_collection_to_storefront_insert
  after insert on public.collections
  for each row
  when (new.is_storefront)
  execute function public.sync_collection_to_storefront();

-- Backfill: the same result the trigger would have produced for collections created as
-- storefronts before this fix.
insert into public.storefronts (user_id, collection_ids, is_listed, listed_at)
select c.user_id, array_agg(c.id), true, now()
from public.collections c
where c.is_storefront
  and not exists (
    select 1 from public.storefronts s
    where s.user_id = c.user_id and c.id = any (s.collection_ids)
  )
group by c.user_id
on conflict (user_id) do update
  set collection_ids = (
        select array_agg(distinct col_id)
        from unnest(public.storefronts.collection_ids || excluded.collection_ids) as col_id
      ),
      is_listed  = true,
      listed_at  = coalesce(public.storefronts.listed_at, excluded.listed_at),
      updated_at = now();
