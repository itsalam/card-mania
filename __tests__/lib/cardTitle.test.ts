import { displayCardTitle } from '@/lib/utils/card-title'

const SET = '2018 Panini Prizm Basketball'

describe('displayCardTitle', () => {
  it('drops a set name the card name ends with', () => {
    expect(displayCardTitle(`Luka Doncic ${SET}`, SET)).toBe('Luka Doncic')
  })

  it('keeps what follows the set, such as the card number', () => {
    expect(displayCardTitle(`Luka Doncic ${SET} #280`, SET)).toBe('Luka Doncic #280')
  })

  it('ignores case and extra spaces', () => {
    expect(displayCardTitle('Luka Doncic  2018 panini PRIZM basketball', SET)).toBe('Luka Doncic')
  })

  it('cleans up a separator or brackets the set sat in', () => {
    expect(displayCardTitle(`Luka Doncic - ${SET}`, SET)).toBe('Luka Doncic')
    expect(displayCardTitle(`Luka Doncic (${SET})`, SET)).toBe('Luka Doncic')
  })

  it('leaves a name that is already clean', () => {
    expect(displayCardTitle('Luka Doncic', SET)).toBe('Luka Doncic')
  })

  it('only matches whole words', () => {
    expect(displayCardTitle('Charizard Prizmatic', 'Prizm')).toBe('Charizard Prizmatic')
  })

  it('keeps the name when it is only the set', () => {
    expect(displayCardTitle(SET, SET)).toBe(SET)
  })

  it('passes through a missing name or set', () => {
    expect(displayCardTitle(undefined, SET)).toBeUndefined()
    expect(displayCardTitle('Luka Doncic', null)).toBe('Luka Doncic')
  })
})
