# Manual cards (ITS-136)

Adding cards that aren't in the catalog.

- Migration: `supabase/migrations/20261130000000_its136_manual_cards.sql`
- Tests: `supabase/tests/manual_cards.sql`, `__tests__/client/manualCard.test.ts`
- Client: `client/collections/manual-card.ts`
- UI: `features/collection/pages/add-manual-card.tsx` (route `/collection/add-manual-card`),
  opened from Add card's "Can't find it?" (below the search results) and from a manual card's
  Options → Edit card

ITS-26 (custom item uploads) covered photos of your own copies (`collection_item_images`);
manual cards use the same photo upload, so nothing there overlaps.

## Decisions (Nov 28, 2026)

| Question                       | Decision                                                                                                                                                                                                                   |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where does a manual card live? | In `cards`, with `is_manual = true` and `created_by`. Its details are columns: `year`, `player`, `card_number`, `parallel`; title, set and category use `name`, `set_name` and `genre` (one of `canonical_genre`'s names). |
| Who can see it?                | **Only its creator finds it** (search, set and genre lists). Others see it only where it's shown to them: the `cards` read policy allows a manual card when the reader can read a collection row that holds it.            |
| CardHedger                     | **Never.** Enrichment and price-refresh claims skip manual cards, `fetch-card` doesn't refresh them, `fetch-card-history` returns no history, and `ensure_card_stub` won't touch them.                                     |
| Price                          | **The owner's estimate per copy**, optional, for the grade they hold. Stored in `grades_prices` under that grade's key (and as `latest_price`), so Total Value, rows and gain use it like a price. Blank counts as $0.     |
| How is the estimate labeled?   | "Est." before the row price; on the card page, "Added by you, not from the catalog. Prices are your estimate." (or "the seller's estimate" for anyone else). The ticker leaves manual cards out.                           |
| Can it be sold?                | **Yes**, through List for Sale (asking price required). It can't be added straight into a storefront.                                                                                                                      |
| Who can edit it?               | Its creator: details and the estimate for the grade of the row it's opened from (`update_manual_card`).                                                                                                                    |

## RPCs

| Function                                                                                                      | Does                                                                                        |
| ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `create_manual_card(collection, name, genre, year, set, player, number, parallel, grade, quantity, estimate)` | Creates the card and puts the copies in one of the caller's collections (not a storefront). |
| `update_manual_card(card, name, genre, year, set, player, number, parallel, grade, estimate)`                 | Creator only. A null estimate removes that grade's estimate.                                |

`collection_item_query` now also returns `is_manual`, so rows can label the estimate without
fetching each card.

## Metrics

`admin.manual_cards_overview(days)` (ops role, for the admin console's Pipelines view; see
`docs/admin-console.md`) returns:

- `totals`: manual cards, creators, how many have an estimate, how many were created in the window.
- `holdings`: copies in Vaults, owners, and the estimated value they add to Total Value.
- `listed_cards` and `sold` (completed sales and copies).
- `daily`: cards created and creators per day.
- `by_category`.
- `top_sets`: the sets entered by hand most, which is where the catalog is thin.
- `catalog_matches`: recent manual cards whose title closely matches a catalog card (trigram
  similarity ≥ 0.5), the candidates for merging into the catalog later.
- `recent`: the latest 20.

`cards.created_at` was added for this; catalog rows from before Nov 28, 2026 have none.

## Not decided here

- Labeling manual cards on marketplace tiles (they're labeled on the card page, where Add to
  Deal is). The listing RPCs from ITS-134 would need the flag.
- Merging a manual card into a catalog card once the catalog has it.
- A front image for the card itself; today it shows the owner's photos.
