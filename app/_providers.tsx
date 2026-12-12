import { getCachedPrefetchEnabled, prefetchSuggestions } from '@/client/price-charting'
import * as Sentry from '@sentry/react-native'
import { sentryUser } from '@/lib/sentry/config'
import { prefetchTabData } from '@/lib/prefetch/tabs'
import { ToastProvider } from '@/components/Toast'
import ThemeProvider from '@/components/ui/theme'
import { usePushRegistration } from '@/features/notifications/use-push-notifications'
import { useOfferRealtime } from '@/features/offers/use-offer-realtime'
import { OnboardingProvider } from '@/features/onboarding'
import { SettingsProvider } from '@/features/settings'
import { asyncStorageLocalAdapter } from '@/features/settings/adapters/local-adapter'
import { reactNativeSystemAdapter } from '@/features/settings/adapters/system-adapter'
import { StoreProvider } from '@/lib/store/provider'
import { AuthStatus, useUserStore } from '@/lib/store/useUserStore'
import { Session } from '@supabase/supabase-js'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import Constants from 'expo-constants'
import { StripeRoot } from '@/features/checkout/StripeRoot'
import React, { useEffect, useRef } from 'react'
import { InteractionManager, Platform } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { KeyboardProvider } from 'react-native-keyboard-controller'
import { getSupabase, signalClientReady } from '../lib/store/client'
const qc = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      retryDelay: (attempt) => Math.min(500 * 2 ** attempt, 5000),
    },
  },
})

export function getEnvFingerprint() {
  return Constants.expoConfig?.extra?.supabaseUrl
}

export default function Providers({ children }: { children: React.ReactNode }) {
  const envFingerprint = getEnvFingerprint()
  const prevEnv = useRef<string | null>(null)

  useEffect(() => {
    if (prevEnv.current && prevEnv.current !== envFingerprint) {
      qc.clear()
    }
    prevEnv.current = envFingerprint ?? null
  }, [envFingerprint])

  const { setAuth, setStatus } = useUserStore.getState()
  const subOnce = useRef(false)
  // undefined until the first auth event; then the signed-in user's id, or null.
  const lastUserId = useRef<string | null | undefined>(undefined)

  useIsomorphicLayoutEffect(() => {
    const updateStatus = async (session: Session | null) => {
      // Errors carry the signed-in user's id (id only), cleared on sign-out (ITS-210).
      Sentry.setUser(sentryUser(session))
      await setAuth(session ?? null)
      setStatus(session ? AuthStatus.AUTHENTICATED : AuthStatus.IDLE)
    }
    if (subOnce.current) return // guard against dev double-mount
    subOnce.current = true

    // 1) Load current session on mount
    const GETSESSION_TIMEOUT_MS = 8_000
    ;(async () => {
      setStatus('loading')
      console.log('[Auth] calling getSession')
      try {
        const result = await Promise.race([
          getSupabase().auth.getSession(),
          new Promise<never>((_, reject) =>
            setTimeout(
              () => reject(new Error('getSession timed out — Supabase project may be paused')),
              GETSESSION_TIMEOUT_MS
            )
          ),
        ])
        const {
          data: { session },
          error,
        } = result
        console.log('[Auth] getSession completed', { hasSession: !!session, error })
        if (error) setStatus('error')
        await updateStatus(session)
      } catch (e: any) {
        console.warn('[Auth] getSession failed:', e?.message)
        await updateStatus(null)
      } finally {
        // Unblock all queued PostgREST/RPC calls — always release even on error/throw.
        signalClientReady()
      }
    })()

    // 2) Subscribe to future auth changes — must stay alive for the app lifetime.
    // Workaround for supabase-js deadlock bug: _notifyAllSubscribers is called while
    // the auth lock is held (during token refresh). If the callback awaits any Supabase
    // call (e.g. a DB query via loadProfile), that call tries to re-acquire the same
    // lock → deadlock. Deferring with setTimeout(0) lets the lock release first.
    const { data: sub } = getSupabase().auth.onAuthStateChange((_event, session) => {
      setTimeout(() => {
        // Cached queries (offers, orders, collections…) belong to whoever was signed in, and
        // several keys don't carry the user id: drop them when the user changes so the next
        // account never sees the previous one's data, even within a query's staleTime.
        const nextUserId = session?.user?.id ?? null
        if (lastUserId.current !== undefined && lastUserId.current !== nextUserId) qc.clear()
        lastUserId.current = nextUserId
        updateStatus(session).catch(console.error)
      }, 0)
    })

    return () => {
      sub.subscription.unsubscribe()
    }
  }, [])

  return (
    <QueryClientProvider client={qc}>
      <KeyboardProvider>
        <SettingsProvider
          localAdapter={asyncStorageLocalAdapter}
          systemAdapter={reactNativeSystemAdapter}
          remoteEnabled={false}
        >
          <ThemeProvider>
            <StoreProvider>
              <GestureHandlerRootView>
                <ToastProvider>
                  {/* ITS-148: the Payment Sheet on the checkout screen. */}
                  <StripeRoot>
                    <OnboardingProvider />
                    <OfferRealtimeProvider />
                    <PushRegistrationProvider />
                    <SearchPrefetchProvider />
                    <TabPrefetchProvider />
                    {children}
                  </StripeRoot>
                </ToastProvider>
              </GestureHandlerRootView>
            </StoreProvider>
            {/* <StatusBar style={isDarkColorScheme ? 'light' : 'dark'} /> */}
          </ThemeProvider>
        </SettingsProvider>
      </KeyboardProvider>
    </QueryClientProvider>
  )
}

