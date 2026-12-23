// The request handling, apart from the database, so it can be tested on its own.

/** Must match the wording beside the form in public/landing/index.html. */
export const CONSENT_TEXT =
  "We'll email you about the ShadowBx launch and nothing else. Unsubscribe any time."

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MAX_BODY = 2_000

const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

export async function handleWaitlist(
  req: Request,
  join: (email: string, consentText: string) => Promise<{ error: { message: string } | null }>
): Promise<Response> {
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' })

  let body: { email?: unknown; website?: unknown } | null
  try {
    const raw = await req.text()
    if (raw.length > MAX_BODY) return reply(413, { error: 'too_large' })
    body = JSON.parse(raw)
  } catch {
    return reply(400, { error: 'invalid_body' })
  }

  const email = typeof body?.email === 'string' ? body.email.trim() : ''
  if (email.length > 254 || !EMAIL.test(email)) return reply(400, { error: 'invalid_email' })

  // People never see this field. Bots fill it in, and are told it worked.
  if (body?.website) return reply(200, { ok: true })

  const { error } = await join(email, CONSENT_TEXT)
  if (!error) return reply(200, { ok: true })
  if (error.message.includes('waitlist_busy')) return reply(429, { error: 'busy' })
  console.error('waitlist: join failed:', error.message)
  return reply(500, { error: 'failed' })
}
