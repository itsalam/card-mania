import Logo from '@/assets/brand/shadowbx-logo.svg'
import { useUnreadCount } from '@/client/notifications'
import { Text } from '@/components/ui/text/base-text'
import { OnboardingTarget } from '@/features/onboarding'
import { useRouter } from 'expo-router'
import { Bell, SettingsIcon } from 'lucide-react-native'
import React, { ReactNode } from 'react'
import { StyleSheet, TouchableOpacity, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'

export const BRAND_BAR_HEIGHT = 52
const LOGO_SIZE = 34
export const BRAND_BAR_BUTTON_SIZE = 40

/** The outlined, translucent round button (CLAUDE.md toggle colours). Read at render for theming. */
export function roundButtonColors() {
  return {
    backgroundColor: Colors.rgba(Colors.$backgroundDefault, 0.92),
    borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
  }
}

/**
 * The ShadowBx logo bar from the adjusted Master File mockup (ITS-169/170): mark + wordmark on
 * the left, notifications and settings on the right. On every main tab except Profile, where the
 * profile itself is the header.
 *
 * `trailing` adds buttons after settings (Home's search). `tourTargets` wraps the settings button
 * in the onboarding tour's target; only one mounted screen may do that (Home), since tab screens
 * stay mounted and the last registered target would win.
 */
export function BrandBar({
  trailing,
  tourTargets = false,
}: {
  trailing?: ReactNode
  tourTargets?: boolean
}) {
  const router = useRouter()
  const { data: unreadCount = 0 } = useUnreadCount()

  const settings = (
    <TouchableOpacity
      onPress={() => router.push('/(tabs)/profile/settings')}
      accessibilityLabel="Open settings"
      style={[styles.roundButton, roundButtonColors()]}
    >
      <SettingsIcon size={18} color={Colors.$iconDefault} />
    </TouchableOpacity>
  )

  return (
    <View style={styles.row}>
      <View style={styles.brand} accessibilityRole="header" accessibilityLabel="ShadowBx">
        <Logo width={LOGO_SIZE} height={LOGO_SIZE} />
        <Text style={styles.wordmark} numberOfLines={1}>
          ShadowBx
        </Text>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity
          onPress={() => router.push('/(tabs)/notifications')}
          accessibilityLabel={
            unreadCount > 0 ? `Open notifications, ${unreadCount} unread` : 'Open notifications'
          }
          style={[styles.roundButton, roundButtonColors()]}
        >
          <View>
            <Bell size={18} color={Colors.$iconDefault} />
            {unreadCount > 0 && (
              <View style={[styles.dot, { backgroundColor: Colors.$backgroundPrimaryHeavy }]}>
                <Text style={[styles.dotText, { color: Colors.$textOnFill }]}>
                  {unreadCount > 99 ? '99+' : unreadCount}
                </Text>
              </View>
            )}
          </View>
        </TouchableOpacity>
        {tourTargets ? (
          <OnboardingTarget id="settings-icon">{settings}</OnboardingTarget>
        ) : (
          settings
        )}
        {trailing}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 8,
    height: BRAND_BAR_HEIGHT,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  // iOS ignores fontWeight on custom fonts: the weight is in the family name.
  wordmark: {
    fontFamily: 'Montserrat_700Bold',
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.2,
  },
  actions: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 8 },
  roundButton: {
    width: BRAND_BAR_BUTTON_SIZE,
    height: BRAND_BAR_BUTTON_SIZE,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    top: -4,
    right: -6,
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  dotText: { fontSize: 9, fontWeight: '700', lineHeight: 11 },
})
