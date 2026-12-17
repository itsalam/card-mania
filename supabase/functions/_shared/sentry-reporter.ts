// ITS-211: the Sentry reporting logic, with no imports, so it can be tested with a fake client
// and without the SDK (see sentry.ts for why context is passed per call).

/** The part of the Sentry client this module uses (injectable for tests). */
export type SentryClient = {
  init(options: Record<string, unknown>): unknown
  captureException(
    error: unknown,
    context: { tags: Record<string, string>; extra?: Record<string, unknown> }
  ): string
  flush(timeoutMs: number): Promise<boolean>
}

export type ErrorContext = {
  /** The function's name, e.g. 'stripe-webhook'. Tagged as `function`. */
  fn: string
  /** Low-cardinality, searchable values (event type, action). */
  tags?: Record<string, string | undefined>
  /** Anything else useful for debugging (ids). Never request bodies or personal data. */
  extra?: Record<string, unknown>
}

type Env = (name: string) => string | undefined

/** Tags every event carries: the function (`edge_function`), the region and the runtime's execution id. */
export function baseTags(fn: string, env: Env): Record<string, string> {
  return {
    // Not `function`: Sentry reserves that key (it searches stack frames) and drops the tag.
    edge_function: fn,
    region: env('SB_REGION') ?? 'unknown',
    execution_id: env('SB_EXECUTION_ID') ?? 'unknown',
  }
}

export function createReporter(opts: { client: SentryClient; env: Env }) {
  const { client, env } = opts
  const dsn = env('SENTRY_DSN')
  let initialised = false

  function ensureInit() {
    if (initialised || !dsn) return
    client.init({
      dsn,
      environment: env('SENTRY_ENVIRONMENT') ?? 'staging',
      // No default integrations: they install global handlers and breadcrumbs, which would
      // mix requests on a shared runtime.
      defaultIntegrations: false,
      tracesSampleRate: 0,
      // ITS-211: client reports start an interval and call Deno.unrefTimer on it, which the
      // Supabase edge runtime rejects ("expected f64"), so init threw and nothing was ever sent.
      // They only count dropped events, which we don't need.
      sendClientReports: false,
      // We send errors only, so skip the OpenTelemetry tracer the SDK installs by default.
      enableOpenTelemetrySetup: false,
    })
    initialised = true
  }

  /** Sends one error with its own context and waits (up to 2s) for it to leave. */
  async function reportError(error: unknown, ctx: ErrorContext): Promise<void> {
    if (!dsn) return
    try {
      ensureInit()
      const tags = { ...baseTags(ctx.fn, env) }
      for (const [k, v] of Object.entries(ctx.tags ?? {})) if (v != null) tags[k] = v
      client.captureException(error, { tags, extra: ctx.extra })
      await client.flush(2000)
    } catch (e) {
      // Reporting must never break the function it reports on.
      console.error('sentry: report failed', e)
    }
  }

  /**
   * Wraps a Deno.serve handler: an unexpected throw is reported and answered with a 500.
   * A thrown Response (an early return some handlers use) passes through untouched.
   */
  function withSentry(fn: string, handler: (req: Request) => Response | Promise<Response>) {
    return async (req: Request): Promise<Response> => {
      try {
        return await handler(req)
      } catch (e) {
        if (e instanceof Response) return e
        console.error(`${fn}: unhandled`, e)
        await reportError(e, {
          fn,
          extra: { method: req.method, path: new URL(req.url).pathname },
        })
        return new Response(JSON.stringify({ error: 'Internal error' }), {
          status: 500,
          headers: { 'content-type': 'application/json' },
        })
      }
    }
  }

  return { reportError, withSentry, enabled: Boolean(dsn) }
}
