// Stripe webhook receiver (ITS-149 accounts and payouts; ITS-148 payments).
//
// One URL for both the platform endpoint and the Connect endpoint ("events on connected
// accounts"): payout and account events come from sellers' accounts, charge/transfer/dispute
// events from the platform (ITS-208). Each endpoint has its own signing secret, so we accept
// either: STRIPE_WEBHOOK_SECRET and STRIPE_CONNECT_WEBHOOK_SECRET.
//
// Events can arrive out of order and more than once, so handlers (handle.ts) read current
// state from Stripe instead of trusting the payload, and processed event ids are recorded in
// public.stripe_events.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import {
  ACCOUNT_INCLUDES,
  accountStatus,
  stripeFromEnv,
  V2Account,
  verifyStripeSignature,
} from '@stripe'
import { json } from '@utils'
import { createClient } from 'npm:@supabase/supabase-js'
import { Deps, handleEvent, PaidOutcome, StripeEvent } from './handle.ts'
import { reportError, withSentry } from '@sentry-report'

const admin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

const secrets = [
  Deno.env.get('STRIPE_WEBHOOK_SECRET'),
  Deno.env.get('STRIPE_CONNECT_WEBHOOK_SECRET'),
].filter((s): s is string => Boolean(s))

const deps: Deps = {
  async syncAccount(accountId) {
    const { data: row } = await admin
      .from('seller_payment_accounts')
      .select('user_id')
      .eq('stripe_account_id', accountId)
      .maybeSingle()
    if (!row) return // not one of ours (e.g. accounts created by hand in the Dashboard)

    const account = await stripeFromEnv().v2<V2Account>('GET', `core/accounts/${accountId}`, {
      include: ACCOUNT_INCLUDES,
    })
    const { error } = await admin
      .from('seller_payment_accounts')
      .update({ ...accountStatus(account), synced_at: new Date().toISOString() })
      .eq('stripe_account_id', accountId)
    if (error) throw error
  },

  async isTrackedPayout(payoutId) {
    const { count, error } = await admin
      .from('transactions')
      .select('id', { count: 'exact', head: true })
      .eq('stripe_payout_id', payoutId)
    if (error) throw error
    return (count ?? 0) > 0
  },

  fetchPayout(payoutId, account) {
    return stripeFromEnv().v1<{ id: string; status: string }>(
      'GET',
      `payouts/${payoutId}`,
      {},
      { stripeAccount: account }
    )
  },

  async setPayoutStatus(payoutId, status) {
    const { error } = await admin
      .from('transactions')
      .update({ payout_status: status })
      .eq('stripe_payout_id', payoutId)
    if (error) throw error
  },

  async fetchPaymentIntent(id) {
    const pi = await stripeFromEnv().v1<{
      id: string
      status: string
      amount: number
      metadata: Record<string, string>
      latest_charge?: { balance_transaction?: { fee?: number } | null } | null
    }>('GET', `payment_intents/${id}`, { expand: ['latest_charge.balance_transaction'] })
    return {
      id: pi.id,
      status: pi.status,
      amount: pi.amount,
      metadata: pi.metadata ?? {},
      // Destination charges: Stripe's fee comes out of the platform balance.
      stripe_fee_cents: pi.latest_charge?.balance_transaction?.fee ?? null,
    }
  },

  async markPaid(paymentIntentId, transactionId, amountCents, stripeFeeCents) {
    const { data, error } = await admin.rpc('_mark_transaction_paid', {
      p_payment_intent_id: paymentIntentId,
      p_transaction_id: transactionId,
      p_amount_cents: amountCents,
      p_stripe_fee_cents: stripeFeeCents,
    })
    if (error) throw error
    return data as PaidOutcome
  },

  async recordTax(transactionId, calculationId) {
    const { data } = await admin
      .from('transactions')
      .select('stripe_tax_transaction_id')
      .eq('id', transactionId)
      .maybeSingle()
    if (data?.stripe_tax_transaction_id) return
    const tax = await stripeFromEnv().v1<{ id: string }>(
      'POST',
      'tax/transactions/create_from_calculation',
      { calculation: calculationId, reference: transactionId },
      { idempotencyKey: `tax-${transactionId}` }
    )
    const { error } = await admin
      .from('transactions')
      .update({ stripe_tax_transaction_id: tax.id })
      .eq('id', transactionId)
    if (error) throw error
  },

  async refund(paymentIntentId, reason) {
    await stripeFromEnv().v1(
      'POST',
      'refunds',
      {
        payment_intent: paymentIntentId,
        reverse_transfer: true,
        refund_application_fee: true,
        metadata: { reason },
      },
      { idempotencyKey: `refund-${paymentIntentId}` }
    )
  },

  async alert(message, extra) {
    console.error('stripe-webhook:', message, extra)
    await reportError(new Error(message), { fn: 'stripe-webhook', extra })
  },
}

Deno.serve(
  withSentry('stripe-webhook', async (req) => {
    if (req.method !== 'POST') return json({ error: 'method' }, { status: 405 })
    if (secrets.length === 0) {
      console.error('stripe-webhook: no signing secret configured')
      await reportError(new Error('stripe-webhook: no signing secret configured'), {
        fn: 'stripe-webhook',
      })
      return json({ error: 'not configured' }, { status: 500 })
    }

    const raw = await req.text()
    if (!(await verifyStripeSignature(raw, req.headers.get('stripe-signature'), secrets))) {
      return json({ error: 'bad signature' }, { status: 400 })
    }

    const event = JSON.parse(raw) as StripeEvent

    // Claim the event. A redelivery of an already-processed event is acknowledged and skipped;
    // one that failed before (processed_at null) is retried.
    const { data: existing } = await admin
      .from('stripe_events')
      .select('processed_at')
      .eq('id', event.id)
      .maybeSingle()
    if (existing?.processed_at) return json({ received: true, duplicate: true })
    if (!existing) {
      await admin
        .from('stripe_events')
        .upsert(
          { id: event.id, type: event.type, account: event.account ?? null },
          { onConflict: 'id', ignoreDuplicates: true }
        )
    }

    try {
      await handleEvent(event, deps)
      await admin
        .from('stripe_events')
        .update({ processed_at: new Date().toISOString(), error: null })
        .eq('id', event.id)
      return json({ received: true })
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      console.error('stripe-webhook:', event.type, event.id, message)
      // A paid order that never advances is silent otherwise; Stripe retries, so this can repeat.
      await reportError(e, {
        fn: 'stripe-webhook',
        tags: { event_type: event.type },
        extra: { event_id: event.id, account: event.account ?? null },
      })
      await admin
        .from('stripe_events')
        .update({ error: message.slice(0, 500) })
        .eq('id', event.id)
      // Non-2xx makes Stripe retry with backoff.
      return json({ error: 'handler failed' }, { status: 500 })
    }
  })
)
