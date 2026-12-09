// Shared by the native and web pay buttons (ITS-148).

/** Set per build in .env.local / the EAS profile. Test mode key on staging. */
export const STRIPE_PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? ''

/** The name buyers see on the payment form and their card statement page. */
export const MERCHANT_NAME = 'ShadowBx'

export type PayButtonProps = {
  /** The order's PaymentIntent, from the checkout function. Null until it's priced. */
  clientSecret: string | null
  /** The buyer's Stripe Customer and a CustomerSession: saved cards and "Save payment details". */
  customer?: { id: string; sessionClientSecret: string } | null
  /** e.g. "Pay $50.85". */
  label: string
  disabled?: boolean
  /** The buyer finished paying; the webhook confirms it a moment later. */
  onPaid: () => void
  onError: (message: string) => void
}
