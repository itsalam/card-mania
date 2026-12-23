// ITS-210: keep row data and filter values out of what Sentry's supabaseIntegration records.
//
// The integration (@sentry/core, integrations/supabase.js) puts a query's filters and its
// insert/update body in four places: the span (name + `db.query` / `db.body`), the breadcrumb
// (message + `data.query` / `data.body`), the `supabase` context on a failed-query error, and
// the transaction name when a query runs with no parent span. Filters carry values such as
// usernames, search text or emails (`eq(username, alice)`), and bodies carry whole rows
// (addresses, offer notes). We keep the table, the operation, the filter methods and column
// names (enough to find the failing call) and drop the values.
//
// Spans are scrubbed as they start (`client.on('spanStart')`), because the span name also feeds
// the trace's dynamic sampling context, which is sent in the envelope header and isn't reachable
// from beforeSend*. The event hooks scrub the error context and breadcrumbs, and re-check spans.

import {
  spanToJSON,
  type Breadcrumb,
  type ErrorEvent,
  type Event,
  type Span,
  type SpanAttributeValue,
  type SpanJSON,
  type TransactionEvent,
} from '@sentry/core'

const FILTERED = '[Filtered]'
const SUPABASE_ORIGIN = 'auto.db.supabase'

/**
 * One translated filter, e.g. `eq(username, alice)` -> `eq(username, ?)`. `select(...)` lists
 * columns only, so it's kept. Anything not in the `method(key, value)` shape is dropped whole.
 */
export function scrubQueryItem(item: unknown): string {
  if (typeof item !== 'string') return FILTERED
  if (item.startsWith('select(')) return item
  const open = item.indexOf('(')
  const comma = item.indexOf(', ', open)
  if (open <= 0 || comma < 0 || !item.endsWith(')')) return FILTERED
  return `${item.slice(0, comma)}, ?)`
}

/** A row body: the column names stay, every value goes. */
export function scrubBody(body: unknown): Record<string, string> | undefined {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return undefined
  return Object.fromEntries(Object.keys(body).map((k) => [k, FILTERED]))
}

/**
 * The span/breadcrumb description is the filters joined with spaces plus `from(table)`. A value
 * can itself contain spaces, so rather than re-parse it, replace each raw filter we were given.
 */
function scrubDescription(description: string, rawItems: unknown): string {
  if (!Array.isArray(rawItems)) return description
  let out = description
  for (const raw of rawItems) {
    if (typeof raw === 'string' && raw) out = out.split(raw).join(scrubQueryItem(raw))
  }
  return out
}

/** Scrubs `query` / `body` keys in place on a data bag; returns the raw query items. */
function scrubDataBag(
  data: Record<string, unknown> | undefined,
  queryKey: string,
  bodyKey: string
): unknown {
  if (!data) return undefined
  const raw = data[queryKey]
  if (Array.isArray(raw)) data[queryKey] = raw.map(scrubQueryItem)
  if (bodyKey in data) data[bodyKey] = scrubBody(data[bodyKey]) ?? FILTERED
  return raw
}

export function scrubSupabaseBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  if (breadcrumb.type !== 'supabase') return breadcrumb
  const raw = scrubDataBag(breadcrumb.data, 'query', 'body')
  if (breadcrumb.message) breadcrumb.message = scrubDescription(breadcrumb.message, raw)
  return breadcrumb
}

function isSupabaseSpanData(data: Record<string, unknown> | undefined, origin?: string): boolean {
  return origin === SUPABASE_ORIGIN || data?.['sentry.origin'] === SUPABASE_ORIGIN
}

export function scrubSupabaseSpan(span: SpanJSON): SpanJSON {
  if (!isSupabaseSpanData(span.data, span.origin)) return span
  const raw = scrubDataBag(span.data, 'db.query', 'db.body')
  if (span.description) span.description = scrubDescription(span.description, raw)
  return span
}

/** For `client.on('spanStart')`: rename the span and rewrite its attributes before anything reads them. */
export function scrubSupabaseSpanOnStart(span: Span): void {
  const json = spanToJSON(span)
  if (!isSupabaseSpanData(json.data, json.origin)) return
  const raw = json.data['db.query']
  if (Array.isArray(raw)) span.setAttribute('db.query', raw.map(scrubQueryItem))
  if ('db.body' in json.data) {
    // The integration itself stores the body as an object attribute.
    span.setAttribute(
      'db.body',
      (scrubBody(json.data['db.body']) ?? FILTERED) as unknown as SpanAttributeValue
    )
  }
  if (json.description) span.updateName(scrubDescription(json.description, raw))
}

/** For `beforeSend` and `beforeSendTransaction`. */
export function scrubSupabaseEvent<T extends Event | ErrorEvent | TransactionEvent>(event: T): T {
  // A failed query's error carries `contexts.supabase = { query, body }`.
  const ctx = event.contexts?.supabase as Record<string, unknown> | undefined
  scrubDataBag(ctx, 'query', 'body')

  // A query with no parent span becomes its own transaction, named after the query.
  const trace = event.contexts?.trace
  if (trace && isSupabaseSpanData(trace.data, trace.origin)) {
    const raw = scrubDataBag(trace.data, 'db.query', 'db.body')
    if (event.transaction) event.transaction = scrubDescription(event.transaction, raw)
  }

  event.spans?.forEach(scrubSupabaseSpan)
  event.breadcrumbs?.forEach(scrubSupabaseBreadcrumb)
  return event
}
