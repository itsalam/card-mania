import { assertEquals } from 'jsr:@std/assert@1'
import { ownsMethod, savedCards, StripeCardMethod } from './methods.ts'

const card = (over: Partial<StripeCardMethod> & { exp?: [number, number] } = {}) => {
  const [exp_month, exp_year] = over.exp ?? [12, 2030]
  return {
    id: 'pm_1',
    customer: 'cus_1',
    created: 100,
    allow_redisplay: 'always' as const,
    card: { brand: 'visa', last4: '4242', exp_month, exp_year },
    ...over,
  }
}

const now = new Date('2026-12-09T12:00:00Z')

Deno.test('savedCards: brand, last 4 and expiry, newest first', () => {
  const list = savedCards(
    [card({ id: 'old', created: 1 }), card({ id: 'new', created: 2, exp: [1, 2027] })],
    now
  )
  assertEquals(
    list.map((c) => c.id),
    ['new', 'old']
  )
  assertEquals(list[0], {
    id: 'new',
    brand: 'visa',
    last4: '4242',
    exp_month: 1,
    exp_year: 2027,
    expired: false,
  })
})

Deno.test('savedCards: leaves out cards saved without consent to show them again', () => {
  const list = savedCards(
    [
      card({ id: 'limited', allow_redisplay: 'limited' }),
      card({ id: 'unspecified', allow_redisplay: 'unspecified' }),
      card({ id: 'ok' }),
    ],
    now
  )
  assertEquals(
    list.map((c) => c.id),
    ['ok']
  )
})

Deno.test('savedCards: a card is good through its expiry month', () => {
  const [thisMonth, lastMonth, lastYear] = savedCards(
    [
      card({ id: 'a', created: 3, exp: [12, 2026] }),
      card({ id: 'b', created: 2, exp: [11, 2026] }),
      card({ id: 'c', created: 1, exp: [12, 2025] }),
    ],
    now
  )
  assertEquals([thisMonth.expired, lastMonth.expired, lastYear.expired], [false, true, true])
})

Deno.test('ownsMethod: only the caller’s customer', () => {
  assertEquals(ownsMethod({ customer: 'cus_1' }, 'cus_1'), true)
  assertEquals(ownsMethod({ customer: 'cus_2' }, 'cus_1'), false)
  assertEquals(ownsMethod({ customer: null }, null), false)
  assertEquals(ownsMethod({ customer: 'cus_1' }, null), false)
})
