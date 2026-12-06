// Search for people, public collections and shops (ITS-160). Each tab has its own RPC
// (supabase/migrations/20261213000000_its160_social_search.sql); with no text they return
// suggestions, so a tab is never blank before you type.
import { getSupabase } from '@/lib/store/client'
import { useQuery } from '@tanstack/react-query'

export type SocialSearchKind = 'people' | 'collections' | 'shops'

export type PersonResult = {
  user_id: string
  username: string
  display_name: string | null
  avatar_url: string | null
  is_seller: boolean
  follower_count: number
  is_following: boolean
}

export type CollectionResult = {
  collection_id: string
  name: string
  description: string | null
  accent_color: string | null
  owner_id: string
  owner_username: string | null
  owner_display_name: string | null
  owner_avatar_url: string | null
  item_count: number
  preview_card_ids: string[]
}

export type ShopResult = {
  storefront_id: string
  seller_id: string
  seller_username: string | null
  seller_display_name: string | null
  seller_avatar_url: string | null
  title: string | null
  item_count: number
  matched_item_count: number
  preview_card_ids: string[]
}

type ResultFor = {
  people: PersonResult
  collections: CollectionResult
  shops: ShopResult
}

const RPC: Record<SocialSearchKind, string> = {
  people: 'search_people',
  collections: 'search_collections',
  shops: 'search_storefronts',
}

export const socialSearchKeys = {
  all: ['social-search'] as const,
  kind: (kind: SocialSearchKind, q: string) => ['social-search', kind, q] as const,
}

/** Results for one tab. `q` should already be debounced by the caller. */
export function useSocialSearch<K extends SocialSearchKind>(kind: K, q: string, enabled = true) {
  const query = q.trim()
  return useQuery({
    queryKey: socialSearchKeys.kind(kind, query),
    queryFn: async (): Promise<ResultFor[K][]> => {
      // Not in the generated types until CI regenerates them after deploy.
      const { data, error } = await getSupabase().rpc(
        RPC[kind] as never,
        {
          p_q: query,
          p_limit: 30,
        } as never
      )
      if (error) throw error
      return ((data as any[] | null) ?? []).map((row) => ({
        ...row,
        ...('follower_count' in row ? { follower_count: Number(row.follower_count) } : {}),
        ...('item_count' in row ? { item_count: Number(row.item_count) } : {}),
        ...('matched_item_count' in row
          ? { matched_item_count: Number(row.matched_item_count) }
          : {}),
        ...('preview_card_ids' in row ? { preview_card_ids: row.preview_card_ids ?? [] } : {}),
      })) as ResultFor[K][]
    },
    enabled,
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  })
}

export { resultName } from './format'
