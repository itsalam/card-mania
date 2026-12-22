const fs = require('fs')
const environments = require('./supabase/environments.json')

// Android push needs a Firebase config (FCM v1). Keep it out of git: EAS builds get it from a
// file env var (GOOGLE_SERVICES_JSON); local builds read ./google-services.json if present.
// Without one the app still builds — Android just can't obtain a push token.
const googleServicesFile =
  process.env.GOOGLE_SERVICES_JSON ??
  (fs.existsSync('google-services.json') ? './google-services.json' : undefined)

const config = {
  expo: {
    name: 'ShadowBx',
    slug: 'card-mania',
    version: '1.0.0',
    orientation: 'portrait',
    icon: './assets/brand/shadowbx-icon.png',
    scheme: 'cardmania',
    userInterfaceStyle: 'automatic',
    newArchEnabled: true,
    ios: {
      supportsTablet: true,
      bundleIdentifier: 'com.smoodee.cardmania',
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
      },
    },
    android: {
      adaptiveIcon: {
        foregroundImage: './assets/brand/shadowbx-adaptive-foreground.png',
        backgroundColor: '#5f3383',
      },
      edgeToEdgeEnabled: true,
      package: 'com.smoodee.cardmania',
      ...(googleServicesFile ? { googleServicesFile } : {}),
    },
    web: {
      bundler: 'metro',
      favicon: './assets/brand/shadowbx-favicon.png',
    },
    plugins: [
      'expo-router',
      // 'expo-image',
      [
        'expo-splash-screen',
        {
          image: './assets/brand/shadowbx-splash.png',
          imageWidth: 140,
          resizeMode: 'contain',
          backgroundColor: '#3b1858',
        },
      ],
      'expo-asset',
      [
        'expo-build-properties',
        {
          ios: {
            newArchEnabled: true,
          },
          android: {
            newArchEnabled: true,
          },
        },
      ],
      'expo-font',
      'expo-web-browser',
      // ITS-148: Payment Sheet. Card only for now; Apple/Google Pay need a merchant id first.
      ['@stripe/stripe-react-native', { enableGooglePay: false }],
      [
        'expo-notifications',
        {
          color: '#0C0C0C',
          // aps-environment: store-distributed builds (EAS preview / production → TestFlight /
          // App Store) talk to the production APNs gateway; dev-client and local builds to the
          // sandbox. The plugin defaults to 'development' for everything.
          mode:
            process.env.EAS_BUILD_PROFILE && process.env.EAS_BUILD_PROFILE !== 'development'
              ? 'production'
              : 'development',
        },
      ],
      [
        'expo-image-picker',
        {
          photosPermission:
            'ShadowBx uses your photo library to attach photos to your collection items.',
          cameraPermission: 'ShadowBx uses your camera to take photos of your collection items.',
        },
      ],
      [
        '@sentry/react-native/expo',
        {
          url: 'https://sentry.io/',
          project: 'card-mania',
          organization: 'vincent-lam-i6',
        },
      ],
    ],
    experiments: {
      typedRoutes: true,
    },
    extra: {
      router: {},
      eas: {
        projectId: '7cb44e39-440b-46be-b799-ba4b345ed43c',
      },
      sentryDSN:
        'https://6ece37dd94482fb17a990e2a444d190a@o4511347914637312.ingest.us.sentry.io/4511347916668928',
      // ITS-237: the app labels Sentry events from the EAS profile (lib/sentry/config.ts) and
      // reads the traces sample rate from here; both were missing, so every release build
      // reported as "production" at a 100% sample rate.
      sentryBuildProfile: process.env.EAS_BUILD_PROFILE ?? null,
      sentrySampleRate: process.env.EXPO_PUBLIC_SENTRY_SAMPLE_RATE ?? null,
      // .env.local (EXPO_PUBLIC_SUPABASE_URL/KEY) wins when present — e.g. pointing local
      // dev at `supabase start`'s local instance — falling back to the hosted staging project
      // (supabase/environments.json; there is no production project yet) for builds
      // (EAS preview/beta/production profiles) that don't carry a .env.local.
      supabaseUrl:
        process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://zijgqgpwmqrgnzcictcb.supabase.co',
      supabaseKey:
        process.env.EXPO_PUBLIC_SUPABASE_KEY ?? 'sb_publishable_pA4yv9B6SuKYjzKlIvnDDw_3R9J1ATm',
      // The website share links point at (storefronts, posts). Set EXPO_PUBLIC_WEB_ORIGIN when a
      // build talks to another backend; it defaults to staging's site (environments.json).
      webOrigin: process.env.EXPO_PUBLIC_WEB_ORIGIN ?? environments.staging.webBaseUrl,
    },
    runtimeVersion: {
      policy: 'appVersion',
    },
    updates: {
      url: 'https://u.expo.dev/7cb44e39-440b-46be-b799-ba4b345ed43c',
    },
  },
}

module.exports = () => config
