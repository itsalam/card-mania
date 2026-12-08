// ITS-153: review the other party once a deal is complete.
//
// Design refs (Mobbin): rating first, then an optional comment, then one Submit, Grailed's
// "Rate Your Purchase" https://mobbin.com/screens/8a3f9e86-665f-41e5-9821-7dce35975294; a
// single star row per review, eBay "Share Feedback"
// https://mobbin.com/screens/cd97a659-4ee4-40c3-987b-d582cda3be41.

import {
  REVIEW_COMMENT_MAX,
  reviewErrorMessage,
  useSubmitReview,
  useTransactionReviewState,
  type ReviewBody,
} from '@/client/transactions/reviews'
import { useToast } from '@/components/Toast'
import { HeaderTitle } from '@/components/ui/header-title'
import { Modal } from '@/components/ui/modal'
import { SheetButton } from '@/components/ui/sheet-button'
import { Text } from '@/components/ui/text/base-text'
import { useProfiles } from '@/features/users/client/load-user'
import { Star } from 'lucide-react-native'
import React, { useEffect, useState } from 'react'
import { TextInput, View } from 'react-native'
// ui-lib's TouchableOpacity, not Pressable: the sheet's drag gesture swallows Pressable taps
// (see components/ui/sheet-button.tsx).
import { Colors, TouchableOpacity } from 'react-native-ui-lib'

const RATING_LABELS = ['', 'Poor', 'Fair', 'Good', 'Great', 'Excellent'] as const

/** Five stars. With onChange it's an input (each star is a button); without, a display. */
export function StarRating({
  value,
  size = 16,
  onChange,
  disabled,
  testIDPrefix,
}: {
  value: number
  size?: number
  onChange?: (rating: number) => void
  disabled?: boolean
  testIDPrefix?: string
}) {
  const stars = [1, 2, 3, 4, 5].map((n) => {
    const filled = n <= Math.round(value)
    const icon = (
      <Star
        size={size}
        color={filled ? Colors.$accentYellow : Colors.rgba(Colors.$outlineNeutral, 0.8)}
        fill={filled ? Colors.$accentYellow : 'transparent'}
      />
    )
    if (!onChange) return <View key={n}>{icon}</View>
    return (
      <TouchableOpacity
        key={n}
        onPress={() => onChange(n)}
        disabled={disabled}
        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
        accessibilityRole="button"
        accessibilityLabel={`${n} star${n === 1 ? '' : 's'}`}
        accessibilityState={{ selected: n === value, disabled: Boolean(disabled) }}
        testID={testIDPrefix ? `${testIDPrefix}-${n}` : undefined}
      >
        {icon}
      </TouchableOpacity>
    )
  })
  return (
    <View
      style={{ flexDirection: 'row', gap: onChange ? size / 4 : 2 }}
      accessible={!onChange}
      accessibilityLabel={onChange ? undefined : `${value} out of 5 stars`}
    >
      {stars}
    </View>
  )
}

function ReviewCard({ label, review }: { label: string; review: ReviewBody }) {
  return (
    <View
      style={{
        gap: 6,
        padding: 12,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
        backgroundColor: Colors.$backgroundElevated,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ fontSize: 13, color: Colors.$textNeutral }}>{label}</Text>
        <StarRating value={review.rating} size={14} />
      </View>
      {review.comment ? <Text style={{ fontSize: 15 }}>{review.comment}</Text> : null}
    </View>
  )
}

function Note({ children }: { children: React.ReactNode }) {
  return <Text style={{ fontSize: 13, color: Colors.$textNeutral }}>{children}</Text>
}

