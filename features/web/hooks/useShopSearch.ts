import type { ShopResult } from '@/client/social-search'
import { getSupabase } from '@/lib/store/client'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

/** Listed shops matching the seller, the shop, or a card in stock (ITS-228). Works signed out. */
export function useShopSearch(query: string, limit = 4) {
  const [debounced, setDebounced] = useState(query)

  useEffect(() => {
    const id = setTimeout(() => setDebounced(query.trim()), 300)
    return () => clearTimeout(id)
  }, [query])

  return useQuery({
    queryKey: ['web', 'shop-search', debounced, limit],
    queryFn: async (): Promise<ShopResult[]> => {
      // Not in the generated types until CI regenerates them after deploy.
      const { data, error } = await getSupabase().rpc(
        'search_storefronts' as never,
        { p_q: debounced, p_limit: limit } as never
      )
      if (error) throw error
      return ((data as any[] | null) ?? []).map((row) => ({
        ...row,
        item_count: Number(row.item_count),
        matched_item_count: Number(row.matched_item_count),
        preview_card_ids: row.preview_card_ids ?? [],
      }))
    },
    enabled: debounced.length >= 2,
    staleTime: 30_000,
  })
}
