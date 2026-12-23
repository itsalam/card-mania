import {
  Client,
  getCurrentScope,
  getIsolationScope,
  setCurrentClient,
  supabaseIntegration,
  type Breadcrumb,
  type ClientOptions,
  type Event,
} from '@sentry/core'
import { createClient } from '@supabase/supabase-js'

import {
  scrubBody,
  scrubQueryItem,
  scrubSupabaseBreadcrumb,
  scrubSupabaseEvent,
  scrubSupabaseSpanOnStart,
} from '@/lib/sentry/supabase-scrub'

describe('scrubQueryItem', () => {
  it('keeps the method and column, drops the value', () => {
    expect(scrubQueryItem('eq(username, alice)')).toBe('eq(username, ?)')
    expect(scrubQueryItem('ilike(title, %charizard base set%)')).toBe('ilike(title, ?)')
    expect(scrubQueryItem('in(id, (1,2,3))')).toBe('in(id, ?)')
  })

  it('keeps select column lists', () => {
    expect(scrubQueryItem('select(id,name,cards(id))')).toBe('select(id,name,cards(id))')
  })

  it('drops anything it cannot parse', () => {
    expect(scrubQueryItem('weird')).toBe('[Filtered]')
    expect(scrubQueryItem(42)).toBe('[Filtered]')
  })
})

describe('scrubBody', () => {
  it('keeps column names only', () => {
    expect(scrubBody({ address: '1 Main St', note: 'hi' })).toEqual({
      address: '[Filtered]',
      note: '[Filtered]',
    })
    expect(scrubBody('x')).toBeUndefined()
  })
})

describe('scrubSupabaseBreadcrumb', () => {
  it('scrubs the message, query and body of a supabase breadcrumb', () => {
    const b = scrubSupabaseBreadcrumb({
      type: 'supabase',
      category: 'db.update',
      message: 'update(...) eq(email, a b@c.d) from(user_profile)',
      data: { query: ['eq(email, a b@c.d)'], body: { phone: '555' } },
    })
    expect(b.message).toBe('update(...) eq(email, ?) from(user_profile)')
    expect(b.data).toEqual({ query: ['eq(email, ?)'], body: { phone: '[Filtered]' } })
  })

  it('leaves other breadcrumbs alone', () => {
    const b: Breadcrumb = { category: 'navigation', message: 'eq(a, b)' }
    expect(scrubSupabaseBreadcrumb({ ...b })).toEqual(b)
  })
})

// End to end: the real integration on a real supabase-js client, with fetch stubbed. This also
// proves supabaseIntegration installs on this supabase-js version without throwing (it's
// documented for browser JS, not React Native).
class TestClient extends Client<ClientOptions> {
  public constructor(options: ClientOptions) {
    super(options)
  }
  eventFromException(exception: unknown) {
    const err = exception as Error
    return Promise.resolve<Event>({
      exception: { values: [{ type: err.name, value: err.message }] },
    })
  }
  eventFromMessage(message: unknown) {
    return Promise.resolve<Event>({ message: String(message) })
  }
}

describe('supabaseIntegration + scrubbing', () => {
  const events: Event[] = []
  const breadcrumbs: Breadcrumb[] = []
  const fetchMock = jest.fn()

  const supabase = createClient('http://127.0.0.1:54321', 'anon-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: fetchMock as unknown as typeof fetch },
  })

  beforeAll(() => {
    const client = new TestClient({
      dsn: 'https://public@o0.ingest.sentry.io/0',
      integrations: [supabaseIntegration({ supabaseClient: supabase })],
      tracesSampleRate: 1,
      stackParser: () => [],
      transport: () => ({
        send: () => Promise.resolve({}),
        flush: () => Promise.resolve(true),
      }),
      beforeBreadcrumb: (b) => {
        const out = scrubSupabaseBreadcrumb(b)
        breadcrumbs.push(out)
        return out
      },
      beforeSend: (e) => {
        events.push(scrubSupabaseEvent(e))
        return null
      },
      beforeSendTransaction: (e) => {
        events.push(scrubSupabaseEvent(e))
        return null
      },
    })
    client.on('spanStart', scrubSupabaseSpanOnStart)
    setCurrentClient(client)
    client.init()
  })

  beforeEach(() => {
    events.length = 0
    breadcrumbs.length = 0
    getCurrentScope().clear()
    getIsolationScope().clear()
  })

  it('reports a failing query as an error with table and operation, minus values', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ message: 'permission denied', code: '42501' }), {
        status: 403,
        headers: { 'content-type': 'application/json' },
      })
    )

    const { error } = await supabase
      .from('shipping_addresses')
      .update({ line1: '1 Main St' })
      .eq('user_id', 'u-123')
    expect(error?.message).toBe('permission denied')
    await new Promise((r) => setTimeout(r, 0))

    const err = events.find((e) => e.exception)
    expect(err?.exception?.values?.[0]?.value).toBe('permission denied')
    expect(JSON.stringify(err)).not.toMatch(/u-123|Main St/)
    expect(err?.contexts?.supabase).toEqual({
      query: ['eq(user_id, ?)'],
      body: { line1: '[Filtered]' },
    })

    const crumb = breadcrumbs.find((b) => b.type === 'supabase')
    expect(crumb?.category).toBe('db.update')
    expect(crumb?.message).toContain('from(shipping_addresses)')
    expect(JSON.stringify(crumb)).not.toMatch(/u-123|Main St/)

    // With no parent span the query is its own transaction, named after the query.
    const tx = events.find((e) => e.type === 'transaction')
    expect(tx?.contexts?.trace?.data?.['db.table']).toBe('shipping_addresses')
    expect(tx?.contexts?.trace?.data?.['db.operation']).toBe('update')
    expect(JSON.stringify(tx)).not.toMatch(/u-123|Main St/)
  })

  it('records a successful select as a breadcrumb without filter values', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } })
    )
    await supabase.from('user_profile').select('user_id,username').eq('username', 'alice')
    await new Promise((r) => setTimeout(r, 0))

    expect(events.some((e) => e.exception)).toBe(false)
    const crumb = breadcrumbs.find((b) => b.type === 'supabase')
    expect(crumb?.data?.query).toEqual(['select(user_id,username)', 'eq(username, ?)'])
    expect(JSON.stringify(crumb)).not.toContain('alice')
  })
})
