// Stripe webhook receiver (ITS-149; ITS-148/152 add payment and dispute handling).
//
// One URL for both the platform endpoint and the Connect endpoint ("events on connected
// accounts"): payout and account events come from sellers' accounts, charge/transfer/dispute
// events from the platform (ITS-208). Each endpoint has its own signing secret, so we accept
// either: STRIPE_WEBHOOK_SECRET and STRIPE_CONNECT_WEBHOOK_SECRET.
//
// Events can arrive out of order and more than once, so every handler re-reads state or
// writes idempotently, and processed event ids are recorded in public.stripe_events.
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

const admin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

const secrets = [
  Deno.env.get('STRIPE_WEBHOOK_SECRET'),
  Deno.env.get('STRIPE_CONNECT_WEBHOOK_SECRET'),
].filter((s): s is string => Boolean(s))

type StripeEvent = {
  id: string
  type: string
  account?: string | null
  data?: { object?: Record<string, unknown> }
  // v2 thin events
  related_object?: { id?: string; type?: string } | null
}

async function syncAccount(accountId: string) {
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
}

const PAYOUT_STATUS: Record<string, string> = {
  'payout.paid': 'paid',
  'payout.failed': 'failed',
  'payout.canceled': 'canceled',
}

async function handle(event: StripeEvent) {
  const obj = event.data?.object ?? {}

  if (event.type === 'account.updated' || event.type.startsWith('v2.core.account')) {
    const id =
      (obj.id as string | undefined) ?? event.related_object?.id ?? event.account ?? undefined
    if (id) await syncAccount(id)
    return
  }

  if (event.type in PAYOUT_STATUS) {
    const payoutId = obj.id as string
    // Only payouts we released are tied to a transaction; others are ignored.
    const { error } = await admin
      .from('transactions')
      .update({ payout_status: PAYOUT_STATUS[event.type] })
      .eq('stripe_payout_id', payoutId)
    if (error) throw error
    return
  }
  // Other events are acknowledged and recorded; ITS-148/152 add their handlers.
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, { status: 405 })
  if (secrets.length === 0) {
    console.error('stripe-webhook: no signing secret configured')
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
    await handle(event)
    await admin
      .from('stripe_events')
      .update({ processed_at: new Date().toISOString(), error: null })
      .eq('id', event.id)
    return json({ received: true })
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    console.error('stripe-webhook:', event.type, event.id, message)
    await admin
      .from('stripe_events')
      .update({ error: message.slice(0, 500) })
      .eq('id', event.id)
    // Non-2xx makes Stripe retry with backoff.
    return json({ error: 'handler failed' }, { status: 500 })
  }
})
