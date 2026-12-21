// Forwarding one received email through Resend's API, with the original sender as reply-to.
//
// Resend's SDK has a forward helper, but its copy has no reply-to, so replying from the inbox
// would go to us instead of the customer. This does the same steps and sets reply_to.

import type { Config } from './handler.ts'

const API = 'https://api.resend.com'

type Address = { address?: string; name?: string }

/** What we need from a parsed message (postal-mime's output). */
export type ParsedEmail = {
  from?: Address
  replyTo?: Address[]
  subject?: string
  text?: string
  html?: string
  attachments: { filename?: string | null; mimeType: string; content: string; contentId?: string }[]
}

export type ForwardDeps = {
  apiKey: string
  fetch: typeof fetch
  parse: (raw: ArrayBuffer) => Promise<ParsedEmail>
}

export class ResendError extends Error {
  constructor(step: string, status: number) {
    // Status only: response bodies can quote the email, which shouldn't reach Sentry.
    super(`Resend ${step} failed with ${status}`)
  }
}

export async function forwardEmail(emailId: string, config: Config, deps: ForwardDeps) {
  const auth = { Authorization: `Bearer ${deps.apiKey}` }

  const got = await deps.fetch(`${API}/emails/receiving/${encodeURIComponent(emailId)}`, {
    headers: auth,
  })
  if (!got.ok) throw new ResendError('get received email', got.status)
  const email = (await got.json()) as {
    from?: string
    subject?: string
    raw?: { download_url?: string }
  }
  if (!email.raw?.download_url) throw new ResendError('raw email download link', 404)

  const raw = await deps.fetch(email.raw.download_url)
  if (!raw.ok) throw new ResendError('raw email download', raw.status)
  const parsed = await deps.parse(await raw.arrayBuffer())

  const replyTo = parsed.replyTo?.[0]?.address ?? parsed.from?.address ?? email.from
  const attachments = parsed.attachments.map((a) => ({
    filename: a.filename ?? undefined,
    content: a.content,
    content_type: a.mimeType,
    content_id: a.contentId?.replace(/^<|>$/g, '') || undefined,
  }))

  const sent = await deps.fetch(`${API}/emails`, {
    method: 'POST',
    headers: {
      ...auth,
      'Content-Type': 'application/json',
      // Retried webhooks for the same email send nothing new.
      'Idempotency-Key': `support-inbound/${emailId}`,
    },
    body: JSON.stringify({
      from: config.from,
      to: [config.forwardTo],
      reply_to: replyTo ? [replyTo] : undefined,
      subject: parsed.subject || email.subject || '(no subject)',
      text: parsed.text || undefined,
      html: parsed.html || undefined,
      attachments: attachments.length ? attachments : undefined,
    }),
  })
  if (!sent.ok) throw new ResendError('send forwarded copy', sent.status)
}
