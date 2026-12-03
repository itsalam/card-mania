// Home nudge for sellers who have cards listed but haven't finished Stripe payout setup (ITS-149).
//
// Design refs (Mobbin):
// - StubHub, "Action required: add payout method" banner on the account screen:
//   https://mobbin.com/screens/de72cc4d-f4e7-4c37-a47d-d87819e1241f
// - Rover, payouts handled by Stripe with a single call to action:
//   https://mobbin.com/screens/1c8a75b5-2f0a-43fa-b321-6dcb9c9f75ca
import { PayoutState, usePayoutSetupNudge } from '@/client/payments/payouts'
import { Text } from '@/components/ui/text/base-text'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { router } from 'expo-router'
import { AlertTriangle, Wallet, X } from 'lucide-react-native'
import React, { useEffect, useState } from 'react'
import { Platform, TouchableOpacity, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'

const DISMISS_KEY = 'payout-nudge-dismissed-at'
const DISMISS_FOR_MS = 3 * 24 * 60 * 60 * 1000

const COPY: Record<Exclude<PayoutState, 'ready'>, { title: string; action: string }> = {
  not_started: { title: 'Set up payouts to get paid', action: 'Set up payouts' },
  incomplete: { title: 'Finish setting up payouts', action: 'Continue setup' },
  restricted: { title: 'Your payouts are paused', action: 'Review details' },
}

function useDismissed() {
  const [dismissed, setDismissed] = useState<boolean | null>(null)
  useEffect(() => {
    AsyncStorage.getItem(DISMISS_KEY)
      .then((v) => setDismissed(Boolean(v) && Date.now() - Number(v) < DISMISS_FOR_MS))
      .catch(() => setDismissed(false))
  }, [])
  const dismiss = () => {
    setDismissed(true)
    AsyncStorage.setItem(DISMISS_KEY, String(Date.now())).catch(() => {})
  }
  return { dismissed, dismiss }
}

function PayoutSetupCard({
  state,
  listedCount,
  onDismiss,
}: {
  state: Exclude<PayoutState, 'ready'>
  listedCount: number
  onDismiss: () => void
}) {
  const copy = COPY[state]
  const warn = state !== 'not_started'
  const Icon = warn ? AlertTriangle : Wallet
  const cards = listedCount === 1 ? '1 card' : `${listedCount} cards`
  const body =
    state === 'restricted'
      ? 'Stripe has paused payouts on your account. Review your details so you can keep selling.'
      : `You have ${cards} for sale. Add your details and a bank account with Stripe so you can accept offers and get paid.`

  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 12,
        padding: 14,
        borderRadius: 16,
        backgroundColor: Colors.$backgroundElevated,
        borderWidth: 1,
        borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
        borderLeftWidth: 4,
        borderLeftColor: warn ? Colors.$outlineWarning : Colors.$backgroundPrimaryHeavy,
      }}
    >
      <Icon
        size={20}
        color={warn ? Colors.$outlineWarning : Colors.$iconPrimary}
        style={{ marginTop: 2 }}
      />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={{ fontSize: 15, fontWeight: '600' }}>{copy.title}</Text>
        <Text style={{ fontSize: 13, color: Colors.$textNeutral, lineHeight: 18 }}>{body}</Text>
        <TouchableOpacity
          onPress={() =>
            router.push(Platform.OS === 'web' ? '/settings/payouts' : '/(tabs)/profile/payouts')
          }
          accessibilityRole="button"
          style={{
            alignSelf: 'flex-start',
            marginTop: 6,
            paddingHorizontal: 14,
            paddingVertical: 7,
            borderRadius: 999,
            backgroundColor: Colors.$backgroundPrimaryHeavy,
          }}
        >
          <Text style={{ fontSize: 13, fontWeight: '600', color: Colors.$textDefaultLight }}>
            {copy.action}
          </Text>
        </TouchableOpacity>
      </View>
      <TouchableOpacity
        onPress={onDismiss}
        accessibilityLabel="Dismiss"
        hitSlop={10}
        style={{ alignSelf: 'flex-start' }}
      >
        <X size={18} color={Colors.$iconNeutral} />
      </TouchableOpacity>
    </View>
  )
}

/**
 * Header-less Home slot. Renders nothing unless the user has listings and payouts aren't ready.
 * Dismissing hides it for 3 days.
 */
export function usePayoutSetupSection() {
  const { show, state, listedCount } = usePayoutSetupNudge()
  const { dismissed, dismiss } = useDismissed()

  const body =
    show && dismissed === false && state && state !== 'ready' ? (
      <View style={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12 }}>
        <PayoutSetupCard state={state} listedCount={listedCount} onDismiss={dismiss} />
      </View>
    ) : null

  return { header: null, body, headerless: true as const }
}
