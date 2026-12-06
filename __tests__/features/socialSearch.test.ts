import { resultName } from '@/client/social-search/format'
import { openingTab } from '@/features/profile/tabs'

describe('resultName', () => {
  it('prefers the display name, then the handle', () => {
    expect(resultName({ display_name: 'Pat', username: 'pat99' })).toBe('Pat')
    expect(resultName({ display_name: null, username: 'pat99' })).toBe('pat99')
    expect(resultName({})).toBe('Collector')
  })
})

describe('openingTab', () => {
  it('opens on the tab asked for when the profile has it', () => {
    expect(openingTab(['storefront', 'collections', 'posts'], 'collections')).toBe('collections')
  })
  it('falls back to the storefront for sellers', () => {
    expect(openingTab(['storefront', 'collections', 'posts'])).toBe('storefront')
    expect(openingTab(['storefront', 'collections'], 'stats')).toBe('storefront')
  })
  it('keeps the current tab, else the first', () => {
    expect(openingTab(['collections', 'posts'], undefined, 'posts')).toBe('posts')
    expect(openingTab(['collections', 'posts'])).toBe('collections')
  })
})
