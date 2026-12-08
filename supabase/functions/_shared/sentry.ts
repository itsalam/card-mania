// ITS-211: report edge function errors to Sentry.
//
// The Deno SDK has no per-request scope: a reused runtime serves many requests from one global
// hub, so anything set globally (setTag, setUser, setContext) would leak into other requests'
// events. Every report here passes its context with the capture call instead, and nothing in
// this module touches the global scope.
//
// SENTRY_DSN is a function secret (`supabase secrets set SENTRY_DSN=...`). Without it every
// call is a no-op, so functions behave the same locally and before the secret is set.

import * as SentryDeno from 'npm:@sentry/deno@11.24.0'
import { createReporter, type SentryClient } from './sentry-reporter.ts'

// Import from function index.ts files only: tests import sentry-reporter.ts, so they don't need
// the SDK (CI runs Deno tests against the app's node_modules, which doesn't have it).
const reporter = createReporter({
  client: SentryDeno as unknown as SentryClient,
  env: (name) => Deno.env.get(name),
})

export const reportError = reporter.reportError
export const withSentry = reporter.withSentry