function OfferRealtimeProvider() {
  useOfferRealtime()
  return null
}

function PushRegistrationProvider() {
  usePushRegistration()
  return null
}

// ITS-103: once a real (non-anonymous) user is signed in, warm each tab's first screen of data
// so the first visit to a tab paints from cache. Runs once per signed-in user (cold start with a
// saved session, or a fresh sign-in), after the home screen's own work, and never blocks it.
function TabPrefetchProvider() {
  const status = useUserStore((s) => s.status)
  const userId = useUserStore((s) => (s.user && !s.user.is_anonymous ? s.user.id : null))
  const prefetchedFor = useRef<string | null>(null)

  useEffect(() => {
    if (status !== 'authenticated' || !userId || prefetchedFor.current === userId) return
    const task = InteractionManager.runAfterInteractions(() => {
      // Marked here, not before scheduling: a cancelled task (status flicker) must not count.
      prefetchedFor.current = userId
      prefetchTabData(qc).catch(() => {})
    })
    return () => task.cancel()
  }, [status, userId])

  return null
}

function SearchPrefetchProvider() {
  const { status } = useUserStore()
  const hasRun = useRef(false)

  useEffect(() => {
    // Guard on 'authenticated' specifically: 'idle' is the initial store value
    // (before getSession() even starts), so guarding on !== 'loading' still
    // fires on the first render before the Supabase client has loaded its
    // session from AsyncStorage. 'authenticated' is only set after setAuth +
    // loadProfile both complete, meaning PostgREST has already made a
    // successful query and the client is provably ready.
    if (status !== 'authenticated') return
    if (hasRun.current) return
    hasRun.current = true
    ;(async () => {
      try {
        // Bypass the Supabase JS client for this read — the client's token-refresh
        // lock can block PostgREST queries fired immediately after auth settles.
        // search_config has USING (true) RLS so the anon key is sufficient.
        const supabaseUrl = Constants.expoConfig?.extra?.supabaseUrl as string
        const supabaseKey = Constants.expoConfig?.extra?.supabaseKey as string
        const res = await fetch(
          `${supabaseUrl}/rest/v1/search_config?id=eq.1&select=suggestion_queries,suggestion_query_idx,prefetch_enabled`,
          { headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` } }
        )
        if (!res.ok) {
          console.warn('[SearchPrefetch] search_config fetch failed:', res.status)
          return
        }
        const [data] = (await res.json()) as [
          | {
              suggestion_queries: string[]
              suggestion_query_idx: number
              prefetch_enabled: boolean
            }
          | undefined,
        ]
        if (!data) {
          console.warn('[SearchPrefetch] search_config row missing')
          return
        }

        const cachedEnabled = await getCachedPrefetchEnabled()

        if (!cachedEnabled && !data.prefetch_enabled) return

        const q =
          data.suggestion_queries[data.suggestion_query_idx] ?? data.suggestion_queries[0] ?? ''

        // Seed the search-bar placeholder immediately — useSuggestionQuery() reads
        // this same cache key, so the placeholder shows before the Supabase client
        // would have finished its own query.
        qc.setQueryData(['search-config-suggestion'], {
          suggestion_queries: data.suggestion_queries,
          suggestion_query_idx: data.suggestion_query_idx,
        })

        await prefetchSuggestions(qc, q)
      } catch (err: any) {
        console.warn('[SearchPrefetch] error:', err?.message ?? err)
      }
    })()
  }, [status])

  return null
}

const useIsomorphicLayoutEffect =
  Platform.OS === 'web' && typeof window === 'undefined' ? React.useEffect : React.useLayoutEffect
