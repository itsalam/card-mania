import { Text } from '@/components/ui/text/base-text'
import { ReactNode } from 'react'
import { StyleProp, TouchableOpacity, View, ViewStyle } from 'react-native'
import { Colors } from 'react-native-ui-lib'

// A stat tile in the Collection tab's value-card look: a translucent elevated fill with a hairline
// edge, so each stat reads as its own tile. Used by the home summary (ITS-231) and the profile's
// follower/rating stats (ITS-230).
export const STAT_CARD_STYLE: ViewStyle = {
  backgroundColor: Colors.rgba(Colors.$backgroundElevated, 0.6),
  borderRadius: 16,
  borderWidth: 1,
  borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
}

/** A small neutral label over a bold value. Pressable when given onPress. */
export function StatCard({
  label,
  value,
  onPress,
  style,
  accessibilityLabel,
  testID,
}: {
  label: string
  value: ReactNode
  onPress?: () => void
  style?: StyleProp<ViewStyle>
  accessibilityLabel?: string
  testID?: string
}) {
  const content = (
    <>
      {/* SpaceMono caption, as in the adjusted Master File mockup (ITS-169). */}
      <Text
        style={{
          fontFamily: 'SpaceMono',
          fontSize: 11,
          lineHeight: 16,
          letterSpacing: 1,
          textTransform: 'uppercase',
          color: Colors.$textNeutral,
        }}
      >
        {label}
      </Text>
      <Text
        variant="h3"
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{ fontSize: 24, lineHeight: 30 }}
      >
        {value}
      </Text>
    </>
  )
  const cardStyle = [STAT_CARD_STYLE, { padding: 12, gap: 2 }, style]
  return onPress ? (
    <TouchableOpacity
      onPress={onPress}
      style={cardStyle}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    >
      {content}
    </TouchableOpacity>
  ) : (
    <View style={cardStyle} testID={testID}>
      {content}
    </View>
  )
}
