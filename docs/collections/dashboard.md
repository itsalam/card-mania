# Collection dashboard (ITS-139)

PC vs For Sale value with a trend graph, at the top of the **Collection tab**. Home's **View breakdown** keeps the bucket rows.

- Client: `features/collection/components/ValueDashboard.tsx`, `features/collection/components/CollectionBreakdown.tsx` (bucket rows, `BUCKET_PAGE`), `client/collections/valuation.ts` (`bucketHistory`, `bucketChange`, `rangeStartMs`, `useVaultFreshnessLine`)
- Tests: `__tests__/client/collectionValuation.test.ts`
- Data: `get_portfolio_history` per default collection (Vault, Selling, Wishlist), `collection_totals`, `collection_valuation` (copy counts). No new SQL.
- Definitions (Total Value, PC, For sale, which price): `docs/collections/valuation.md` (ITS-133).

## Layout

**Collection tab** (the overview page, above the Collections list; it collapses as you scroll, like the old breakdown card). The overview is a stack of cards with the same chrome (`HOME_CARD_STYLE` in `CollectionPageLayout.tsx`): this dashboard, then one card per section (My Collections / Shared with me) with its title inside. Vault / Wishlist / Selling have no section of their own (removed Dec 1): the pinned bar and the dashboard's rows already show them. With no collections of your own, a "No collections yet" card with a New collection button stands in for My Collections (refs: Expedia https://mobbin.com/screens/33bf9027-9cf1-4b67-a3a0-7af0918b2dfc, IKEA https://mobbin.com/screens/3f778413-2535-41f8-a70e-c9ccc4af7a47); design refs Phantom https://mobbin.com/screens/255541d9-4a70-465a-916b-e72f3101afb3 and Copilot https://mobbin.com/screens/7865b767-7c28-4180-9d67-860eefb6c147. The dashboard, top to bottom:

1. **Headline**: the picked bucket's label and value, with the **range pill** top right beside them (`DateRangeProvider compact`: W / M / 3M / Y / All, Apple Health style; screen readers hear "1 week" etc.). Under both, the change over the range ("+$175.00 (+6.9%) past month"), with **Show all** at its right while a single bucket is picked.
2. **Chart** (dates along the bottom; the axis never goes below $0, and an all-$0 bucket runs $0–$1).
3. **Bucket rows**: PC and For sale (value, copies, share of what you own, change over the range) under the split bar, then the Wishlist marked "Not owned". Unrealized / realized gain (ITS-137) and "Prices as of …" (ITS-133) below.

The rows pick what the headline and chart show: tap one to show only that bucket (its row is tinted), tap it again or **Show all** to go back to PC + For sale. The Wishlist isn't owned, so it's only ever drawn on its own. Each row's chevron (its own tap target) opens the cards.

**Home → View breakdown**: the same bucket rows (value, copies, share) without the chart, so without a change; gain and "Prices as of …" as before.

Rows open their cards on the Collection tab (`BUCKET_PAGE`); on the dashboard that's the chevron, on Home the whole row:

- PC → Vault, filtered to **Not listed** (ITS-138's listing filter)
- For sale → Selling
- Wishlist → Wishlist

## How the numbers are worked out

- **Today** is the live total (`collection_totals`), split with `splitOwnedValue`.
- **History**: one row per day, each collection's last snapshot that day, carried forward over days without one; PC = Vault − Selling that day (`bucketHistory`).
- **Change over a range**: today against the bucket's value on the last day on or before the range's start (local midnight, like the chart's x-axis), or the first day with history when it starts later. No percentage when that value was $0; "No history yet" when there's none (`bucketChange`).
- **Copies**: `collection_valuation`'s priced + unpriced quantity. PC = Vault copies − Selling copies (Selling copies are mirrored into the Vault).

## Deep link

On the Collection tab the rows call the page store's `openPage(page, filters)`. From Home they navigate to `/collection?page=vault|selling|wishlist[&listing=listed|unlisted]`. `CollectionsPageLayout` opens that page once and clears the params; the filters wait in the page store (`pendingFilters`) until that collection has loaded, so they aren't wiped by the reset that runs when the collection changes.

## Design references

Mockup: https://claude.ai/artifact/F959EkCaFHGZkC3PPmQNMp (Nov 30, 2026). The Master File's Visual 3 wasn't available, and ITS-170 (pick the reference mockup) is still open. After trying it inside Home's breakdown, the chart moved to the Collection tab (Nov 30) and Home kept the rows.

- Value + change for the range above the chart: Fidelity, https://mobbin.com/screens/0dd015e1-3253-461b-bbd5-6625be377fb5
- Account filter, balance + change, chart, then per-account rows with counts: Quicken, https://mobbin.com/screens/85953064-3237-46c2-acf4-c129a6547d36
- Per-bucket rows (name, count, value): Acorns, https://mobbin.com/screens/0dd296f5-10aa-4298-b24b-1eefb3cd110b
- Rows under the chart instead of a picker above it, each with an arrow into its holdings: Wealthfront, https://mobbin.com/screens/bd34d095-d9cd-437e-b48b-301c5955f8ab; Lightyear, https://mobbin.com/screens/d36fefed-0b87-42cc-98b1-a907c39bf2f5

The range pill follows the toggle convention in CLAUDE.md (`Tabs` primitive). A bucket pill above the chart (All / PC / For sale / Wishlist) was dropped on Nov 30 in favour of the rows, which already list the buckets. Bucket colours are today's (PC violet30, For sale blue30, Wishlist red30); PC and For sale differ mostly by hue, which ITS-171's palette work should revisit.
