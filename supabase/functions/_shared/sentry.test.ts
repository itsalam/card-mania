// Run: deno test supabase/functions/_shared/sentry.test.ts
// Tests the reporter with a fake client; sentry.ts only wires in the real SDK.
import { assertEquals, assertFalse } from 'jsr:@std/assert@1'
import { createReporter, type SentryClient } from './sentry-reporter.ts'

type Captured = { error: unknown; tags: Record<string, string>; extra?: Record<string, unknown> }

function fakeClient() {
  const captured: Captured[] = []
  let inits = 0
  let flushes = 0
  let initOptions: Record<string, unknown> | undefined
  const client: SentryClient = {
    init: (options) => {
      inits++
      initOptions = options
    },
    captureException: (error, ctx) => {
      captured.push({ error, ...ctx })
      return 'id'
    },
    // Resolve later, so concurrent reports overlap.
    flush: () => new Promise((r) => setTimeout(() => (flushes++, r(true)), 5)),
  }
  return {
    client,
    captured,
    inits: () => inits,
    flushes: () => flushes,
    initOptions: () => initOptions,
  }
}

const env =
  (vars: Record<string, string>) =>
  (name: string): string | undefined =>
    vars[name]
const ENV = env({
  SENTRY_DSN: 'https://k@o0.ingest.sentry.io/1',
  SB_REGION: 'us-east-1',
  SB_EXECUTION_ID: 'exec-1',
})

Deno.test('no DSN: nothing is initialised or sent', async () => {
  const f = fakeClient()
  const r = createReporter({ client: f.client, env: env({}) })
  assertFalse(r.enabled)
  await r.reportError(new Error('x'), { fn: 'stripe-webhook' })
  assertEquals(f.inits(), 0)
  assertEquals(f.captured.length, 0)
})

Deno.test('tags the function, region and execution id, and flushes', async () => {
  const f = fakeClient()
  const r = createReporter({ client: f.client, env: ENV })
  const err = new Error('boom')
  await r.reportError(err, {
    fn: 'stripe-webhook',
    tags: { event_type: 'checkout.session.completed', skipped: undefined },
    extra: { event_id: 'evt_1' },
  })
  assertEquals(f.inits(), 1)
  assertEquals(f.flushes(), 1)
  assertEquals(f.captured, [
    {
      error: err,
      tags: {
        edge_function: 'stripe-webhook',
        region: 'us-east-1',
        execution_id: 'exec-1',
        event_type: 'checkout.session.completed',
      },
      extra: { event_id: 'evt_1' },
    },
  ])
})

Deno.test('concurrent reports keep their own context', async () => {
  const f = fakeClient()
  const r = createReporter({ client: f.client, env: ENV })
  await Promise.all([
    r.reportError(new Error('a'), {
      fn: 'stripe-webhook',
      tags: { event_type: 'A' },
      extra: { id: 1 },
    }),
    r.reportError(new Error('b'), {
      fn: 'stripe-connect',
      tags: { action: 'B' },
      extra: { id: 2 },
    }),
  ])
  assertEquals(f.inits(), 1)
  const [a, b] = f.captured
  assertEquals(a.tags.edge_function, 'stripe-webhook')
  assertEquals(a.tags.event_type, 'A')
  assertFalse('action' in a.tags)
  assertEquals(a.extra, { id: 1 })
  assertEquals(b.tags.edge_function, 'stripe-connect')
  assertEquals(b.tags.action, 'B')
  assertFalse('event_type' in b.tags)
  assertEquals(b.extra, { id: 2 })
})

Deno.test('withSentry: a throw is reported and answered with a 500', async () => {
  const f = fakeClient()
  const r = createReporter({ client: f.client, env: ENV })
  const handler = r.withSentry('price-fetch', () => {
    throw new Error('kaboom')
  })
  const res = await handler(new Request('http://x/functions/v1/price-fetch', { method: 'POST' }))
  assertEquals(res.status, 500)
  assertEquals(await res.json(), { error: 'Internal error' })
  assertEquals(f.captured[0].tags.edge_function, 'price-fetch')
  assertEquals(f.captured[0].extra, { method: 'POST', path: '/functions/v1/price-fetch' })
})

Deno.test('withSentry: normal and thrown Responses pass through unreported', async () => {
  const f = fakeClient()
  const r = createReporter({ client: f.client, env: ENV })
  const ok = r.withSentry('x', () => new Response('ok'))
  assertEquals(await (await ok(new Request('http://x'))).text(), 'ok')
  const early = r.withSentry('x', () => {
    throw new Response('nope', { status: 401 })
  })
  assertEquals((await early(new Request('http://x'))).status, 401)
  assertEquals(f.captured.length, 0)
})

Deno.test('a failing Sentry client never breaks the caller', async () => {
  const f = fakeClient()
  f.client.captureException = () => {
    throw new Error('sentry down')
  }
  const r = createReporter({ client: f.client, env: ENV })
  await r.reportError(new Error('x'), { fn: 'x' }) // resolves, doesn't throw
})

Deno.test(
  "init turns off client reports and tracing, which the edge runtime can't run",
  async () => {
    const f = fakeClient()
    const r = createReporter({ client: f.client, env: ENV })
    await r.reportError(new Error('x'), { fn: 'price-fetch' })
    const o = f.initOptions()!
    assertEquals(o.sendClientReports, false)
    assertEquals(o.enableOpenTelemetrySetup, false)
    assertEquals(o.defaultIntegrations, false)
    assertEquals(o.tracesSampleRate, 0)
    assertEquals(o.environment, 'staging')
  }
)
