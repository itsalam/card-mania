import Constants from 'expo-constants'

// The public website's origin, for share links (storefronts, posts). Set per build in
// app.config.js (extra.webOrigin: EXPO_PUBLIC_WEB_ORIGIN, else staging's webBaseUrl from
// supabase/environments.json).
export const WEB_ORIGIN: string =
  (Constants.expoConfig?.extra?.webOrigin as string | undefined) ?? 'https://shadowbx.app'
