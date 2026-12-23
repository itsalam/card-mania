/**
 * Sentry errors (ITS-213): unresolved-issue tiles for the whole org, and the Errors panel for
 * one app user. Reached from the nav, or from a Client errors row ("Sentry issues for this
 * user", which opens /sentry?user=<id>).
 *
 * The console has no user detail page yet, so the per-user panel lives here behind a user-id
 * lookup; SentryErrorsPanel is self-contained so a future user page can embed it as is.
 *
 * Data: the admin-sentry edge function (supabase/functions/admin-sentry), called with the
 * admin's own session; it checks admin.has_role('ops') and holds the Sentry token itself.
 */
import { useCallback, useEffect, useState } from 'react'
import type { ChangeEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useGetSentryCounts } from '../hooks/backend/admin'
import { useAuth } from '../context/AuthContext'
import type { FnResult } from '../context/AuthContext'
import SentryErrorsPanel, { SENTRY_WINDOWS } from '../components/SentryErrorsPanel'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../lib/shadcn/card'
import { Button } from '../lib/shadcn/button'
import { Input } from '../lib/shadcn/input'
import { Alert, AlertDescription } from '../lib/shadcn/alert'
import { Loader2, RefreshCw } from 'lucide-react'
import { cn } from '../lib/shadcn/utils'

type Counts = { days: number; unresolved: number; new_last_24h: number; by_project: Record<string, number> }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-md border border-border p-4">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{value}</div>
      {hint ? <div className="mt-1 text-xs text-muted-foreground">{hint}</div> : null}
    </div>
  )
}

export default function SentryErrors() {
  const { accessToken, callAdmin } = useAuth()
  const signedIn = accessToken !== null
  const { trigger: triggerCounts } = useGetSentryCounts()
  const [params, setParams] = useSearchParams()

  const [days, setDays] = useState<number>(14)
  const [counts, setCounts] = useState<Counts | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const userId = params.get('user') ?? ''
  const [draft, setDraft] = useState(userId)
  useEffect(() => setDraft(userId), [userId])
  const draftValid = UUID.test(draft.trim())

  const load = useCallback(async () => {
    if (!signedIn) return
    setLoading(true)
    setError(null)
    const res = (await callAdmin((token) => triggerCounts({ accessToken: token, days }))) as FnResult | undefined
    setLoading(false)
    if (!res?.ok) {
      setCounts(null)
      setError(res?.message ?? 'Could not load Sentry counts.')
      return
    }
    setCounts(res.data as Counts)
  }, [signedIn, callAdmin, triggerCounts, days])

  useEffect(() => {
    void load()
  }, [load])

  const projects = counts ? Object.entries(counts.by_project).sort((a, b) => b[1] - a[1]) : []

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <div>
            <CardTitle>Sentry errors</CardTitle>
            <CardDescription>Unresolved issues across the app and edge functions, from Sentry.</CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex gap-1" role="tablist" aria-label="Time window">
              {SENTRY_WINDOWS.map((w) => (
                <button
                  key={w.days}
                  type="button"
                  role="tab"
                  aria-selected={days === w.days}
                  onClick={() => setDays(w.days)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-sm transition-colors',
                    days === w.days
                      ? 'border-transparent bg-primary/15 text-foreground'
                      : 'border-border text-muted-foreground hover:text-foreground',
                  )}
                >
                  {w.label}
                </button>
              ))}
            </div>
            <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {error ? (
            <Alert variant="destructive" className="mb-4">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-3">
            <Tile label="Unresolved" value={counts ? counts.unresolved.toLocaleString() : '—'} hint={`Seen in the last ${days} day${days === 1 ? '' : 's'}`} />
            <Tile label="New in 24 hours" value={counts ? counts.new_last_24h.toLocaleString() : '—'} hint="Unresolved, first seen today" />
            <div className="rounded-md border border-border p-4">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">By project</div>
              {projects.length ? (
                <ul className="mt-1 space-y-0.5 text-sm">
                  {projects.map(([project, n]) => (
                    <li key={project} className="flex justify-between gap-2">
                      <span className="truncate font-mono text-xs text-foreground">{project}</span>
                      <span className="tabular-nums text-muted-foreground">{n.toLocaleString()}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="mt-1 text-sm text-muted-foreground">{loading ? 'Loading…' : 'None'}</div>
              )}
              {counts && counts.unresolved > 100 ? (
                <div className="mt-1 text-xs text-muted-foreground">Sampled from the newest 100</div>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="space-y-1">
          <CardTitle className="text-base">Errors for a user</CardTitle>
          <CardDescription>
            Sentry issues where this app user hit an error. Paste their user id, or open one from a Client errors row.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (draftValid) setParams({ user: draft.trim() })
            }}
          >
            <Input
              value={draft}
              onChange={(e: ChangeEvent<HTMLInputElement>) => setDraft(e.target.value)}
              placeholder="User id (UUID)"
              className="max-w-sm font-mono text-xs"
              aria-label="User id"
            />
            <Button type="submit" size="sm" disabled={!draftValid}>
              Show errors
            </Button>
            {userId ? (
              <Button type="button" variant="ghost" size="sm" onClick={() => setParams({})}>
                Clear
              </Button>
            ) : null}
          </form>
          {userId && UUID.test(userId) ? <SentryErrorsPanel userId={userId} days={days} /> : null}
        </CardContent>
      </Card>
    </div>
  )
}
