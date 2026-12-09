jest.mock('@/lib/store/client', () => ({ getSupabase: jest.fn() }))

import { checkoutErrorCode, formatCad, timeLeft } from '@/client/checkout'
import { hiddenFromSeller } from '@/client/transactions'

describe('checkoutErrorCode', () => {
  it.each([
    ['SELLER_PAYOUTS_REQUIRED: the seller needs to finish payout setup', 'SELLER_PAYOUTS_REQUIRED'],
    ["ORDER_UNPAID: this order hasn't been paid yet", 'ORDER_UNPAID'],
    ['EXPIRED', 'EXPIRED'],
    ['ADDRESS_REQUIRED', 'ADDRESS_REQUIRED'],
    ['This listing is no longer available', 'OUT_OF_STOCK'],
    ['Only 0 of this card are available', 'OUT_OF_STOCK'],
    ['This card is not listed for sale', 'NOT_FOR_SALE'],
    ['This listing has no asking price; make an offer instead', 'NOT_FOR_SALE'],
    ['You cannot buy your own listing', 'OWN_LISTING'],
    ['Only an unpaid order can be canceled this way', 'NOT_PAYABLE'],
    ['network down', 'UNKNOWN'],
    [null, 'UNKNOWN'],
  ])('%s → %s', (text, code) => {
    expect(checkoutErrorCode(text)).toBe(code)
  })
})

describe('formatCad', () => {
  it('always shows cents', () => {
    expect(formatCad(4500)).toBe('$45.00')
    expect(formatCad(5085)).toBe('$50.85')
    expect(formatCad(0)).toBe('$0.00')
  })
})

describe('timeLeft', () => {
  const now = Date.parse('2026-12-09T12:00:00Z')
  it('counts down minutes and seconds, then hours', () => {
    expect(timeLeft('2026-12-09T12:29:05Z', now)).toBe('29:05')
    expect(timeLeft('2026-12-09T12:00:09Z', now)).toBe('0:09')
    expect(timeLeft('2026-12-11T12:05:00Z', now)).toBe('48h 05m')
  })
  it('is null with no deadline or once it has passed', () => {
    expect(timeLeft(null, now)).toBeNull()
    expect(timeLeft('2026-12-09T12:00:00Z', now)).toBeNull()
    expect(timeLeft('2026-12-09T11:00:00Z', now)).toBeNull()
  })
})

describe('hiddenFromSeller', () => {
  const tx = (kind: 'offer' | 'buy_now', payment_status: string) =>
    ({ payment_status, offer: { kind } }) as Parameters<typeof hiddenFromSeller>[0]
  it('hides an unpaid or never-paid Buy Now', () => {
    expect(hiddenFromSeller(tx('buy_now', 'awaiting_payment'))).toBe(true)
    expect(hiddenFromSeller(tx('buy_now', 'expired'))).toBe(true)
  })
  it('shows a paid Buy Now, and accepted offers either way', () => {
    expect(hiddenFromSeller(tx('buy_now', 'paid'))).toBe(false)
    expect(hiddenFromSeller(tx('offer', 'awaiting_payment'))).toBe(false)
    expect(hiddenFromSeller(tx('offer', 'not_required'))).toBe(false)
  })
})
