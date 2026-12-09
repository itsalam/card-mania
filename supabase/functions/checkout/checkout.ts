// Pure checkout logic for the `checkout` edge function (ITS-148), separate from HTTP, Stripe and
// database wiring so it unit-tests without network (checkout.test.ts).

/** Stripe Tax product code for the cards we sell. General tangible goods unless configured. */
export const DEFAULT_TAX_CODE = 'txcd_99999999'

/** Shape of transactions.buyer_shipping_address (public.shipping_address_snapshot). */
export type AddressSnapshot = {
  name?: string
  street?: string
  apt?: string
  city?: string
  state?: string
  postal_code?: string
  country?: string
}

export type StripeAddress = {
  line1: string
  line2?: string
  city: string
  state: string
  postal_code: string
  country: 'CA'
}

/** The order as checkout reads it. */
export type OrderRow = {
  id: string
  offer_id: string
  buyer_id: string
  seller_id: string
  item_cents: number
  payment_status: string
  payment_due_at: string | null
  buyer_shipping_address: AddressSnapshot | null
  stripe_payment_intent_id: string | null
}

export type CheckoutErrorCode =
  | 'NOT_FOUND'
  | 'ALREADY_PAID'
  | 'NOT_PAYABLE'
  | 'EXPIRED'
  | 'ADDRESS_REQUIRED'
  | 'SELLER_PAYOUTS_REQUIRED'

export const ERROR_STATUS: Record<CheckoutErrorCode, number> = {
  NOT_FOUND: 404,
  ALREADY_PAID: 409,
  NOT_PAYABLE: 409,
  EXPIRED: 410,
  ADDRESS_REQUIRED: 422,
  SELLER_PAYOUTS_REQUIRED: 409,
}

/** Beta ships to Canada only (ITS-151), so the address must be a complete Canadian one. */
export function stripeAddress(a: AddressSnapshot | null | undefined): StripeAddress | null {
  if (!a?.street || !a.city || !a.state || !a.postal_code) return null
  if (a.country && !['canada', 'ca'].includes(a.country.trim().toLowerCase())) return null
  return {
    line1: a.street,
    ...(a.apt ? { line2: a.apt } : {}),
    city: a.city,
    state: a.state,
    postal_code: a.postal_code,
    country: 'CA',
  }
}

/**
 * Whether the caller can pay for this order now. `graceMs` refuses an order that's about to
 * expire, so a payment doesn't start that the expiry cron would cancel underneath it.
 */
export function checkOrder(
  order: OrderRow | null,
  userId: string,
  now: Date,
  graceMs = 60_000
): CheckoutErrorCode | null {
  if (!order || order.buyer_id !== userId) return 'NOT_FOUND'
  if (order.payment_status === 'paid') return 'ALREADY_PAID'
  if (order.payment_status === 'expired') return 'EXPIRED'
  if (order.payment_status !== 'awaiting_payment') return 'NOT_PAYABLE'
  if (order.payment_due_at && new Date(order.payment_due_at).getTime() - graceMs <= now.getTime()) {
    return 'EXPIRED'
  }
  if (!stripeAddress(order.buyer_shipping_address)) return 'ADDRESS_REQUIRED'
  return null
}

/** Stripe Tax calculation for one order: tax is added on top of the all-in asking price. */
export function taxCalculationParams(
  order: Pick<OrderRow, 'id' | 'item_cents'>,
  address: StripeAddress,
  taxCode = DEFAULT_TAX_CODE
) {
  return {
    currency: 'cad',
    line_items: [
      {
        amount: order.item_cents,
        reference: order.id,
        tax_code: taxCode,
        tax_behavior: 'exclusive',
      },
    ],
    customer_details: { address, address_source: 'shipping' },
  }
}

export type Pricing = {
  buyer_total_cents: number
  application_fee_cents: number
  item_cents: number
  tax_cents: number
  buyer_fee_cents: number
}

/** A destination charge: the seller's share lands in their balance, payouts stay manual. */
export function paymentIntentParams(input: {
  order: Pick<OrderRow, 'id' | 'offer_id'>
  pricing: Pricing
  destination: string
  customer: string
  taxCalculationId: string | null
}) {
  return {
    amount: input.pricing.buyer_total_cents,
    currency: 'cad',
    customer: input.customer,
    automatic_payment_methods: { enabled: true },
    application_fee_amount: input.pricing.application_fee_cents,
    transfer_data: { destination: input.destination },
    metadata: {
      transaction_id: input.order.id,
      offer_id: input.order.offer_id,
      ...(input.taxCalculationId ? { tax_calculation: input.taxCalculationId } : {}),
    },
  }
}

/**
 * Saved cards (ITS-148 part 3): a CustomerSession lets the Payment Sheet (native) and the
 * Payment Element (web) show the buyer's saved cards, offer "Save payment details" and
 * remove cards. Only cards saved with that consent (allow_redisplay "always") are shown again.
 * Cards are saved for the buyer's own future checkouts, so on-session use only.
 */
export function customerSessionParams(customer: string) {
  const shared = {
    payment_method_save: 'enabled',
    payment_method_redisplay: 'enabled',
    payment_method_remove: 'enabled',
    payment_method_allow_redisplay_filters: ['always'],
  }
  return {
    customer,
    components: {
      payment_element: {
        enabled: true,
        features: { ...shared, payment_method_save_usage: 'on_session' },
      },
      mobile_payment_element: { enabled: true, features: shared },
    },
  }
}

export type IntentSummary = {
  id: string
  status: string
  amount: number
  application_fee_amount: number | null
}

/** What to do with the order's existing PaymentIntent, if it has one. */
export function intentAction(
  intent: IntentSummary | null,
  pricing: Pricing
): 'create' | 'reuse' | 'update' | 'paid' {
  if (!intent || intent.status === 'canceled') return 'create'
  if (intent.status === 'succeeded' || intent.status === 'processing') return 'paid'
  if (
    intent.amount === pricing.buyer_total_cents &&
    intent.application_fee_amount === pricing.application_fee_cents
  ) {
    return 'reuse'
  }
  return 'update'
}
