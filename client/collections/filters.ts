// ITS-138: filtering a collection's cards (docs/collections/filters.md). The server applies them
// (collection_item_query's p_filters), so they cover the whole collection, not just the loaded
// page; collection_item_facets supplies what the filter sheet offers and the match count.

import { getSupabase } from '@/lib/store/client'
import { qk } from '@/lib/store/functions/helpers'
import { keepPreviousData, useQuery } from '@tanstack/react-query'

export type ListingFilter = 'listed' | 'unlisted'

/** What the viewer filters by. Every field is optional; empty means "don't filter". */
export type CollectionFilters = {
  /** 'raw', 'graded' and/or grading company slugs; a card matches any one of them. */
  grades?: string[]
  /** cards.genre values; a card matches any one of them. */
  genres?: string[]
  listing?: ListingFilter
  /** Per-copy market value bounds, in cents. */
  min_value?: number
  max_value?: number
}

export const EMPTY_FILTERS: CollectionFilters = {}

/** The filters without empty fields, or null when nothing filters (the query's default). */
export function normalizeFilters(filters?: CollectionFilters | null): CollectionFilters | null {
  if (!filters) return null
  const out: CollectionFilters = {}
  if (filters.grades?.length) out.grades = [...filters.grades].sort()
  if (filters.genres?.length) out.genres = [...filters.genres].sort()
  if (filters.listing) out.listing = filters.listing
  if (filters.min_value != null) out.min_value = filters.min_value
  if (filters.max_value != null) out.max_value = filters.max_value
  return Object.keys(out).length ? out : null
}

/** How many filter groups are on (a value range counts once), for the Filter button's badge. */
export function activeFilterCount(filters?: CollectionFilters | null): number {
  const f = normalizeFilters(filters)
  if (!f) return 0
  return (
    (f.grades ? 1 : 0) +
    (f.genres ? 1 : 0) +
    (f.listing ? 1 : 0) +
    (f.min_value != null || f.max_value != null ? 1 : 0)
  )
}

/** Adds or removes `value` from a multi-select list. */
export function toggleIn(list: string[] | undefined, value: string): string[] {
  const set = new Set(list ?? [])
  if (set.has(value)) set.delete(value)
  else set.add(value)
  return [...set]
}

/**
 * Whole dollars typed into a value field → cents. Blank is no bound; anything that isn't a
 * plain non-negative amount ("12", "12.50", "$1,200") is invalid.
 */
export function dollarsToCents(input: string): { cents?: number; invalid?: boolean } {
  const trimmed = input.replace(/[$,\s]/g, '')
  if (!trimmed) return {}
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return { invalid: true }
  return { cents: Math.round(Number(trimmed) * 100) }
}

export function centsToDollarsInput(cents?: number): string {
  if (cents == null) return ''
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2)
}

/** Min above max: the sheet won't apply it. */
export function valueRangeError(filters: CollectionFilters): string | undefined {
  const { min_value, max_value } = filters
  if (min_value != null && max_value != null && min_value > max_value) {
    return 'The minimum is above the maximum.'
  }
}

export type CollectionFacets = {
  /** Cards in the collection (within the search). */
  total: number
  /** Cards the search and filters match. */
  matching: number
  raw: number
  graded: number
  companies: { slug: string; name: string; count: number }[]
  genres: { value: string; count: number }[]
  listed: number
  unlisted: number
  /** Highest per-copy value, in cents. */
  max_value: number
}

export function useCollectionFacets(
  collectionId: string | undefined,
  search: string | undefined,
  filters: CollectionFilters | null | undefined,
  enabled = true
) {
  const normalized = normalizeFilters(filters)
  return useQuery({
    enabled: Boolean(collectionId) && enabled,
    queryKey: [...qk.collectionItems(collectionId), 'facets', search ?? '', normalized],
    queryFn: async () => {
      const { data, error } = await getSupabase().rpc('collection_item_facets', {
        p_collection_id: collectionId!,
        ...(search ? { p_search: search } : {}),
        ...(normalized ? { p_filters: normalized } : {}),
      })
      if (error) throw error
      return data as unknown as CollectionFacets
    },
    // The count updates as the sheet's choices change; keep the last one showing meanwhile.
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  })
}
