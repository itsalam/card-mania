import { assertEquals } from 'jsr:@std/assert@1'
import {
  Deps,
  handleEvent,
  PaidOutcome,
  PaymentIntentState,
  payoutStatusFromStripe,
  StripeEvent,
} from './handle.ts'

// A fake Stripe and database: `stripePayouts` is what Stripe says now, `txStatus` is the
// transactions.payout_status column keyed by payout id.
function fakes(stripePayouts: Record<string, string>, txStatus: Record<string, string>) {
  const calls = { synced: [] as string[], fetched: [] as Array<[string, string]> }
  const deps: Deps = {
    syncAccount: async (id) => void calls.synced.push(id),
    isTrackedPayout: async (id) => id in txStatus,
    fetchPayout: async (id, account) => {
      calls.fetched.push([id, account])
      return { id, status: stripePayouts[id]! }
    },
    setPayoutStatus: async (id, status) => {
      if (id in txStatus) txStatus[id] = status
    },
    ...paymentStubs,
  }
  return { deps, calls }
}

const unused = () => {
  throw new Error('not expected in this test')
}
const paymentStubs = {
  fetchPaymentIntent: unused,
  markPaid: unused,
  recordTax: unused,
  refund: unused,
  alert: unused,
}

// Payments: `outcome` is what _mark_transaction_paid returns for this order.
function paymentFakes(pi: Partial<PaymentIntentState> & { id: string }, outcome: PaidOutcome) {
  const calls = {
    marked: [] as Array<[string, string, number, number | null]>,
    taxed: [] as Array<[string, string]>,
    refunded: [] as Array<[string, string]>,
    alerts: [] as string[],
  }
  const deps: Deps = {
    syncAccount: unused,
    isTrackedPayout: unused,
    fetchPayout: unused,
    setPayoutStatus: unused,
    fetchPaymentIntent: async () => ({
      status: 'succeeded',
      amount: 5085,
      metadata: { transaction_id: 'tx_1', tax_calculation: 'taxcalc_1' },
      stripe_fee_cents: 177,
      ...pi,
    }),
    markPaid: async (id, tx, amount, fee) => {
      calls.marked.push([id, tx, amount, fee])
      return outcome
    },
    recordTax: async (tx, calc) => void calls.taxed.push([tx, calc]),
    refund: async (id, reason) => void calls.refunded.push([id, reason]),
    alert: async (message) => void calls.alerts.push(message),
  }
  return { deps, calls }
}

const paymentEvent = (id: string, account: string | null = null): StripeEvent => ({
  id: `evt_pi_${id}`,
  type: 'payment_intent.succeeded',
  account,
  data: { object: { id, status: 'succeeded' } },
})

const payoutEvent = (
  type: string,
  id: string,
  account: string | null = 'acct_seller'
): StripeEvent => ({
  id: `evt_${type}_${id}`,
  type,
  account,
  // The payload as it was when the event was created; the handler must not trust it.
  data: { object: { id, status: type.split('.')[1] } },
})

Deno.test('payout paid then failed: ends failed', async () => {
  const stripe = { po_1: 'paid' }
  const tx = { po_1: 'pending' }
  const { deps } = fakes(stripe, tx)

  await handleEvent(payoutEvent('payout.paid', 'po_1'), deps)
  assertEquals(tx.po_1, 'paid')

  stripe.po_1 = 'failed'
  await handleEvent(payoutEvent('payout.failed', 'po_1'), deps)
  assertEquals(tx.po_1, 'failed')
})

Deno.test('a late payout.paid after payout.failed does not mark the sale paid', async () => {
  const tx = { po_1: 'pending' }
  const { deps } = fakes({ po_1: 'failed' }, tx)

  await handleEvent(payoutEvent('payout.failed', 'po_1'), deps)
  await handleEvent(payoutEvent('payout.paid', 'po_1'), deps) // delivered late
  assertEquals(tx.po_1, 'failed')
})

Deno.test('a replayed event writes the same current state again', async () => {
  const tx = { po_1: 'pending' }
  const { deps } = fakes({ po_1: 'paid' }, tx)
  const evt = payoutEvent('payout.paid', 'po_1')
  await handleEvent(evt, deps)
  await handleEvent(evt, deps)
  assertEquals(tx.po_1, 'paid')
})

