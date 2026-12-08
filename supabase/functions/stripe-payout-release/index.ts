// Releases sellers' held funds (ITS-149, ITS-223). Service-only: not callable by users.
//
// POST { transaction_id } → releases one transaction (an admin action):
//   200 { status: 'released', payout_id }       payout created (payout_status → pending)
//   200 { status: 'already_released', payout_id }
//   404 { status: 'not_found' }
//   409 { status: 'not_held' | 'seller_not_ready' | 'funds_not_available', … }
//
// POST {} → batch mode, run by the `payout-release` pg_cron job: claims completed orders whose
// funds are still held and due (claim_due_payout_releases), tries each, and records every try
// with its retry time in payout_release_attempts.
//   200 { claimed, results: [{ transaction_id, status }] }
//
// Sellers' payouts are set to manual, so funds wait in their Stripe balance until this runs.
// Stripe pays out held funds itself after 90 days; admin.payouts_nearing_hold_limit() lists
// transactions getting close. Release logic is in release.ts.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { isServiceRequest } from '@service-auth'
import { stripeFromEnv, StripeError } from '@stripe'
import { json } from '@utils'
import { createClient } from 'npm:@supabase/supabase-js'
import { Deps, HeldTransaction, Outcome, releaseOne, retryAfter } from './release.ts'
import { reportError, withSentry } from '@sentry-report'

const admin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

type Balance = { available: Array<{ amount: number; currency: string }> }

function deps(): Deps {
  const stripe = stripeFromEnv()
  return {
    async loadTransaction(id) {
      const { data, error } = await admin
        .from('transactions')
        .select('id, payout_status, stripe_payout_id, seller_amount_cents, offers!inner(seller_id)')
        .eq('id', id)
        .maybeSingle()
      if (error) throw error
      if (!data) return null
      const { offers, ...tx } = data as typeof data & { offers: { seller_id: string } }
      return { ...tx, seller_id: offers.seller_id } as HeldTransaction
    },
    async loadAccount(sellerId) {
      const { data, error } = await admin
        .from('seller_payment_accounts')
        .select('stripe_account_id, payouts_active')
        .eq('user_id', sellerId)
        .maybeSingle()
      if (error) throw error
      return data
    },
    async availableCents(account) {
      const balance = await stripe.v1<Balance>('GET', 'balance', {}, { stripeAccount: account })
      return balance.available.find((b) => b.currency === 'cad')?.amount ?? 0
    },
    async createPayout(account, tx) {
      const payout = await stripe.v1<{ id: string }>(
        'POST',
        'payouts',
        {
          amount: tx.seller_amount_cents,
          currency: 'cad',
          metadata: { transaction_id: tx.id },
          description: 'Card Mania sale',
        },
        { stripeAccount: account, idempotencyKey: `payout-${tx.id}` }
      )
      return payout.id
    },
    async markReleased(txId, payoutId) {
      const { error } = await admin
        .from('transactions')
        .update({
          stripe_payout_id: payoutId,
          payout_status: 'pending',
          payout_released_at: new Date().toISOString(),
        })
        .eq('id', txId)
        .eq('payout_status', 'held')
      if (error) throw error
    },
  }
}

async function attemptCount(txId: string): Promise<number> {
  const { count } = await admin
    .from('payout_release_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('transaction_id', txId)
  return count ?? 0
}

// Tries one release and records it in the ledger. Errors are recorded, not thrown.
async function attempt(
  txId: string,
  d: Deps
): Promise<Outcome | { status: 'error'; error: string }> {
  let result: Outcome | { status: 'error'; error: string }
  try {
    result = await releaseOne(txId, d)
  } catch (e) {
    const error =
      e instanceof StripeError
        ? `stripe ${e.status} ${e.code ?? ''}: ${e.message}`
        : e instanceof Error
          ? e.message
          : String(e)
    console.error('stripe-payout-release:', txId, error)
    await reportError(e, { fn: 'stripe-payout-release', extra: { transaction_id: txId } })
    result = { status: 'error', error }
  }

  const retry = retryAfter(result.status, await attemptCount(txId))
  const { status, ...detail } = result
  const { error } = await admin.rpc('record_payout_release_attempt', {
    p_transaction_id: txId,
    p_outcome: status,
    p_detail: detail,
    p_retry_after: retry?.toISOString() ?? undefined,
  })
  if (error) {
    console.error('stripe-payout-release: ledger write failed', txId, error.message)
    await reportError(new Error(`ledger write failed: ${error.message}`), {
      fn: 'stripe-payout-release',
      extra: { transaction_id: txId },
    })
  }
  return result
}

Deno.serve(
  withSentry('stripe-payout-release', async (req) => {
    if (!isServiceRequest(req)) return new Response('Unauthorized', { status: 401 })
    if (req.method !== 'POST') return json({ error: 'method' }, { status: 405 })

    const { transaction_id } = (await req.json().catch(() => ({}))) as { transaction_id?: string }
    const d = deps()

    if (transaction_id) {
      const result = await attempt(transaction_id, d)
      switch (result.status) {
        case 'released':
        case 'already_released':
          return json(result)
        case 'not_found':
          return json(result, { status: 404 })
        case 'error':
          return json({ error: 'Payout release failed' }, { status: 502 })
        default:
          return json(result, { status: 409 })
      }
    }

    const { data: ids, error } = await admin.rpc('claim_due_payout_releases', { p_limit: 50 })
    if (error) {
      await reportError(new Error(`claim failed: ${error.message}`), {
        fn: 'stripe-payout-release',
      })
      return json({ error: error.message }, { status: 500 })
    }

    const results: Array<{ transaction_id: string; status: string }> = []
    for (const id of (ids ?? []) as string[]) {
      const r = await attempt(id, d)
      results.push({ transaction_id: id, status: r.status })
    }
    return json({ claimed: results.length, results })
  })
)
