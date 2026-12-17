// admin-sentry: Sentry reports for the Retool admin console (ITS-213).
//
//   POST { "action": "user_issues", "user_id": "<uuid>", "days"?: 14, "limit"?: 25 }
//     → { issues: IssueSummary[], total }        issues where that app user hit an error
//   POST { "action": "issue", "issue_id": "<numeric id>" }
//     → { issue: IssueSummary, latest_event }    detail for one issue, with its latest event
//   POST { "action": "counts", "days"?: 14 }
//     → { days, unresolved, new_last_24h, by_project }
//   Authorization: Bearer <the admin's own Supabase access token>
//
// Like every admin call, it runs on the caller's own session: admin.has_role('ops') decides
// who gets through (owners included), and anyone else gets 403. The Sentry token lives only
// in this function's secrets (SENTRY_API_TOKEN, read-only scopes; SENTRY_ORG), never in Retool.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createSupabaseClient, json } from '@utils'
import { withSentry } from '@sentry-report'
import { handle } from './handler.ts'
import { createSentryApi, sentryConfigFromEnv } from './sentry-api.ts'

Deno.serve(
  withSentry('admin-sentry', async (req) => {
    if (req.method !== 'POST') return json({ error: 'POST only' }, { status: 405 })
    if (!req.headers.get('Authorization')?.startsWith('Bearer ')) {
      return json({ error: 'sign in first' }, { status: 401 })
    }

    const userClient = createSupabaseClient(req)
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null

    // Errors other than Sentry API answers are thrown on to withSentry, which reports them.
    const result = await handle(body, {
      async isOpsAdmin() {
        // The generated types don't include the admin schema.
        // deno-lint-ignore no-explicit-any
        const { data, error } = await (userClient as any)
          .schema('admin')
          .rpc('has_role', { p_roles: ['ops'] })
        return !error && data === true
      },
      sentry: () => createSentryApi(sentryConfigFromEnv((name) => Deno.env.get(name))),
    })
    return json(result.body, { status: result.status })
  })
)
