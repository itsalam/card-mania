import { useFeedbackSheet } from '@/client/feedback'
import { PhotoStorageSettingsRow } from '@/components/storage/upload-usage'
import { useOnboardingStore } from '@/features/onboarding'
import { SettingsLayoutSection } from '@/features/settings/types'
import { router } from 'expo-router'
import {
  Bell,
  HardDrive,
  MapPin,
  MessageSquareWarning,
  Monitor,
  Moon,
  Route,
  Square,
  SquareDashed,
  Sun,
  SunMoon,
  CreditCard,
  Truck,
  Wallet,
} from 'lucide-react-native'
import { createElement } from 'react'

// ITS-229: sections in the order they show. Placeholder rows that led to empty pages (Account
// Settings, Messages, Blocked) are gone until those pages exist; the profile is edited from the
// account card at the top. Sign out is drawn by the page, after these and before Developer.
export const SETTINGS_SECTIONS: Record<string, SettingsLayoutSection> = {
  preferences: {
    label: 'Preferences',
    items: {
      location: {
        label: 'Location',
        type: 'custom',
        Icon: MapPin,
        key: 'location',
      },
      themeMode: {
        key: 'themeMode',
        label: 'Theme',
        type: 'toggle',
        Icon: SunMoon,
        values: [
          { Icon: Sun, value: 'light' },
          { Icon: Moon, value: 'dark' },
          { Icon: Monitor, value: 'system' },
        ],
      },
    },
  },
  trading: {
    label: 'Buying & selling',
    items: {
      addresses: {
        key: 'shipping-addresses',
        label: 'Shipping addresses',
        type: 'page',
        Icon: Truck,
        route: '/(tabs)/profile/addresses',
        page: { label: 'Shipping addresses', items: {} },
      },
      // ITS-148 part 3: cards saved at checkout.
      paymentMethods: {
        key: 'payment-methods',
        label: 'Payment methods',
        type: 'page',
        Icon: CreditCard,
        route: '/(tabs)/profile/payment-methods',
        page: { label: 'Payment methods', items: {} },
      },
      payouts: {
        key: 'payout-settings',
        label: 'Payouts',
        type: 'page',
        Icon: Wallet,
        route: '/(tabs)/profile/payouts',
        page: { label: 'Payouts', items: {} },
      },
    },
  },
  // ITS-101: how much of their upload storage someone has used.
  storage: {
    label: 'Storage',
    items: {
      photoStorage: {
        key: 'photo-storage',
        label: 'Photo storage',
        type: 'custom',
        Icon: HardDrive,
        element: createElement(PhotoStorageSettingsRow),
      },
    },
  },
  social: {
    label: 'Notifications & social',
    items: {
      notifications: {
        key: 'notification-settings',
        label: 'Notifications',
        type: 'page',
        Icon: Bell,
        route: '/(tabs)/profile/notification-settings',
        page: { label: 'Notifications', items: {} },
      },
    },
  },
  help: {
    label: 'Help',
    items: {
      replayTour: {
        key: 'replay-onboarding',
        label: 'Replay app tour',
        type: 'action',
        Icon: Route,
        onPress: () => {
          router.navigate('/(tabs)')
          setTimeout(() => useOnboardingStore.getState().start(), 400)
        },
      },
      // ITS-179: bug reports and ideas, triaged in the admin console.
      feedback: {
        key: 'send-feedback',
        label: 'Send feedback',
        type: 'action',
        Icon: MessageSquareWarning,
        onPress: () => useFeedbackSheet.getState().open(),
      },
    },
  },
}

/** Dev builds only, shown last. */
export const DEVELOPER_SECTION: SettingsLayoutSection | null =
  process.env.NODE_ENV !== 'production'
    ? {
        label: 'Developer',
        items: {
          cardBorders: {
            key: 'cardBorders',
            label: 'Card borders',
            type: 'toggle',
            Icon: Square,
            values: [
              { Icon: Square, value: 'on' },
              { Icon: SquareDashed, value: 'off' },
            ],
          },
        },
      }
    : null
