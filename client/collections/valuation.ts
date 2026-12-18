// ITS-133: collection value and price freshness. Definitions: docs/collections/valuation.md.
//   * Total Value = the Vault; For Sale = the Selling total (mirrored into the Vault);
//     PC = Vault - For Sale. The wishlist is never included.
//   * An item's price is the latest CardHedger price for its grade; none counts as $0.
//   * A card's prices are as fresh as the later of the scheduled refresh and an on-demand fetch.

import { useDefaultCollectionIds } from '@/features/collection/hooks'
import { getSupabase } from '@/lib/store/client'
import { qk } from '@/lib/store/functions/helpers'
import { useQuery } from '@tanstack/react-query'

export type CollectionValuation = {
  totalCents: number
  pricedQuantity: number
  unpricedQuantity: number
  /** The oldest price behind the total, or null when nothing is priced. */
  pricesAsOf: string | null
}

/** PC (kept) and For Sale shares of the owned total. Selling is part of the Vault. */
export function splitOwnedValue(vaultCents: number, sellingCents: number) {
  const forSale = Math.max(0, Math.min(sellingCents, vaultCents))
  return { total: vaultCents, pc: vaultCents - forSale, forSale }
}

/** When a card's prices were last updated, from either refresh path (ISO string or null). */
export function cardPricesAsOf(
  card?: {
    prices_refreshed_at?: string | null
    last_updated?: string | null
  } | null
): string | null {
  const times = [card?.prices_refreshed_at, card?.last_updated]
    .map((t) => (t ? Date.parse(t) : NaN))
    .filter((t) => Number.isFinite(t))
  return times.length ? new Date(Math.max(...times)).toISOString() : null
}

/** "Nov 24", or "Nov 24, 2025" outside the current year. */
export function formatPriceDate(iso: string | null | undefined, now = new Date()) {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  })
}

/** Value, priced/unpriced counts and freshness for one collection (default ones by type). */
export function useCollectionValuation(args: {
  collectionId?: string
  collectionType?: 'vault' | 'selling' | 'wishlist'
}) {
  const { collectionId, collectionType } = args
  const { data: defaultIds } = useDefaultCollectionIds(Boolean(collectionType))
  const id = collectionId ?? (collectionType ? defaultIds?.[collectionType] : undefined)

  return useQuery<CollectionValuation>({
    enabled: Boolean(id),
    queryKey: [...qk.collections, id, 'valuation'],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await getSupabase().rpc('collection_valuation', {
        p_collection_id: id!,
      })
      if (error) throw error
      const row = Array.isArray(data) ? data[0] : data
      return {
        totalCents: Number(row?.total_cents ?? 0),
        pricedQuantity: Number(row?.priced_quantity ?? 0),
        unpricedQuantity: Number(row?.unpriced_quantity ?? 0),
        pricesAsOf: row?.prices_as_of ?? null,
      }
    },
  })
}

/**
 * "Prices as of <date> · N cards have no price" for what you own (the Vault): the oldest price
 * behind the total, plus copies with no price for their grade. Empty while loading.
 */
