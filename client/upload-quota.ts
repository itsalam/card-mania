// ITS-101: per-person storage limit for uploads (item photos, collection backgrounds, posts).
//
// The server enforces the limit in Storage's insert policy (once someone has reached it, new
// uploads are refused; avatars are exempt). The app checks first so it can say why, instead of
// surfacing Storage's generic "row-level security" error, and re-checks if an upload is refused.

import { getSupabase } from '@/lib/store/client'
import { queryOptions, QueryClient, useQuery } from '@tanstack/react-query'

export type UploadUsage = {
  usedBytes: number
  quotaBytes: number
  fileCount: number
  /** Share (0–100) at which the app starts warning. */
  warnPercent: number
}

export const uploadUsageQueryKey = ['upload-usage'] as const

async function fetchUploadUsage(): Promise<UploadUsage> {
  // Not in the generated types until CI regenerates them after deploy.
  const { data, error } = await (getSupabase() as any).rpc('my_upload_usage')
  if (error) throw error
  const row = (Array.isArray(data) ? data[0] : data) ?? {}
  return {
    usedBytes: Number(row.used_bytes ?? 0),
    quotaBytes: Number(row.quota_bytes ?? 0),
    fileCount: Number(row.file_count ?? 0),
    warnPercent: Number(row.warn_percent ?? 80),
  }
}

export const uploadUsageQueryOptions = () =>
  queryOptions({ queryKey: uploadUsageQueryKey, queryFn: fetchUploadUsage, staleTime: 30_000 })

export function useUploadUsage(enabled = true) {
  return useQuery({ ...uploadUsageQueryOptions(), enabled })
}

export type UploadUsageLevel = 'ok' | 'warn' | 'full'

export function usageLevel(u: UploadUsage): UploadUsageLevel {
  if (u.quotaBytes <= 0 || u.usedBytes >= u.quotaBytes) return 'full'
  return (u.usedBytes / u.quotaBytes) * 100 >= u.warnPercent ? 'warn' : 'ok'
}

/** Share of the limit used, 0–1 (capped at 1). */
export function usageFraction(u: UploadUsage): number {
  if (u.quotaBytes <= 0) return 1
  return Math.min(u.usedBytes / u.quotaBytes, 1)
}

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB']

/** 1536 → "1.5 KB", 1073741824 → "1 GB" (binary units, at most one decimal). */
export function formatBytes(bytes: number): string {
  let value = Math.max(0, bytes)
  let unit = 0
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024
    unit++
  }
  const rounded = value >= 10 || unit === 0 ? Math.round(value) : Math.round(value * 10) / 10
  return `${rounded} ${UNITS[unit]}`
}

export class UploadQuotaError extends Error {
  constructor(public usage: UploadUsage) {
    super(
      `You've used all ${formatBytes(usage.quotaBytes)} of your photo storage. Delete some photos to add more.`
    )
    this.name = 'UploadQuotaError'
  }
}

export function isUploadQuotaError(error: unknown): error is UploadQuotaError {
  return error instanceof UploadQuotaError
}

/** Fresh usage (bypasses the cache: the answer decides whether an upload starts). */
async function freshUsage(qc?: QueryClient) {
  return qc ? qc.fetchQuery({ ...uploadUsageQueryOptions(), staleTime: 0 }) : fetchUploadUsage()
}

/**
 * Throws UploadQuotaError when there's no room for another upload. If usage can't be read, lets
 * the upload try anyway: the server still enforces the limit.
 */
export async function ensureUploadRoom(qc?: QueryClient): Promise<void> {
  let usage: UploadUsage
  try {
    usage = await freshUsage(qc)
  } catch {
    return
  }
  if (usageLevel(usage) === 'full') throw new UploadQuotaError(usage)
}

/** Storage's refusal from an RLS policy, which is how the limit shows up on upload. */
function isPolicyRefusal(error: unknown) {
  const e = error as { statusCode?: string | number; status?: number; message?: string } | null
  const code = String(e?.statusCode ?? e?.status ?? '')
  return code === '403' || /row-level security/i.test(e?.message ?? '')
}

/**
 * For an error from storage.upload(): if Storage refused the file and the person is now at their
 * limit, returns an UploadQuotaError to throw instead; otherwise the original error.
 */
export async function explainUploadError(error: unknown, qc?: QueryClient): Promise<unknown> {
  if (!isPolicyRefusal(error)) return error
  try {
    const usage = await freshUsage(qc)
    if (usageLevel(usage) === 'full') return new UploadQuotaError(usage)
  } catch {
    // Fall through to the original error.
  }
  return error
}

// ── Per card ────────────────────────────────────────────────────────────────────────────────
// Each card's photos also have their own limit (5 MB to start). The app knows the exact size of
// the photo it's about to send, so it checks that against the card's room before uploading.

export type CardUploadUsage = { usedBytes: number; quotaBytes: number }

async function fetchCardUploadUsage(collectionItemId: string): Promise<CardUploadUsage> {
  const { data, error } = await (getSupabase() as any).rpc('my_card_upload_usage', {
    p_collection_item_id: collectionItemId,
  })
  if (error) throw error
  const row = (Array.isArray(data) ? data[0] : data) ?? {}
  return { usedBytes: Number(row.used_bytes ?? 0), quotaBytes: Number(row.quota_bytes ?? 0) }
}

export class CardPhotoLimitError extends Error {
  constructor(public usage: CardUploadUsage) {
    super(
      `This card's photos can use up to ${formatBytes(usage.quotaBytes)}, and this one won't fit. Delete one of its photos to add another.`
    )
    this.name = 'CardPhotoLimitError'
  }
}

export function isCardPhotoLimitError(error: unknown): error is CardPhotoLimitError {
  return error instanceof CardPhotoLimitError
}

/** Whether a photo of `bytes` fits in the card's remaining room. */
export function fitsCard(usage: CardUploadUsage, bytes: number) {
  return usage.usedBytes + bytes <= usage.quotaBytes
}

/**
 * Throws CardPhotoLimitError when a photo of `bytes` won't fit on the card. If usage can't be
 * read, lets the upload try anyway: the server still enforces the limit.
 */
export async function ensureCardPhotoRoom(collectionItemId: string, bytes: number) {
  let usage: CardUploadUsage
  try {
    usage = await fetchCardUploadUsage(collectionItemId)
  } catch {
    return
  }
  if (!fitsCard(usage, bytes)) throw new CardPhotoLimitError(usage)
}

/** explainUploadError for a card photo: also says when it's the card's limit that was hit. */
export async function explainCardUploadError(
  error: unknown,
  collectionItemId: string,
  qc?: QueryClient
): Promise<unknown> {
  const explained = await explainUploadError(error, qc)
  if (explained !== error || !isPolicyRefusal(error)) return explained
  try {
    const usage = await fetchCardUploadUsage(collectionItemId)
    if (usage.usedBytes >= usage.quotaBytes) return new CardPhotoLimitError(usage)
  } catch {
    // Fall through to the original error.
  }
  return error
}
