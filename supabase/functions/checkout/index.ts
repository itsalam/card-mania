// Checkout (ITS-148): prices an unpaid order and returns a PaymentIntent for the app to confirm
// (Payment Sheet on native, Payment Element on web).
//
// POST { transaction_id } →
//   { client_secret, payment_intent_id, customer_id, customer_session_client_secret,
//     pricing: { item_cents, tax_cents, buyer_fee_cents, buyer_total_cents }, payment_due_at }
//
// customer_session_client_secret (null if Stripe couldn't create one) lets the payment form
// show the buyer's saved cards and save a new one; see customerSessionParams.
//
// Steps: check the caller is the buyer and the order is awaiting payment → Stripe Tax on the
// shipping address (when collect_tax is on) → _price_transaction() (ITS-150 fee settings) →
// create, reuse or update the order's one PaymentIntent, a destination charge to the seller.
// The webhook (payment_intent.succeeded) marks the order paid; nothing here does.
//
// Errors: { error, code } with code NOT_FOUND | ALREADY_PAID | NOT_PAYABLE | EXPIRED |
// ADDRESS_REQUIRED | SELLER_PAYOUTS_REQUIRED, or 502 for a Stripe failure.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { stripeFromEnv, StripeError } from '@stripe'
import { corsHeaders, createSupabaseClient, json, requireUser } from '@utils'
import { createClient } from 'npm:@supabase/supabase-js'
import { reportError, withSentry } from '@sentry-report'
import {
  AddressSnapshot,
  checkOrder,
  CheckoutErrorCode,
  customerSessionParams,
  DEFAULT_TAX_CODE,
  ERROR_STATUS,
  IntentSummary,
  intentAction,
  OrderRow,
  paymentIntentParams,
  Pricing,
  stripeAddress,
  taxCalculationParams,
} from './checkout.ts'

const admin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

class CheckoutError extends Error {
  constructor(readonly code: CheckoutErrorCode) {
    super(code)
  }
}

async function loadOrder(transactionId: string): Promise<OrderRow | null> {
  const { data, error } = await admin
    .from('transactions')
    .select(
      'id, offer_id, payment_status, payment_due_at, buyer_shipping_address, stripe_payment_intent_id, offers!inner(buyer_id, seller_id, total_amount)'
    )
    .eq('id', transactionId)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  const offer = (
    data as unknown as { offers: { buyer_id: string; seller_id: string; total_amount: number } }
  ).offers
  return {
    id: data.id,
    offer_id: data.offer_id,
    buyer_id: offer.buyer_id,
    seller_id: offer.seller_id,
    // offers.total_amount holds cents (see _price_transaction).
    item_cents: Math.round(Number(offer.total_amount)),
    payment_status: data.payment_status,
    payment_due_at: data.payment_due_at,
    buyer_shipping_address: data.buyer_shipping_address as AddressSnapshot | null,
    stripe_payment_intent_id: data.stripe_payment_intent_id,
  }
}

async function sellerAccount(sellerId: string): Promise<string> {
  const { data: ready } = await admin.rpc('seller_payouts_ready', { p_user_id: sellerId })
  const { data } = await admin
    .from('seller_payment_accounts')
    .select('stripe_account_id')
    .eq('user_id', sellerId)
    .maybeSingle()
  if (!ready || !data?.stripe_account_id) throw new CheckoutError('SELLER_PAYOUTS_REQUIRED')
  return data.stripe_account_id
}

async function collectTax(): Promise<boolean> {
  const { data } = await admin
    .from('platform_settings')
    .select('value')
    .eq('key', 'collect_tax')
    .maybeSingle()
  return data?.value !== false
}

/** The buyer's Stripe customer, created once. */
async function customerFor(user: { id: string; email?: string | null }): Promise<string> {
  const { data } = await admin
    .from('stripe_customers')
    .select('stripe_customer_id')
    .eq('user_id', user.id)
    .maybeSingle()
  if (data?.stripe_customer_id) return data.stripe_customer_id

  const customer = await stripeFromEnv().v1<{ id: string }>(
    'POST',
    'customers',
    { ...(user.email ? { email: user.email } : {}), metadata: { user_id: user.id } },
    { idempotencyKey: `customer-${user.id}` }
  )
  const { error } = await admin
    .from('stripe_customers')
    .upsert({ user_id: user.id, stripe_customer_id: customer.id }, { onConflict: 'user_id' })
  if (error) throw error
  return customer.id
}

/** Saved cards are a convenience: if the session can't be made, the buyer types a card instead. */
async function customerSessionSecret(customer: string): Promise<string | null> {
  try {
    const session = await stripeFromEnv().v1<{ client_secret: string }>(
      'POST',
      'customer_sessions',
      customerSessionParams(customer)
    )
    return session.client_secret
  } catch (e) {
    console.error('checkout: customer session', e)
    await reportError(e, { fn: 'checkout', tags: { step: 'customer_session' } })
    return null
  }
}

