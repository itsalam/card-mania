import { TransactionStatus } from '@/client/offers/types'

export type TransactionActions = {
  markShipped: boolean
  markDelivered: boolean
  confirmReceipt: boolean
  dispute: boolean
}

/**
 * Which action buttons a party sees on a transaction: the seller ships a `pending` one, either can
 * mark a `shipped` one delivered (the seller only with tracking), the buyer confirms receipt of a
 * `shipped` or `delivered` one, and either can dispute while it's still open (when
 * `disputesEnabled`). An unpaid or canceled order (ITS-148) has no actions: the server refuses
 * them with ORDER_UNPAID. Returns null when there's nothing to show, so the action bar can skip
 * rendering entirely. Kept free of UI imports so the matrix is unit-testable.
 */
export function getTransactionActions({
  isSeller,
  status,
  disputesEnabled,
  hasTracking = false,
  unpaid = false,
}: {
  isSeller: boolean
  status: TransactionStatus
  disputesEnabled: boolean
  /** ITS-227: the seller can mark a shipped order delivered only when it has tracking. */
  hasTracking?: boolean
  /** ITS-148: the order is waiting for (or never got) the buyer's payment. */
  unpaid?: boolean
}): TransactionActions | null {
  if (status === 'completed' || status === 'disputed' || status === 'canceled' || unpaid)
    return null
  const actions = {
    markShipped: isSeller && status === 'pending',
    markDelivered: status === 'shipped' && (!isSeller || hasTracking),
    confirmReceipt: !isSeller && (status === 'shipped' || status === 'delivered'),
    dispute: disputesEnabled,
  }
  return actions.markShipped || actions.markDelivered || actions.confirmReceipt || actions.dispute
    ? actions
    : null
}
