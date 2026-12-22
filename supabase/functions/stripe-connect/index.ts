// Seller payout onboarding (ITS-149): Stripe Connect, Accounts v2 recipient accounts.
//
// POST { action: 'onboard' }   → creates the seller's connected account if needed and returns a
//                                single-use hosted onboarding link ({ url }). The app sends
//                                client: 'app' to get return URLs that hand the seller back to
//                                the app (see urls.ts).
// POST { action: 'status' }    → re-reads the account from Stripe, syncs our row, returns it.
// POST { action: 'dashboard' } → a login link to the seller's Stripe Express dashboard ({ url }).
//
// Rules from the ITS-208 test (see the ITS-149 comments):
//  * The seller's website is their storefront (Stripe rejects placeholder domains).
//  * The seller accepts Stripe's ToS on the hosted page; the platform can't attest for them.
//  * Return/refresh go to real pages; the refresh page asks for a new link (links are
//    single-use and expire after a few minutes).
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { ACCOUNT_INCLUDES, accountStatus, stripeFromEnv, StripeError, V2Account } from '@stripe'
import { corsHeaders, createSupabaseClient, json, requireUser } from '@utils'
import { createClient } from 'npm:@supabase/supabase-js'
import { reportError, withSentry } from '@sentry-report'
import { onboardingUrls } from './urls.ts'

// The website for this environment (supabase/environments.json webBaseUrl): Stripe's return
// pages and each seller's storefront URL. No default, so a new backend can't send sellers to
// another environment's site; deploy.sh checks the secret matches environments.json.
const WEB_BASE = Deno.env.get('WEB_BASE_URL')?.replace(/\/$/, '')
const MCC_HOBBY_SHOPS = '5945'

const admin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

type Row = {
  user_id: string
  stripe_account_id: string
  details_submitted: boolean
  transfers_active: boolean
  payouts_active: boolean
  requirements_due: string[]
  disabled_reason: string | null
  synced_at: string | null
}

async function loadRow(userId: string): Promise<Row | null> {
  const { data, error } = await admin
    .from('seller_payment_accounts')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error
  return data as Row | null
}

async function syncRow(userId: string, account: V2Account): Promise<Row> {
  const { data, error } = await admin
    .from('seller_payment_accounts')
    .upsert(
      {
        user_id: userId,
        stripe_account_id: account.id,
        ...accountStatus(account),
        synced_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    )
    .select('*')
    .single()
  if (error) throw error
  return data as Row
}

async function createAccount(user: { id: string; email?: string | null }, webBase: string) {
  const stripe = stripeFromEnv()
  const { data: profile } = await admin
    .from('user_profile')
    .select('username, display_name')
    .eq('user_id', user.id)
    .maybeSingle()
  const username = (profile as { username?: string | null } | null)?.username ?? null
  const displayName =
    (profile as { display_name?: string | null } | null)?.display_name ?? username ?? undefined

  const account = await stripe.v2<V2Account>(
    'POST',
    'core/accounts',
    {
      display_name: displayName,
      contact_email: user.email ?? undefined,
      dashboard: 'express',
      identity: {
        country: 'ca',
        entity_type: 'individual',
        individual: user.email ? { email: user.email } : undefined,
      },
      defaults: {
        currency: 'cad',
        responsibilities: { fees_collector: 'application', losses_collector: 'application' },
        profile: {
          product_description: 'Sells trading cards from a personal collection on ShadowBx',
          ...(username ? { business_url: `${webBase}/${encodeURIComponent(username)}` } : {}),
        },
      },
      configuration: {
        merchant: { mcc: MCC_HOBBY_SHOPS },
        recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } },
      },
      metadata: { user_id: user.id },
      include: ACCOUNT_INCLUDES,
    },
    // One account per seller even if "Set up payouts" is tapped twice.
    { idempotencyKey: `connect-account-${user.id}` }
  )

  // Hold funds until the platform releases them (buyer confirmation / resolution window).
  await stripe.v1('POST', `accounts/${account.id}`, {
    settings: { payouts: { schedule: { interval: 'manual' } } },
  })

  return syncRow(user.id, account)
}

async function retrieve(accountId: string) {
  return stripeFromEnv().v2<V2Account>('GET', `core/accounts/${accountId}`, {
    include: ACCOUNT_INCLUDES,
  })
}

function publicRow(row: Row | null) {
  if (!row) return { status: 'not_started' as const }
  const ready = row.details_submitted && row.transfers_active && row.payouts_active
  return {
    status: ready
      ? ('ready' as const)
      : row.disabled_reason
        ? ('restricted' as const)
        : ('incomplete' as const),
    details_submitted: row.details_submitted,
    transfers_active: row.transfers_active,
    payouts_active: row.payouts_active,
    requirements_due: row.requirements_due,
    disabled_reason: row.disabled_reason,
    synced_at: row.synced_at,
  }
}

Deno.serve(
  withSentry('stripe-connect', async (req) => {
    const origin = req.headers.get('origin') ?? ''
    const cors = corsHeaders(origin, 'POST, OPTIONS')
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    if (req.method !== 'POST') return json({ error: 'method' }, { status: 405, headers: cors })
    const webBase = WEB_BASE
    if (!webBase) {
      await reportError(new Error('stripe-connect: WEB_BASE_URL is not set'), {
        fn: 'stripe-connect',
      })
      return json({ error: 'not_configured' }, { status: 503, headers: cors })
    }

    try {
      const user = await requireUser(createSupabaseClient(req))
      const body = (await req.json().catch(() => ({}))) as { action?: string; client?: string }
      let row = await loadRow(user.id)

      switch (body.action) {
        case 'onboard': {
          if (!row) row = await createAccount(user, webBase)
          const link = await stripeFromEnv().v2<{ url: string; expires_at: string }>(
            'POST',
            'core/account_links',
            {
              account: row.stripe_account_id,
              use_case: {
                type: 'account_onboarding',
                account_onboarding: onboardingUrls(webBase, body.client),
              },
            }
          )
          return json(
            { url: link.url, expires_at: link.expires_at, ...publicRow(row) },
            { headers: cors }
          )
        }

        case 'status': {
          if (row) row = await syncRow(user.id, await retrieve(row.stripe_account_id))
          return json(publicRow(row), { headers: cors })
        }

        case 'dashboard': {
          if (!row?.details_submitted) {
            return json({ error: 'Finish payout setup first' }, { status: 409, headers: cors })
          }
          const link = await stripeFromEnv().v1<{ url: string }>(
            'POST',
            `accounts/${row.stripe_account_id}/login_links`
          )
          return json({ url: link.url }, { headers: cors })
        }

        default:
          return json(
            { error: 'action must be onboard, status or dashboard' },
            { status: 400, headers: cors }
          )
      }
    } catch (e) {
      if (e instanceof Response) return e
      if (e instanceof StripeError) {
        console.error('stripe-connect: Stripe error', e.status, e.code, e.message)
        await reportError(e, {
          fn: 'stripe-connect',
          tags: { stripe_status: String(e.status), stripe_code: e.code ?? undefined },
        })
        return json(
          { error: 'Payout provider error', code: e.code },
          { status: 502, headers: cors }
        )
      }
      console.error('stripe-connect:', e)
      await reportError(e, { fn: 'stripe-connect' })
      return json({ error: 'Internal error' }, { status: 500, headers: cors })
    }
  })
)
