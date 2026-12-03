import { assertEquals } from 'jsr:@std/assert@1'
import { Deps, handleEvent, payoutStatusFromStripe, StripeEvent } from './handle.ts'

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
  }
  return { deps, calls }
}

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
