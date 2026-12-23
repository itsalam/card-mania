/**
 * Root index route.
 *
 * - Web: the app's home (search + Explore rows) — shadowbx.io's landing page is a separate
 *   static page (public/landing, ITS-238), so `/` here is the product for everyone (ITS-217)
 * - Native: immediately redirects to the authenticated app shell
 */
import WebHomePage from '@/features/web/WebHomePage'
import { Redirect } from 'expo-router'
import { Platform } from 'react-native'

export default function IndexRoute() {
  if (Platform.OS !== 'web') {
    return <Redirect href="/(tabs)" />
  }
  return <WebHomePage />
}
