import {
  activeFilterCount,
  centsToDollarsInput,
  dollarsToCents,
  normalizeFilters,
  toggleIn,
  valueRangeError,
} from '@/client/collections/filters'

jest.mock('@/lib/store/client', () => ({ getSupabase: jest.fn() }))

describe('collection filters (ITS-138)', () => {
  it('drops empty fields, and nothing left means no filter', () => {
    expect(normalizeFilters(undefined)).toBeNull()
    expect(normalizeFilters({})).toBeNull()
    expect(normalizeFilters({ grades: [], genres: [], listing: undefined })).toBeNull()
    expect(normalizeFilters({ grades: ['psa', 'raw'], min_value: 0 })).toEqual({
      grades: ['psa', 'raw'],
      min_value: 0,
    })
  })

  it('sorts lists so the same choices make the same query key', () => {
    expect(normalizeFilters({ genres: ['Football', 'Baseball'] })).toEqual(
      normalizeFilters({ genres: ['Baseball', 'Football'] })
    )
  })

  it('counts filter groups, a value range once', () => {
    expect(activeFilterCount({})).toBe(0)
    expect(activeFilterCount({ grades: ['raw', 'psa'] })).toBe(1)
    expect(
      activeFilterCount({
        grades: ['raw'],
        genres: ['Baseball'],
        listing: 'listed',
        min_value: 100,
        max_value: 500,
      })
    ).toBe(4)
    expect(activeFilterCount({ max_value: 500 })).toBe(1)
  })

  it('toggles a value in and out of a list', () => {
    expect(toggleIn(undefined, 'psa')).toEqual(['psa'])
    expect(toggleIn(['psa', 'raw'], 'psa')).toEqual(['raw'])
  })

  it('reads typed dollars as cents', () => {
    expect(dollarsToCents('')).toEqual({})
    expect(dollarsToCents('  ')).toEqual({})
    expect(dollarsToCents('12')).toEqual({ cents: 1200 })
    expect(dollarsToCents('12.5')).toEqual({ cents: 1250 })
    expect(dollarsToCents('$1,200.99')).toEqual({ cents: 120099 })
    expect(dollarsToCents('0')).toEqual({ cents: 0 })
  })

  it('rejects anything that is not a plain amount', () => {
    expect(dollarsToCents('-5')).toEqual({ invalid: true })
    expect(dollarsToCents('12.345')).toEqual({ invalid: true })
    expect(dollarsToCents('abc')).toEqual({ invalid: true })
    expect(dollarsToCents('1e3')).toEqual({ invalid: true })
  })

  it('shows cents back as dollars for editing', () => {
    expect(centsToDollarsInput(undefined)).toBe('')
    expect(centsToDollarsInput(1200)).toBe('12')
    expect(centsToDollarsInput(1250)).toBe('12.50')
  })

  it('flags a minimum above the maximum', () => {
    expect(valueRangeError({ min_value: 500, max_value: 100 })).toBeTruthy()
    expect(valueRangeError({ min_value: 100, max_value: 100 })).toBeUndefined()
    expect(valueRangeError({ min_value: 100 })).toBeUndefined()
  })
})
