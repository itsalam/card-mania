/**
 * waitlist — adds an email to the shadowbx.io launch waitlist (ITS-238).
 *
 * POST { email, website? } → { ok: true }
 *
 * The landing page posts to /api/waitlist on its own domain, which vercel.json forwards here, so
 * the page needs no API key and no CORS. The reply is the same whether or not the email was
 * already on the list.
 */
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js'
import { handleWaitlist } from './handler.ts'

Deno.serve((req) =>
  handleWaitlist(req, async (email, consentText) => {
    const db = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )
    const { error } = await db.rpc('join_waitlist', { p_email: email, p_consent_text: consentText })
    return { error }
  })
)
