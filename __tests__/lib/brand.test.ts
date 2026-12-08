import { BRAND, placeholderPalette } from '@/constants/brand'

describe('placeholder brand colour (ITS-111)', () => {
  it('defaults to the logo purple', () => {
    expect(BRAND.placeholderColor).toBe('#662d91')
  })

  it('reproduces the logo file with the default colour', () => {
    const p = placeholderPalette('#662d91')
    expect([p.logoTop, p.logoLeft, p.logoRight]).toEqual(['#8557a7', '#662d91', '#57267b'])
    expect(p.logoLine).toBe('#c8b3d7') // the file's #c8b5d6, to within 2/255
  })

  it('derives every placeholder colour from the one setting', () => {
    expect(placeholderPalette('#ff0000')).toEqual({
      logoTop: '#ff3333',
      logoLeft: '#ff0000',
      logoRight: '#d90000',
      logoSliver: '#ff1414',
      logoLine: '#ffa3a3',
      field: '#ff0000',
      window: '#d90000',
      band: '#ff3333',
      bandSecondary: '#ff1414',
      frame: '#ffa3a3',
    })
  })

  it('accepts a colour without the #', () => {
    expect(placeholderPalette('ff0000')).toEqual(placeholderPalette('#ff0000'))
  })

  it('falls back to the default for a malformed colour', () => {
    expect(placeholderPalette('purple')).toEqual(placeholderPalette('#662d91'))
  })
})
