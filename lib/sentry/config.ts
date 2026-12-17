// ITS-210: Sentry settings read from app config.

/**
 * The traces sample rate from app config, as a number in [0, 1].
 * A missing or malformed setting falls back to `fallback`: `Number(undefined)` is NaN, which
 * `??` doesn't catch, so the old `Number(x) ?? 1.0` sent NaN to Sentry.
 */
export function parseSampleRate(value: unknown, fallback = 1.0): number {
  if (value === undefined || value === null || value === '') return fallback
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(1, Math.max(0, n))
}

/** The Sentry user for a session: the user id only, never email or phone. */
export function sentryUser(session: { user: { id: string } } | null): { id: string } | null {
  return session ? { id: session.user.id } : null
}

export type SentryEnvironment = 'development' | 'staging' | 'production'

/**
 * ITS-237: which environment a build reports as. A dev bundle (Metro, `__DEV__`) is always
 * `development`. A release build goes by the EAS profile it was built with: only `production`
 * reports as production; `preview` (the TestFlight builds) and `beta` use the staging backend,
 * so they're `staging`. A release build with no profile (a local `expo run --configuration
 * Release`) is also `staging`, since every backend is staging until there's a production one.
 */
export function sentryEnvironment({
  isDev,
  buildProfile,
}: {
  isDev: boolean
  buildProfile?: string | null
}): SentryEnvironment {
  if (isDev) return 'development'
  if (buildProfile === 'development') return 'development'
  if (buildProfile === 'production') return 'production'
  return 'staging'
}
