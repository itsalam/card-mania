// Buy Now and paying for an order (ITS-148). The server does the work:
// - buy_now() creates the order awaiting payment and holds the card;
// - the `checkout` edge function prices it (Stripe Tax, ITS-150 fees) and returns the
//   PaymentIntent's client secret;
// - the stripe-webhook marks it paid.
// See docs/payments/checkout.md.
import { getSupabase } from '@/lib/store/client'
import type { SupabaseClient } from '@supabase/supabase-js'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { FunctionsHttpError } from '@supabase/supabase-js'

// buy_now / cancel_unpaid_transaction / seller_payouts_ready aren't in the generated types
// until staging has the migration (CI regenerates them after deploy).
const db = () => getSupabase() as unknown as SupabaseClient

export type PaymentStatus = 'not_required' | 'awaiting_payment' | 'paid' | 'expired'

export type CheckoutPricing = {
  item_cents: number
  tax_cents: number
  /** The buyer's share of fees (only when the platform settings make the buyer pay any). */
  buyer_fee_cents: number
  buyer_total_cents: number
}

export type CheckoutSession = {
  client_secret: string
  payment_intent_id: string
  customer_id: string
  /** Lets the payment form show and save cards (ITS-148 part 3). Null if Stripe couldn't make one. */
  customer_session_client_secret: string | null
  payment_due_at: string | null
  pricing: CheckoutPricing
}

/** Error codes from buy_now, the checkout function and the order guards. */
export type CheckoutErrorCode =
  | 'SELLER_PAYOUTS_REQUIRED'
  | 'OUT_OF_STOCK'
  | 'NOT_FOR_SALE'
  | 'OWN_LISTING'
  | 'NOT_FOUND'
  | 'ALREADY_PAID'
  | 'NOT_PAYABLE'
  | 'EXPIRED'
  | 'ADDRESS_REQUIRED'
  | 'ORDER_UNPAID'
  | 'PROVIDER'
  | 'UNKNOWN'

const KNOWN: CheckoutErrorCode[] = [
  'SELLER_PAYOUTS_REQUIRED',
  'OUT_OF_STOCK',
  'NOT_FOR_SALE',
  'OWN_LISTING',
  'NOT_FOUND',
  'ALREADY_PAID',
  'NOT_PAYABLE',
  'EXPIRED',
  'ADDRESS_REQUIRED',
  'ORDER_UNPAID',
]

export class CheckoutError extends Error {
  constructor(
    public code: CheckoutErrorCode,
    message?: string
  ) {
    super(message ?? code)
  }
}

// buy_now's other errors are plain sentences (supabase/migrations/20261222000000_its148_checkout.sql).
const MESSAGES: [RegExp, CheckoutErrorCode][] = [
  [/no longer available|Only \d+ of this card/i, 'OUT_OF_STOCK'],
  [/not listed for sale|no asking price/i, 'NOT_FOR_SALE'],
  [/your own listing/i, 'OWN_LISTING'],
  [/Order not found/i, 'NOT_FOUND'],
  [/Only an unpaid order/i, 'NOT_PAYABLE'],
]

/** Finds a known code in a Postgres error message or an edge function's `code`. */
export function checkoutErrorCode(text: string | null | undefined): CheckoutErrorCode {
  if (!text) return 'UNKNOWN'
  return (
    KNOWN.find((c) => text.includes(c)) ?? MESSAGES.find(([re]) => re.test(text))?.[1] ?? 'UNKNOWN'
  )
}

