// ITS-183: server-side marketplace filters. search_marketplace_listings filters every listed
// item on the server (not just the cached sections), sorts and pages them;
// get_marketplace_filter_options supplies the sheet's option lists.

import { getSupabase } from '@/lib/store/client'
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query'
import type { FeaturedListing } from './index'

export type MarketSort = 'newest' | 'price_asc' | 'price_desc' | 'popular'
export type MarketGrading = 'all' | 'graded' | 'ungraded'

/** What the buyer filters by. Empty fields don't filter. Prices are in cents. */
export type MarketFilters = {
  sort: MarketSort
  genres: string[]
  sets: string[]
  grading: MarketGrading
  /** Grading company slugs (psa, bgs, ...). */
  companies: string[]
  gradeMin: number | null
  player: string
  yearMin: number | null
  yearMax: number | null
  serialOnly: boolean
  priceMin: number | null
  priceMax: number | null
  withinKm: number | null
}

export const DEFAULT_MARKET_FILTERS: MarketFilters = {
  sort: 'newest',
  genres: [],
  sets: [],
  grading: 'all',
  companies: [],
  gradeMin: null,
  player: '',
  yearMin: null,
  yearMax: null,
  serialOnly: false,
  priceMin: null,
  priceMax: null,
  withinKm: null,
}

export const MARKET_PAGE_SIZE = 30

export const MARKET_SORT_LABELS: Record<MarketSort, string> = {
  newest: 'Newest',
  price_asc: 'Lowest price',
  price_desc: 'Highest price',
  popular: 'Popular',
}

/** "1 filter" / "3 filters", or null when none are on. */
export function filterCountLabel(f: MarketFilters): string | null {
  const n = activeMarketFilterCount(f)
  return n ? `${n} filter${n === 1 ? '' : 's'}` : null
}

export type MarketSearchListing = FeaturedListing & {
  player: string | null
  year: number | null
  serial_number: string | null
  grade_value: number | null
  price_cents: number
  total_count: number
}

export type MarketFilterOptions = {
  genres: { value: string; count: number }[]
  sets: { value: string; count: number }[]
  companies: { value: string; count: number }[]
  year_min: number | null
  year_max: number | null
}

/** How many filter groups are on (a range counts once), for the Filter button's badge. */
export function activeMarketFilterCount(f: MarketFilters): number {
  return (
    (f.genres.length ? 1 : 0) +
    (f.sets.length ? 1 : 0) +
    (f.grading !== 'all' ? 1 : 0) +
    (f.companies.length ? 1 : 0) +
    (f.gradeMin != null ? 1 : 0) +
    (f.player.trim() ? 1 : 0) +
    (f.yearMin != null || f.yearMax != null ? 1 : 0) +
    (f.serialOnly ? 1 : 0) +
    (f.priceMin != null || f.priceMax != null ? 1 : 0) +
    (f.withinKm != null ? 1 : 0)
  )
}

/** Filtering or sorting: the Market tab shows one result list instead of its sections. */
export function isMarketSearchActive(f: MarketFilters): boolean {
  return activeMarketFilterCount(f) > 0 || f.sort !== 'newest'
}

/** Ungraded copies have no company or grade, so choosing "Ungraded" clears those. */
export function withGrading(f: MarketFilters, grading: MarketGrading): MarketFilters {
  return grading === 'ungraded'
    ? { ...f, grading, companies: [], gradeMin: null }
    : { ...f, grading }
}

/** A 4-digit year typed into a field. Blank is no bound. */
export function parseYear(input: string): { year?: number; invalid?: boolean } {
  const t = input.trim()
  if (!t) return {}
  if (!/^(19|20)\d{2}$/.test(t)) return { invalid: true }
  return { year: Number(t) }
}

/** Why the sheet can't apply the filters, if it can't. */
export function marketFiltersError(f: MarketFilters): string | undefined {
  if (f.priceMin != null && f.priceMax != null && f.priceMin > f.priceMax) {
    return 'The minimum price is above the maximum.'
  }
  if (f.yearMin != null && f.yearMax != null && f.yearMin > f.yearMax) {
    return 'The first year is after the last.'
  }
}

export function toSearchArgs(f: MarketFilters) {
  return {
    p_genres: f.genres.length ? f.genres : null,
    p_sets: f.sets.length ? f.sets : null,
    p_grading: f.grading,
    p_companies: f.companies.length ? f.companies : null,
    p_grade_min: f.gradeMin,
    p_player: f.player.trim() || null,
    p_year_min: f.yearMin,
    p_year_max: f.yearMax,
    p_serial_only: f.serialOnly,
    p_price_min_cents: f.priceMin,
    p_price_max_cents: f.priceMax,
    p_within_km: f.withinKm,
    p_sort: f.sort,
  }
}

async function search(f: MarketFilters, limit: number, offset: number) {
  // Not in the generated types until CI regenerates them after deploy.
  const { data, error } = await (getSupabase() as any).rpc('search_marketplace_listings', {
    ...toSearchArgs(f),
    p_limit: limit,
    p_offset: offset,
  })
  if (error) throw error
  return ((data ?? []) as MarketSearchListing[]).map((row) => ({
    ...row,
    total_count: Number(row.total_count),
  }))
}

/** Every listed item matching the filters, 30 at a time. */
export function useMarketplaceSearch(filters: MarketFilters, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ['marketplace', 'search', toSearchArgs(filters)],
    enabled,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => search(filters, MARKET_PAGE_SIZE, pageParam),
    getNextPageParam: (last, pages) =>
      last.length < MARKET_PAGE_SIZE ? undefined : pages.length * MARKET_PAGE_SIZE,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  })
}

/** How many listings the sheet's draft matches, for "Show N listings". */
export function useMarketplaceMatchCount(filters: MarketFilters, enabled: boolean) {
  return useQuery({
    queryKey: ['marketplace', 'search-count', toSearchArgs(filters)],
    enabled,
    queryFn: async () => (await search(filters, 1, 0))[0]?.total_count ?? 0,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  })
}

export function useMarketplaceFilterOptions(enabled = true) {
  return useQuery({
    queryKey: ['marketplace', 'filter-options'],
    enabled,
    queryFn: async (): Promise<MarketFilterOptions> => {
      const { data, error } = await (getSupabase() as any).rpc('get_marketplace_filter_options')
      if (error) throw error
      return {
        genres: data?.genres ?? [],
        sets: data?.sets ?? [],
        companies: data?.companies ?? [],
        year_min: data?.year_min ?? null,
        year_max: data?.year_max ?? null,
      }
    },
    staleTime: 5 * 60_000,
  })
}
