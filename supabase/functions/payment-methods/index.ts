// Saved cards (ITS-148 part 3): Settings → Buying → Payment methods.
//
// POST { action: 'list' }                              → { cards: SavedCard[] }
// POST { action: 'remove', payment_method_id: 'pm_…' } → { removed: 'pm_…' }
//
// Cards live in Stripe on the buyer's Customer (stripe_customers, made by the checkout
// function); we keep no card data. Cards are saved from the payment form's "Save payment
// details" box (see checkout's customerSessionParams), so there's no "add card" here.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { stripeFromEnv, StripeError } from '@stripe'
import { corsHeaders, createSupabaseClient, json, requireUser } from '@utils'
import { createClient } from 'npm:@supabase/supabase-js'
import { reportError, withSentry } from '@sentry-report'
import { ownsMethod, savedCards, StripeCardMethod } from './methods.ts'

const admin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

/** The buyer's Stripe Customer, or null if they've never checked out. Doesn't create one. */
async function customerOf(userId: string): Promise<string | null> {
  const { data, error } = await admin
    .from('stripe_customers')
    .select('stripe_customer_id')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error
  return data?.stripe_customer_id ?? null
}

async function list(customer: string | null) {
  if (!customer) return { cards: [] }
  const res = await stripeFromEnv().v1<{ data: StripeCardMethod[] }>(
    'GET',
    `customers/${customer}/payment_methods`,
    { type: 'card', limit: 100 }
  )
  return { cards: savedCards(res.data, new Date()) }
}

async function remove(customer: string | null, id: string) {
  const stripe = stripeFromEnv()
  const method = await stripe.v1<StripeCardMethod>('GET', `payment_methods/${id}`)
  if (!ownsMethod(method, customer)) return null
  await stripe.v1('POST', `payment_methods/${id}/detach`)
  return { removed: id }
}

Deno.serve(
  withSentry('payment-methods', async (req) => {
    const origin = req.headers.get('origin') ?? ''
    const cors = corsHeaders(origin, 'POST, OPTIONS')
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    if (req.method !== 'POST') return json({ error: 'method' }, { status: 405, headers: cors })

    try {
      const user = await requireUser(createSupabaseClient(req))
      const body = (await req.json().catch(() => ({}))) as {
        action?: string
        payment_method_id?: string
      }
      const customer = await customerOf(user.id)

      if (body.action === 'list') return json(await list(customer), { headers: cors })
      if (body.action === 'remove') {
        const id = body.payment_method_id ?? ''
        if (!/^pm_[A-Za-z0-9]+$/.test(id)) {
          return json({ error: 'payment_method_id is required' }, { status: 400, headers: cors })
        }
        const res = await remove(customer, id)
        if (!res) return json({ error: 'Not found' }, { status: 404, headers: cors })
        return json(res, { headers: cors })
      }
      return json({ error: 'unknown action' }, { status: 400, headers: cors })
    } catch (e) {
      if (e instanceof Response) return e
      if (e instanceof StripeError) {
        // Someone else's or a made-up id: Stripe says it doesn't exist.
        if (e.status === 404 || e.code === 'resource_missing') {
          return json({ error: 'Not found' }, { status: 404, headers: cors })
        }
        console.error('payment-methods: Stripe error', e.status, e.code, e.message)
        await reportError(e, {
          fn: 'payment-methods',
          tags: { stripe_status: String(e.status), stripe_code: e.code ?? undefined },
        })
        return json({ error: 'Payment provider error' }, { status: 502, headers: cors })
      }
      console.error('payment-methods:', e)
      await reportError(e, { fn: 'payment-methods' })
      return json({ error: 'Internal error' }, { status: 500, headers: cors })
    }
  })
)
