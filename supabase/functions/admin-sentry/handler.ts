// Request handling for admin-sentry (ITS-213), kept apart from Deno.serve so it can be tested.
import { SentryApi, SentryApiError } from './sentry-api.ts'

export type Deps = {
  /** True when the caller is an admin with the `ops` role (owners included). */
  isOpsAdmin: () => Promise<boolean>
  sentry: () => SentryApi
}

export type Result = { status: number; body: unknown }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ISSUE_ID = /^\d{1,20}$/

function clampInt(value: unknown, fallback: number, min: number, max: number) {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
  return Number.isInteger(n) ? Math.min(Math.max(n, min), max) : fallback
}

export async function handle(body: Record<string, unknown> | null, deps: Deps): Promise<Result> {
  // Check the caller before looking at the request, so non-admins learn nothing from it.
  if (!(await deps.isOpsAdmin())) return { status: 403, body: { error: 'not authorized' } }
  if (!body) return { status: 400, body: { error: 'body must be JSON' } }

  const days = clampInt(body.days, 14, 1, 90)
  try {
    switch (body.action) {
      case 'user_issues': {
        const userId = String(body.user_id ?? '')
        // Validated as a UUID, so it can't add terms to the Sentry search.
        if (!UUID.test(userId)) return { status: 400, body: { error: 'user_id must be a UUID' } }
        const limit = clampInt(body.limit, 25, 1, 100)
        return { status: 200, body: await deps.sentry().userIssues(userId, days, limit) }
      }
      case 'issue': {
        const issueId = String(body.issue_id ?? '')
        if (!ISSUE_ID.test(issueId)) {
          return { status: 400, body: { error: 'issue_id must be the numeric issue id' } }
        }
        return { status: 200, body: await deps.sentry().issue(issueId) }
      }
      case 'counts':
        return { status: 200, body: await deps.sentry().counts(days) }
      default:
        return { status: 400, body: { error: 'action must be user_issues, issue or counts' } }
    }
  } catch (e) {
    if (e instanceof SentryApiError) return { status: e.status, body: { error: e.message } }
    throw e
  }
}
