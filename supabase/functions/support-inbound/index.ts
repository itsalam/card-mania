// support-inbound: forwards mail sent to our Resend receiving domains (support@shadowbx.app)
// to the inbox in SUPPORT_FORWARD_TO, with the sender as reply-to.
//
// Resend calls this with an `email.received` webhook (metadata only), signed with
// RESEND_WEBHOOK_SECRET. The function fetches the message with RESEND_API_KEY and sends a copy.
// Secrets: RESEND_API_KEY, RESEND_WEBHOOK_SECRET, SUPPORT_FORWARD_TO, and optionally
// SUPPORT_FORWARD_FROM (default "ShadowBx Support <forward@shadowbx.app>").
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { json } from '@utils'
import { withSentry } from '@sentry-report'
import PostalMime from 'npm:postal-mime@2.7.6'
import { Webhook } from 'npm:standardwebhooks@1.1.1'
import { forwardEmail, type ParsedEmail } from './forward.ts'
import { handle, type ReceivedEvent } from './handler.ts'

const env = (name: string) => Deno.env.get(name)?.trim() || undefined
const apiKey = env('RESEND_API_KEY')
const webhookSecret = env('RESEND_WEBHOOK_SECRET')
const forwardTo = env('SUPPORT_FORWARD_TO')
const from = env('SUPPORT_FORWARD_FROM') ?? 'ShadowBx Support <forward@shadowbx.app>'

const webhook = webhookSecret ? new Webhook(webhookSecret) : null

Deno.serve(
  withSentry('support-inbound', async (req) => {
    // Not set up yet: answer with an error so Resend keeps retrying until it is.
    if (!webhook) return json({ error: 'forwarding not configured' }, { status: 503 })
    const body = await req.text()
    const result = await handle(req.method, body, req.headers, {
      verify(payload, headers) {
        // Resend signs with Svix; standardwebhooks checks the same signature and timestamp.
        return webhook.verify(payload, {
          'webhook-id': headers.get('svix-id') ?? '',
          'webhook-timestamp': headers.get('svix-timestamp') ?? '',
          'webhook-signature': headers.get('svix-signature') ?? '',
        }) as ReceivedEvent
      },
      config: apiKey && forwardTo ? { forwardTo, from } : null,
      forward: (emailId, config) =>
        forwardEmail(emailId, config, {
          apiKey: apiKey!,
          fetch,
          parse: (raw) =>
            PostalMime.parse(raw, { attachmentEncoding: 'base64' }) as Promise<ParsedEmail>,
        }),
    })
    return json(result.body, { status: result.status })
  })
)
