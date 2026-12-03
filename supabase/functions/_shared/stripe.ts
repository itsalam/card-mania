// Minimal Stripe client for edge functions (ITS-149).
//
// Raw fetch instead of the stripe npm SDK: Accounts v2 (JSON bodies under /v2) and v1
// (form-encoded) are both needed, and the request shapes were verified with the Stripe CLI in
// ITS-208. Every server-side Stripe call goes through here so the key, API version and error
// handling live in one place. Dependency-free and injectable so it unit-tests without network.

const API = 'https://api.stripe.com'

// Pinned so payloads don't shift under us. v2 endpoints reject requests without a version.
// Matches the version the ITS-208 test ran on; bump deliberately.
export const STRIPE_API_VERSION = '2026-11-18.endive'

export type StripeConfig = {
  secretKey: string
  apiVersion?: string
  fetchImpl?: typeof fetch
}

export class StripeError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    readonly raw?: unknown
  ) {
    super(message)
  }
}

/** Form-encodes nested params the way Stripe's v1 API expects (a[b][c]=v, a[][k]=v). */
export function formEncode(params: Record<string, unknown>, prefix = ''): string {
  const parts: string[] = []
  const add = (key: string, value: unknown) => {
    if (value === undefined || value === null) return
    if (Array.isArray(value)) {
      value.forEach((v, i) => add(`${key}[${i}]`, v))
    } else if (typeof value === 'object') {
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) add(`${key}[${k}]`, v)
    } else {
      parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    }
  }
  for (const [k, v] of Object.entries(params)) add(prefix ? `${prefix}[${k}]` : k, v)
  return parts.join('&')
}

export function createStripe(config: StripeConfig) {
  const f = config.fetchImpl ?? fetch
  const auth = {
    Authorization: `Bearer ${config.secretKey}`,
    'Stripe-Version': config.apiVersion ?? STRIPE_API_VERSION,
  }

  async function parse<T>(res: Response): Promise<T> {
    const body = await res.json().catch(() => ({}))
    if (!res.ok) {
      const err = (body as { error?: { message?: string; code?: string } }).error
      throw new StripeError(err?.message ?? `Stripe ${res.status}`, res.status, err?.code, body)
    }
    return body as T
  }

  return {
    /** v1 request. `stripeAccount` acts on a connected account (Stripe-Account header). */
    async v1<T = Record<string, unknown>>(
      method: 'GET' | 'POST' | 'DELETE',
      path: string,
      params: Record<string, unknown> = {},
      opts: { stripeAccount?: string; idempotencyKey?: string } = {}
    ): Promise<T> {
      const headers: Record<string, string> = { ...auth }
      if (opts.stripeAccount) headers['Stripe-Account'] = opts.stripeAccount
      if (opts.idempotencyKey) headers['Idempotency-Key'] = opts.idempotencyKey
      const qs = formEncode(params)
      let url = `${API}/v1/${path}`
      let body: string | undefined
      if (method === 'GET') {
        if (qs) url += `?${qs}`
      } else {
        headers['Content-Type'] = 'application/x-www-form-urlencoded'
        body = qs
      }
      return parse<T>(await f(url, { method, headers, body }))
    },

    /** v2 request (JSON). GET params go in the query string; `include` repeats. */
    async v2<T = Record<string, unknown>>(
      method: 'GET' | 'POST',
      path: string,
      params: Record<string, unknown> = {},
      opts: { idempotencyKey?: string } = {}
    ): Promise<T> {
      const headers: Record<string, string> = { ...auth }
      if (opts.idempotencyKey) headers['Idempotency-Key'] = opts.idempotencyKey
      let url = `${API}/v2/${path}`
      let body: string | undefined
      if (method === 'GET') {
        const q = new URLSearchParams()
        for (const [k, v] of Object.entries(params)) {
          if (Array.isArray(v)) v.forEach((x) => q.append(k, String(x)))
          else if (v !== undefined) q.append(k, String(v))
        }
        if ([...q].length) url += `?${q}`
      } else {
        headers['Content-Type'] = 'application/json'
        body = JSON.stringify(params)
      }
      return parse<T>(await f(url, { method, headers, body }))
    },
  }
}

