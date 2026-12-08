import {
  DEFAULT_MARKET_FILTERS,
  activeMarketFilterCount,
  filterCountLabel,
  isMarketSearchActive,
  marketFiltersError,
  parseYear,
  toSearchArgs,
  withGrading,
} from '@/client/marketplace/search'

jest.mock('@/lib/store/client', () => ({ getSupabase: jest.fn() }))

const f = (patch: Partial<typeof DEFAULT_MARKET_FILTERS>) => ({
  ...DEFAULT_MARKET_FILTERS,
  ...patch,
})

describe('marketplace search filters (ITS-183)', () => {
  it('defaults show the sections, not a search', () => {
    expect(activeMarketFilterCount(DEFAULT_MARKET_FILTERS)).toBe(0)
    expect(isMarketSearchActive(DEFAULT_MARKET_FILTERS)).toBe(false)
  })

  it('a sort alone switches to results but adds no filter badge', () => {
    const sorted = f({ sort: 'price_asc' })
    expect(activeMarketFilterCount(sorted)).toBe(0)
    expect(isMarketSearchActive(sorted)).toBe(true)
  })

  it('counts each filter group once; a range counts once', () => {
    expect(
      activeMarketFilterCount(
        f({ priceMin: 100, priceMax: 500, yearMin: 1990, genres: ['Baseball', 'Football'] })
      )
    ).toBe(3)
    expect(activeMarketFilterCount(f({ player: '   ' }))).toBe(0)
    expect(activeMarketFilterCount(f({ serialOnly: true, withinKm: 25, gradeMin: 9 }))).toBe(3)
  })

  it('choosing Ungraded clears company and grade', () => {
    const graded = f({ grading: 'graded', companies: ['psa'], gradeMin: 9 })
    expect(withGrading(graded, 'ungraded')).toEqual(
      f({ grading: 'ungraded', companies: [], gradeMin: null })
    )
    expect(withGrading(graded, 'all')).toEqual({ ...graded, grading: 'all' })
  })

  it('parses 4-digit years only', () => {
    expect(parseYear('')).toEqual({})
    expect(parseYear(' 1986 ')).toEqual({ year: 1986 })
    expect(parseYear('86')).toEqual({ invalid: true })
    expect(parseYear('3000')).toEqual({ invalid: true })
  })

  it('rejects inverted ranges', () => {
    expect(marketFiltersError(f({ priceMin: 500, priceMax: 100 }))).toMatch(/price/)
    expect(marketFiltersError(f({ yearMin: 2000, yearMax: 1990 }))).toMatch(/year/)
    expect(marketFiltersError(f({ priceMin: 100, priceMax: 100 }))).toBeUndefined()
  })

  it('sends empty filters as null and trims the player', () => {
    expect(toSearchArgs(f({ player: '  jordan ', companies: ['psa'] }))).toMatchObject({
      p_genres: null,
      p_sets: null,
      p_companies: ['psa'],
      p_player: 'jordan',
      p_serial_only: false,
      p_sort: 'newest',
    })
    expect(toSearchArgs(DEFAULT_MARKET_FILTERS).p_player).toBeNull()
  })

  it('labels the number of filters for header captions', () => {
    expect(filterCountLabel(DEFAULT_MARKET_FILTERS)).toBeNull()
    expect(filterCountLabel(f({ sort: 'price_desc' }))).toBeNull()
    expect(filterCountLabel(f({ player: 'jordan' }))).toBe('1 filter')
    expect(filterCountLabel(f({ player: 'jordan', serialOnly: true }))).toBe('2 filters')
  })
})
