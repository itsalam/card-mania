// Read-only Sentry API calls for the admin console (ITS-213), trimmed to what Retool shows.
// The token is a Sentry internal-integration token with `event:read` and `project:read` only.

export type SentryConfig = {
  token: string
  org: string
  /** API host. The org is in the US region, so https://us.sentry.io. */
  baseUrl: string
}

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>

export class SentryApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
  }
}

export type IssueSummary = {
  id: string
  short_id: string
  title: string
  culprit: string | null
  level: string
  status: string
  project: string
  events: number
  users: number
  first_seen: string
  last_seen: string
  url: string
}

export type LatestEvent = {
  event_id: string
  date: string
  environment: string | null
  release: string | null
  message: string | null
  exception: { type: string; value: string | null; frames: string[] }[]
  tags: Record<string, string>
}

// Tags worth showing next to an event. Everything else stays in Sentry.
const SHOWN_TAGS = [
  'environment',
  'release',
  'edge_function',
  'region',
  'os',
  'device',
  'browser',
  'level',
  'handled',
]
const MAX_FRAMES = 8

export function sentryConfigFromEnv(env: (name: string) => string | undefined): SentryConfig {
  const token = env('SENTRY_API_TOKEN')
  const org = env('SENTRY_ORG')
  if (!token || !org)
    throw new SentryApiError(503, 'Sentry is not configured (SENTRY_API_TOKEN, SENTRY_ORG)')
  return {
    token,
    org,
    baseUrl: (env('SENTRY_API_BASE') ?? 'https://us.sentry.io').replace(/\/+$/, ''),
  }
}

export function createSentryApi(config: SentryConfig, fetchFn: Fetch = fetch) {
  const org = encodeURIComponent(config.org)

  async function get(path: string, params?: URLSearchParams) {
    const url = `${config.baseUrl}/api/0/organizations/${org}${path}${params ? `?${params}` : ''}`
    const res = await fetchFn(url, { headers: { Authorization: `Bearer ${config.token}` } })
    if (!res.ok) {
      // Don't pass Sentry's body through: it can echo the request back.
      const status = res.status === 404 ? 404 : 502
      throw new SentryApiError(status, `Sentry answered ${res.status} for ${path.split('?')[0]}`)
    }
    return { body: await res.json(), hits: Number(res.headers.get('X-Hits') ?? NaN) }
  }

  async function listIssues(query: string, days: number, limit: number) {
    const params = new URLSearchParams({
      query,
      statsPeriod: `${days}d`,
      sort: 'date',
      limit: String(limit),
      // All projects the token can see: the app and the edge functions.
      project: '-1',
    })
    const { body, hits } = await get('/issues/', params)
    const issues = (body as RawIssue[]).map(toIssueSummary)
    return { issues, total: Number.isFinite(hits) ? hits : issues.length }
  }

  return {
    /** Issues in which this app user hit an error. Needs `Sentry.setUser({ id })` in the app. */
    userIssues(userId: string, days: number, limit: number) {
      return listIssues(`user.id:${userId}`, days, limit)
    },

    async issue(issueId: string) {
      const [{ body: issue }, { body: event }] = await Promise.all([
        get(`/issues/${issueId}/`),
        get(`/issues/${issueId}/events/latest/`),
      ])
      return {
        issue: toIssueSummary(issue as RawIssue),
        latest_event: toLatestEvent(event as RawEvent),
      }
    },

    /** For a dashboard tile: unresolved issues seen in the window, and how many are new. */
    async counts(days: number) {
      const [unresolved, fresh] = await Promise.all([
        listIssues('is:unresolved', days, 100),
        listIssues('is:unresolved firstSeen:-24h', days, 100),
      ])
      const byProject: Record<string, number> = {}
      for (const i of unresolved.issues) byProject[i.project] = (byProject[i.project] ?? 0) + 1
      return {
        days,
        unresolved: unresolved.total,
        new_last_24h: fresh.total,
        // Counted from at most 100 issues; when `unresolved` is larger these are a sample.
        by_project: byProject,
      }
    },
  }
}

export type SentryApi = ReturnType<typeof createSentryApi>

type RawIssue = {
  id: string
  shortId: string
  title: string
  culprit?: string | null
  level: string
  status: string
  project?: { slug?: string }
  count?: string | number
  userCount?: number
  firstSeen: string
  lastSeen: string
  permalink: string
}

type RawFrame = { filename?: string; function?: string; lineNo?: number; inApp?: boolean }
type RawEvent = {
  eventID: string
  dateCreated: string
  message?: string
  tags?: { key: string; value: string }[]
  entries?: {
    type: string
    data?: { values?: { type: string; value?: string; stacktrace?: { frames?: RawFrame[] } }[] }
  }[]
}

export function toIssueSummary(i: RawIssue): IssueSummary {
  return {
    id: i.id,
    short_id: i.shortId,
    title: i.title,
    culprit: i.culprit ?? null,
    level: i.level,
    status: i.status,
    project: i.project?.slug ?? 'unknown',
    events: Number(i.count ?? 0),
    users: i.userCount ?? 0,
    first_seen: i.firstSeen,
    last_seen: i.lastSeen,
    url: i.permalink,
  }
}

export function toLatestEvent(e: RawEvent): LatestEvent {
  const tags: Record<string, string> = {}
  for (const t of e.tags ?? []) if (SHOWN_TAGS.includes(t.key)) tags[t.key] = t.value

  const exception = (e.entries ?? [])
    .filter((entry) => entry.type === 'exception')
    .flatMap((entry) => entry.data?.values ?? [])
    .map((v) => {
      const frames = v.stacktrace?.frames ?? []
      const inApp = frames.filter((f) => f.inApp)
      // Sentry lists frames oldest first; show the innermost ones, where it was thrown.
      const shown = (inApp.length ? inApp : frames).slice(-MAX_FRAMES).reverse()
      return {
        type: v.type,
        value: v.value ?? null,
        frames: shown.map((f) => `${f.function ?? '?'} (${f.filename ?? '?'}:${f.lineNo ?? '?'})`),
      }
    })

  return {
    event_id: e.eventID,
    date: e.dateCreated,
    environment: tags.environment ?? null,
    release: tags.release ?? null,
    message: e.message || null,
    exception,
    tags,
  }
}
