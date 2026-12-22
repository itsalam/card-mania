import { assertEquals, assertRejects } from 'jsr:@std/assert@1'
import { forwardEmail, type ParsedEmail } from './forward.ts'
import { type Config, type Deps, handle, isOwnAddress } from './handler.ts'

const config: Config = {
  forwardTo: 'owner@example.com',
  from: 'ShadowBx Support <forward@shadowbx.app>',
}
const received = {
  type: 'email.received',
  data: { email_id: 'em_1', from: 'Fan <fan@example.org>' },
}

function deps(over: Partial<Deps> = {}) {
  const forwarded: string[] = []
  const d: Deps = {
    verify: () => received,
    forward: (id) => {
      forwarded.push(id)
      return Promise.resolve()
    },
    config,
    ...over,
  }
  return { d, forwarded }
}

const call = (d: Deps, method = 'POST') => handle(method, '{}', new Headers(), d)

Deno.test('forwards a verified email.received event', async () => {
  const { d, forwarded } = deps()
  assertEquals(await call(d), { status: 200, body: { forwarded: 'em_1' } })
  assertEquals(forwarded, ['em_1'])
})

Deno.test('refuses a request whose signature does not verify', async () => {
  const { d, forwarded } = deps({
    verify: () => {
      throw new Error('bad signature')
    },
  })
  assertEquals((await call(d)).status, 401)
  assertEquals(forwarded, [])
})

Deno.test('only POST', async () => {
  assertEquals((await call(deps().d, 'GET')).status, 405)
})

Deno.test('ignores other event types', async () => {
  const { d, forwarded } = deps({ verify: () => ({ type: 'email.sent', data: {} }) })
  assertEquals(await call(d), { status: 200, body: { ignored: 'email.sent' } })
  assertEquals(forwarded, [])
})

Deno.test('asks Resend to retry while forwarding is not configured', async () => {
  assertEquals((await call(deps({ config: null }).d)).status, 503)
  const own = deps({ config: { ...config, forwardTo: 'support@shadowbx.app' } }).d
  assertEquals((await call(own)).status, 503)
})

Deno.test('does not forward our own forwarded copies back to us', async () => {
  const { d, forwarded } = deps({
    verify: () => ({
      type: 'email.received',
      data: { email_id: 'em_2', from: 'forward@shadowbx.app' },
    }),
  })
  assertEquals((await call(d)).status, 200)
  assertEquals(forwarded, [])
})

Deno.test(
  'a forwarding failure is thrown, so the function answers 500 and Resend retries',
  async () => {
    const { d } = deps({ forward: () => Promise.reject(new Error('Resend down')) })
    await assertRejects(() => call(d), Error, 'Resend down')
  }
)

Deno.test('isOwnAddress covers our domains and their subdomains only', () => {
  assertEquals(isOwnAddress('Help <support@shadowbx.app>'), true)
  assertEquals(isOwnAddress('x@inbound.shadowbx.io'), true)
  assertEquals(isOwnAddress('team@cardmania.info'), true)
  assertEquals(isOwnAddress('owner@example.com'), false)
  assertEquals(isOwnAddress('owner@notshadowbx.app'), false)
})

// --- forwardEmail: the Resend calls ---

const parsed: ParsedEmail = {
  from: { address: 'fan@example.org', name: 'Fan' },
  replyTo: [{ address: 'replies@example.org' }],
  subject: 'Where is my card?',
  text: 'Hi',
  html: '<p>Hi</p>',
  attachments: [
    { filename: 'photo.jpg', mimeType: 'image/jpeg', content: 'AAAA', contentId: '<img1>' },
  ],
}

function fakeFetch(responses: Record<string, Response>) {
  const calls: { url: string; init?: RequestInit }[] = []
  const f = ((input: string | URL | Request, init?: RequestInit) => {
    const url = String(input)
    calls.push({ url, init })
    const key = Object.keys(responses).find((k) => url.startsWith(k))
    return Promise.resolve(key ? responses[key].clone() : new Response(null, { status: 404 }))
  }) as typeof fetch
  return { f, calls }
}

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })

Deno.test(
  'forwardEmail sends a copy with the sender as reply-to and an idempotency key',
  async () => {
    const { f, calls } = fakeFetch({
      'https://api.resend.com/emails/receiving/em_1': ok({
        from: 'fan@example.org',
        raw: { download_url: 'https://cdn.example/raw.eml' },
      }),
      'https://cdn.example/raw.eml': new Response('raw message'),
      'https://api.resend.com/emails': ok({ id: 'sent_1' }),
    })
    await forwardEmail('em_1', config, {
      apiKey: 're_test',
      fetch: f,
      parse: () => Promise.resolve(parsed),
    })

    const send = calls[2]
    assertEquals(send.url, 'https://api.resend.com/emails')
    const headers = send.init?.headers as Record<string, string>
    assertEquals(headers['Idempotency-Key'], 'support-inbound/em_1')
    assertEquals(headers.Authorization, 'Bearer re_test')
    assertEquals(JSON.parse(String(send.init?.body)), {
      from: config.from,
      to: ['owner@example.com'],
      reply_to: ['replies@example.org'],
      subject: 'Where is my card?',
      text: 'Hi',
      html: '<p>Hi</p>',
      attachments: [
        { filename: 'photo.jpg', content: 'AAAA', content_type: 'image/jpeg', content_id: 'img1' },
      ],
    })
  }
)

Deno.test('forwardEmail falls back to the From address for reply-to', async () => {
  const { f, calls } = fakeFetch({
    'https://api.resend.com/emails/receiving/em_1': ok({
      raw: { download_url: 'https://cdn.example/r' },
    }),
    'https://cdn.example/r': new Response('raw'),
    'https://api.resend.com/emails': ok({ id: 'sent_1' }),
  })
  const noReplyTo = { ...parsed, replyTo: undefined, attachments: [] }
  await forwardEmail('em_1', config, {
    apiKey: 'k',
    fetch: f,
    parse: () => Promise.resolve(noReplyTo),
  })
  const sent = JSON.parse(String(calls[2].init?.body))
  assertEquals(sent.reply_to, ['fan@example.org'])
  assertEquals(sent.attachments, undefined)
})

Deno.test('forwardEmail throws, without the email content, when Resend refuses', async () => {
  const { f } = fakeFetch({
    'https://api.resend.com/emails/receiving/em_1': new Response('quoted email text', {
      status: 500,
    }),
  })
  await assertRejects(
    () =>
      forwardEmail('em_1', config, { apiKey: 'k', fetch: f, parse: () => Promise.resolve(parsed) }),
    Error,
    'Resend get received email failed with 500'
  )
})
