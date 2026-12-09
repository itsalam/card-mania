// Pure helpers for the payment-methods function (ITS-148 part 3). No I/O, so they unit-test.

/** The fields we read from a Stripe card PaymentMethod. */
export type StripeCardMethod = {
  id: string
  customer: string | null
  created: number
  allow_redisplay?: 'always' | 'limited' | 'unspecified'
  card?: { brand: string; last4: string; exp_month: number; exp_year: number; wallet?: unknown }
}

/** What the app shows: brand, last 4 and expiry. Never the card number (Stripe keeps it). */
export type SavedCard = {
  id: string
  brand: string
  last4: string
  exp_month: number
  exp_year: number
  expired: boolean
}

/** Saved cards, newest first. Only cards the buyer chose to save (the checkout shows the same). */
export function savedCards(methods: StripeCardMethod[], now: Date): SavedCard[] {
  return methods
    .filter((m) => m.card && m.allow_redisplay === 'always')
    .sort((a, b) => b.created - a.created)
    .map((m) => {
      const c = m.card!
      // A card works through the last day of its expiry month.
      const expired =
        c.exp_year < now.getUTCFullYear() ||
        (c.exp_year === now.getUTCFullYear() && c.exp_month < now.getUTCMonth() + 1)
      return {
        id: m.id,
        brand: c.brand,
        last4: c.last4,
        exp_month: c.exp_month,
        exp_year: c.exp_year,
        expired,
      }
    })
}

/** Only the caller's own cards can be removed. */
export function ownsMethod(method: Pick<StripeCardMethod, 'customer'>, customer: string | null) {
  return Boolean(customer) && method.customer === customer
}
