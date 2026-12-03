import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1'
import {
  accountStatus,
  createStripe,
  formEncode,
  signStripePayload,
  StripeError,
  verifyStripeSignature,
} from './stripe.ts'

Deno.test('formEncode nests objects and arrays the way Stripe v1 expects', () => {
  assertEquals(
    decodeURIComponent(
      formEncode({ amount: 100, transfer_data: { destination: 'acct_1' }, expand: ['a', 'b'] })
    ),
    'amount=100&transfer_data[destination]=acct_1&expand[0]=a&expand[1]=b'
  )
  assertEquals(formEncode({ skip: undefined, none: null }), '')
})

Deno.test('v1 POST sends form body, account and idempotency headers', async () => {
  let seen: { url: string; init: RequestInit } | undefined
  const stripe = createStripe({
    secretKey: 'sk_test_x',
    fetchImpl: async (url, init) => {
      seen = { url: String(url), init: init! }
      return new Response(JSON.stringify({ id: 'po_1' }), { status: 200 })
    },
  })
  const res = await stripe.v1(
    'POST',
    'payouts',
    { amount: 9850, currency: 'cad' },
    {
      stripeAccount: 'acct_9',
      idempotencyKey: 'payout-tx1',
    }
  )
  assertEquals(res.id, 'po_1')
  assertEquals(seen!.url, 'https://api.stripe.com/v1/payouts')
  const h = seen!.init.headers as Record<string, string>
  assertEquals(h['Stripe-Account'], 'acct_9')
  assertEquals(h['Idempotency-Key'], 'payout-tx1')
  assertEquals(h['Stripe-Version'], '2026-11-18.endive')
  assertEquals(seen!.init.body, 'amount=9850&currency=cad')
})

Deno.test('v2 GET repeats include params; errors become StripeError', async () => {
  let url = ''
  const stripe = createStripe({
    secretKey: 'sk_test_x',
    fetchImpl: async (u) => {
      url = String(u)
      return new Response(
        JSON.stringify({ error: { message: 'nope', code: 'resource_missing' } }),
        {
          status: 404,
        }
      )
    },
  })
  const err = await assertRejects(
    () => stripe.v2('GET', 'core/accounts/acct_1', { include: ['requirements', 'identity'] }),
    StripeError
  )
  assertEquals(err.code, 'resource_missing')
  assertEquals(
    url,
    'https://api.stripe.com/v2/core/accounts/acct_1?include=requirements&include=identity'
  )
})

Deno.test('accountStatus maps an onboarded v2 recipient account', () => {
  const s = accountStatus({
    id: 'acct_1',
    requirements: { entries: [] },
    configuration: {
      recipient: {
        capabilities: {
          stripe_balance: { stripe_transfers: { status: 'active' }, payouts: { status: 'active' } },
        },
      },
    },
    identity: { attestations: { terms_of_service: { account: { date: '2026-12-02T23:26:41Z' } } } },
  })
  assertEquals(s, {
    details_submitted: true,
    transfers_active: true,
    payouts_active: true,
    requirements_due: [],
    disabled_reason: null,
  })
})

Deno.test('accountStatus reports missing info vs. a real restriction', () => {
  const pending = accountStatus({
    id: 'acct_1',
    requirements: {
      entries: [{ description: 'identity.attestations.terms_of_service.account.date' }],
    },
    configuration: {
      recipient: {
        capabilities: {
          stripe_balance: {
            stripe_transfers: {
              status: 'restricted',
              status_details: [{ code: 'requirements_past_due' }],
            },
          },
        },
      },
    },
  })
  assertEquals(pending.details_submitted, false)
  assertEquals(pending.transfers_active, false)
  assertEquals(pending.requirements_due, ['identity.attestations.terms_of_service.account.date'])
  assertEquals(pending.disabled_reason, null)

  const rejected = accountStatus({
    id: 'acct_2',
    configuration: {
      recipient: {
        capabilities: {
          stripe_balance: {
            stripe_transfers: {
              status: 'restricted',
              status_details: [{ code: 'rejected_fraud' }],
            },
          },
        },
      },
    },
  })
  assertEquals(rejected.disabled_reason, 'rejected_fraud')
})

Deno.test(
  'verifyStripeSignature accepts a valid signature from any configured secret',
  async () => {
    const body = '{"id":"evt_1"}'
    const t = 1_800_000_000
    const header = await signStripePayload(body, 'whsec_connect', t)
    assert(await verifyStripeSignature(body, header, ['whsec_platform', 'whsec_connect'], 300, t))
    assert(!(await verifyStripeSignature(body, header, ['whsec_platform'], 300, t)), 'wrong secret')
    assert(
      !(await verifyStripeSignature(body + ' ', header, ['whsec_connect'], 300, t)),
      'tampered body'
    )
    assert(!(await verifyStripeSignature(body, header, ['whsec_connect'], 300, t + 301)), 'too old')
    assert(!(await verifyStripeSignature(body, null, ['whsec_connect'])), 'missing header')
  }
)
