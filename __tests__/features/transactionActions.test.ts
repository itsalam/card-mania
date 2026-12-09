import { TransactionStatus } from '@/client/offers/types'
import { getTransactionActions, TransactionActions } from '@/features/transactions/actions'

const a = (over: Partial<TransactionActions>): TransactionActions => ({
  markShipped: false,
  markDelivered: false,
  confirmReceipt: false,
  dispute: false,
  ...over,
})

// ITS-120: the action bar's empty check skipped markShipped, so a seller on native (disputes off)
// never saw "Mark as Shipped" and transactions stalled at pending.
describe('getTransactionActions', () => {
  const cases: [TransactionStatus, boolean, boolean, boolean, TransactionActions | null][] = [
    // status, isSeller, disputesEnabled, hasTracking, expected
    ['pending', true, false, false, a({ markShipped: true })],
    ['pending', false, false, false, null],
    ['pending', true, true, false, a({ markShipped: true, dispute: true })],
    ['pending', false, true, false, a({ dispute: true })],
    // ITS-227/225: either party can mark a shipped order delivered; the seller only with tracking.
    ['shipped', true, false, false, null],
    ['shipped', true, false, true, a({ markDelivered: true })],
    ['shipped', false, false, false, a({ markDelivered: true, confirmReceipt: true })],
    ['shipped', true, true, false, a({ dispute: true })],
    ['shipped', false, true, true, a({ markDelivered: true, confirmReceipt: true, dispute: true })],
    ['delivered', true, false, true, null],
    ['delivered', false, false, true, a({ confirmReceipt: true })],
    ['delivered', false, true, false, a({ confirmReceipt: true, dispute: true })],
    ['completed', true, true, true, null],
    ['completed', false, true, true, null],
    ['disputed', true, true, true, null],
    ['disputed', false, true, true, null],
    ['canceled', true, true, true, null],
    ['canceled', false, true, true, null],
  ]

  it.each(cases)(
    '%s, seller=%s, disputes=%s, tracking=%s',
    (status, isSeller, disputesEnabled, hasTracking, expected) => {
      expect(getTransactionActions({ isSeller, status, disputesEnabled, hasTracking })).toEqual(
        expected
      )
    }
  )

  // ITS-148: nothing to do on an order the buyer hasn't paid for.
  it.each([true, false])('unpaid pending order, seller=%s: no actions', (isSeller) => {
    expect(
      getTransactionActions({ isSeller, status: 'pending', disputesEnabled: true, unpaid: true })
    ).toBeNull()
  })
})