Deno.test('only our payouts are fetched, from the connected account', async () => {
  const tx = { po_1: 'pending', po_platform: 'pending' }
  const { deps, calls } = fakes({ po_1: 'paid', po_platform: 'paid', po_auto: 'paid' }, tx)

  await handleEvent(payoutEvent('payout.paid', 'po_1', 'acct_9'), deps)
  await handleEvent(payoutEvent('payout.paid', 'po_platform', null), deps)

  assertEquals(calls.fetched, [['po_1', 'acct_9']])
  assertEquals(tx.po_platform, 'pending')

  // A connected-account payout we didn't release (Stripe's own 90-day payout): no Stripe call.
  await handleEvent(payoutEvent('payout.paid', 'po_auto', 'acct_9'), deps)
  assertEquals(calls.fetched.length, 1)
})

Deno.test('account events are matched by name, not prefix', async () => {
  const { deps, calls } = fakes({}, {})
  await handleEvent(
    { id: 'evt_a', type: 'account.updated', account: 'acct_1', data: { object: { id: 'acct_1' } } },
    deps
  )
  await handleEvent(
    {
      id: 'evt_b',
      type: 'v2.core.account[requirements].updated',
      related_object: { id: 'acct_2', type: 'v2.core.account' },
    },
    deps
  )
  await handleEvent(
    {
      id: 'evt_c',
      type: 'v2.core.account_link.returned',
      related_object: { id: 'acct_3', type: 'v2.core.account' },
    },
    deps
  )
  assertEquals(calls.synced, ['acct_1', 'acct_2'])
})

Deno.test('unhandled events do nothing', async () => {
  const { deps, calls } = fakes({}, {})
  await handleEvent(
    { id: 'evt_x', type: 'charge.succeeded', data: { object: { id: 'ch_1' } } },
    deps
  )
  assertEquals(calls, { synced: [], fetched: [] })
})

Deno.test('payoutStatusFromStripe', () => {
  assertEquals(payoutStatusFromStripe('in_transit'), 'pending')
  assertEquals(payoutStatusFromStripe('pending'), 'pending')
  assertEquals(payoutStatusFromStripe('paid'), 'paid')
  assertEquals(payoutStatusFromStripe('failed'), 'failed')
  assertEquals(payoutStatusFromStripe('canceled'), 'canceled')
  assertEquals(payoutStatusFromStripe('something_new'), null)
})

Deno.test("payment succeeded: marks the order paid with Stripe's fee and records tax", async () => {
  const { deps, calls } = paymentFakes({ id: 'pi_1' }, 'paid')
  await handleEvent(paymentEvent('pi_1'), deps)
  assertEquals(calls.marked, [['pi_1', 'tx_1', 5085, 177]])
  assertEquals(calls.taxed, [['tx_1', 'taxcalc_1']])
  assertEquals(calls.refunded, [])
})

Deno.test(
  'payment succeeded twice: tax is still recorded (idempotent), nothing refunded',
  async () => {
    const { deps, calls } = paymentFakes({ id: 'pi_1' }, 'already_paid')
    await handleEvent(paymentEvent('pi_1'), deps)
    assertEquals(calls.taxed, [['tx_1', 'taxcalc_1']])
    assertEquals(calls.refunded, [])
  }
)

Deno.test('payment for an expired order: refunded, no tax recorded', async () => {
  const { deps, calls } = paymentFakes({ id: 'pi_1' }, 'expired')
  await handleEvent(paymentEvent('pi_1'), deps)
  assertEquals(calls.refunded, [['pi_1', 'expired']])
  assertEquals(calls.taxed, [])
})

Deno.test('payment for the wrong amount: refunded and alerted', async () => {
  const { deps, calls } = paymentFakes({ id: 'pi_1' }, 'amount_mismatch')
  await handleEvent(paymentEvent('pi_1'), deps)
  assertEquals(calls.refunded, [['pi_1', 'amount_mismatch']])
  assertEquals(calls.alerts.length, 1)
})

Deno.test('payment event whose intent is no longer succeeded: nothing happens', async () => {
  const { deps, calls } = paymentFakes({ id: 'pi_1', status: 'requires_payment_method' }, 'paid')
  await handleEvent(paymentEvent('pi_1'), deps)
  assertEquals(calls.marked, [])
})

Deno.test('payment not from checkout (no transaction_id): ignored', async () => {
  const { deps, calls } = paymentFakes({ id: 'pi_1', metadata: {} }, 'paid')
  await handleEvent(paymentEvent('pi_1'), deps)
  assertEquals(calls.marked, [])
})

Deno.test('payment event on a connected account: ignored', async () => {
  const { deps, calls } = paymentFakes({ id: 'pi_1' }, 'paid')
  await handleEvent(paymentEvent('pi_1', 'acct_seller'), deps)
  assertEquals(calls.marked, [])
})
