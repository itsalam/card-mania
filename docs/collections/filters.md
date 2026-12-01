# Collection search, filters and grid view (ITS-138)

Built Dec 1, 2026. Migration: `supabase/migrations/20261201000000_its138_collection_filters.sql`.
Sorting came earlier (ITS-200, `client/collections/order.ts`).

## What the viewer gets

Above a collection's cards: **Sort** (ITS-200), **Filter** (a count badge shows how many filter
groups are on), and a **list / grid** toggle. The header's search box filters the cards too.

| Filter          | Options                                                   | Matches a card when…                      |
| --------------- | --------------------------------------------------------- | ----------------------------------------- |
| Grade           | Raw, Graded (any company), each company in the collection | any copy has one of the picked grades     |
| Category        | each `cards.genre` in the collection                      | its genre is one of the picked ones       |
| Listing (Vault) | Listed for sale / Not listed                              | any copy is (or isn't) for sale           |
| Value per copy  | min and/or max, in dollars                                | any copy's market value at its grade fits |

- Filters combine (and); choices within a filter are alternatives (or).
- A card shows when **one copy** matches **every** filter, so "Graded, under $90" finds a card by
  its BGS copy even if its raw copy is worth more.
- Copies with no market price for their grade never match a value bound.
- "Listed" means for sale: a Vault row mirroring a listing (`mirror_of`), or any copy in Selling
  or a storefront collection. Only the Vault offers this filter.
- Each option shows how many cards have it; the sheet's button shows how many cards the choices
  match ("Show 3 cards"). Choices are a draft until then; dismissing the sheet drops them.
- Filters belong to the viewer and the collection: not saved, and cleared on switching
  collections. The list / grid choice is saved on the device (collection UI preferences).

## Grid view

Three columns, as in Marketplace and Explore. Each tile shows the art, name, what the card's copies
are worth together, and a ×N copy count. The grade badge shows only when every copy shares a grade.
Tapping a tile opens the item. Editing (grades, quantities, listing, photos) stays in the list view,
and Reorder always uses the list. In Selling, each storefront group gets its own grid.

## Server

- `collection_item_query(…, p_filters jsonb)`: filters are applied per copy, before grouping,
  so paging and every sort work on the filtered cards. New columns for the grid:
  `card_quantity`, `card_value` (cents, all matching copies) and `card_single_grade`.
- `collection_item_facets(collection, search, filters)` → `{ total, matching, raw, graded,
companies[], genres[], listed, unlisted, max_value }`, counted in cards.
- `_collection_item_filter_match` is the one filter predicate; `_card_search_match` the one search
  predicate (trigram, as before). Both functions run as the caller, so RLS decides what's visible.
- Tests: `supabase/tests/collection_filters.sql`, `__tests__/client/collectionFilters.test.ts`.

## Design references (Mobbin)

- Toolbar, filter and sort pills with a grid/list toggle: Lloyds "Offers"
  (https://mobbin.com/screens/2404dc3e-427c-4545-82e0-6c70d72398e4).
- Filter sheet with chip sections and a "Show N results" footer: Klook
  (https://mobbin.com/screens/36216a1a-acec-4a99-8015-1262338b6af5) and Insight Timer
  (https://mobbin.com/screens/f532c0e9-58ed-44c0-9d6e-572b20aeba58).
- Minimum / maximum fields: Airbnb (https://mobbin.com/screens/48992aea-f113-4e2b-98e9-9de88e38e136)
  and Venmo (https://mobbin.com/screens/db276549-497a-43ff-93ea-54a5de06f8e0).

## Also fixed

- The header search box was never connected to the list; it now filters it. It also collapsed as
  soon as anything was typed (`length ?? 0 <= 0`), and showed a filter icon that did nothing.

## Not covered

- Saving filters per collection, or a "saved views" feature.
- Filtering by set, year or player.
- More than the first page of cards: the collection page still loads one page (20 cards) and has
  no "load more", as before this ticket.
