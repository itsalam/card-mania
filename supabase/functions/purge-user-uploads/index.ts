/**
 * purge-user-uploads (ITS-101): removes a deleted account's uploaded photos.
 *
 * Deleting a user queues them in public.user_upload_purges (trigger on auth.users). pg_cron
 * calls this every 10 minutes while anything is queued; for each queued user it removes their
 * files under images/user-uploads/{user_id}/ through the Storage API (SQL can't delete the
 * files themselves) and reports back with finish_upload_purge, which marks them done once the
 * folder is empty. Internal only: the bearer must be a service key (isServiceRequest).
 */
import { createClient } from 'npm:@supabase/supabase-js'
import { isServiceRequest } from '@service-auth'
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { purgeQueued } from './purge.ts'

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

Deno.serve(async (req) => {
  if (!isServiceRequest(req)) {
    return new Response('Unauthorized', { status: 401 })
  }

  const result = await purgeQueued({
    pending: async () => {
      const { data, error } = await supabase.rpc('pending_upload_purges', {
        p_limit: 20,
      })
      if (error) throw error
      return (data ?? []) as { user_id: string; paths: string[] }[]
    },
    remove: async (paths) => {
      const { data, error } = await supabase.storage.from('images').remove(paths)
      if (error) throw error
      return data?.length ?? 0
    },
    finish: async (userId, removed, error) => {
      const { error: rpcError } = await supabase.rpc('finish_upload_purge', {
        p_user: userId,
        p_removed: removed,
        p_error: error,
      })
      if (rpcError) throw rpcError
    },
  })

  console.log(`purge-user-uploads: ${JSON.stringify(result)}`)
  return new Response(JSON.stringify(result), {
    headers: { 'Content-Type': 'application/json' },
  })
})
