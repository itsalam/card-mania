import { parseSampleRate, sentryEnvironment, sentryUser } from '@/lib/sentry/config'

describe('parseSampleRate', () => {
  it('falls back when the setting is missing or malformed', () => {
    expect(parseSampleRate(undefined)).toBe(1)
    expect(parseSampleRate(null)).toBe(1)
    expect(parseSampleRate('')).toBe(1)
    expect(parseSampleRate('abc')).toBe(1)
    expect(parseSampleRate(undefined, 0.2)).toBe(0.2)
  })

  it('reads numbers and numeric strings', () => {
    expect(parseSampleRate('0.25')).toBe(0.25)
    expect(parseSampleRate(0)).toBe(0)
    expect(parseSampleRate('0')).toBe(0)
  })

  it('clamps to [0, 1]', () => {
    expect(parseSampleRate(5)).toBe(1)
    expect(parseSampleRate(-1)).toBe(0)
  })
})

describe('sentryUser', () => {
  it('is the user id only, or null when signed out', () => {
    expect(
      sentryUser({ user: { id: 'u1', email: 'a@b.c', phone: '1' } } as unknown as {
        user: { id: string }
      })
    ).toEqual({ id: 'u1' })
    expect(sentryUser(null)).toBeNull()
  })
})

describe('sentryEnvironment', () => {
  it('reports a dev bundle as development, whatever the profile', () => {
    expect(sentryEnvironment({ isDev: true })).toBe('development')
    expect(sentryEnvironment({ isDev: true, buildProfile: 'production' })).toBe('development')
  })

  it('maps release builds by EAS profile', () => {
    expect(sentryEnvironment({ isDev: false, buildProfile: 'production' })).toBe('production')
    expect(sentryEnvironment({ isDev: false, buildProfile: 'preview' })).toBe('staging')
    expect(sentryEnvironment({ isDev: false, buildProfile: 'beta' })).toBe('staging')
    expect(sentryEnvironment({ isDev: false, buildProfile: 'development' })).toBe('development')
  })

  it('treats a release build with no profile as staging', () => {
    expect(sentryEnvironment({ isDev: false })).toBe('staging')
    expect(sentryEnvironment({ isDev: false, buildProfile: null })).toBe('staging')
  })
})
