// The purge loop, with its I/O injected so it can be tested without Supabase.

export type PurgeDeps = {
  /** Queued users and the paths still to remove (at most 1000 each). */
  pending: () => Promise<{ user_id: string; paths: string[] }[]>
  /** Removes files from the images bucket; returns how many were removed. */
  remove: (paths: string[]) => Promise<number>
  /** Records the pass; an error string counts as a failed attempt. */
  finish: (userId: string, removed: number, error: string | null) => Promise<void>
}

export type PurgeResult = {
  users: number
  filesRemoved: number
  failed: number
}

const message = (e: unknown) =>
  e instanceof Error
    ? e.message
    : typeof e === 'object' && e && 'message' in e
      ? String((e as { message: unknown }).message)
      : String(e)

export async function purgeQueued(deps: PurgeDeps): Promise<PurgeResult> {
  const queued = await deps.pending()
  const result: PurgeResult = {
    users: queued.length,
    filesRemoved: 0,
    failed: 0,
  }
  for (const { user_id, paths } of queued) {
    try {
      const removed = paths.length > 0 ? await deps.remove(paths) : 0
      result.filesRemoved += removed
      await deps.finish(user_id, removed, null)
    } catch (e) {
      result.failed++
      // One user's failure shouldn't stop the rest; it's retried next run (up to 10 times).
      await deps.finish(user_id, 0, message(e)).catch(() => {})
    }
  }
  return result
}
