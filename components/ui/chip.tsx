import { Text } from '@/components/ui/text/base-text'
import React from 'react'
import { Pressable } from 'react-native'
import { Colors, TouchableOpacity } from 'react-native-ui-lib'

/**
 * A selectable pill (category, grade and filter pickers). Toggle convention (CLAUDE.md): bordered
 * pill, translucent tinted active state.
 */
export function Chip({
  label,
  active,
  onPress,
  disabled,
  accessibilityLabel,
  inSheet,
}: {
  label: string
  active: boolean
  onPress: () => void
  disabled?: boolean
  accessibilityLabel?: string
  /**
   * Inside a bottom sheet (components/ui/modal.tsx), whose drag gesture swallows Pressable taps:
   * use ui-lib's TouchableOpacity instead.
   */
  inSheet?: boolean
}) {
  // Pressable, not TouchableOpacity, elsewhere: picking a chip re-renders the row mid-press,
  // which left TouchableOpacity's fade stuck half-way. A static style: NativeWind's Pressable
  // drops style functions.
  const Touchable = inSheet ? TouchableOpacity : Pressable
  return (
    <Touchable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: active, disabled }}
      style={{
        borderRadius: 999,
        borderWidth: 1,
        borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
        backgroundColor: active
          ? Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.35)
          : Colors.rgba(Colors.$backgroundDefault, 0.92),
        paddingHorizontal: 12,
        paddingVertical: 6,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Text variant="small" style={{ color: active ? Colors.$textDefault : Colors.$textNeutral }}>
        {label}
      </Text>
    </Touchable>
  )
}
