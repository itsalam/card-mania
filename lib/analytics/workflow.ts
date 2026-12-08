// ITS-176: drop-off tracking for the core flows.
//
// useWorkflowRun(flow, active) records one run per time the flow is opened: `started` when
// `active` turns true, then whatever the screen reports (step / fail / complete), and
// `abandoned` if it closes (active false, or unmount) before completing. Events are
// fire-and-forget: tracking never blocks or surfaces an error to the person.
//
// The funnel is read in the admin console (docs/admin-console.md → Workflow drop-off).

import { getSupabase } from '@/lib/store/client'
import * as crypto from 'expo-crypto'
import { useCallback, useEffect, useRef } from 'react'

export type WorkflowFlow = 'add_item' | 'list_for_sale' | 'make_offer' | 'checkout' | 'ship'
export type WorkflowEvent = 'started' | 'step' | 'failed' | 'completed' | 'abandoned'
type Meta = Record<string, string | number | boolean | null | undefined>

const MAX_ERROR_LENGTH = 200

/** The short, person-safe part of an error to record: its message, trimmed. */
export function errorSummary(err: unknown): string {
  const msg =
    (err as { message?: unknown } | null)?.message ??
    (typeof err === 'string' ? err : 'Unknown error')
  return String(msg).slice(0, MAX_ERROR_LENGTH)
}

/** Sends one event. Never throws. */
export function trackWorkflowEvent(
  runId: string,
  flow: WorkflowFlow,
  event: WorkflowEvent,
  step?: string | null,
  meta?: Meta
) {
  try {
    // Not in the generated types until CI regenerates them after deploy.
    ;(getSupabase() as any)
      .rpc('track_workflow_event', {
        p_run_id: runId,
        p_flow: flow,
        p_event: event,
        p_step: step ?? null,
        p_meta: meta ?? {},
      })
      .then(
        ({ error }: { error: unknown }) => {
          if (error && __DEV__) console.warn('[workflow] track failed', flow, event, error)
        },
        () => {}
      )
  } catch {
    // Tracking must never break the flow it tracks.
  }
}

type Run = { id: string; lastStep: string | null; done: boolean; startedAt: number }

/**
 * Tracks the flow while `active` is true.
 *
 * @param opts.isComplete For flows without a single submit (Add to Collection saves each change
 *   as it's made): asked when the run ends; true records `completed` instead of `abandoned`.
 */
export function useWorkflowRun(
  flow: WorkflowFlow,
  active: boolean,
  opts?: { meta?: Meta; isComplete?: () => boolean }
) {
  const runRef = useRef<Run | null>(null)
  const optsRef = useRef(opts)
  optsRef.current = opts

  const end = useCallback(() => {
    const run = runRef.current
    runRef.current = null
    if (!run || run.done) return
    if (optsRef.current?.isComplete?.()) {
      trackWorkflowEvent(run.id, flow, 'completed', run.lastStep, {
        ms: Date.now() - run.startedAt,
      })
    } else {
      trackWorkflowEvent(run.id, flow, 'abandoned', run.lastStep)
    }
  }, [flow])

  useEffect(() => {
    if (!active) return
    const run: Run = {
      id: crypto.randomUUID(),
      lastStep: null,
      done: false,
      startedAt: Date.now(),
    }
    runRef.current = run
    trackWorkflowEvent(run.id, flow, 'started', null, optsRef.current?.meta)
    return end
  }, [active, flow, end])

  /** The person reached a step (recorded once per step in a row). */
  const step = useCallback(
    (name: string, meta?: Meta) => {
      const run = runRef.current
      if (!run || run.done || run.lastStep === name) return
      run.lastStep = name
      trackWorkflowEvent(run.id, flow, 'step', name, meta)
    },
    [flow]
  )

  /** A submit failed. The run stays open: the person may retry. */
  const fail = useCallback(
    (err: unknown, stepName = 'submit') => {
      const run = runRef.current
      if (!run || run.done) return
      run.lastStep = stepName
      trackWorkflowEvent(run.id, flow, 'failed', stepName, { error: errorSummary(err) })
    },
    [flow]
  )

  /** The flow succeeded. Later closes don't record an abandon. */
  const complete = useCallback(
    (meta?: Meta) => {
      const run = runRef.current
      if (!run || run.done) return
      run.done = true
      trackWorkflowEvent(run.id, flow, 'completed', run.lastStep, {
        ms: Date.now() - run.startedAt,
        ...meta,
      })
    },
    [flow]
  )

  return { step, fail, complete }
}
