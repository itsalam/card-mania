import { getSupabase } from '@/lib/store/client'
import { qk } from '@/lib/store/functions/helpers'
import { useUserStore } from '@/lib/store/useUserStore'
import { useQuery, useQueryClient } from '@tanstack/react-query'

const getUserProfile = async (userId: string) => {
  let q = await getSupabase()
    .rpc('get_public_profile', {
      target_user_id: userId,
    })
    .maybeSingle()
  const { data, error } = await q
  if (error) throw error
  return data
}

export const useUserProfile = (userId: string) => {
  return useQuery({
    queryKey: [qk.profile, userId],
    queryFn: () => getUserProfile(userId),
    staleTime: 60 * 60 * 1000 * 24, // 24h
    gcTime: 60 * 60 * 1000 * 48, // 48h
  })
}

export type PublicProfile = {
  user_id: string
  username: string | null
  display_name: string | null
  avatar_url: string | null
  is_seller: boolean
}

/**
 * Fetches public profiles for a list of user IDs in a single RPC call.
 * Returns a stable Record<userId, PublicProfile> map for O(1) lookups.
 * Results are cached for 24h (stale) / 48h (gc) — same policy as useUserProfile.
 */
const getPublicProfiles = async (userIds: string[]): Promise<Record<string, PublicProfile>> => {
  if (userIds.length === 0) return {}
  const supabase = getSupabase()
  const { data, error } = await supabase.rpc('get_public_profiles', {
    user_ids: userIds,
  })
  if (error) throw error
  const map: Record<string, PublicProfile> = {}
  for (const row of data ?? []) {
    map[row.user_id] = row
  }
  return map
}

const getSellers = async (excludeUserId?: string, limit = 10): Promise<PublicProfile[]> => {
  const supabase = getSupabase()
  const { data, error } = await supabase.rpc('get_suggested_sellers', {
    exclude_user_id: excludeUserId ?? null,
    result_limit: limit,
  })
  if (error) throw error
  return (data ?? []) as PublicProfile[]
}

/** Fetches up to `limit` seller profiles who have active storefront listings, excluding the current user. */
export const useSellers = (limit = 10) => {
  const userId = useUserStore((s) => s.user?.id)
  return useQuery({
    queryKey: [...qk.profile, 'sellers', userId ?? 'anon', limit],
    queryFn: () => getSellers(userId, limit),
    staleTime: 30 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
  })
}

/**
 * Batch-fetches public profiles for a set of user IDs.
 * Deduplicates IDs and skips the query when the list is empty.
 * Safe to call with a changing array — React Query re-fetches only when the
 * sorted key string changes.
 */
const profilesKey = (ids: string[]) => [qk.profile, 'batch', ids] as const

export const useProfiles = (userIds: string[]) => {
  const qc = useQueryClient()
  // stable, deduplicated key so React Query doesn't refetch on every render
  const dedupedIds = [...new Set(userIds)].sort()
  return useQuery({
    queryKey: profilesKey(dedupedIds),
    queryFn: async () => {
      const profiles = await getPublicProfiles(dedupedIds)
      // A list batch-loads everyone it shows; seed each person's single-id entry too, so rows
      // that look up one profile (offer and order cards) paint their name from cache instead of
      // fetching it one by one.
      if (dedupedIds.length > 1) {
        for (const id of dedupedIds) {
          if (profiles[id]) qc.setQueryData(profilesKey([id]), { [id]: profiles[id] })
        }
      }
      return profiles
    },
    enabled: dedupedIds.length > 0,
    staleTime: 60 * 60 * 1000 * 24, // 24h
    gcTime: 60 * 60 * 1000 * 48, // 48h
  })
}
