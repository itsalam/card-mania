// Buy Now · Make Offer · Trade on a post whose card is for sale (ITS-159). Shown on the feed, the
// post screen and the web post page, to anyone but the seller.
//
// Design refs (Mobbin):
// - LinkedIn feed post: the linked item's row with its call-to-action right under it:
//   https://mobbin.com/screens/65290bca-f933-4e6b-9795-00f54b81d98e
// - TikTok Shop bid sheet: the item on top, one large amount field, one primary button:
//   https://mobbin.com/screens/fd5ba40b-e365-43b2-b54e-1ff5a61acc8b
//
// Buy Now (ITS-148) buys the card at the asking price: it creates the order, holds the card and
// opens checkout. It shows only when the seller can take payments (their Stripe payouts are set
// up); otherwise buyers make an offer. Make Offer and Trade send an offer straight from the sheet.
import {
  CHECKOUT_ERROR_COPY,
  CheckoutError,
  useBuyNow,
  useSellerPayoutsReady,
} from '@/client/checkout'
import { canBuyFromPost, Post } from '@/client/posts'
import { Text } from '@/components/ui/text/base-text'
import { reportError } from '@/lib/utils/report-error'
import { ArrowLeftRight, HandCoins, LucideIcon, ShoppingBag } from 'lucide-react-native'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, TouchableOpacity, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'
import { useToast } from '@/components/Toast'
import { OfferSheet, OfferSheetMode } from './OfferSheet'

export function ListingActions({
  post,
  viewerId,
  onSignInRequired,
}: {
  post: Post
  viewerId?: string | null
  onSignInRequired?: () => void
}) {
  const [sheet, setSheet] = useState<OfferSheetMode | null>(null)
  const buyNow = useBuyNowFromPost(post)
  const buyable = Boolean(post.card && canBuyFromPost(post, viewerId))
  // Signed-out viewers see Buy Now and are asked to sign in; the check needs a session.
  const { data: payoutsReady } = useSellerPayoutsReady(post.user_id, buyable && Boolean(viewerId))
  if (!post.card || !buyable) return null
  const price = post.card.asking_price_cents
  const showBuyNow = Boolean(price) && (!viewerId || payoutsReady === true)

  const open = (mode: OfferSheetMode) => (viewerId ? setSheet(mode) : onSignInRequired?.())

  // The card row above already shows "For sale · $45": this is only the buttons under it.
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {showBuyNow ? (
          <ActionPill
            icon={ShoppingBag}
            label="Buy Now"
            filled
            pending={buyNow.pending}
            onPress={() => (viewerId ? buyNow.run() : onSignInRequired?.())}
          />
        ) : null}
        <ActionPill icon={HandCoins} label="Make Offer" onPress={() => open('offer')} />
        <ActionPill icon={ArrowLeftRight} label="Trade" onPress={() => open('trade')} />
      </View>
      {sheet ? (
        <OfferSheet post={post} mode={sheet} visible onDismiss={() => setSheet(null)} />
      ) : null}
    </View>
  )
}

function ActionPill({
  icon: Icon,
  label,
  filled,
  pending,
  onPress,
}: {
  icon: LucideIcon
  label: string
  filled?: boolean
  pending?: boolean
  onPress: () => void
}) {
  const color = filled ? Colors.$textOnFill : Colors.$textDefault
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={pending}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: Boolean(pending) }}
      style={{
        flex: 1,
        height: 40,
        borderRadius: 999,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        borderWidth: filled ? 0 : 1,
        borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
        backgroundColor: filled
          ? Colors.$backgroundPrimaryHeavy
          : Colors.rgba(Colors.$backgroundDefault, 0.92),
      }}
    >
      {pending ? (
        <ActivityIndicator size="small" color={filled ? Colors.$iconOnFill : Colors.$iconNeutral} />
      ) : (
        <Icon size={16} color={filled ? Colors.$iconOnFill : Colors.$iconDefault} />
      )}
      <Text numberOfLines={1} style={{ fontFamily: 'Montserrat_600SemiBold', fontSize: 13, color }}>
        {label}
      </Text>
    </TouchableOpacity>
  )
}

/** Buys the card at the asking price (ITS-148): creates the order, holds the card, opens checkout. */
function useBuyNowFromPost(post: Post) {
  const router = useRouter()
  const { showToast } = useToast()
  const buyNow = useBuyNow()

  const run = () => {
    const card = post.card
    if (!card?.listing_item_id || !card.asking_price_cents || buyNow.isPending) return
    buyNow.mutate(
      {
        listingItemId: card.listing_item_id,
        snapshot: { title: card.name, set_name: card.set_name, card_id: card.card_id },
      },
      {
        onSuccess: ({ offerId }) => router.push(`/checkout/${offerId}`),
        onError: (error) => {
          const code = error instanceof CheckoutError ? error.code : 'UNKNOWN'
          if (code === 'UNKNOWN') {
            reportError({ context: 'ListingActions.buyNow', error, metadata: { postId: post.id } })
          }
          showToast(CHECKOUT_ERROR_COPY[code])
        },
      }
    )
  }

  return { run, pending: buyNow.isPending }
}
