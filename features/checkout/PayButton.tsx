// Native pay step (ITS-148): Stripe's Payment Sheet collects the card and confirms the order's
// PaymentIntent. The web sibling (PayButton.web.tsx) uses the Payment Element instead.
// The order only counts as paid once the webhook says so: onPaid starts waiting for that.
import { Button } from '@/components/ui/button'
import { Text } from '@/components/ui/text/base-text'
import { PaymentSheetError, useStripe } from '@stripe/stripe-react-native'
import { useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'
import { MERCHANT_NAME, PayButtonProps, STRIPE_PUBLISHABLE_KEY } from './config'

/** The Pay button lives in the pinned footer; the Payment Sheet opens over the screen. */
export const PAY_IN_BODY = false

export function PayButton({
  clientSecret,
  customer,
  label,
  disabled,
  onPaid,
  onError,
}: PayButtonProps) {
  const { initPaymentSheet, presentPaymentSheet } = useStripe()
  const [busy, setBusy] = useState(false)

  const pay = async () => {
    if (!clientSecret || busy) return
    if (!STRIPE_PUBLISHABLE_KEY) {
      onError("Payments aren't set up in this build.")
      return
    }
    setBusy(true)
    try {
      const init = await initPaymentSheet({
        paymentIntentClientSecret: clientSecret,
        merchantDisplayName: MERCHANT_NAME,
        returnURL: 'cardmania://stripe-redirect',
        defaultBillingDetails: { address: { country: 'CA' } },
        style: 'automatic',
        // Saved cards, and the "Save payment details" box (ITS-148 part 3).
        ...(customer
          ? { customerId: customer.id, customerSessionClientSecret: customer.sessionClientSecret }
          : {}),
      })
      if (init.error) {
        onError(init.error.message)
        return
      }
      const result = await presentPaymentSheet()
      if (result.error) {
        // Closing the sheet isn't an error.
        if (result.error.code !== PaymentSheetError.Canceled) onError(result.error.message)
        return
      }
      onPaid()
    } finally {
      setBusy(false)
    }
  }

  const off = disabled || !clientSecret || busy
  return (
    <Button
      size="lg"
      variant="primary"
      disabled={off}
      onPress={pay}
      style={[styles.button, off && { opacity: 0.5 }]}
      accessibilityState={{ busy, disabled: off }}
    >
      <View style={styles.row}>
        {busy ? <ActivityIndicator size="small" color={Colors.$iconOnFill} /> : null}
        <Text style={styles.label}>{busy ? 'Opening payment…' : label}</Text>
      </View>
    </Button>
  )
}

const styles = StyleSheet.create({
  button: { width: '100%', minHeight: 52 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { color: Colors.$textOnFill, fontFamily: 'Montserrat_600SemiBold', fontSize: 16 },
})
