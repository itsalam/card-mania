// Payout release logic for stripe-payout-release, kept apart from HTTP, Stripe and database
// wiring so it can be tested with fakes (release.test.ts).

export type HeldTransaction = {
  id: string
  payout_status: string
  stripe_payout_id: string | null
  seller_amount_cents: number | null
  seller_id: string
}

export type Deps = {
  loadTransaction(id: string): Promise<HeldTransaction | null>
  /** The seller's connected account, if they have one. */
  loadAccount(
    sellerId: string
  ): Promise<{ stripe_account_id: string; payouts_active: boolean } | null>
  /** Available CAD balance on the connected account, in cents. */
  availableCents(account: string): Promise<number>
  /** Creates the payout (idempotency key per transaction) and returns its id. */
  createPayout(account: string, tx: HeldTransaction): Promise<string>
  /** Records the payout on the transaction (payout_status held → pending). */
  markReleased(txId: string, payoutId: string): Promise<void>
}

export type Outcome =
  | { status: 'released'; payout_id: string }
  | { status: 'already_released'; payout_id: string }
  | { status: 'not_found' }
  | { status: 'not_held'; payout_status: string }
  | { status: 'seller_not_ready' }
  | { status: 'funds_not_available'; available_cents: number; needed_cents: number }

export async function releaseOne(txId: string, deps: Deps): Promise<Outcome> {
  const tx = await deps.loadTransaction(txId)
  if (!tx) return { status: 'not_found' }
  if (tx.stripe_payout_id) return { status: 'already_released', payout_id: tx.stripe_payout_id }
  if (tx.payout_status !== 'held' || !tx.seller_amount_cents) {
    return { status: 'not_held', payout_status: tx.payout_status }
  }

  const acct = await deps.loadAccount(tx.seller_id)
  if (!acct?.payouts_active) return { status: 'seller_not_ready' }

  // Charges settle on a delay (7 days for new Canadian accounts), so the seller's share may not
  // be available yet. The caller retries later; nothing is lost by waiting.
  const available = await deps.availableCents(acct.stripe_account_id)
  if (available < tx.seller_amount_cents) {
    return {
      status: 'funds_not_available',
      available_cents: available,
      needed_cents: tx.seller_amount_cents,
    }
  }

  const payoutId = await deps.createPayout(acct.stripe_account_id, tx)
  await deps.markReleased(tx.id, payoutId)
  return { status: 'released', payout_id: payoutId }
}

const HOUR = 60 * 60 * 1000

/**
 * When to try again after an attempt, or null when no retry is needed. Funds settle on a fixed
 * delay, and a seller finishing onboarding is slow, so those wait hours. Errors back off
 * exponentially from 15 minutes up to a day.
 */
export function retryAfter(
  outcome: Outcome['status'] | 'error',
  previousAttempts: number,
  now: Date = new Date()
): Date | null {
  switch (outcome) {
    case 'released':
    case 'already_released':
    case 'not_found':
    case 'not_held':
      return null
    case 'funds_not_available':
      return new Date(now.getTime() + 12 * HOUR)
    case 'seller_not_ready':
      return new Date(now.getTime() + 24 * HOUR)
    case 'error': {
      const delay = Math.min(15 * 60 * 1000 * 2 ** previousAttempts, 24 * HOUR)
      return new Date(now.getTime() + delay)
    }
  }
}
