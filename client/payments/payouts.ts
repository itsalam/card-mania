// Seller payout onboarding (ITS-149). Server side: supabase/functions/stripe-connect.
//
// Status comes from the `stripe-connect` function (which re-reads Stripe and syncs our
// seller_payment_accounts row); webhooks keep the row current between visits.
import { getSupabase } from '@/lib/store/client'
import { useUserStore } from '@/lib/store/useUserStore'
import type { SupabaseClient } from '@supabase/supabase-js'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { Alert, Platform } from 'react-native'

export type PayoutState = 'not_started' | 'incomplete' | 'restricted' | 'ready'

export type PayoutStatus = {
  status: PayoutState
  details_submitted?: boolean
  transfers_active?: boolean
  payouts_active?: boolean
  requirements_due?: string[]
  disabled_reason?: string | null
  synced_at?: string | null
}

export const payoutKeys = {
  status: ['payouts', 'status'] as const,
}

/** Error raised by the sale gate when the seller hasn't finished payout setup. */
export const SELLER_PAYOUTS_REQUIRED = 'SELLER_PAYOUTS_REQUIRED'

export function isPayoutsRequiredError(error: unknown): boolean {
  const message =
    typeof error === 'object' && error && 'message' in error
      ? String((error as { message: unknown }).message)
      : String(error ?? '')
  return message.includes(SELLER_PAYOUTS_REQUIRED)
}

/**
 * Shown when a sale is blocked by the payout gate. Sellers get a shortcut to payout setup;
 * a buyer accepting a counter-offer is told the seller has to finish setup first.
 */
export function promptPayoutSetup(role: 'seller' | 'buyer') {
  const open = () =>
    router.push(Platform.OS === 'web' ? '/settings/payouts' : '/(tabs)/profile/payouts')
  if (role === 'buyer') {
    const msg =
      'The seller needs to finish setting up payouts before this sale can go ahead. Try again later.'
    if (Platform.OS === 'web') window.alert(msg)
    else Alert.alert('Seller isn’t ready yet', msg)
    return
  }
  const title = 'Set up payouts to sell'
  const msg =
    'Add your details and a bank account with Stripe before accepting offers. It takes a few minutes.'
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${msg}`)) open()
    return
  }
  Alert.alert(title, msg, [
    { text: 'Not now', style: 'cancel' },
    { text: 'Set up payouts', onPress: open },
  ])
}

async function callConnect<T>(action: 'onboard' | 'status' | 'dashboard'): Promise<T> {
  const { data, error } = await getSupabase().functions.invoke('stripe-connect', {
    body: { action },
  })
  if (error) throw error
  return data as T
}

export function usePayoutStatus() {
  const qc = useQueryClient()
  return useQuery({
    queryKey: payoutKeys.status,
    queryFn: async () => {
      const status = await callConnect<PayoutStatus>('status')
      // `status` re-syncs our row from Stripe, so the Home nudge should re-read it.
      qc.invalidateQueries({ queryKey: ['payouts', 'account-row'] })
      return status
    },
    staleTime: 30_000,
  })
}

async function openStripePage(url: string) {
  if (Platform.OS === 'web') {
    // Stripe returns to /settings/payouts?status=return when done.
    window.location.assign(url)
    return
  }
  // Hosted page in an in-app browser; status is re-read when it closes.
  await WebBrowser.openBrowserAsync(url, {
    presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
  })
}

/**
 * Starts (or continues) Stripe-hosted onboarding. One-time commit action: the button shows a
 * pending state while the link is created, and the status is refreshed after the page closes.
 */
/**
 * Creates an onboarding link and opens Stripe. On native it resolves when the in-app browser
 * closes; on web the page navigates away to Stripe, which returns to /settings/payouts.
 */
export async function startPayoutOnboarding() {
  const res = await callConnect<PayoutStatus & { url: string }>('onboard')
  await openStripePage(res.url)
  return res
}

export function useStartPayoutOnboarding() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: startPayoutOnboarding,
    onSettled: () => qc.invalidateQueries({ queryKey: ['payouts'] }),
  })
}

/** Opens the seller's Stripe Express dashboard (payout history, bank details). */
export function useOpenPayoutDashboard() {
  return useMutation({
    mutationFn: async () => {
      const { url } = await callConnect<{ url: string }>('dashboard')
      await openStripePage(url)
    },
  })
}

// ── Home nudge (ITS-149) ──────────────────────────────────────────────────────────────────
// Sellers with cards listed for sale who haven't finished payout setup get a card on Home.
// Reads our own synced row (RLS: own row only) rather than calling Stripe on every Home load;
// webhooks and the Payouts screen keep it current.

type PayoutRow = {
  details_submitted: boolean
  transfers_active: boolean
  payouts_active: boolean
  disabled_reason: string | null
}

export function usePayoutSetupNudge() {
  const userId = useUserStore((s) => s.user?.id)

  const listed = useQuery({
    queryKey: ['payouts', 'listed-count', userId],
    enabled: Boolean(userId),
    staleTime: 60_000,
    queryFn: async () => {
      // Listings live in storefront collections (ITS-134); count rows with stock left.
      const { count, error } = await getSupabase()
        .from('collection_items')
        .select('id, collections!collection_items_collection_id_fkey!inner(is_storefront)', {
          count: 'exact',
          head: true,
        })
        .eq('user_id', userId!)
        .eq('collections.is_storefront', true)
        .gt('quantity', 0)
      if (error) throw error
      return count ?? 0
    },
  })

  const account = useQuery({
    queryKey: ['payouts', 'account-row', userId],
    enabled: Boolean(userId) && (listed.data ?? 0) > 0,
    staleTime: 60_000,
    queryFn: async () => {
      // seller_payment_accounts is new (ITS-149); the generated types pick it up on the next
      // staging deploy (db:types), so read it untyped until then.
      const { data, error } = await (getSupabase() as unknown as SupabaseClient)
        .from('seller_payment_accounts')
        .select('details_submitted, transfers_active, payouts_active, disabled_reason')
        .eq('user_id', userId!)
        .maybeSingle()
      if (error) throw error
      return data as PayoutRow | null
    },
  })

  const listedCount = listed.data ?? 0
  const row = account.data
  const state: PayoutState | null =
    listedCount === 0 || account.isLoading || account.isError
      ? null
      : !row
        ? 'not_started'
        : row.details_submitted && row.transfers_active && row.payouts_active
          ? 'ready'
          : row.disabled_reason
            ? 'restricted'
            : 'incomplete'

  return { show: state !== null && state !== 'ready', state, listedCount }
}
