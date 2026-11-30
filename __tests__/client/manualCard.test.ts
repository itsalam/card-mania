import {
  EMPTY_MANUAL_CARD_FORM,
  estimateLabel,
  estimateToCents,
  formFromCard,
  manualCardDetails,
  validateManualCard,
} from '@/client/collections/manual-card'
import { TCard } from '@/constants/types'

const NOW = new Date('2026-11-28T12:00:00Z')

describe('validateManualCard (ITS-136)', () => {
  it('needs a title and a category', () => {
    expect(validateManualCard(EMPTY_MANUAL_CARD_FORM, NOW)).toEqual({
      name: 'Give the card a title.',
      category: 'Pick a category.',
    })
    expect(
      validateManualCard(
        { ...EMPTY_MANUAL_CARD_FORM, name: 'Ja Morant', category: 'Basketball' },
        NOW
      )
    ).toEqual({})
  })

  it('checks the year and the estimate', () => {
    const base = { ...EMPTY_MANUAL_CARD_FORM, name: 'X', category: 'Other' as const }
    expect(validateManualCard({ ...base, year: '1700' }, NOW).year).toBeDefined()
    expect(validateManualCard({ ...base, year: '2028' }, NOW).year).toBeDefined()
    expect(validateManualCard({ ...base, year: '2027' }, NOW).year).toBeUndefined()
    expect(validateManualCard({ ...base, estimate: '12abc' }, NOW).estimate).toBeDefined()
    expect(validateManualCard({ ...base, estimate: '0' }, NOW).estimate).toBeDefined()
    expect(validateManualCard({ ...base, estimate: '12.50' }, NOW).estimate).toBeUndefined()
  })
})

describe('estimateToCents', () => {
  it('converts dollars, blank is none', () => {
    expect(estimateToCents('12.5')).toBe(1250)
    expect(estimateToCents(' ')).toBeNull()
  })
})

describe('manualCardDetails', () => {
  it('joins what is set, adding # to the number', () => {
    expect(
      manualCardDetails({ year: 2019, player: 'Ja Morant', card_number: '249', parallel: 'Silver' })
    ).toBe('2019 · Ja Morant · #249 · Silver')
    expect(manualCardDetails({ year: null, player: null, card_number: '#5', parallel: '' })).toBe(
      '#5'
    )
  })
})

describe('estimateLabel', () => {
  it('is "Your estimate" for the creator, else the seller\'s', () => {
    expect(estimateLabel({ created_by: 'u1' }, 'u1')).toBe('Your estimate')
    expect(estimateLabel({ created_by: 'u1' }, 'u2')).toBe("Seller's estimate")
  })
})

describe('formFromCard', () => {
  it("prefills from the card and the estimate for the row's grade", () => {
    const card = {
      id: 'c',
      name: 'Ja Morant Silver',
      set_name: '2019 Prizm',
      genre: 'Basketball',
      grades_prices: { psa10: 15000 },
      year: 2019,
      player: 'Ja Morant',
      card_number: '#249',
      parallel: 'Silver',
    } as unknown as TCard
    expect(formFromCard(card, 'g10', 'psa10')).toMatchObject({
      name: 'Ja Morant Silver',
      category: 'Basketball',
      year: '2019',
      gradeConditionId: 'g10',
      estimate: '150.00',
    })
    expect(formFromCard(card, null, 'ungraded').estimate).toBe('')
  })
})
