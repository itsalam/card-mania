// Settings → Buying → Payment methods (ITS-148 part 3): the buyer's saved cards, with remove.
// Cards are added by ticking "Save payment details" when paying, so there's no add form here.
//
// Design refs (Mobbin):
// - OpenTable, payment methods list: brand + last 4, expiry, a trash button on each card:
//   https://mobbin.com/screens/54c5d536-5707-422e-ab74-202d37dd4574
// - Erewhon, "Manage cards" as bordered rows on a dark surface:
//   https://mobbin.com/screens/86f4223f-60db-4490-ba74-f00c9ad02a11
// - Rover, delete on each saved card:
//   https://mobbin.com/screens/a28c8db7-add0-4c35-8bfc-e28b6f78cbc2
import {
  cardBrandLabel,
  cardExpiry,
  SavedCard,
  useRemoveCard,
  useSavedCards,
} from '@/client/payments/methods'
import { HeaderTitle } from '@/components/ui/header-title'
import { Text } from '@/components/ui/text/base-text'
import { reportError } from '@/lib/utils/report-error'
import { useRouter } from 'expo-router'
import { ChevronLeft, CreditCard, Lock, Trash2 } from 'lucide-react-native'
import { useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  TouchableOpacity,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Colors } from 'react-native-ui-lib'

export function PaymentMethodsPage() {
  const router = useRouter()
  const back = () => {
    if (router.canGoBack()) router.back()
    else router.replace('/settings')
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Colors.$backgroundDefault }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingHorizontal: 16,
          paddingVertical: 12,
        }}
      >
        <TouchableOpacity onPress={back} style={{ padding: 4 }} accessibilityLabel="Back">
          <ChevronLeft size={24} color={Colors.$iconDefault} />
        </TouchableOpacity>
        <HeaderTitle style={{ flex: 1 }} caption="Settings" title="Payment methods" />
        <View style={{ width: 32 }} />
      </View>
      <CardList />
    </SafeAreaView>
  )
}

function confirmRemove(card: SavedCard, onConfirm: () => void) {
  const title = 'Remove this card?'
  const msg = `${cardBrandLabel(card.brand)} ending in ${card.last4} won’t be offered at checkout any more.`
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${msg}`)) onConfirm()
    return
  }
  Alert.alert(title, msg, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: onConfirm },
  ])
}

function CardList() {
  const { data: cards, isLoading, isError, refetch } = useSavedCards()
  const remove = useRemoveCard()
  const [error, setError] = useState<string | null>(null)

  if (isLoading) return <ActivityIndicator style={{ marginTop: 40 }} />
  if (isError) {
    return (
      <View style={{ padding: 16, gap: 8 }}>
        <Text style={{ color: Colors.$textDanger }}>Couldn’t load your cards.</Text>
        <TouchableOpacity onPress={() => refetch()}>
          <Text style={{ color: Colors.$textPrimary, fontWeight: '600' }}>Try again</Text>
        </TouchableOpacity>
      </View>
    )
  }

  const list = cards ?? []
  return (
    <ScrollView
      contentContainerStyle={{
        padding: 16,
        gap: 12,
        width: '100%',
        maxWidth: 640,
        alignSelf: 'center',
      }}
    >
      <Text variant="small" style={{ color: Colors.$textNeutral }}>
        To save a card, tick “Save payment details” when you pay. Stripe keeps your card details; we
        only see the brand, last 4 digits and expiry.
      </Text>

      {error ? (
        <Text variant="small" style={{ color: Colors.$textDanger }}>
          {error}
        </Text>
      ) : null}

      {list.length === 0 ? (
        <View
          style={{
            alignItems: 'center',
            gap: 8,
            paddingVertical: 32,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
          }}
        >
          <CreditCard size={24} color={Colors.$iconNeutral} />
          <Text style={{ fontWeight: '600' }}>No saved cards</Text>
          <Text variant="small" style={{ color: Colors.$textNeutral, textAlign: 'center' }}>
            Cards you save at checkout show up here.
          </Text>
        </View>
      ) : (
        list.map((card) => (
          <CardRow
            key={card.id}
            card={card}
            onRemove={() =>
              confirmRemove(card, () => {
                setError(null)
                remove.mutate(card.id, {
                  onError: (e) => {
                    setError('Couldn’t remove that card. Try again.')
                    reportError({ context: 'PaymentMethods.remove', error: e })
                  },
                })
              })
            }
          />
        ))
      )}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
        <Lock size={12} color={Colors.$iconNeutral} />
        <Text variant="small" style={{ color: Colors.$textNeutral }}>
          Secured by Stripe
        </Text>
      </View>
    </ScrollView>
  )
}

function CardRow({ card, onRemove }: { card: SavedCard; onRemove: () => void }) {
  const brand = cardBrandLabel(card.brand)
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 14,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
        backgroundColor: Colors.$backgroundElevated,
      }}
    >
      <View
        style={{
          width: 40,
          height: 28,
          borderRadius: 6,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.35),
        }}
      >
        <CreditCard size={16} color={Colors.$iconDefault} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontWeight: '600' }}>
          {brand} •••• {card.last4}
        </Text>
        <Text
          variant="small"
          style={{ color: card.expired ? Colors.$textDanger : Colors.$textNeutral }}
        >
          {card.expired ? `Expired ${cardExpiry(card)}` : `Expires ${cardExpiry(card)}`}
        </Text>
      </View>
      <TouchableOpacity
        onPress={onRemove}
        hitSlop={8}
        style={{ padding: 6 }}
        accessibilityRole="button"
        accessibilityLabel={`Remove ${brand} ending in ${card.last4}`}
      >
        <Trash2 size={18} color={Colors.$iconNeutral} />
      </TouchableOpacity>
    </View>
  )
}
