// Run: deno test --no-lock supabase/functions/admin-sentry/admin-sentry.test.ts
import { assertEquals } from 'jsr:@std/assert@1'
import { Deps, handle } from './handler.ts'
import { createSentryApi, sentryConfigFromEnv, toLatestEvent } from './sentry-api.ts'

const USER = '0b5e7c1a-1234-4abc-9def-0123456789ab'

const rawIssue = (id: string, project = 'card-mania') => ({
  id,
  shortId: `CARD-MANIA-${id}`,
  title: 'TypeError: boom',
  culprit: 'app/_layout',
  level: 'error',
  status: 'unresolved',
  project: { slug: project },
  count: '3',
  userCount: 1,
  firstSeen: '2026-12-16T00:00:00Z',
  lastSeen: '2026-12-17T00:00:00Z',
  permalink: `https://vincent-lam.sentry.io/issues/${id}/`,
})

type Route = { body: unknown; status?: number; hits?: number }

/** A fake fetch that records requests; `route` picks the answer, anything else is a 404. */
function fakeSentry(route: (url: URL) => Route | undefined = () => undefined) {
  const urls: string[] = []
  const auth: (string | null)[] = []
  const fetchFn = (input: string, init?: RequestInit) => {
    urls.push(input)
    auth.push(new Headers(init?.headers).get('Authorization'))
    const r = route(new URL(input)) ?? { body: { detail: 'nope' }, status: 404 }
    const headers = new Headers()
    if (r.hits !== undefined) headers.set('X-Hits', String(r.hits))
    return Promise.resolve(
      new Response(JSON.stringify(r.body), { status: r.status ?? 200, headers })
    )
  }
  const api = createSentryApi(
    { token: 'tok', org: 'my-org', baseUrl: 'https://us.sentry.io' },
    fetchFn
  )
  return { api, urls, auth }
}

const ORG = '/api/0/organizations/my-org'

const deps = (isAdmin: boolean, api = fakeSentry().api): Deps & { sentryCalls: number } => {
  const d = {
    sentryCalls: 0,
    isOpsAdmin: () => Promise.resolve(isAdmin),
    sentry: () => {
      d.sentryCalls++
      return api
    },
  }
  return d
}

Deno.test('a non-admin gets 403 and Sentry is never called', async () => {
  const d = deps(false)
  const res = await handle({ action: 'counts' }, d)
  assertEquals(res.status, 403)
  assertEquals(d.sentryCalls, 0)
})

Deno.test('a non-admin gets 403 even with a bad body', async () => {
  assertEquals((await handle(null, deps(false))).status, 403)
})

Deno.test('rejects a user_id that is not a UUID, so it cannot add search terms', async () => {
  const d = deps(true)
  const res = await handle({ action: 'user_issues', user_id: `${USER} is:resolved` }, d)
  assertEquals(res.status, 400)
  assertEquals(d.sentryCalls, 0)
})

Deno.test('rejects a non-numeric issue_id and an unknown action', async () => {
  assertEquals((await handle({ action: 'issue', issue_id: '../projects' }, deps(true))).status, 400)
  assertEquals((await handle({ action: 'delete' }, deps(true))).status, 400)
  assertEquals((await handle(null, deps(true))).status, 400)
})

Deno.test('user_issues searches every project for that user and trims the issues', async () => {
  const { api, urls, auth } = fakeSentry((u) =>
    u.pathname === `${ORG}/issues/` ? { body: [rawIssue('7')], hits: 1 } : undefined
  )
  const res = await handle(
    { action: 'user_issues', user_id: USER, days: 500, limit: 5 },
    deps(true, api)
  )
  assertEquals(res.status, 200)
  const url = new URL(urls[0])
  assertEquals(url.pathname, `${ORG}/issues/`)
  assertEquals(url.searchParams.get('query'), `user.id:${USER}`)
  assertEquals(url.searchParams.get('project'), '-1')
  assertEquals(url.searchParams.get('statsPeriod'), '90d') // days clamped to 90
  assertEquals(url.searchParams.get('limit'), '5')
  assertEquals(auth[0], 'Bearer tok')
  assertEquals(res.body, {
    total: 1,
    issues: [
      {
        id: '7',
        short_id: 'CARD-MANIA-7',
        title: 'TypeError: boom',
        culprit: 'app/_layout',
        level: 'error',
        status: 'unresolved',
        project: 'card-mania',
        events: 3,
        users: 1,
        first_seen: '2026-12-16T00:00:00Z',
        last_seen: '2026-12-17T00:00:00Z',
        url: 'https://vincent-lam.sentry.io/issues/7/',
      },
    ],
  })
})

