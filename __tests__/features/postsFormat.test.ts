import {
  canBuyFromPost,
  countLabel,
  fitWithin,
  formatCents,
  parseAmountCents,
  postAge,
  postAspectRatio,
  postShareUrl,
  tradeNote,
} from '@/client/posts/format'

describe('postAspectRatio', () => {
  it('is square without dimensions', () => {
    expect(postAspectRatio(undefined)).toBe(1)
    expect(postAspectRatio({ width: null, height: 100 })).toBe(1)
  })
  it('keeps ratios inside 4:5 to 1.91:1', () => {
    expect(postAspectRatio({ width: 1080, height: 1350 })).toBeCloseTo(0.8)
    expect(postAspectRatio({ width: 1000, height: 3000 })).toBeCloseTo(0.8)
    expect(postAspectRatio({ width: 4000, height: 1000 })).toBeCloseTo(1.91)
    expect(postAspectRatio({ width: 1200, height: 1000 })).toBeCloseTo(1.2)
  })
})

describe('fitWithin', () => {
  it('leaves small photos alone', () => {
    expect(fitWithin(1080, 1350)).toBeNull()
    expect(fitWithin(0, 0)).toBeNull()
  })
  it('scales the longest side down to 1440', () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1440, height: 1080 })
    expect(fitWithin(3024, 4032)).toEqual({ width: 1080, height: 1440 })
  })
})

describe('postAge', () => {
  const now = new Date('2026-12-05T12:00:00Z')
  const ago = (s: number) => new Date(now.getTime() - s * 1000).toISOString()
  it('uses compact units', () => {
    expect(postAge(ago(10), now)).toBe('now')
    expect(postAge(ago(5 * 60), now)).toBe('5m')
    expect(postAge(ago(3 * 3600), now)).toBe('3h')
    expect(postAge(ago(2 * 86400), now)).toBe('2d')
    expect(postAge(ago(15 * 86400), now)).toBe('2w')
  })
  it('falls back to a date after five weeks', () => {
    expect(postAge(ago(60 * 86400), now)).toMatch(/Oct/)
    expect(postAge('2025-03-01T12:00:00Z', now)).toMatch(/2025/)
  })
  it('treats future times as now', () => {
    expect(postAge(ago(-30), now)).toBe('now')
  })
})

describe('formatCents', () => {
  it('drops zero cents', () => {
    expect(formatCents(1200)).toBe('$12')
    expect(formatCents(1250)).toBe('$12.50')
  })
})

describe('countLabel', () => {
  it('pluralises and shortens', () => {
    expect(countLabel(1, 'like', 'likes')).toBe('1 like')
    expect(countLabel(12, 'like', 'likes')).toBe('12 likes')
    expect(countLabel(1000, 'like', 'likes')).toBe('1K likes')
    expect(countLabel(1250, 'comment', 'comments')).toBe('1.3K comments')
    expect(countLabel(25400, 'like', 'likes')).toBe('25K likes')
  })
})

describe('postShareUrl', () => {
  it('links to the public web post page', () => {
    expect(postShareUrl('abc')).toBe('https://cardmania.vercel.app/post/abc')
  })
})

describe('parseAmountCents', () => {
  it('reads dollars, with or without $ and commas', () => {
    expect(parseAmountCents('45')).toBe(4500)
    expect(parseAmountCents('$45.5')).toBe(4550)
    expect(parseAmountCents('1,200.99')).toBe(120099)
  })
  it('refuses zero, junk and extra decimals', () => {
    expect(parseAmountCents('')).toBeNull()
    expect(parseAmountCents('0')).toBeNull()
    expect(parseAmountCents('.')).toBeNull()
    expect(parseAmountCents('abc')).toBeNull()
    expect(parseAmountCents('1.234')).toBeNull()
    expect(parseAmountCents('-5')).toBeNull()
  })
})

describe('tradeNote', () => {
  it('names the card, its grade and the cash', () => {
    expect(tradeNote({ name: 'Charizard', grade_label: 'PSA 10' }, 2000, ' Can ship Monday ')).toBe(
      'Trade: my Charizard (PSA 10) + $20. Can ship Monday'
    )
  })
  it('falls back to the set and leaves out zero cash', () => {
    expect(tradeNote({ name: 'Pikachu', grade_label: null, set_name: 'Base Set' }, 0)).toBe(
      'Trade: my Pikachu (Base Set).'
    )
  })
})

describe('canBuyFromPost', () => {
  const card = { for_sale: true, listing_item_id: 'item' }
  it('needs a listed card for sale by someone else', () => {
    expect(canBuyFromPost({ user_id: 'seller', card }, 'buyer')).toBe(true)
    expect(canBuyFromPost({ user_id: 'seller', card }, null)).toBe(true)
    expect(canBuyFromPost({ user_id: 'seller', card }, 'seller')).toBe(false)
    expect(canBuyFromPost({ user_id: 'seller', card: { ...card, for_sale: false } }, 'buyer')).toBe(
      false
    )
    expect(canBuyFromPost({ user_id: 'seller', card: null }, 'buyer')).toBe(false)
  })
})
