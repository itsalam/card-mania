// Buy Now · Make Offer · Trade on a post whose card is for sale (ITS-159). Shown on the feed, the
// post screen and the web post page, to anyone but the seller.
//
// Design refs (Mobbin):
// - LinkedIn feed post: the linked item's row with its call-to-action right under it:
//   https://mobbin.com/screens/65290bca-f933-4e6b-9795-00f54b81d98e
// - TikTok Shop bid sheet: the item on top, one large amount field, one primary button:
//   https://mobbin.com/screens/fd5ba40b-e365-43b2-b54e-1ff5a61acc8b
//
// Buy Now puts the card in the deal at the asking price and opens it for review. Until the
// payment step (ITS-148) exists, sending that deal is how a buyer buys at the asking price.
// Make Offer and Trade send an offer straight from the sheet.
import { availableQuantity } from '@/client/collections/listing'
import { CollectionItem } from '@/client/collections/types'
import { canBuyFromPost, Post } from '@/client/posts'
import { Text } from '@/components/ui/text/base-text'
import { useAddToCart, useCartItems, useClearCart, useOpenCart } from '@/features/cart/hooks'
import { getSupabase } from '@/lib/store/client'
import { reportError } from '@/lib/utils/report-error'
import { ArrowLeftRight, HandCoins, LucideIcon, ShoppingBag } from 'lucide-react-native'
import { useState } from 'react'
import { ActivityIndicator, Alert, Platform, TouchableOpacity, View } from 'react-native'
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
  const buyNow = useBuyNow(post)
  if (!post.card || !canBuyFromPost(post, viewerId)) return null
  const price = post.card.asking_price_cents

  const open = (mode: OfferSheetMode) => (viewerId ? setSheet(mode) : onSignInRequired?.())

  // The card row above already shows "For sale · $45": this is only the buttons under it.
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {price ? (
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

/** Puts the listing in the deal at the asking price, then opens the deal. */
function useBuyNow(post: Post) {
  const addToCart = useAddToCart()
  const cartItems = useCartItems()
  const clearCart = useClearCart()
  const openCart = useOpenCart()
  const { showToast } = useToast()
  const [pending, setPending] = useState(false)

  const run = async () => {
    const card = post.card
    if (!card?.listing_item_id || !card.asking_price_cents || pending) return
    setPending(true)
    try {
      const { data, error } = await getSupabase()
        .from('collection_items')
        .select('*')
        .eq('id', card.listing_item_id)
        .maybeSingle()
      if (error) throw error
      if (!data) throw new Error('Listing not found')
      const item = data as unknown as CollectionItem
      const available = availableQuantity(item)
      if (!available) {
        showToast({ title: 'Sold out', message: 'This card is no longer available.' })
        return
      }
      const add = () => {
        addToCart({
          data: { ...item, name: card.name, set_name: card.set_name },
          cart: {
            price: card.asking_price_cents!,
            originalPrice: card.asking_price_cents!,
            quantity: 1,
            maxQuantity: available,
          },
        })
        openCart()
      }
      // A deal is with one seller (same rule as the storefront).
      const otherSeller = cartItems.find((i) => i.data.user_id && i.data.user_id !== post.user_id)
      if (!otherSeller) return add()
      const replace = () => {
        clearCart()
        add()
      }
      if (Platform.OS === 'web') {
        if (window.confirm('Your deal has cards from another seller. Clear it and add this card?'))
          replace()
        return
      }
      Alert.alert(
        'Replace your deal?',
        'Your deal has cards from another seller. Clear it and add this card?',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Clear & Add', style: 'destructive', onPress: replace },
        ]
      )
    } catch (error) {
      reportError({ context: 'ListingActions.buyNow', error, metadata: { postId: post.id } })
      showToast({ title: "Couldn't open this listing", message: 'Please try again.' })
    } finally {
      setPending(false)
    }
  }

  return { run, pending }
}
