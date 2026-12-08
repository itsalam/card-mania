import { getSupabase } from '@/lib/store/client'
import { queryOptions, useQuery } from '@tanstack/react-query'

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL

export type FeaturedListing = {
  collection_item_id: string
  collection_id: string
  storefront_id: string
  seller_id: string
  seller_username: string | null
  seller_display_name: string | null
  seller_avatar_url: string | null
  item_kind: string
  ref_id: string
  grade_condition_id: string | null
  grading_company: string | null
  quantity: number
  variants: string[] | null
  listed_at: string | null
  name: string | null
  set_name: string | null
  latest_price: number | null
  grades_prices: Record<string, number> | null
  genre: string | null
  front_id: string | null
  back_id: string | null
  price_key: string
  market_value: number
  popularity_score: number | null
  /** ITS-134: the seller's asking price (cents); null means it sells at market_value. */
  asking_price_cents?: number | null
}

export type PublicStorefront = {
  storefront_id: string
  seller_id: string
  seller_username: string | null
  seller_display_name: string | null
  seller_avatar_url: string | null
  seller_is_seller: boolean
  title: string | null
  description: string | null
  tags: string[]
  listed_at: string | null
  item_count: number
}

/**
 * Personalized to the signed-in user (auth.uid() inside the RPC) — genre-affinity-ranked
 * listings excluding cards already owned. See get_recommended_listings in
 * supabase/migrations/20260916000000_its108_recommended_listings.sql.
 */
export function useRecommendedListings(limit = 20) {
  return useQuery<FeaturedListing[]>({
    queryKey: [supabaseUrl, 'marketplace', 'recommended', limit],
    queryFn: async () => {
      const { data, error } = await (getSupabase() as any).rpc('get_recommended_listings', {
        result_limit: limit,
      })
      if (error) throw error
      return (data ?? []) as FeaturedListing[]
    },
    staleTime: 60_000,
    gcTime: 5 * 60_000,
  })
}

export type MarketplaceSection = {
  section_key: string
  title: string
  sort_order: number
  refreshed_at: string | null
  items: FeaturedListing[]
}

/**
 * Marketplace sections served from the DB-side cache
 * (`get_marketplace_sections`), refreshed every 15 min by pg_cron. Each section
 * — Featured, Auctions·Graded, Auctions·Sealed — is a precomputed value with
 * its own query/ordering, not a client-side slice of one feed.
 */
/** Shared by useMarketplaceSections and the tab prefetch (ITS-103). */
export function marketplaceSectionsQueryOptions() {
  return queryOptions<MarketplaceSection[]>({
    queryKey: [supabaseUrl, 'marketplace', 'sections'],
    queryFn: async () => {
      const { data, error } = await (getSupabase() as any).rpc('get_marketplace_sections')
      if (error) throw error
      return (data ?? []) as MarketplaceSection[]
    },
    staleTime: 60_000,
    gcTime: 5 * 60_000,
  })
}

export function useMarketplaceSections() {
  return useQuery(marketplaceSectionsQueryOptions())
}

/** Shared by usePublicStorefronts and the tab prefetch (ITS-103). */
export function publicStorefrontsQueryOptions(limit = 20, pageParam?: string) {
  return queryOptions<PublicStorefront[]>({
    queryKey: [supabaseUrl, 'marketplace', 'storefronts', limit, pageParam],
    queryFn: async () => {
      const { data, error } = await (getSupabase() as any).rpc('get_public_storefronts', {
        result_limit: limit,
        page_param: pageParam ?? null,
      })
      if (error) throw error
      return (data ?? []) as PublicStorefront[]
    },
    staleTime: 60_000,
    gcTime: 5 * 60_000,
  })
}

export function usePublicStorefronts(limit = 20, pageParam?: string) {
  return useQuery(publicStorefrontsQueryOptions(limit, pageParam))
}
