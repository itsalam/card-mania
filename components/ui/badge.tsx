import { Text } from '@/components/ui/text/base-text'
import { FadeScrollView } from '@/components/ui/fade-scroll'
import * as Haptics from 'expo-haptics'
import { LucideIcon } from 'lucide-react-native'
import { ReactNode, useState } from 'react'
import { Pressable, StyleProp, StyleSheet, TextStyle, View, ViewStyle } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { BorderRadiuses, Colors as ThemeColors } from 'react-native-ui-lib'

import { scheduleOnRN } from 'react-native-worklets'
require('@/assets/rn-ui')

// ── Constants ─────────────────────────────────────────────────────────────────

export const BASE_BADGE_HEIGHT = 36
export const BASE_ICON_SIZE = 16
export const SQUARE_BADGE_HEIGHT = 32
export const SQUARE_ICON_SIZE = 40
const CHIP_ROW_PADDING_BOTTOM = 12

// ── Chip ──────────────────────────────────────────────────────────────────────

type ChipSize = number | { width?: number; height?: number }

export type ChipProps = {
  label?: string
  labelStyle?: StyleProp<TextStyle>
  /** Element rendered to the left of the label. Reduces left padding to 8. */
  leftElement?: ReactNode
  /** Element rendered to the right of the label. Reduces right padding to 8. */
  rightElement?: ReactNode
  /** Avatar component. Rendered flush-left with 2px inset; rest of content stays centered. */
  avatar?: ReactNode
  backgroundColor?: string
  borderRadius?: number
  /** Additional style applied to the container after computed padding. */
  containerStyle?: StyleProp<ViewStyle>
  size?: ChipSize
  onPress?: () => void
  style?: StyleProp<ViewStyle>
  testID?: string
}

export function Chip({
  label,
  labelStyle,
  leftElement,
  rightElement,
  avatar,
  backgroundColor = ThemeColors.$backgroundPrimaryHeavy,
  borderRadius = BorderRadiuses.br100,
  containerStyle,
  size = 22,
  onPress,
  style,
  testID,
}: ChipProps) {
  const minHeight = typeof size === 'object' ? (size.height ?? 22) : size
  const minWidth = typeof size === 'object' ? size.width : undefined

  // Padding rules:
  //   avatar present  → paddingLeft: 2  (flush to edge)
  //   leftElement     → paddingLeft: 8
  //   default         → paddingLeft: 12
  //   rightElement    → paddingRight: 8
  //   default         → paddingRight: 12
  const paddingLeft = avatar ? 2 : leftElement ? 8 : 12
  const paddingRight = rightElement ? 8 : 12

  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor,
          borderRadius,
          minHeight,
          ...(minWidth != null && { minWidth }),
          paddingLeft,
          paddingRight,
        },
        containerStyle,
        style,
      ]}
      testID={testID}
    >
      {avatar}
      {leftElement}
      {label != null && (
        <Text variant="badge" style={[styles.chipLabel, labelStyle]} numberOfLines={1}>
          {label}
        </Text>
      )}
      {rightElement}
    </Pressable>
  )
}

// ── Badge ─────────────────────────────────────────────────────────────────────

export type BadgeProps = ChipProps & {
  variant?: 'default' | 'square'
  icon?: LucideIcon
}

// Exported for backward compatibility (badge-input.tsx reads these fields)
export const BaseBadgeProps = (Colors: typeof ThemeColors) => ({
  iconStyle: { width: BASE_ICON_SIZE, height: BASE_ICON_SIZE },
  containerStyle: {} as StyleProp<ViewStyle>,
  labelStyle: { color: Colors.$textDefault } as StyleProp<TextStyle>,
  size: { height: 28 } as ChipSize,
  backgroundColor: Colors.$backgroundPrimaryLight,
  iconStrokeWidth: 2.5,
})

