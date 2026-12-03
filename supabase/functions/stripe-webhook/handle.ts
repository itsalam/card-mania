// Event handling for stripe-webhook, separate from the HTTP and database wiring so it can be
// tested with fakes (handle.test.ts).
//
// Stripe delivers events late, out of order and more than once (ITS-208). So handlers never
// trust an event's payload or its arrival order: they read the object's current state from
// Stripe and write that (ITS-220).

export type StripeEvent = {
  id: string
  type: string
  account?: string | null
  data?: { object?: Record<string, unknown> }
  // v2 thin events (none are subscribed yet; see ITS-221)
  related_object?: { id?: string; type?: string } | null
}

export type TransactionPayoutStatus = 'pending' | 'paid' | 'failed' | 'canceled'

export type Deps = {
  /** Re-reads the connected account from Stripe and syncs seller_payment_accounts. */
  syncAccount(accountId: string): Promise<void>
  /** Whether a transaction is tied to this payout (i.e. we released it). */
  isTrackedPayout(payoutId: string): Promise<boolean>
  /** Current state of a payout on a connected account. */
  fetchPayout(payoutId: string, account: string): Promise<{ id: string; status: string }>
  /** Sets payout_status on the transaction tied to this payout, if there is one. */
  setPayoutStatus(payoutId: string, status: TransactionPayoutStatus): Promise<void>
}

// Account events we act on, listed by name. A prefix match would also catch events about
// other objects, such as v2.core.account_link.returned.
export const ACCOUNT_EVENTS = new Set([
  'account.updated',
  'v2.core.account.updated',
  'v2.core.account[requirements].updated',
  'v2.core.account[configuration.recipient].capability_status_updated',
])

export const PAYOUT_EVENTS = new Set([
  'payout.paid',
  'payout.failed',
  'payout.canceled',
  'payout.updated',
])

/** Maps a Stripe payout status onto transactions.payout_status. */
export function payoutStatusFromStripe(status: string): TransactionPayoutStatus | null {
  switch (status) {
    case 'paid':
    case 'failed':
    case 'canceled':
      return status
    case 'pending':
    case 'in_transit':
      return 'pending'
    default:
      return null
  }
}

export async function handleEvent(event: StripeEvent, deps: Deps): Promise<void> {
  const obj = event.data?.object ?? {}

  if (ACCOUNT_EVENTS.has(event.type)) {
    const id =
      (obj.id as string | undefined) ?? event.related_object?.id ?? event.account ?? undefined
    if (id) await deps.syncAccount(id)
    return
  }

  if (PAYOUT_EVENTS.has(event.type)) {
    // Payouts we release are always on a seller's connected account. A platform payout has
    // no event.account and is never tied to a transaction.
    const payoutId = obj.id as string | undefined
    if (!payoutId || !event.account) return
    // Skip payouts we didn't release (e.g. Stripe paying out held funds itself at 90 days)
    // without calling Stripe, so they cost nothing and can't fail into retries.
    if (!(await deps.isTrackedPayout(payoutId))) return
    // A payout can go paid → failed, and the events can arrive in either order, so write
    // the payout's status as Stripe has it now, not the one this event names.
    const payout = await deps.fetchPayout(payoutId, event.account)
    const status = payoutStatusFromStripe(payout.status)
    if (status) await deps.setPayoutStatus(payoutId, status)
    return
  }
  // Other events are acknowledged and recorded; ITS-148/152 add their handlers.
}
