// Seller payout onboarding (ITS-149). Server side: supabase/functions/stripe-connect.
//
// Status comes from the `stripe-connect` function (which re-reads Stripe and syncs our
// seller_payment_accounts row); webhooks keep the row current between visits.
import { getSupabase } from '@/lib/store/client'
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
  return useQuery({
    queryKey: payoutKeys.status,
    queryFn: () => callConnect<PayoutStatus>('status'),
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
export function useStartPayoutOnboarding() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const res = await callConnect<PayoutStatus & { url: string }>('onboard')
      await openStripePage(res.url)
      return res
    },
    onSettled: () => qc.invalidateQueries({ queryKey: payoutKeys.status }),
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