/** What to tell the buyer for each error. */
export const CHECKOUT_ERROR_COPY: Record<CheckoutErrorCode, { title: string; message: string }> = {
  SELLER_PAYOUTS_REQUIRED: {
    title: 'Buy Now unavailable',
    message: "This seller can't take payments yet. You can still make an offer.",
  },
  OUT_OF_STOCK: { title: 'Sold out', message: 'This card is no longer available.' },
  NOT_FOR_SALE: { title: 'Not for sale', message: 'This card is no longer listed.' },
  OWN_LISTING: { title: 'Your listing', message: "You can't buy your own card." },
  NOT_FOUND: { title: 'Order not found', message: 'This order no longer exists.' },
  ALREADY_PAID: { title: 'Already paid', message: 'This order is paid.' },
  NOT_PAYABLE: { title: 'Nothing to pay', message: "This order doesn't need a payment." },
  EXPIRED: {
    title: 'Order expired',
    message: 'The time to pay ran out and the card was released.',
  },
  ADDRESS_REQUIRED: {
    title: 'Add a shipping address',
    message: 'We need a Canadian address to work out tax and ship the card.',
  },
  ORDER_UNPAID: {
    title: 'Waiting for payment',
    message: "The buyer hasn't paid for this order yet.",
  },
  PROVIDER: {
    title: "Couldn't reach the payment provider",
    message: 'Please try again in a moment.',
  },
  UNKNOWN: { title: 'Something went wrong', message: 'Please try again.' },
}

/** "$45.00" (CAD). Totals always show cents. */
export function formatCad(cents: number) {
  return `$${(cents / 100).toFixed(2)}`
}

/** "12:05" left until `dueAt`, or null once it's passed. */
export function timeLeft(dueAt: string | null | undefined, now = Date.now()) {
  if (!dueAt) return null
  const ms = new Date(dueAt).getTime() - now
  if (ms <= 0) return null
  const total = Math.floor(ms / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}h ${pad(m)}m` : `${m}:${pad(s)}`
}

/** timeLeft() refreshed every second; null when there's no deadline or it's passed. */
export function useTimeLeft(dueAt: string | null | undefined) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!dueAt) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [dueAt])
  return timeLeft(dueAt, now)
}

/** Whether a seller can take Buy Now payments (their Stripe payouts are set up). */
export function useSellerPayoutsReady(sellerId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['seller-payouts-ready', sellerId] as const,
    enabled: Boolean(sellerId) && enabled,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await db().rpc('seller_payouts_ready', { p_user_id: sellerId })
      if (error) throw error
      return Boolean(data)
    },
  })
}

export type BuyNowInput = {
  listingItemId: string
  quantity?: number
  snapshot?: { title?: string; set_name?: string; image_url?: string; card_id?: string }
}

/** Creates the order (awaiting payment) and holds the card. Returns its offer id. */
export function useBuyNow() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ listingItemId, quantity = 1, snapshot }: BuyNowInput) => {
      const { data, error } = await db().rpc('buy_now', {
        p_listing_item_id: listingItemId,
        p_quantity: quantity,
        p_card_snapshot: snapshot ?? null,
      })
      if (error) throw new CheckoutError(checkoutErrorCode(error.message), error.message)
      const tx = data as { id: string; offer_id: string }
      return { transactionId: tx.id, offerId: tx.offer_id }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['transactions', 'buyer'] })
    },
  })
}

/** Prices the order and returns the PaymentIntent to confirm. Safe to call again. */
export async function startCheckout(transactionId: string): Promise<CheckoutSession> {
  const { data, error } = await getSupabase().functions.invoke('checkout', {
    body: { transaction_id: transactionId },
  })
  if (error) {
    let code: CheckoutErrorCode = 'UNKNOWN'
    if (error instanceof FunctionsHttpError) {
      const body = (await error.context.json().catch(() => null)) as {
        code?: string
        error?: string
      } | null
      code = checkoutErrorCode(body?.code ?? body?.error)
      if (code === 'UNKNOWN' && error.context.status === 502) code = 'PROVIDER'
    }
    throw new CheckoutError(code, error.message)
  }
  return data as CheckoutSession
}

/** Ends an unpaid order and releases the card. */
export function useCancelUnpaidOrder() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (offerId: string) => {
      const { error } = await db().rpc('cancel_unpaid_transaction', { p_offer_id: offerId })
      if (error) throw new CheckoutError(checkoutErrorCode(error.message), error.message)
    },
    onSettled: (_d, _e, offerId) => {
      qc.invalidateQueries({ queryKey: ['transaction', offerId] })
      qc.invalidateQueries({ queryKey: ['transactions'] })
      qc.invalidateQueries({ queryKey: ['offers'] })
    },
  })
}
