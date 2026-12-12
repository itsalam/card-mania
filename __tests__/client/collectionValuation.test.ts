import {
  countChange,
  bucketChange,
  bucketSeries,
  bucketHistory,
  cardPricesAsOf,
  formatPriceDate,
  rangeStartMs,
  splitOwnedValue,
} from '@/client/collections/valuation'

describe('splitOwnedValue (ITS-133)', () => {
  it('splits the Vault into PC and For Sale', () => {
    expect(splitOwnedValue(10_000, 2_500)).toEqual({ total: 10_000, pc: 7_500, forSale: 2_500 })
  })

  it('never lets For Sale exceed the total or go negative', () => {
    expect(splitOwnedValue(1_000, 5_000)).toEqual({ total: 1_000, pc: 0, forSale: 1_000 })
    expect(splitOwnedValue(1_000, -5)).toEqual({ total: 1_000, pc: 1_000, forSale: 0 })
  })
})

describe('cardPricesAsOf (ITS-133)', () => {
  it('takes the later of the scheduled refresh and the on-demand fetch', () => {
    expect(
      cardPricesAsOf({
        prices_refreshed_at: '2026-11-22T00:00:00Z',
        last_updated: '2026-11-01T00:00:00Z',
      })
    ).toBe('2026-11-22T00:00:00.000Z')
    expect(
      cardPricesAsOf({ prices_refreshed_at: null, last_updated: '2026-11-01T00:00:00Z' })
    ).toBe('2026-11-01T00:00:00.000Z')
  })

  it('is null when neither is known', () => {
    expect(cardPricesAsOf({})).toBeNull()
    expect(cardPricesAsOf(null)).toBeNull()
  })
})

describe('formatPriceDate (ITS-133)', () => {
  const now = new Date('2026-11-25T12:00:00Z')
  it('shows month and day this year, and the year otherwise', () => {
    expect(formatPriceDate('2026-11-20T12:00:00Z', now)).toBe('Nov 20')
    expect(formatPriceDate('2025-03-02T12:00:00Z', now)).toBe('Mar 2, 2025')
  })

  it('is null for missing or bad dates', () => {
    expect(formatPriceDate(null, now)).toBeNull()
    expect(formatPriceDate('not a date', now)).toBeNull()
  })
})

describe('bucketHistory (ITS-139)', () => {
  const at = (day: number, hour = 12) => new Date(2026, 10, day, hour).toISOString()
  const midnight = (day: number) => new Date(2026, 10, day).getTime()

  it('splits each day into PC and For sale, carrying values over days without a snapshot', () => {
    const rows = bucketHistory(
      [
        { snapshotted_at: at(1), total_cents: 1_000 },
        { snapshotted_at: at(3), total_cents: 1_500 },
      ],
      [{ snapshotted_at: at(2), total_cents: 400 }],
      [{ snapshotted_at: at(3), total_cents: 900 }]
    )
    expect(rows).toEqual([
      { day: midnight(1), pc: 1_000, for_sale: 0 },
      { day: midnight(2), pc: 600, for_sale: 400 },
      { day: midnight(3), pc: 1_100, for_sale: 400, wishlist: 900 },
    ])
  })

  it("keeps a day's last snapshot", () => {
    const rows = bucketHistory(
      [
        { snapshotted_at: at(1, 9), total_cents: 1_000 },
        { snapshotted_at: at(1, 18), total_cents: 1_200 },
      ],
      [],
      undefined
    )
    expect(rows).toEqual([{ day: midnight(1), pc: 1_200, for_sale: 0 }])
  })
})

describe('bucketChange (ITS-139)', () => {
  const day = (d: number) => new Date(2026, 10, d).getTime()
  const rows = [
    { day: day(1), pc: 1_000, for_sale: 0 },
    { day: day(10), pc: 1_200, for_sale: 300, wishlist: 500 },
    { day: day(20), pc: 1_500, for_sale: 300, wishlist: 400 },
  ]

  it('compares today with the last day on or before the range start', () => {
    expect(bucketChange(rows, ['pc'], 1_650, day(12))).toEqual({ cents: 450, ratio: 450 / 1_200 })
    expect(bucketChange(rows, ['pc', 'for_sale'], 2_000, day(10))).toEqual({
      cents: 500,
      ratio: 500 / 1_500,
    })
  })

  it('uses the first day when the history starts inside the range, or for all time', () => {
    expect(bucketChange(rows, ['wishlist'], 450, day(2))).toEqual({ cents: -50, ratio: -0.1 })
    expect(bucketChange(rows, ['pc'], 1_500, null)).toEqual({ cents: 500, ratio: 0.5 })
  })

  it('has no ratio from zero and no change without history', () => {
    expect(bucketChange(rows, ['for_sale'], 300, day(1))).toEqual({ cents: 300, ratio: null })
    expect(bucketChange([], ['pc'], 100, null)).toBeNull()
  })
})

describe('rangeStartMs (ITS-139)', () => {
  it('is local midnight a range before now, or null for all time', () => {
    const now = new Date(2026, 10, 30, 15).getTime()
    expect(rangeStartMs('1W', { '1W': 7 * 86_400_000 }, now)).toBe(new Date(2026, 10, 23).getTime())
    expect(rangeStartMs('all', { '1W': 7 * 86_400_000 }, now)).toBeNull()
  })
})

describe('countChange', () => {
  const day = (d: string, n: number) => ({
    snapshotted_at: `2026-12-${d}T12:00:00Z`,
    quantity_total: n,
  })
  const history = [day('01', 1), day('03', 2), day('06', 5)]

  it('compares with the last snapshot on or before the start', () => {
    expect(countChange(history, 6, new Date('2026-12-04T00:00:00Z').getTime())).toBe(4)
  })
  it('uses the first snapshot when the history starts after the range does', () => {
    expect(countChange(history, 6, new Date('2026-11-01T00:00:00Z').getTime())).toBe(5)
  })
  it('compares with the first snapshot for all time, and can go down', () => {
    expect(countChange(history, 0, null)).toBe(-1)
  })
  it('is null without history', () => {
    expect(countChange([], 3, null)).toBeNull()
  })
})

describe('bucketSeries (Home value chart)', () => {
  const day = (d: number) => new Date(2026, 10, d).getTime()
  const rows = [
    { day: day(1), pc: 1_000, for_sale: 0 },
    { day: day(3), pc: 1_200, for_sale: 300 },
    { day: day(5), pc: 900, for_sale: 300 },
  ]
  const now = day(8) + 12 * 3_600_000

  it('opens on the value the range started from, then each day, then the live total', () => {
    expect(bucketSeries(rows, ['pc', 'for_sale'], 1_400, day(2), now)).toEqual([
      { x: day(2), y: 1_000 },
      { x: day(3), y: 1_500 },
      { x: day(5), y: 1_200 },
      { x: now, y: 1_400 },
    ])
  })
  it('starts at the first day when history starts after the range', () => {
    expect(bucketSeries(rows, ['pc'], 950, null, now)[0]).toEqual({ x: day(1), y: 1_000 })
  })
  it("replaces today's snapshot with the live total", () => {
    const withToday = [...rows, { day: day(8), pc: 500, for_sale: 0 }]
    const s = bucketSeries(withToday, ['pc'], 777, day(4), now)
    expect(s[s.length - 1]).toEqual({ x: now, y: 777 })
    expect(s.filter((p) => p.x >= day(8))).toHaveLength(1)
  })
  it('is empty without history', () => {
    expect(bucketSeries([], ['pc'], 10, null, now)).toEqual([])
  })
})
