// Web pay step (ITS-148): Stripe's Payment Element in the page, confirmed without leaving it
// (redirect only for payment methods that need one). Native uses the Payment Sheet.
import { Button } from '@/components/ui/button'
import { Text } from '@/components/ui/text/base-text'
import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js'
import { loadStripe, Stripe } from '@stripe/stripe-js'
import { useMemo, useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'
import { PayButtonProps, STRIPE_PUBLISHABLE_KEY } from './config'

let stripePromise: Promise<Stripe | null> | null = null
const getStripe = () => (stripePromise ??= loadStripe(STRIPE_PUBLISHABLE_KEY))

/** The card form needs room: the checkout page puts it in the page, not the footer. */
export const PAY_IN_BODY = true

export function PayButton(props: PayButtonProps) {
  const dark =
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  const options = useMemo(
    () =>
      props.clientSecret
        ? {
            clientSecret: props.clientSecret,
            // Saved cards, and "Save payment details" (ITS-148 part 3).
            ...(props.customer
              ? { customerSessionClientSecret: props.customer.sessionClientSecret }
              : {}),
            appearance: {
              theme: dark ? ('night' as const) : ('stripe' as const),
              variables: {
                colorPrimary: Colors.$backgroundPrimaryHeavy,
                borderRadius: '10px',
                fontFamily: 'Montserrat, system-ui, sans-serif',
              },
            },
          }
        : null,
    [props.clientSecret, props.customer, dark]
  )

  if (!STRIPE_PUBLISHABLE_KEY) {
    return (
      <Text style={{ color: Colors.$textDanger }}>{"Payments aren't set up in this build."}</Text>
    )
  }
  if (!options) return <PayControl {...props} disabled />
  return (
    // Remount when the PaymentIntent or session changes: Elements can't swap either secret.
    <Elements
      key={`${options.clientSecret}:${props.customer?.sessionClientSecret ?? ''}`}
      stripe={getStripe()}
      options={options}
    >
      <PaymentForm {...props} />
    </Elements>
  )
}

function PaymentForm(props: PayButtonProps) {
  const stripe = useStripe()
  const elements = useElements()
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)

  const pay = async () => {
    if (!stripe || !elements || busy) return
    setBusy(true)
    try {
      const { error } = await stripe.confirmPayment({
        elements,
        redirect: 'if_required',
        confirmParams: { return_url: window.location.href },
      })
      if (error) props.onError(error.message ?? 'Your payment was declined.')
      else props.onPaid()
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={{ gap: 16 }}>
      <PaymentElement
        onReady={() => setReady(true)}
        options={{
          layout: 'tabs',
          defaultValues: { billingDetails: { address: { country: 'CA' } } },
        }}
      />
      <PayControl {...props} disabled={props.disabled || !ready} busy={busy} onPress={pay} />
    </View>
  )
}

function PayControl({
  label,
  disabled,
  busy,
  onPress,
}: Pick<PayButtonProps, 'label' | 'disabled'> & { busy?: boolean; onPress?: () => void }) {
  const off = Boolean(disabled || busy || !onPress)
  return (
    <Button
      size="lg"
      variant="primary"
      disabled={off}
      onPress={onPress}
      style={[styles.button, off && { opacity: 0.5 }]}
      accessibilityState={{ busy: Boolean(busy), disabled: off }}
    >
      <View style={styles.row}>
        {busy ? <ActivityIndicator size="small" color={Colors.$iconOnFill} /> : null}
        <Text style={styles.label}>{busy ? 'Processing…' : label}</Text>
      </View>
    </Button>
  )
}

const styles = StyleSheet.create({
  button: { width: '100%', minHeight: 52 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { color: Colors.$textOnFill, fontFamily: 'Montserrat_600SemiBold', fontSize: 16 },
})
