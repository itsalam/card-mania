// Releases a seller's held funds for one transaction (ITS-149). Service-only: called by the
// order chain (ITS-152) when the buyer confirms or the resolution window ends, or by an admin
// action. Not callable by users.
//
// POST { transaction_id } →
//   200 { status: 'released', payout_id }       payout created (payout_status → pending)
//   200 { status: 'already_released', payout_id }
//   409 { status: 'not_held' | 'seller_not_ready' | 'funds_not_available', … }
//
// Sellers' payouts are set to manual, so funds wait in their Stripe balance until this runs.
// Stripe pays out held funds itself after 90 days; admin.payouts_nearing_hold_limit() lists
// transactions getting close.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { isServiceRequest } from '@service-auth'
import { stripeFromEnv, StripeError } from '@stripe'
import { json } from '@utils'
import { createClient } from 'npm:@supabase/supabase-js'

const admin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

type Balance = { available: Array<{ amount: number; currency: string }> }

Deno.serve(async (req) => {
  if (!isServiceRequest(req)) return new Response('Unauthorized', { status: 401 })
  if (req.method !== 'POST') return json({ error: 'method' }, { status: 405 })

  const { transaction_id } = (await req.json().catch(() => ({}))) as { transaction_id?: string }
  if (!transaction_id) return json({ error: 'transaction_id required' }, { status: 400 })

  const { data: tx, error } = await admin
    .from('transactions')
    .select('id, payout_status, stripe_payout_id, seller_amount_cents, offers!inner(seller_id)')
    .eq('id', transaction_id)
    .maybeSingle()
  if (error) return json({ error: error.message }, { status: 500 })
  if (!tx) return json({ error: 'not found' }, { status: 404 })

  if (tx.stripe_payout_id) {
    return json({ status: 'already_released', payout_id: tx.stripe_payout_id })
  }
  if (tx.payout_status !== 'held' || !tx.seller_amount_cents) {
    return json({ status: 'not_held', payout_status: tx.payout_status }, { status: 409 })
  }

  const sellerId = (tx.offers as unknown as { seller_id: string }).seller_id
  const { data: acct } = await admin
    .from('seller_payment_accounts')
    .select('stripe_account_id, payouts_active')
    .eq('user_id', sellerId)
    .maybeSingle()
  if (!acct?.payouts_active) return json({ status: 'seller_not_ready' }, { status: 409 })

  const stripe = stripeFromEnv()
  try {
    // Charges settle on a delay (7 days for new Canadian accounts), so the seller's share may
    // not be available yet. The caller retries later; nothing is lost by waiting.
    const balance = await stripe.v1<Balance>(
      'GET',
      'balance',
      {},
      { stripeAccount: acct.stripe_account_id }
    )
    const available = balance.available.find((b) => b.currency === 'cad')?.amount ?? 0
    if (available < tx.seller_amount_cents) {
      return json(
        {
          status: 'funds_not_available',
          available_cents: available,
          needed_cents: tx.seller_amount_cents,
        },
        { status: 409 }
      )
    }

    const payout = await stripe.v1<{ id: string }>(
      'POST',
      'payouts',
      {
        amount: tx.seller_amount_cents,
        currency: 'cad',
        metadata: { transaction_id: tx.id },
        description: 'Card Mania sale',
      },
      { stripeAccount: acct.stripe_account_id, idempotencyKey: `payout-${tx.id}` }
    )

    const { error: upErr } = await admin
      .from('transactions')
      .update({
        stripe_payout_id: payout.id,
        payout_status: 'pending',
        payout_released_at: new Date().toISOString(),
      })
      .eq('id', tx.id)
      .eq('payout_status', 'held')
    if (upErr) throw upErr

    return json({ status: 'released', payout_id: payout.id })
  } catch (e) {
    if (e instanceof StripeError) {
      console.error('stripe-payout-release: Stripe error', e.status, e.code, e.message)
      return json({ error: 'Payout provider error', code: e.code }, { status: 502 })
    }
    console.error('stripe-payout-release:', e)
    return json({ error: 'Internal error' }, { status: 500 })
  }
})
