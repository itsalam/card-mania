/**
 * Errors panel (ITS-213): one app user's recent Sentry issues, from the admin-sentry edge
 * function (`user_issues`, then `issue` for the row that's opened). Drop it into any view that
 * has a user id; the Sentry errors page uses it for its user lookup.
 *
 * Layout follows the Client errors page: a table with counts and last seen, rows that expand
 * in place for detail, and a link out to the full issue in Sentry.
 */
import { useCallback, useEffect, useState } from 'react'
import { useGetSentryIssue, useGetSentryUserIssues } from '../hooks/backend/admin'
import { useAuth } from '../context/AuthContext'
import type { FnResult } from '../context/AuthContext'
import { Alert, AlertDescription } from '../lib/shadcn/alert'
import { Badge } from '../lib/shadcn/badge'
import { Button } from '../lib/shadcn/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../lib/shadcn/table'
import { ChevronDown, ChevronRight, ExternalLink, Loader2, RefreshCw } from 'lucide-react'
import { cn } from '../lib/shadcn/utils'

export type SentryIssue = {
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

type LatestEvent = {
  event_id: string
  date: string
  environment: string | null
  release: string | null
  message: string | null
  exception: { type: string; value: string | null; frames: string[] }[]
  tags: Record<string, string>
}

type Detail = { issue: SentryIssue; latest_event: LatestEvent }

export const SENTRY_WINDOWS = [
  { days: 1, label: '24 hours' },
  { days: 14, label: '14 days' },
  { days: 90, label: '90 days' },
] as const

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

export function LevelBadge({ level }: { level: string }) {
  const severe = level === 'fatal' || level === 'error'
  return (
    <Badge variant={severe ? 'destructive' : 'secondary'} className="capitalize">
      {level}
    </Badge>
  )
}

function IssueDetail({ issueId }: { issueId: string }) {
  const { callAdmin } = useAuth()
  const { trigger } = useGetSentryIssue()
  const [detail, setDetail] = useState<Detail | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const res = (await callAdmin((token) => trigger({ accessToken: token, issueId }))) as FnResult | undefined
      if (cancelled) return
      if (res?.ok && res.data) setDetail(res.data as Detail)
      else setError(res?.message ?? 'Could not load the issue.')
    })()
    return () => {
      cancelled = true
    }
  }, [issueId, callAdmin, trigger])

  if (error) return <p className="text-xs text-destructive">{error}</p>
  if (!detail) return <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />

  const ev = detail.latest_event
  return (
    <div className="space-y-2 text-xs">
      <div className="text-muted-foreground">
        Latest event {dateTime(ev.date)}
        {ev.environment ? ` · ${ev.environment}` : ''}
        {ev.release ? ` · ${ev.release}` : ''} · first seen {dateTime(detail.issue.first_seen)} · {detail.issue.status}
      </div>
      {ev.message ? <div className="whitespace-pre-wrap break-words text-foreground">{ev.message}</div> : null}
      {ev.exception.map((x, i) => (
        <div key={i} className="space-y-1">
          <div className="font-medium text-foreground">
            {x.type}
            {x.value ? `: ${x.value}` : ''}
          </div>
          {x.frames.length ? (
            <pre className="max-h-48 overflow-auto rounded border border-border bg-background p-2">{x.frames.join('\n')}</pre>
          ) : null}
        </div>
      ))}
      {Object.keys(ev.tags).length ? (
        <div className="flex flex-wrap gap-1">
          {Object.entries(ev.tags).map(([k, v]) => (
            <span key={k} className="rounded border border-border px-1.5 py-0.5 font-mono text-muted-foreground">
              {k}={v}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export default function SentryErrorsPanel({ userId, days = 14 }: { userId: string; days?: number }) {
  const { accessToken, callAdmin } = useAuth()
  const signedIn = accessToken !== null
  const { trigger } = useGetSentryUserIssues()

  const [issues, setIssues] = useState<SentryIssue[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!signedIn || !userId) return
    setLoading(true)
    setError(null)
    const res = (await callAdmin((token) => trigger({ accessToken: token, userId, days, limit: 50 }))) as
      | FnResult
      | undefined
    setLoading(false)
    if (!res?.ok) {
      setIssues([])
      setTotal(0)
      setError(res?.message ?? 'Could not load Sentry issues.')
      return
    }
    const data = (res.data ?? {}) as { issues?: SentryIssue[]; total?: number }
    const next = Array.isArray(data.issues) ? data.issues : []
    setIssues(next)
    setTotal(typeof data.total === 'number' ? data.total : next.length)
  }, [signedIn, userId, days, callAdmin, trigger])

  useEffect(() => {
    setOpenId(null)
    void load()
  }, [load])

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {loading
            ? 'Loading…'
            : `${total.toLocaleString()} issue${total === 1 ? '' : 's'} in the last ${days} day${days === 1 ? '' : 's'}${total > issues.length ? `, newest ${issues.length} shown` : ''}.`}
        </p>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          Refresh
        </Button>
      </div>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <div className="overflow-x-auto rounded-md border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-6" />
              <TableHead>Issue</TableHead>
              <TableHead>Level</TableHead>
              <TableHead className="text-right">Events</TableHead>
              <TableHead className="text-right">Last seen</TableHead>
              <TableHead className="w-px" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {issues.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-sm text-muted-foreground">
                  {loading ? 'Loading issues…' : 'No Sentry issues for this user in this window.'}
                </TableCell>
              </TableRow>
            ) : (
              issues.flatMap((i) => {
                const open = openId === i.id
                const rows = [
                  <TableRow
                    key={i.id}
                    className={cn('cursor-pointer', open && 'bg-accent/60')}
                    onClick={() => setOpenId(open ? null : i.id)}
                    aria-expanded={open}
                  >
                    <TableCell>
                      {open ? (
                        <ChevronDown className="h-4 w-4 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      )}
                    </TableCell>
                    <TableCell className="max-w-[28rem]">
                      <div className="truncate text-sm text-foreground" title={i.title}>
                        {i.title}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        <span className="font-mono">{i.short_id}</span> · {i.project}
                        {i.culprit ? ` · ${i.culprit}` : ''}
                      </div>
                    </TableCell>
                    <TableCell>
                      <LevelBadge level={i.level} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{i.events.toLocaleString()}</TableCell>
                    <TableCell className="whitespace-nowrap text-right text-sm text-muted-foreground">{dateTime(i.last_seen)}</TableCell>
                    <TableCell>
                      <a
                        href={i.url}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 whitespace-nowrap text-sm text-primary hover:underline"
                      >
                        Sentry <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </TableCell>
                  </TableRow>,
                ]
                if (open) {
                  rows.push(
                    <TableRow key={`${i.id}-detail`} className="bg-muted/40 hover:bg-muted/40">
                      <TableCell />
                      <TableCell colSpan={5}>
                        <IssueDetail issueId={i.id} />
                      </TableCell>
                    </TableRow>,
                  )
                }
                return rows
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
