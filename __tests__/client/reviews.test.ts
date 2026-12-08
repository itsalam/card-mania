import { formatRating, reviewCountLabel, reviewErrorMessage } from '@/client/transactions/reviews'

jest.mock('@/lib/store/client', () => ({ getSupabase: jest.fn() }))

describe('formatRating', () => {
  it('shows one decimal, or null with no reviews', () => {
    expect(formatRating(4.75)).toBe('4.8')
    expect(formatRating(5)).toBe('5.0')
    expect(formatRating(null)).toBeNull()
    expect(formatRating(undefined)).toBeNull()
  })
})

describe('reviewCountLabel', () => {
  it('pluralises', () => {
    expect(reviewCountLabel(0)).toBe('0 reviews')
    expect(reviewCountLabel(1)).toBe('1 review')
    expect(reviewCountLabel(12)).toBe('12 reviews')
  })
})

describe('reviewErrorMessage', () => {
  it("passes the RPC's own wording through for known errors", () => {
    expect(reviewErrorMessage({ message: 'You already reviewed this deal' })).toBe(
      'You already reviewed this deal'
    )
    expect(reviewErrorMessage({ message: 'You can review once the deal is complete' })).toBe(
      'You can review once the deal is complete'
    )
  })
  it('falls back to a generic message otherwise', () => {
    expect(reviewErrorMessage(new Error('fetch failed'))).toBe(
      'Could not send your review. Please try again.'
    )
    expect(reviewErrorMessage(null)).toBe('Could not send your review. Please try again.')
  })
})
