import { getSupabase } from '@/lib/store/client'
import { qk } from '@/lib/store/functions/helpers'
import { useUserStore } from '@/lib/store/useUserStore'
import { reportError } from '@/lib/utils/report-error'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

const followedSellersKey = (userId?: string) => [
  ...qk.profile,
  'followed-sellers',
  userId ?? 'anon',
]

export type FollowCounts = { followers: number; following: number; isFollowing: boolean }

const followCountsKey = (userId?: string) => [...qk.profile, 'follow-counts', userId ?? 'none']

/** Follower and following counts for any user, and whether the signed-in user follows them
 *  (ITS-155). Readable signed out too. */
export function useFollowCounts(userId?: string) {
  const viewerId = useUserStore((s) => s.user?.id)
  return useQuery({
    // The viewer is part of the key: isFollowing depends on who's asking.
    queryKey: [...followCountsKey(userId), viewerId ?? 'anon'],
    queryFn: async (): Promise<FollowCounts> => {
      const { data, error } = await getSupabase().rpc('get_follow_counts' as any, {
        p_user_id: userId,
      })
      if (error) throw error
      const row = (data as any[] | null)?.[0]
      return {
        followers: Number(row?.followers ?? 0),
        following: Number(row?.following ?? 0),
        isFollowing: Boolean(row?.is_following),
      }
    },
    enabled: !!userId,
    staleTime: 60_000,
  })
}

/** All seller ids the current user follows, as a Set for O(1) `.has()` checks in card lists. */
export function useFollowedSellerIds() {
  const userId = useUserStore((s) => s.user?.id)
  return useQuery({
    queryKey: followedSellersKey(userId),
    queryFn: async () => {
      const { data, error } = await getSupabase().rpc('get_followed_sellers' as any)
      if (error) throw error
      return new Set((data ?? []).map((row: { seller_id: string }) => row.seller_id))
    },
    enabled: !!userId,
    staleTime: 60_000,
  })
}

/**
 * Toggles following a user (any user: the table is named for sellers, but nothing restricts it). Follows the useToggleWishlist pattern (client/card/wishlist.ts):
 * flip the cached Set synchronously in onMutate, roll back in onError, reconcile with the
 * server's actual result in onSuccess.
 */
export function useToggleSellerFollow() {
  const qc = useQueryClient()
  const userId = useUserStore((s) => s.user?.id)
  const key = followedSellersKey(userId)

  return useMutation({
    mutationFn: async (sellerId: string) => {
      const { data, error } = await getSupabase().rpc('toggle_seller_follow' as any, {
        p_seller_id: sellerId,
      })
      if (error) throw error
      return { sellerId, isFollowing: Boolean(data?.[0]?.is_following) }
    },
    onMutate: async (sellerId: string) => {
      await qc.cancelQueries({ queryKey: key })
      await qc.cancelQueries({ queryKey: followCountsKey(sellerId) })
      const prev = qc.getQueryData<Set<string>>(key)
      const wasFollowing = prev?.has(sellerId) ?? false
      qc.setQueryData<Set<string>>(key, (s) => {
        const next = new Set(s ?? [])
        wasFollowing ? next.delete(sellerId) : next.add(sellerId)
        return next
      })
      // Their follower count and the viewer's own following count move with the tap.
      const prevCounts = [
        ...qc.getQueriesData<FollowCounts>({ queryKey: followCountsKey(sellerId) }),
        ...qc.getQueriesData<FollowCounts>({ queryKey: followCountsKey(userId) }),
      ]
      const delta = wasFollowing ? -1 : 1
      qc.setQueriesData<FollowCounts>({ queryKey: followCountsKey(sellerId) }, (c) =>
        c ? { ...c, followers: Math.max(0, c.followers + delta), isFollowing: !wasFollowing } : c
      )
      qc.setQueriesData<FollowCounts>({ queryKey: followCountsKey(userId) }, (c) =>
        c ? { ...c, following: Math.max(0, c.following + delta) } : c
      )
      return { prev, prevCounts }
    },
    onError: (err, sellerId, ctx) => {
      if (ctx) {
        qc.setQueryData(key, ctx.prev)
        ctx.prevCounts.forEach(([k, v]) => qc.setQueryData(k, v))
      }
      reportError({ context: 'useToggleSellerFollow', error: err, metadata: { sellerId } })
    },
    onSuccess: ({ sellerId, isFollowing }) => {
      qc.setQueryData<Set<string>>(key, (s) => {
        const next = new Set(s ?? [])
        isFollowing ? next.add(sellerId) : next.delete(sellerId)
        return next
      })
    },
    onSettled: (_data, _err, sellerId) => {
      qc.invalidateQueries({ queryKey: followCountsKey(sellerId) })
      qc.invalidateQueries({ queryKey: followCountsKey(userId) })
      // The Following feed (ITS-159) includes every post by the people you follow, old ones
      // too, so a follow or unfollow changes what it shows.
      qc.invalidateQueries({ queryKey: ['posts', 'feed'] })
    },
  })
}
