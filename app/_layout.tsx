import { Stack } from 'expo-router/stack'
import * as SplashScreen from 'expo-splash-screen'

import '@/components/icons'
import '@/components/nativewind-svg'
import '../global.css'

import { usePushResponseObserver } from '@/features/notifications/use-push-notifications'
import { OnboardingOverlay } from '@/features/onboarding'
import { PortalHost } from '@rn-primitives/portal'
import * as Sentry from '@sentry/react-native'
import { supabaseIntegration } from '@sentry/core'
import { getSupabase } from '@/lib/store/client'
import { parseSampleRate, sentryEnvironment } from '@/lib/sentry/config'
import {
  scrubSupabaseBreadcrumb,
  scrubSupabaseEvent,
  scrubSupabaseSpanOnStart,
} from '@/lib/sentry/supabase-scrub'
import { isRunningInExpoGo } from 'expo'
import Constants from 'expo-constants'
import { useNavigationContainerRef } from 'expo-router'
import { sheetSafeAreaLayout } from '@/lib/navigation/sheet-safe-area'
import React from 'react'
import { Platform } from 'react-native'
import 'react-native-get-random-values'
import { configureReanimatedLogger, ReanimatedLogLevel } from 'react-native-reanimated'
import Providers from './_providers'
require('react-native-ui-lib/config').setConfig({ appScheme: 'default' })

const navigationIntegration = Sentry.reactNavigationIntegration({
  enableTimeToInitialDisplay: !isRunningInExpoGo(),
})

Sentry.init({
  dsn: Constants.expoConfig?.extra?.sentryDSN,
  tracesSampleRate: parseSampleRate(Constants.expoConfig?.extra?.sentrySampleRate),
  // ITS-237: dev bundles report as development (still sent, so they can be filtered out),
  // TestFlight/preview builds as staging, and only the production profile as production.
  environment: sentryEnvironment({
    isDev: __DEV__,
    buildProfile: Constants.expoConfig?.extra?.sentryBuildProfile,
  }),
  integrations: [
    navigationIntegration,
    // ITS-210: Supabase queries and auth calls become spans, failed ones become errors, and
    // recent queries are breadcrumbs on a crash. It patches the client's prototypes, so it
    // also covers a client initSupabase() rebuilds later.
    supabaseIntegration({ supabaseClient: getSupabase() }),
  ],
  // The integration records filter values and insert/update bodies; keep the table, operation
  // and column names, drop the values (ITS-210).
  beforeBreadcrumb: scrubSupabaseBreadcrumb,
  beforeSend: scrubSupabaseEvent,
  beforeSendTransaction: scrubSupabaseEvent,
  enableNativeFramesTracking: !isRunningInExpoGo(),

  // Sent from dev too, labelled `development` above.
  enabled: true,
  // debug: true,
})
Sentry.getClient()?.on('spanStart', scrubSupabaseSpanOnStart)

export {
  // Catch any errors thrown by the Layout component.
  ErrorBoundary,
} from 'expo-router'

// This is the default configuration
configureReanimatedLogger({
  level: ReanimatedLogLevel.warn,
  strict: false, // Reanimated runs in strict mode by default
})

// Set the animation options. This is optional.
SplashScreen.setOptions({
  duration: 1000,
  fade: true,
})

SplashScreen.preventAutoHideAsync()

// When EXPO_PUBLIC_STORYBOOK=true, bypass the app and render the Storybook UI.
// The conditional require keeps the storybook bundle out of production.
if (process.env.EXPO_PUBLIC_STORYBOOK === 'true') {
  const StorybookUIRoot = require('../.storybook/index').default
  module.exports = { default: StorybookUIRoot }
}

export default Sentry.wrap(function RootLayout() {
  const ref = useNavigationContainerRef()
  React.useEffect(() => {
    if (ref) {
      navigationIntegration.registerNavigationContainer(ref)
    }
  }, [ref])

  return (
    <Providers>
      <Stack
        screenLayout={sheetSafeAreaLayout}
        screenOptions={{
          headerShown: false,
          animation: 'fade',
          animationDuration: 150,
          presentation: 'modal',
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false, animation: 'fade' }} />
        <Stack.Screen
          name="cards/[card]"
          options={{
            presentation: Platform.OS === 'android' ? 'transparentModal' : 'transparentModal',
            headerShown: false,
            animation: 'fade',
            contentStyle: { backgroundColor: 'transparent' },
            // The footer's own DraggableFooter sheet uses a vertical pan (drag down to collapse,
            // drag up to expand). Without this, that same downward drag was ALSO being claimed by
            // the native stack's own swipe-to-dismiss gesture on this modal screen — dragging down
            // on the pinned bar or the sheet's thumb closed the whole screen instead of just
            // collapsing the footer. Disabling it here leaves dismissal to explicit UI (back
            // button, etc.) and gives the footer's pan gesture exclusive control of vertical drags.
            gestureEnabled: false,
          }}
        />
        <Stack.Screen
          name="cards/[card]/add-to-collection"
          options={{
            presentation: Platform.OS === 'android' ? 'transparentModal' : 'transparentModal',
            headerShown: false,
            animation: 'fade',
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
        <Stack.Screen
          name="cart"
          options={{
            presentation: 'transparentModal',
            headerShown: false,
            animation: 'none',
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
        {/* ITS-148: a full screen, not a sheet; Stripe's Payment Sheet opens over it. A modal
            kind, not 'card': Buy Now opens it from the post, itself a modal, and on iOS a card
            pushed from a modal lands underneath it. */}
        <Stack.Screen
          name="checkout/[offerId]"
          options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }}
        />
        <Stack.Screen name="+not-found" />
      </Stack>
      <PushResponseObserver />
      <PortalHost />
      <OnboardingOverlay />
    </Providers>
  )
})

// Inside Providers (needs the QueryClient) and after the Stack so a cold-start push tap is
// replayed once the navigator is mounted.
function PushResponseObserver() {
  usePushResponseObserver()
  return null
}
