import { useFeedbackSheet } from '@/client/feedback'
import { PhotoStorageSettingsRow } from '@/components/storage/upload-usage'
import { createElement } from 'react'
import { useOnboardingStore } from '@/features/onboarding'
import { router } from 'expo-router'
import { SettingsLayoutSection } from '@/features/settings/types'
import {
  Bell,
  MessageSquareWarning,
  MapPin,
  MessageCircle,
  Monitor,
  Moon,
  PersonStanding,
  HardDrive,
  Route,
  ShieldBan,
  Square,
  SquareDashed,
  Sun,
  SunMoon,
  UserPen,
  Truck,
  Wallet,
} from 'lucide-react-native'

export const SETTINGS_SECTIONS: Record<string, SettingsLayoutSection> = {
  general: {
    label: 'General & Local info',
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
          {
            Icon: Sun,
            value: 'light',
          },
          {
            Icon: Moon,
            value: 'dark',
          },
          {
            Icon: Monitor,
            value: 'system',
          },
        ],
      },
      account: {
        key: 'account-settings',
        label: 'Account Settings',
        type: 'page',
        Icon: PersonStanding,
        page: {
          label: 'Account Settings',
          items: {},
        },
      },
      profile: {
        key: 'profile-settings',
        label: 'Public Profile Settings',
        type: 'page',
        Icon: UserPen,
        route: '/(tabs)/profile/edit',
        page: {
          label: 'Profile Settings',
          items: {},
        },
      },
    },
  },
  buying: {
    label: 'Buying',
    items: {
      addresses: {
        key: 'shipping-addresses',
        label: 'Shipping Addresses',
        type: 'page',
        Icon: Truck,
        route: '/(tabs)/profile/addresses',
        page: {
          label: 'Shipping Addresses',
          items: {},
        },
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
  selling: {
    label: 'Selling',
    items: {
      payouts: {
        key: 'payout-settings',
        label: 'Payouts',
        type: 'page',
        Icon: Wallet,
        route: '/(tabs)/profile/payouts',
        page: {
          label: 'Payouts',
          items: {},
        },
      },
    },
  },
  onboarding: {
    label: 'Help & Onboarding',
    items: {
      replayTour: {
        key: 'replay-onboarding',
        label: 'Replay App Tour',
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
        label: 'Send Feedback',
        type: 'action',
        Icon: MessageSquareWarning,
        onPress: () => useFeedbackSheet.getState().open(),
      },
    },
  },
  ...(process.env.NODE_ENV !== 'production'
    ? {
        developer: {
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
        },
      }
    : {}),
  social: {
    label: 'Socials and Interactions',
    items: {
      messages: {
        key: 'message-settings',
        label: 'Messages',
        type: 'page',
        Icon: MessageCircle,
        page: {
          label: 'Account Settings',
          items: {},
        },
      },
      notifications: {
        key: 'notification-settings',
        label: 'Notifications',
        type: 'page',
        Icon: Bell,
        route: '/(tabs)/profile/notification-settings',
        page: {
          label: 'Notifications',
          items: {},
        },
      },
      blocked: {
        key: 'blocked-list',
        label: 'Blocked',
        type: 'page',
        Icon: ShieldBan,
        page: {
          label: 'Account Settings',
          items: {},
        },
      },
    },
  },
}
