# Collection dashboard (ITS-139)

PC vs For Sale value, with a trend graph, inside Home's **View breakdown**.

- Client: `features/home/Breakdowns.tsx` (`ValueDashboard`), `features/collection/components/CollectionBreakdown.tsx` (bucket rows), `client/collections/valuation.ts` (`bucketHistory`, `bucketChange`, `rangeStartMs`)
- Tests: `__tests__/client/collectionValuation.test.ts`
- Data: `get_portfolio_history` per default collection (Vault, Selling, Wishlist), `collection_totals`, `collection_valuation` (copy counts). No new SQL.
- Definitions (Total Value, PC, For sale, which price): `docs/collections/valuation.md` (ITS-133).

## Layout

Opening **View breakdown** under Home's Total Value card shows, top to bottom:

1. **Headline**: the picked bucket's value and its change over the chart's range ("+$175.00 (+6.9%) past month"). With **All** it shows only the change, since the Total Value card sits right above.
2. **Bucket pill**: All / PC / For sale / Wishlist. It sets the headline and the chart's lines (All = PC + For sale; the Wishlist isn't owned, so it's only drawn on its own).
3. **Chart** and the **range pill** (1W / 1M / 3M / 1Y / all).
4. **Bucket rows**: PC and For sale (value, copies, share of what you own, change over the range) under the split bar, then the Wishlist marked "Not owned". The picked bucket's row is tinted. Each row opens its cards on the Collection tab:
   - PC → Vault, filtered to **Not listed** (ITS-138's listing filter)
   - For sale → Selling
   - Wishlist → Wishlist
5. Unrealized / realized gain (ITS-137) and "Prices as of …" (ITS-133), as before.

The Collection tab keeps the plain breakdown card (no chart); its rows now show copy counts too.

## How the numbers are worked out

- **Today** is the live total (`collection_totals`), split with `splitOwnedValue`.
- **History**: one row per day, each collection's last snapshot that day, carried forward over days without one; PC = Vault − Selling that day (`bucketHistory`).
- **Change over a range**: today against the bucket's value on the last day on or before the range's start (local midnight, like the chart's x-axis), or the first day with history when it starts later. No percentage when that value was $0; "No history yet" when there's none (`bucketChange`).
- **Copies**: `collection_valuation`'s priced + unpriced quantity. PC = Vault copies − Selling copies (Selling copies are mirrored into the Vault).

## Deep link

The rows navigate to `/collection?page=vault|selling|wishlist[&listing=listed|unlisted]`. `CollectionsPageLayout` opens that page once and clears the params; the filters wait in the page store (`pendingFilters`) until that collection has loaded, so they aren't wiped by the reset that runs when the collection changes.

## Design references

Mockup: https://claude.ai/artifact/F959EkCaFHGZkC3PPmQNMp (Nov 30, 2026). The Master File's Visual 3 wasn't available, and ITS-170 (pick the reference mockup) is still open.

- Value + change for the range above the chart: Fidelity, https://mobbin.com/screens/0dd015e1-3253-461b-bbd5-6625be377fb5
- Account filter, balance + change, chart, then per-account rows with counts: Quicken, https://mobbin.com/screens/85953064-3237-46c2-acf4-c129a6547d36
- Per-bucket rows (name, count, value): Acorns, https://mobbin.com/screens/0dd296f5-10aa-4298-b24b-1eefb3cd110b

Pills follow the toggle convention in CLAUDE.md (`Tabs` primitive). Bucket colours are today's (PC violet30, For sale blue30, Wishlist red30); PC and For sale differ mostly by hue, which ITS-171's palette work should revisit.
