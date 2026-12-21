// Request handling for support-inbound, kept apart from Deno.serve so it can be tested.

/** The parts of Resend's `email.received` event we use. It carries metadata only, no body. */
export type ReceivedEvent = {
  type?: string
  data?: { email_id?: string; from?: string; to?: string[] }
}

export type Config = {
  /** Where support mail is forwarded: a personal inbox, never an address on our own domains. */
  forwardTo: string
  /** Sender of the forwarded copy, on a Resend-verified domain. */
  from: string
}

export type Deps = {
  /** Checks the webhook signature and returns the parsed event. Throws if it doesn't verify. */
  verify: (body: string, headers: Headers) => ReceivedEvent
  forward: (emailId: string, config: Config) => Promise<void>
  config: Config | null
}

export type Result = { status: number; body: unknown }

// Mail to or from these domains is ours: forwarding it to them could loop.
const OWN_DOMAINS = ['shadowbx.app', 'shadowbx.io', 'cardmania.info']

export function domainOf(address: string) {
  const match = /@([^\s>]+)>?\s*$/.exec(address)
  return match ? match[1].toLowerCase() : ''
}

export function isOwnAddress(address: string) {
  const domain = domainOf(address)
  return OWN_DOMAINS.some((own) => domain === own || domain.endsWith(`.${own}`))
}

export async function handle(method: string, body: string, headers: Headers, deps: Deps) {
  if (method !== 'POST') return { status: 405, body: { error: 'POST only' } }

  let event: ReceivedEvent
  try {
    event = deps.verify(body, headers)
  } catch {
    return { status: 401, body: { error: 'invalid signature' } }
  }

  if (event.type !== 'email.received') return { status: 200, body: { ignored: event.type } }
  const emailId = event.data?.email_id
  if (!emailId) return { status: 400, body: { error: 'email_id missing' } }

  // Not set up yet: answer with an error so Resend keeps retrying until it is.
  if (!deps.config) return { status: 503, body: { error: 'forwarding not configured' } }
  if (isOwnAddress(deps.config.forwardTo)) {
    return { status: 503, body: { error: 'SUPPORT_FORWARD_TO must be outside our own domains' } }
  }

  // Our own forwarded copies bouncing back would otherwise go round forever.
  const sender = event.data?.from ?? ''
  if (sender && domainOf(sender) === domainOf(deps.config.from)) {
    return { status: 200, body: { ignored: 'sent by us' } }
  }

  // A failure throws: withSentry reports it and answers 500, so Resend retries.
  await deps.forward(emailId, deps.config)
  return { status: 200, body: { forwarded: emailId } }
}
