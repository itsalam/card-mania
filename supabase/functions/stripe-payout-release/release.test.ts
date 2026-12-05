import { assertEquals } from 'jsr:@std/assert@1'
import { Deps, HeldTransaction, releaseOne, retryAfter } from './release.ts'

const held = (over: Partial<HeldTransaction> = {}): HeldTransaction => ({
  id: 'tx_1',
  payout_status: 'held',
  stripe_payout_id: null,
  seller_amount_cents: 5000,
  seller_id: 'seller_1',
  ...over,
})

function fakes(
  tx: HeldTransaction | null,
  opts: { payoutsActive?: boolean; noAccount?: boolean; available?: number } = {}
) {
  const calls = { payouts: [] as string[], released: [] as Array<[string, string]> }
  const deps: Deps = {
    loadTransaction: async () => tx,
    loadAccount: async () =>
      opts.noAccount
        ? null
        : { stripe_account_id: 'acct_1', payouts_active: opts.payoutsActive ?? true },
    availableCents: async () => opts.available ?? 10_000,
    createPayout: async (account, t) => {
      calls.payouts.push(`${account}:${t.id}`)
      return 'po_1'
    },
    markReleased: async (id, po) => void calls.released.push([id, po]),
  }
  return { deps, calls }
}

Deno.test('releases held funds and records the payout', async () => {
  const { deps, calls } = fakes(held())
  assertEquals(await releaseOne('tx_1', deps), { status: 'released', payout_id: 'po_1' })
  assertEquals(calls.payouts, ['acct_1:tx_1'])
  assertEquals(calls.released, [['tx_1', 'po_1']])
})

Deno.test('a transaction that already has a payout is not paid twice', async () => {
  const { deps, calls } = fakes(held({ stripe_payout_id: 'po_0', payout_status: 'pending' }))
  assertEquals(await releaseOne('tx_1', deps), { status: 'already_released', payout_id: 'po_0' })
  assertEquals(calls.payouts, [])
})

Deno.test('nothing held (no payment yet): not_held, no Stripe call', async () => {
  const { deps, calls } = fakes(held({ payout_status: 'none', seller_amount_cents: null }))
  assertEquals(await releaseOne('tx_1', deps), { status: 'not_held', payout_status: 'none' })
  assertEquals(calls.payouts, [])
})

Deno.test('missing transaction: not_found', async () => {
  const { deps } = fakes(null)
  assertEquals(await releaseOne('tx_x', deps), { status: 'not_found' })
})

Deno.test('seller without active payouts: seller_not_ready', async () => {
  assertEquals(await releaseOne('tx_1', fakes(held(), { payoutsActive: false }).deps), {
    status: 'seller_not_ready',
  })
  assertEquals(await releaseOne('tx_1', fakes(held(), { noAccount: true }).deps), {
    status: 'seller_not_ready',
  })
})

Deno.test('funds still settling: funds_not_available, no payout', async () => {
  const { deps, calls } = fakes(held(), { available: 4999 })
  assertEquals(await releaseOne('tx_1', deps), {
    status: 'funds_not_available',
    available_cents: 4999,
    needed_cents: 5000,
  })
  assertEquals(calls.payouts, [])
})

Deno.test('retry schedule', () => {
  const now = new Date('2026-12-04T00:00:00Z')
  const at = (o: Parameters<typeof retryAfter>[0], n = 0) =>
    retryAfter(o, n, now)?.toISOString() ?? null

  assertEquals(at('released'), null)
  assertEquals(at('already_released'), null)
  assertEquals(at('not_held'), null)
  assertEquals(at('not_found'), null)
  assertEquals(at('funds_not_available'), '2026-12-04T12:00:00.000Z')
  assertEquals(at('seller_not_ready'), '2026-12-05T00:00:00.000Z')
  assertEquals(at('error', 0), '2026-12-04T00:15:00.000Z')
  assertEquals(at('error', 2), '2026-12-04T01:00:00.000Z')
  assertEquals(at('error', 20), '2026-12-05T00:00:00.000Z')
})