async function startCheckout(user: { id: string; email?: string | null }, transactionId: string) {
  const order = await loadOrder(transactionId)
  const problem = checkOrder(order, user.id, new Date())
  if (problem) throw new CheckoutError(problem)
  const o = order!
  const stripe = stripeFromEnv()
  const destination = await sellerAccount(o.seller_id)

  // Tax on the shipping address. The calculation is kept so the webhook can record it as a
  // Stripe Tax transaction once the payment succeeds.
  let taxCents = 0
  let taxCalculationId: string | null = null
  if (await collectTax()) {
    const calc = await stripe.v1<{ id: string; tax_amount_exclusive: number }>(
      'POST',
      'tax/calculations',
      taxCalculationParams(
        o,
        stripeAddress(o.buyer_shipping_address)!,
        Deno.env.get('STRIPE_TAX_CODE') ?? DEFAULT_TAX_CODE
      )
    )
    taxCents = calc.tax_amount_exclusive
    taxCalculationId = calc.id
  }

  const { data: quote, error: priceError } = await admin.rpc('_price_transaction', {
    p_transaction_id: o.id,
    p_shipping_cents: 0,
    p_tax_cents: taxCents,
  })
  if (priceError) throw priceError
  const q = quote as Record<string, number>
  const pricing: Pricing = {
    item_cents: q.item_cents,
    tax_cents: q.tax_cents,
    buyer_fee_cents: q.buyer_fee_cents,
    buyer_total_cents: q.buyer_total_cents,
    application_fee_cents: q.application_fee_cents,
  }

  const customer = await customerFor(user)
  const params = paymentIntentParams({ order: o, pricing, destination, customer, taxCalculationId })

  const existing = o.stripe_payment_intent_id
    ? await stripe.v1<IntentSummary>('GET', `payment_intents/${o.stripe_payment_intent_id}`)
    : null

  let intent: IntentSummary & { client_secret: string }
  switch (intentAction(existing, pricing)) {
    case 'paid':
      throw new CheckoutError('ALREADY_PAID')
    case 'reuse':
    case 'update':
      // Amount, fee and the tax calculation can change (address or fee settings changed).
      intent = await stripe.v1('POST', `payment_intents/${existing!.id}`, {
        amount: params.amount,
        application_fee_amount: params.application_fee_amount,
        metadata: params.metadata,
      })
      break
    case 'create':
      intent = await stripe.v1('POST', 'payment_intents', params, {
        idempotencyKey: `checkout-${o.id}-${params.amount}-${params.application_fee_amount}`,
      })
      break
  }

  const { error: saveError } = await admin
    .from('transactions')
    .update({ stripe_payment_intent_id: intent.id, stripe_tax_calculation_id: taxCalculationId })
    .eq('id', o.id)
  if (saveError) throw saveError

  return {
    client_secret: intent.client_secret,
    payment_intent_id: intent.id,
    customer_id: customer,
    customer_session_client_secret: await customerSessionSecret(customer),
    payment_due_at: o.payment_due_at,
    pricing: {
      item_cents: pricing.item_cents,
      tax_cents: pricing.tax_cents,
      buyer_fee_cents: pricing.buyer_fee_cents,
      buyer_total_cents: pricing.buyer_total_cents,
    },
  }
}

Deno.serve(
  withSentry('checkout', async (req) => {
    const origin = req.headers.get('origin') ?? ''
    const cors = corsHeaders(origin, 'POST, OPTIONS')
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    if (req.method !== 'POST') return json({ error: 'method' }, { status: 405, headers: cors })

    try {
      const user = await requireUser(createSupabaseClient(req))
      const body = (await req.json().catch(() => ({}))) as { transaction_id?: string }
      if (!body.transaction_id) {
        return json({ error: 'transaction_id is required' }, { status: 400, headers: cors })
      }
      return json(await startCheckout(user, body.transaction_id), { headers: cors })
    } catch (e) {
      if (e instanceof Response) return e
      if (e instanceof CheckoutError) {
        return json(
          { error: e.code, code: e.code },
          { status: ERROR_STATUS[e.code], headers: cors }
        )
      }
      if (e instanceof StripeError) {
        console.error('checkout: Stripe error', e.status, e.code, e.message)
        await reportError(e, {
          fn: 'checkout',
          tags: { stripe_status: String(e.status), stripe_code: e.code ?? undefined },
        })
        return json(
          { error: 'Payment provider error', code: e.code },
          { status: 502, headers: cors }
        )
      }
      console.error('checkout:', e)
      await reportError(e, { fn: 'checkout' })
      return json({ error: 'Internal error' }, { status: 500, headers: cors })
    }
  })
)
