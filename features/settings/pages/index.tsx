import { HeaderTitle } from '@/components/ui/header-title'
import { SettingsRow, SettingsSection } from '@/components/ui/settings-row'
import { useRouter } from 'expo-router'
import { ChevronLeft, LogOut } from 'lucide-react-native'
import React from 'react'
import { ScrollView, TouchableOpacity, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Colors } from 'react-native-ui-lib'

import { FeedbackSheet } from '../components/FeedbackSheet'
import LocationPicker from '../components/location-picker'
import { AccountCard, useConfirmSignOut } from '../components/profile-header'
import { ToggleControl } from '../components/toggle-accessory'
import { useEffectiveColorScheme } from '../hooks/effective-color-scheme'
import { SettingKey } from '../registry'
import { SettingsDisplay, SettingsLayoutSection } from '../types'
import { DEVELOPER_SECTION, SETTINGS_SECTIONS } from './consts'

// Room for the floating tab bar under the last section.
const TAB_BAR_CLEARANCE = 96
const BACK_SIZE = 32

/**
 * ITS-229: Settings as grouped cards of one row type (components/ui/settings-row.tsx), under a
 * compact account card. References are cited there and on AccountCard.
 */
export default function SettingsPage() {
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const scheme = useEffectiveColorScheme()
  const confirmSignOut = useConfirmSignOut()

  return (
    <>
      <View style={{ flex: 1, backgroundColor: Colors.$backgroundDefault }}>
        {/* Modal header: back, centred title, a spacer the back button's width. */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 16,
            paddingTop: insets.top + 12,
            paddingBottom: 8,
          }}
        >
          <TouchableOpacity
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={{ width: BACK_SIZE, height: BACK_SIZE, justifyContent: 'center' }}
          >
            <ChevronLeft size={24} color={Colors.$iconDefault} />
          </TouchableOpacity>
          <HeaderTitle style={{ flex: 1 }} caption="Profile" title="Settings" />
          <View style={{ width: BACK_SIZE }} />
        </View>

        <ScrollView
          // Re-render rows on theme change; their colours are read at render.
          key={scheme}
          contentContainerStyle={{
            gap: 22,
            paddingHorizontal: 16,
            paddingTop: 8,
            paddingBottom: insets.bottom + TAB_BAR_CLEARANCE,
          }}
        >
          <AccountCard />
          {Object.entries(SETTINGS_SECTIONS).map(([key, section]) => (
            <Section key={key} section={section} />
          ))}
          <SettingsSection>
            <SettingsRow
              Icon={LogOut}
              label="Sign out"
              tone="danger"
              chevron={false}
              onPress={confirmSignOut}
            />
          </SettingsSection>
          {DEVELOPER_SECTION ? <Section section={DEVELOPER_SECTION} /> : null}
        </ScrollView>
      </View>
      <FeedbackSheet />
    </>
  )
}

function Section({ section }: { section: SettingsLayoutSection }) {
  return (
    <SettingsSection label={section.label}>
      {Object.entries(section.items).map(([key, setting]) => (
        <Row key={key} setting={setting} />
      ))}
    </SettingsSection>
  )
}

function Row({ setting }: { setting: SettingsDisplay }) {
  const router = useRouter()
  if (setting.element) return <>{setting.element}</>
  const { Icon, label } = setting
  switch (setting.type) {
    case 'page': {
      const { route } = setting
      return route ? (
        <SettingsRow Icon={Icon} label={label} onPress={() => router.push(route as any)} />
      ) : null
    }
    case 'action':
      return <SettingsRow Icon={Icon} label={label} onPress={setting.onPress} />
    case 'toggle':
      return (
        <SettingsRow
          Icon={Icon}
          label={label}
          accessory={<ToggleControl settingKey={setting.key as SettingKey} display={setting} />}
        />
      )
    case 'custom':
      if (setting.key === 'location') {
        return (
          <LocationPicker
            renderTrigger={(open, city) => (
              <SettingsRow Icon={Icon} label={label} value={city ?? 'Not set'} onPress={open} />
            )}
          />
        )
      }
      return null
    default:
      return null
  }
}
