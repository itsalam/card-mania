// ITS-153: reviews after completed transactions.
//
// Double-blind: a review stays hidden, even from the person it's about, until both parties
// have reviewed or 14 days have passed since completion (see the migration). The server
// enforces this; the client only shows what the RPCs return.

import { getSupabase } from '@/lib/store/client'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

export type ReviewRole = 'buyer' | 'seller'

export type ReviewBody = { rating: number; comment: string | null; created_at: string }

export type TransactionReviewState = {
  can_review: boolean
  my_role: ReviewRole
  reveal_at: string | null
  mine: ReviewBody | null
  theirs: ReviewBody | null
  their_review_pending: boolean
}

export type UserReview = {
  id: string
  rating: number
  comment: string | null
  created_at: string
  /** The reviewed user's side of the deal: 'seller' = a sale, 'buyer' = a purchase. */
  reviewee_role: ReviewRole
  reviewer_id: string
  reviewer_username: string | null
  reviewer_display_name: string | null
  reviewer_avatar_url: string | null
}

export type ReviewSummary = {
  count: number
  average: number | null
  as_seller: number
  as_buyer: number
  distribution: Record<'1' | '2' | '3' | '4' | '5', number>
}

export const REVIEW_COMMENT_MAX = 500
export const REVIEWS_PAGE_SIZE = 20

export const reviewKeys = {
  transaction: (transactionId: string | undefined) => ['review-state', transactionId] as const,
  summary: (userId: string | undefined) => ['review-summary', userId] as const,
  list: (userId: string | undefined, role: ReviewRole | null) => ['reviews', userId, role] as const,
}

// The review RPCs aren't in the generated types until CI regenerates them after deploy.
const rpc = (name: string, args: Record<string, unknown>) =>
  (getSupabase() as any).rpc(name, args) as Promise<{ data: any; error: any }>

/** "4.8" for an average, or null when there are no reviews. */
export function formatRating(average: number | null | undefined): string | null {
  if (average == null || !Number.isFinite(Number(average))) return null
  return Number(average).toFixed(1)
}

/** "1 review", "12 reviews". */
export function reviewCountLabel(count: number): string {
  return `${count} review${count === 1 ? '' : 's'}`
}

/** What a submit error means for the person, from the RPC's own wording. */
export function reviewErrorMessage(err: unknown): string {
  const msg = (err as { message?: string } | null)?.message ?? ''
  if (/already reviewed|once the deal is complete|1 to 5 stars|500 characters/i.test(msg)) {
    return msg
  }
  return 'Could not send your review. Please try again.'
}

export function useTransactionReviewState(transactionId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: reviewKeys.transaction(transactionId),
    enabled: Boolean(transactionId) && enabled,
    queryFn: async (): Promise<TransactionReviewState | null> => {
      const { data, error } = await rpc('get_transaction_review_state', {
        p_transaction_id: transactionId,
      })
      if (error) throw error
      return (data ?? null) as TransactionReviewState | null
    },
  })
}

/**
 * Submits a review. A one-time commit (it can't be edited), so the UI shows a pending state
 * rather than an optimistic success.
 */
export function useSubmitReview(transactionId: string | undefined, revieweeId?: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { rating: number; comment: string }) => {
      const { data, error } = await rpc('submit_transaction_review', {
        p_transaction_id: transactionId,
        p_rating: input.rating,
        p_comment: input.comment.trim() || null,
      })
      if (error) throw error
      return data
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: reviewKeys.transaction(transactionId) })
      if (revieweeId) {
        qc.invalidateQueries({ queryKey: reviewKeys.summary(revieweeId) })
        qc.invalidateQueries({ queryKey: ['reviews', revieweeId] })
      }
    },
  })
}

export function useUserReviewSummary(userId: string | undefined) {
  return useQuery({
    queryKey: reviewKeys.summary(userId),
    enabled: Boolean(userId),
    queryFn: async (): Promise<ReviewSummary> => {
      const { data, error } = await rpc('get_user_review_summary', { p_user_id: userId })
      if (error) throw error
      return {
        count: Number(data?.count ?? 0),
        average: data?.average == null ? null : Number(data.average),
        as_seller: Number(data?.as_seller ?? 0),
        as_buyer: Number(data?.as_buyer ?? 0),
        distribution: data?.distribution ?? { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
      }
    },
  })
}

export function useUserReviews(
  userId: string | undefined,
  role: ReviewRole | null,
  enabled = true
) {
  return useInfiniteQuery({
    queryKey: reviewKeys.list(userId, role),
    enabled: Boolean(userId) && enabled,
    initialPageParam: 0,
    queryFn: async ({ pageParam }): Promise<UserReview[]> => {
      const { data, error } = await rpc('get_user_reviews', {
        p_user_id: userId,
        p_role: role,
        p_limit: REVIEWS_PAGE_SIZE,
        p_offset: pageParam,
      })
      if (error) throw error
      return (data ?? []) as UserReview[]
    },
    getNextPageParam: (last, pages) =>
      last.length < REVIEWS_PAGE_SIZE ? undefined : pages.length * REVIEWS_PAGE_SIZE,
  })
}
