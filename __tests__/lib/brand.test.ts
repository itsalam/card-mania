import { BRAND, placeholderPalette, tintOverWhite } from '@/constants/brand'

describe('placeholder brand colour (ITS-111)', () => {
  it('defaults to the logo purple', () => {
    expect(BRAND.placeholderColor).toBe('#662d91')
  })

  it('tints over white', () => {
    expect(tintOverWhite('#662d91', 0.3)).toBe('#d1c0de')
    expect(tintOverWhite('#662d91', 0.1)).toBe('#f0eaf4')
    expect(tintOverWhite('#000000', 0)).toBe('#ffffff')
    expect(tintOverWhite('000000', 1)).toBe('#000000')
  })

  it('derives every placeholder colour from the one setting', () => {
    expect(placeholderPalette('#ff0000')).toEqual({
      logoTop: '#ff3333',
      logoLeft: '#ff0000',
      logoRight: '#d90000',
      logoSliver: '#ff1414',
      logoLine: '#ffa3a3',
      strong: '#ffb3b3',
      soft: '#ffe6e6',
      boxTop: '#ffebeb',
      boxLeft: '#ffe6e6',
      boxRight: '#ffe0e0',
    })
  })

  it('reproduces the logo file with the default colour', () => {
    const p = placeholderPalette('#662d91')
    expect([p.logoTop, p.logoLeft, p.logoRight]).toEqual(['#8557a7', '#662d91', '#57267b'])
  })

  it('falls back to the default for a malformed colour', () => {
    expect(placeholderPalette('purple')).toEqual(placeholderPalette('#662d91'))
  })
})
