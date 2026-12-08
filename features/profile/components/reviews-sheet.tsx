// ITS-153: a user's reviews, opened from the rating on their profile.
//
// Design refs (Mobbin): a large average with the review count, then All / Sold / Bought chips
// over the list, Depop https://mobbin.com/screens/723107f1-4475-4bc3-8a4f-1d723901559e and
// Vinted https://mobbin.com/screens/d1d18381-7dfe-4134-af92-17be7c5d211a; each review as
// reviewer, stars, date and comment, Fiverr
// https://mobbin.com/screens/3bed62eb-973b-46bb-93ac-5e9a7bc4a301.

import {
  formatRating,
  reviewCountLabel,
  useUserReviews,
  useUserReviewSummary,
  type ReviewRole,
  type UserReview,
} from '@/client/transactions/reviews'
import { Chip } from '@/components/ui/chip'
import { HeaderTitle } from '@/components/ui/header-title'
import { Modal } from '@/components/ui/modal'
import { Text } from '@/components/ui/text/base-text'
import { StarRating } from '@/features/transactions/review'
import { UserAvatar } from '@/features/users/components/UserAvatars'
import React, { useState } from 'react'
import { ActivityIndicator, ScrollView, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'

const FILTERS: { label: string; role: ReviewRole | null }[] = [
  { label: 'All', role: null },
  { label: 'As seller', role: 'seller' },
  { label: 'As buyer', role: 'buyer' },
]

function ReviewRow({ review }: { review: UserReview }) {
  const name = review.reviewer_display_name || review.reviewer_username || 'Collector'
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 12,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: Colors.rgba(Colors.$outlineNeutral, 0.25),
      }}
      testID="review-row"
    >
      <UserAvatar
        size="sm"
        user={{
          username: review.reviewer_username,
          display_name: review.reviewer_display_name,
          avatar_url: review.reviewer_avatar_url,
        }}
        fallbackId={review.reviewer_id}
      />
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ fontFamily: 'Montserrat_600SemiBold', fontSize: 15 }}>{name}</Text>
          <Text style={{ fontSize: 12, color: Colors.$textNeutral }}>
            {new Date(review.created_at).toLocaleDateString(undefined, {
              month: 'short',
              year: 'numeric',
            })}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <StarRating value={review.rating} size={13} />
          <Text style={{ fontSize: 12, color: Colors.$textNeutral }}>
            {review.reviewee_role === 'seller' ? 'Sale' : 'Purchase'}
          </Text>
        </View>
        {review.comment ? <Text style={{ fontSize: 15 }}>{review.comment}</Text> : null}
      </View>
    </View>
  )
}

export function ReviewsSheet({
  visible,
  onDismiss,
  userId,
  username,
}: {
  visible: boolean
  onDismiss: () => void
  userId: string
  username?: string | null
}) {
  const [role, setRole] = useState<ReviewRole | null>(null)
  const { data: summary } = useUserReviewSummary(userId)
  const reviews = useUserReviews(userId, role, visible)
  const rows = reviews.data?.pages.flat() ?? []
  const average = formatRating(summary?.average)

  return (
    <Modal visible={visible} onDismiss={onDismiss}>
      {/* Modal title: centred, caption above (CLAUDE.md → Screen headers). */}
      <HeaderTitle
        caption={username ? `@${username}` : undefined}
        title="Reviews"
        style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 14 }}
      />
      <View style={{ paddingHorizontal: 20, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Text style={{ fontFamily: 'Montserrat_700Bold', fontSize: 40, lineHeight: 46 }}>
            {average ?? '–'}
          </Text>
          <View style={{ gap: 4 }}>
            <StarRating value={summary?.average ?? 0} size={18} />
            <Text style={{ fontSize: 13, color: Colors.$textNeutral }}>
              {reviewCountLabel(summary?.count ?? 0)}
            </Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {FILTERS.map((f) => {
            const count =
              f.role === 'seller'
                ? summary?.as_seller
                : f.role === 'buyer'
                  ? summary?.as_buyer
                  : summary?.count
            return (
              <Chip
                key={f.label}
                label={count != null ? `${f.label} · ${count}` : f.label}
                active={role === f.role}
                onPress={() => setRole(f.role)}
                inSheet
              />
            )
          })}
        </View>
      </View>
      <ScrollView
        style={{ maxHeight: 420 }}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24 }}
        onScroll={({ nativeEvent: e }) => {
          const nearEnd =
            e.layoutMeasurement.height + e.contentOffset.y >= e.contentSize.height - 200
          if (nearEnd && reviews.hasNextPage && !reviews.isFetchingNextPage) {
            reviews.fetchNextPage()
          }
        }}
        scrollEventThrottle={200}
      >
        {reviews.isLoading ? (
          <ActivityIndicator style={{ marginTop: 24 }} color={Colors.$iconNeutral} />
        ) : rows.length === 0 ? (
          <Text style={{ marginTop: 24, textAlign: 'center', color: Colors.$textNeutral }}>
            {role ? 'No reviews here yet.' : 'No reviews yet.'}
          </Text>
        ) : (
          rows.map((r) => <ReviewRow key={r.id} review={r} />)
        )}
        {reviews.isFetchingNextPage ? (
          <ActivityIndicator style={{ marginTop: 12 }} color={Colors.$iconNeutral} />
        ) : null}
      </ScrollView>
    </Modal>
  )
}