export const SquareBadgeProps = (Colors: typeof ThemeColors) => ({
  iconStyle: { width: SQUARE_ICON_SIZE, height: SQUARE_ICON_SIZE },
  containerStyle: {} as StyleProp<ViewStyle>,
  labelStyle: { color: Colors.$textDefault } as StyleProp<TextStyle>,
  size: { height: 28 } as ChipSize,
  backgroundColor: Colors.$backgroundPrimaryLight,
  borderRadius: BorderRadiuses.br20 as number,
  iconStrokeWidth: 1.5,
})

export function Badge({
  variant = 'default',
  icon: Icon,
  leftElement,
  labelStyle,
  ...props
}: BadgeProps) {
  const isSquare = variant === 'square'
  const defaults = isSquare ? SquareBadgeProps(ThemeColors) : BaseBadgeProps(ThemeColors)

  return (
    <Chip
      size={defaults.size}
      backgroundColor={defaults.backgroundColor}
      {...(isSquare ? { borderRadius: BorderRadiuses.br20 } : {})}
      labelStyle={[defaults.labelStyle, labelStyle]}
      leftElement={
        Icon ? (
          <Icon
            size={BASE_ICON_SIZE}
            color={ThemeColors.$textDefault}
            strokeWidth={defaults.iconStrokeWidth}
          />
        ) : (
          leftElement
        )
      }
      {...props}
    />
  )
}

// ── ToggleBadge ───────────────────────────────────────────────────────────────

export function ToggleBadge({
  checked,
  onPress,
  onCheckedChange,
  style,
  ...props
}: BadgeProps & {
  checked: boolean
  onPress?: () => void
  onCheckedChange?: (checked: boolean) => void
}) {
  const scale = useSharedValue(1)

  const onTogglePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    onCheckedChange?.(!checked)
    onPress?.()
  }

  const tap = Gesture.Tap()
    .maxDuration(250)
    .onBegin(() => {
      'worklet'
      scale.value = withTiming(0.98, { duration: 80 })
    })
    .onEnd(() => {
      'worklet'
      scale.value = withTiming(1, { duration: 80 })
      scheduleOnRN(onTogglePress)
    })
    .onFinalize(() => {
      'worklet'
      scale.value = withTiming(1, { duration: 80 })
    })

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: withTiming(checked ? 1 : 0.5, { duration: 120 }),
  }))

  return (
    <GestureDetector gesture={tap}>
      <Animated.View style={[style, animatedStyle]}>
        <Badge
          {...(checked
            ? { backgroundColor: ThemeColors.rgba(ThemeColors.$backgroundPrimaryHeavy, 0.35) }
            : {})}
          {...props}
        />
      </Animated.View>
    </GestureDetector>
  )
}

// ── ChipRowContainer ──────────────────────────────────────────────────────────

export const ChipRowContainer = ({ label, children }: { label?: string; children: ReactNode }) => {
  // FadeScrollView fills its container (flex: 1) rather than sizing to its content, so in this
  // auto-height column it would collapse to 0. Pin it to the chips' measured height instead,
  // starting from a default-badge estimate so the first frame isn't empty.
  const [rowHeight, setRowHeight] = useState(BASE_BADGE_HEIGHT + CHIP_ROW_PADDING_BOTTOM)
  return (
    <View>
      {label && (
        <Text variant="muted" style={styles.chipRowLabel}>
          {label}
        </Text>
      )}
      {/* Fades chips at whichever edge has more to scroll to. */}
      <FadeScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRowContainer}
        style={{ ...styles.chipRow, height: rowHeight }}
        onContentSizeChange={(_, h) => h > 0 && h !== rowHeight && setRowHeight(h)}
      >
        {children}
      </FadeScrollView>
    </View>
  )
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  chipLabel: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipRow: {
    flexGrow: 0,
    flexShrink: 0,
  },
  // Side padding lives on the content (not the scroll view) so chips scroll through the fade
  // zones right to the screen edge.
  chipRowContainer: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 16,
    paddingBottom: CHIP_ROW_PADDING_BOTTOM,
  },
  chipRowLabel: {
    paddingHorizontal: 16,
    opacity: 0.7,
    paddingBottom: 4,
  },
})
