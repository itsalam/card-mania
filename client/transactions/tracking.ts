// Carrier + tracking for the ship sheet and the order timeline (ITS-225). The rules mirror
// mark_transaction_shipped (supabase/migrations/20261205000000_its227_order_tracking.sql), which
// is what actually enforces them; checking here just lets the sheet say what's wrong before
// the request.

import { Transaction } from '@/client/offers/types'

export const CARRIERS = [
  { value: 'canada_post', label: 'Canada Post' },
  { value: 'ups', label: 'UPS' },
  { value: 'purolator', label: 'Purolator' },
  { value: 'fedex', label: 'FedEx' },
  { value: 'dhl', label: 'DHL' },
  { value: 'other', label: 'Other' },
] as const

export type Carrier = (typeof CARRIERS)[number]['value']

export function carrierLabel(carrier: string | null | undefined): string | null {
  return CARRIERS.find((c) => c.value === carrier)?.label ?? null
}

/** Spaces and dashes removed, upper-cased; '' when empty. */
export function normalizeTracking(raw: string): string {
  return raw.replace(/[\s-]/g, '').toUpperCase()
}

/** The sheet's error message, or null when it can be sent. Tracking is optional. */
export function shipmentError(carrier: Carrier | null, rawTracking: string): string | null {
  const tracking = normalizeTracking(rawTracking)
  if (!tracking) return null
  if (!carrier) return 'Choose a carrier for the tracking number'
  if (!/^[A-Z0-9]{6,40}$/.test(tracking)) return "That tracking number doesn't look right"
  return null
}

export type TimelineStep = {
  key: 'accepted' | 'shipped' | 'delivered' | 'completed'
  label: string
  /** When the order reached this step; null if it hasn't (or skipped it without a date). */
  at: string | null
  state: 'done' | 'current' | 'upcoming'
}

type TimelineInput = Pick<
  Transaction,
  'status' | 'created_at' | 'shipped_at' | 'delivered_at' | 'completed_at'
>

/**
 * Accepted → Shipped → Delivered → Completed. Steps the order has reached are done; the next one
 * is current (what's being waited on). A completed order that was never marked delivered shows
 * Delivered as done with no date. Disputed and canceled orders have no timeline (the screen shows
 * a banner).
 */
export function timelineSteps(tx: TimelineInput): TimelineStep[] {
  const reached = {
    pending: 0,
    shipped: 1,
    delivered: 2,
    completed: 3,
    disputed: -1,
    canceled: -1,
  }[tx.status]
  const steps: Omit<TimelineStep, 'state'>[] = [
    { key: 'accepted', label: 'Accepted', at: tx.created_at },
    { key: 'shipped', label: 'Shipped', at: tx.shipped_at ?? null },
    { key: 'delivered', label: 'Delivered', at: tx.delivered_at ?? null },
    { key: 'completed', label: 'Completed', at: tx.completed_at ?? null },
  ]
  return steps.map((s, i) => ({
    ...s,
    state: i <= reached ? 'done' : i === reached + 1 ? 'current' : 'upcoming',
  }))
}

/** "Dec 21" — short date for timeline labels and the auto-confirm notice. */
export function shortDate(iso: string | null | undefined): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })
}