export function useVaultFreshnessLine() {
  const { data: valuation } = useCollectionValuation({ collectionType: 'vault' })
  const pricesAsOf = formatPriceDate(valuation?.pricesAsOf)
  const unpriced = valuation?.unpricedQuantity ?? 0
  return [
    pricesAsOf ? `Prices as of ${pricesAsOf}` : null,
    unpriced > 0 ? `${unpriced} ${unpriced === 1 ? 'card has' : 'cards have'} no price` : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

// ─── ITS-139: value by bucket over time ──────────────────────────────────────

/** The buckets the Home breakdown shows: PC and For sale (owned) and the Wishlist (not owned). */
export type ValueBucket = 'pc' | 'for_sale' | 'wishlist'

/** One day of bucket values in cents (midnight-snapped `day`, local time). */
export type BucketDay = { day: number } & Partial<Record<ValueBucket, number>>

type Snapshot = { snapshotted_at: string; total_cents: number }

/** Last snapshot per day (midnight-snapped), keyed by the day's timestamp. */
function lastPerDay(history: Snapshot[] | undefined) {
  const days = new Map<number, number>()
  history?.forEach(({ snapshotted_at, total_cents }) => {
    const d = new Date(snapshotted_at)
    d.setHours(0, 0, 0, 0)
    // History is oldest first, so a later snapshot the same day overwrites an earlier one.
    days.set(d.getTime(), Number(total_cents))
  })
  return days
}

/**
 * One row per day with PC (Vault minus Selling), For sale (Selling, capped at the Vault) and
 * Wishlist. Each collection's value carries forward over days with no snapshot, so PC is always
 * taken from the same day's Vault and Selling values. Oldest first.
 */
export function bucketHistory(
  vault: Snapshot[] | undefined,
  selling: Snapshot[] | undefined,
  wishlist: Snapshot[] | undefined
): BucketDay[] {
  const v = lastPerDay(vault)
  const s = lastPerDay(selling)
  const w = lastPerDay(wishlist)
  const days = [...new Set([...v.keys(), ...s.keys(), ...w.keys()])].sort((a, b) => a - b)

  let vc: number | undefined
  let sc: number | undefined
  let wc: number | undefined
  return days.map((day) => {
    vc = v.get(day) ?? vc
    sc = s.get(day) ?? sc
    wc = w.get(day) ?? wc
    const row: BucketDay = { day }
    if (vc != null) {
      const { pc, forSale } = splitOwnedValue(vc, sc ?? 0)
      row.pc = pc
      row.for_sale = forSale
    }
    if (wc != null) row.wishlist = wc
    return row
  })
}

/** Start of a chart range ('1W', '1M', …) as local midnight, or null for 'all'. */
export function rangeStartMs(
  period: string,
  durations: Record<string, number>,
  now = Date.now()
): number | null {
  const duration = durations[period]
  if (!duration) return null
  return new Date(now - duration).setHours(0, 0, 0, 0)
}

/**
 * How much the given buckets moved over a range: today's value (`nowCents`, the live total)
 * against their value when the range started. That is the last day on or before the start,
 * or, when the history starts later, its first day. Null without any history for them.
 */
export function bucketChange(
  rows: BucketDay[],
  buckets: readonly ValueBucket[],
  nowCents: number,
  startMs: number | null
): { cents: number; ratio: number | null } | null {
  const has = (r: BucketDay) => buckets.some((b) => r[b] != null)
  const withData = rows.filter(has)
  if (!withData.length) return null
  let from = withData[0]
  if (startMs != null) {
    for (const r of withData) {
      if (r.day > startMs) break
      from = r
    }
  }
  const then = buckets.reduce((sum, b) => sum + (from[b] ?? 0), 0)
  const cents = nowCents - then
  return { cents, ratio: then > 0 ? cents / then : null }
}

/**
 * The given buckets' combined value per day over a range, for a chart: the range opens on the
 * value it started from (the same day bucketChange compares against, plotted at the range's
 * start), then each later day, then `nowCents` (the live total) for today. Empty without history.
 */
export function bucketSeries(
  rows: BucketDay[],
  buckets: readonly ValueBucket[],
  nowCents: number,
  startMs: number | null,
  nowMs = Date.now()
): { x: number; y: number }[] {
  const withData = rows.filter((r) => buckets.some((b) => r[b] != null))
  if (!withData.length) return []
  const sum = (r: BucketDay) => buckets.reduce((acc, b) => acc + (r[b] ?? 0), 0)
  const points: { x: number; y: number }[] = []
  let from = withData[0]
  for (const r of withData) {
    if (startMs != null && r.day <= startMs) {
      from = r
      continue
    }
    if (!points.length) {
      points.push({ x: startMs != null && from.day <= startMs ? startMs : from.day, y: sum(from) })
      if (r === from) continue
    }
    points.push({ x: r.day, y: sum(r) })
  }
  if (!points.length) points.push({ x: startMs ?? from.day, y: sum(from) })
  const today = new Date(nowMs).setHours(0, 0, 0, 0)
  if (points[points.length - 1].x >= today) points.pop()
  points.push({ x: nowMs, y: nowCents })
  return points
}

/**
 * Net change in the number of cards over a range: `nowCount` against the snapshot count when
 * the range started (the last snapshot on or before the start, or the first one when the
 * history starts later). Null without history.
 */
export function countChange(
  history: { snapshotted_at: string; quantity_total: number }[] | undefined,
  nowCount: number,
  startMs: number | null
): number | null {
  if (!history?.length) return null
  let from = history[0]
  if (startMs != null) {
    for (const s of history) {
      if (new Date(s.snapshotted_at).getTime() > startMs) break
      from = s
    }
  }
  return nowCount - Number(from.quantity_total)
}