Deno.test('issue returns the issue and its latest event', async () => {
  const { api, urls } = fakeSentry((u) => {
    if (u.pathname === `${ORG}/issues/42/`) return { body: rawIssue('42', 'card-mania-edge-funcs') }
    if (u.pathname === `${ORG}/issues/42/events/latest/`) {
      return {
        body: { eventID: 'abc', dateCreated: '2026-12-17T01:00:00Z', tags: [], entries: [] },
      }
    }
  })
  const res = await handle({ action: 'issue', issue_id: '42' }, deps(true, api))
  assertEquals(res.status, 200)
  const body = res.body as { issue: { project: string }; latest_event: { event_id: string } }
  assertEquals(body.issue.project, 'card-mania-edge-funcs')
  assertEquals(body.latest_event.event_id, 'abc')
  assertEquals(urls.length, 2)
})

Deno.test('a missing issue is a 404, other Sentry failures a 502 without their body', async () => {
  const missing = await handle({ action: 'issue', issue_id: '1' }, deps(true, fakeSentry().api))
  assertEquals(missing.status, 404)

  const { api } = fakeSentry(() => ({ body: { detail: 'secret echo' }, status: 401 }))
  const res = await handle({ action: 'counts' }, deps(true, api))
  assertEquals(res.status, 502)
  assertEquals(JSON.stringify(res.body).includes('secret echo'), false)
})

Deno.test('counts uses X-Hits for totals and tallies projects', async () => {
  const { api } = fakeSentry((u) => {
    const q = u.searchParams.get('query')
    if (q === 'is:unresolved') {
      return {
        body: [rawIssue('1'), rawIssue('2'), rawIssue('3', 'card-mania-edge-funcs')],
        hits: 130,
      }
    }
    // No X-Hits: falls back to the number of issues returned.
    if (q === 'is:unresolved firstSeen:-24h') return { body: [rawIssue('3')] }
  })
  const res = await handle({ action: 'counts' }, deps(true, api))
  assertEquals(res.body, {
    days: 14,
    unresolved: 130,
    new_last_24h: 1,
    by_project: { 'card-mania': 2, 'card-mania-edge-funcs': 1 },
  })
})

Deno.test('missing Sentry secrets give 503', async () => {
  const d: Deps = {
    isOpsAdmin: () => Promise.resolve(true),
    sentry: () => createSentryApi(sentryConfigFromEnv(() => undefined)),
  }
  assertEquals((await handle({ action: 'counts' }, d)).status, 503)
})

Deno.test('latest event keeps in-app frames, innermost first, and only the shown tags', () => {
  const e = toLatestEvent({
    eventID: 'e1',
    dateCreated: '2026-12-17T00:00:00Z',
    tags: [
      { key: 'environment', value: 'staging' },
      { key: 'edge_function', value: 'price-fetch' },
      { key: 'user', value: 'id:secret' },
    ],
    entries: [
      {
        type: 'exception',
        data: {
          values: [
            {
              type: 'TypeError',
              value: 'expected f64',
              stacktrace: {
                frames: [
                  { filename: 'ext:core', function: 'lib', lineNo: 1, inApp: false },
                  { filename: 'index.ts', function: 'outer', lineNo: 10, inApp: true },
                  { filename: 'sentry.ts', function: 'inner', lineNo: 20, inApp: true },
                ],
              },
            },
          ],
        },
      },
    ],
  })
  assertEquals(e.environment, 'staging')
  assertEquals(e.tags, { environment: 'staging', edge_function: 'price-fetch' })
  assertEquals(e.exception, [
    {
      type: 'TypeError',
      value: 'expected f64',
      frames: ['inner (sentry.ts:20)', 'outer (index.ts:10)'],
    },
  ])
})