function formatDay(iso: string | null) {
  if (!iso) return null
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

/**
 * The Review block on a completed order: a star row to start a review, or your review and
 * theirs (theirs shows once both have reviewed or after 14 days).
 */
export function TransactionReviewSection({
  transactionId,
  otherUserId,
}: {
  transactionId: string
  otherUserId: string
}) {
  const { data: state, isLoading } = useTransactionReviewState(transactionId)
  const { data: profiles } = useProfiles([otherUserId])
  const other = profiles?.[otherUserId]
  const otherName = other?.username ? `@${other.username}` : 'them'
  const [sheetRating, setSheetRating] = useState<number | null>(null)

  if (isLoading || !state) return null

  return (
    <View style={{ paddingHorizontal: 20, paddingBottom: 16, gap: 10 }} testID="review-section">
      {state.can_review ? (
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 15 }}>How was your deal with {otherName}?</Text>
          <StarRating value={0} size={30} onChange={setSheetRating} testIDPrefix="review-star" />
          {state.their_review_pending ? (
            <Note>{otherName} reviewed you. Leave yours to see it.</Note>
          ) : null}
        </View>
      ) : null}

      {state.mine ? <ReviewCard label="Your review" review={state.mine} /> : null}

      {state.theirs ? (
        <ReviewCard label={`${otherName}'s review`} review={state.theirs} />
      ) : state.mine ? (
        <Note>
          {`${otherName}'s review shows here once they leave one. Yours becomes visible to them when they do`}
          {state.reveal_at ? `, or on ${formatDay(state.reveal_at)}.` : '.'}
        </Note>
      ) : null}

      <ReviewSheet
        visible={sheetRating != null}
        initialRating={sheetRating ?? 0}
        transactionId={transactionId}
        revieweeId={otherUserId}
        revieweeName={otherName}
        onDismiss={() => setSheetRating(null)}
      />
    </View>
  )
}

export function ReviewSheet({
  visible,
  initialRating,
  transactionId,
  revieweeId,
  revieweeName,
  onDismiss,
}: {
  visible: boolean
  initialRating: number
  transactionId: string
  revieweeId: string
  revieweeName: string
  onDismiss: () => void
}) {
  const { showToast } = useToast()
  const submit = useSubmitReview(transactionId, revieweeId)
  const [rating, setRating] = useState(initialRating)
  const [comment, setComment] = useState('')

  useEffect(() => {
    if (visible) {
      setRating(initialRating)
      submit.reset()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, initialRating])

  // One-time commit: the button goes to a pending state at once, and the sheet only closes
  // when the server confirms (CLAUDE.md → Interaction patterns).
  const onSubmit = () => {
    if (!rating || submit.isPending) return
    submit.mutate(
      { rating, comment },
      {
        onSuccess: () => {
          showToast({ title: 'Review sent', message: '' })
          setComment('')
          onDismiss()
        },
        onError: (err) => showToast({ title: 'Error', message: reviewErrorMessage(err) }),
      }
    )
  }

  return (
    <Modal visible={visible} onDismiss={onDismiss}>
      {/* Modal title: centred, caption above (CLAUDE.md → Screen headers). */}
      <HeaderTitle
        caption={revieweeName}
        title="Leave a Review"
        style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 14 }}
      />
      <View style={{ paddingHorizontal: 20, gap: 16, paddingBottom: 8 }}>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <StarRating
            value={rating}
            size={36}
            onChange={setRating}
            disabled={submit.isPending}
            testIDPrefix="review-sheet-star"
          />
          <Text style={{ fontSize: 15, color: Colors.$textNeutral, minHeight: 20 }}>
            {RATING_LABELS[rating] ?? ''}
          </Text>
        </View>
        <View style={{ gap: 6 }}>
          <TextInput
            value={comment}
            onChangeText={setComment}
            multiline
            maxLength={REVIEW_COMMENT_MAX}
            editable={!submit.isPending}
            placeholder="How did it go? Shipping, packaging, communication… (optional)"
            placeholderTextColor={Colors.$textNeutralLight}
            accessibilityLabel="Review comment"
            testID="review-comment"
            style={{
              minHeight: 96,
              padding: 12,
              fontSize: 15,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
              backgroundColor: Colors.$backgroundElevated,
              color: Colors.$textDefault,
              textAlignVertical: 'top',
            }}
          />
          <Text style={{ fontSize: 12, color: Colors.$textNeutralLight, alignSelf: 'flex-end' }}>
            {comment.length}/{REVIEW_COMMENT_MAX}
          </Text>
        </View>
        <Note>
          {`Reviews can't be edited. Yours shows once ${revieweeName} reviews too, or after 14 days.`}
        </Note>
        <SheetButton
          label={submit.isPending ? 'Sending…' : 'Submit Review'}
          variant="primary"
          disabled={!rating || submit.isPending}
          onPress={onSubmit}
        />
      </View>
    </Modal>
  )
}