export type Stripe = ReturnType<typeof createStripe>

export function stripeFromEnv(env: (k: string) => string | undefined = (k) => Deno.env.get(k)) {
  const secretKey = env('STRIPE_SECRET_KEY')
  if (!secretKey) throw new Error('STRIPE_SECRET_KEY is not set')
  return createStripe({ secretKey, apiVersion: env('STRIPE_API_VERSION') })
}

// ── Accounts v2 status ────────────────────────────────────────────────────────────────────

export type V2Account = {
  id: string
  requirements?: {
    entries?: Array<{ description?: string; minimum_deadline?: { status?: string } }>
  } | null
  configuration?: {
    recipient?: {
      capabilities?: {
        stripe_balance?: {
          stripe_transfers?: { status?: string; status_details?: Array<{ code?: string }> } | null
          payouts?: { status?: string; status_details?: Array<{ code?: string }> } | null
        } | null
      } | null
    } | null
  } | null
  identity?: {
    attestations?: {
      terms_of_service?: { account?: { date?: string | null } | null } | null
    } | null
  } | null
}

export type PayoutAccountStatus = {
  details_submitted: boolean
  transfers_active: boolean
  payouts_active: boolean
  requirements_due: string[]
  disabled_reason: string | null
}

/** Maps a v2 account (with include=requirements, configuration.recipient, identity) to our row. */
export function accountStatus(acct: V2Account): PayoutAccountStatus {
  const balance = acct.configuration?.recipient?.capabilities?.stripe_balance
  const transfers = balance?.stripe_transfers
  const payouts = balance?.payouts
  const due = (acct.requirements?.entries ?? [])
    .map((e) => e.description)
    .filter((d): d is string => Boolean(d))
  // Codes other than missing info (requirements_*) mean Stripe restricted the account.
  const restricted = [...(transfers?.status_details ?? []), ...(payouts?.status_details ?? [])]
    .map((d) => d.code)
    .find((c) => c && !c.startsWith('requirements_'))
  return {
    details_submitted: Boolean(acct.identity?.attestations?.terms_of_service?.account?.date),
    transfers_active: transfers?.status === 'active',
    payouts_active: payouts?.status === 'active',
    requirements_due: due,
    disabled_reason: restricted ?? null,
  }
}

export const ACCOUNT_INCLUDES = ['requirements', 'configuration.recipient', 'identity']

// ── Webhook signatures ────────────────────────────────────────────────────────────────────

async function hmacHex(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload))
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

/**
 * Verifies a `Stripe-Signature` header (t=…,v1=…) against the raw body. Accepts any of the
 * given secrets, since platform and Connect endpoints have separate signing secrets.
 */
export async function verifyStripeSignature(
  rawBody: string,
  header: string | null,
  secrets: string[],
  toleranceSec = 300,
  nowSec = Math.floor(Date.now() / 1000)
): Promise<boolean> {
  if (!header) return false
  const parts = header.split(',').map((p) => p.split('=') as [string, string])
  const t = Number(parts.find(([k]) => k === 't')?.[1])
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v)
  if (!Number.isFinite(t) || sigs.length === 0) return false
  if (Math.abs(nowSec - t) > toleranceSec) return false
  for (const secret of secrets) {
    const expected = await hmacHex(secret, `${t}.${rawBody}`)
    if (sigs.some((s) => timingSafeEqual(s, expected))) return true
  }
  return false
}

/** Test helper: builds a valid signature header for a body. */
export async function signStripePayload(rawBody: string, secret: string, t: number) {
  return `t=${t},v1=${await hmacHex(secret, `${t}.${rawBody}`)}`
}
