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
