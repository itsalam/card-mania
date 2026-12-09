// ITS-229: the one row every Settings entry uses, and the card section that groups them.
//
// Layout: a mono caption over a rounded card of rows, each row an icon tile, label, optional value
// and chevron (Zocdoc https://mobbin.com/screens/c5992569-962c-4dd9-b22a-7da7b2e52232, Todoist
// https://mobbin.com/screens/bbff1646-fa6f-43fa-b9e4-c3b4cba24ca8, Believe
// https://mobbin.com/screens/6c541d8e-d6a7-48ff-8609-78df2223e82b, values beside the chevron as
// in Rainbow https://mobbin.com/screens/177081b3-7325-4f7c-af08-2c36e317b24b).

import { Text } from '@/components/ui/text/base-text'
import { ChevronRight, LucideIcon } from 'lucide-react-native'
import { Children, Fragment, isValidElement, ReactNode } from 'react'
import { StyleSheet, TouchableOpacity, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'

const ROW_MIN_HEIGHT = 52
const ICON_TILE = 30
const PAD_X = 14

export function SettingsRow({
  Icon,
  label,
  subtitle,
  value,
  accessory,
  onPress,
  chevron = Boolean(onPress),
  tone = 'default',
  below,
  accessibilityLabel,
  testID,
}: {
  Icon: LucideIcon
  label: string
  subtitle?: string
  /** Short current value shown before the chevron, e.g. a city or "System". */
  value?: string
  /** A control in place of the value (e.g. a toggle group). */
  accessory?: ReactNode
  onPress?: () => void
  chevron?: boolean
  tone?: 'default' | 'danger'
  /** Full-width content under the row's label line (e.g. a usage meter). */
  below?: ReactNode
  accessibilityLabel?: string
  testID?: string
}) {
  const danger = tone === 'danger'
  const iconColor = danger ? Colors.$textDanger : Colors.$iconPrimary
  const content = (
    <View style={{ paddingHorizontal: PAD_X, paddingVertical: 10, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 32 }}>
        <View
          style={{
            width: ICON_TILE,
            height: ICON_TILE,
            borderRadius: 9,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: Colors.rgba(danger ? Colors.$textDanger : Colors.$iconPrimary, 0.12),
          }}
        >
          <Icon size={17} color={iconColor} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            numberOfLines={1}
            // Only set a colour for danger rows: `color: undefined` would replace Text's theme
            // default and leave the label dark in dark mode.
            style={[{ fontSize: 16, lineHeight: 20 }, danger && { color: Colors.$textDanger }]}
          >
            {label}
          </Text>
          {subtitle ? (
            <Text numberOfLines={1} style={{ fontSize: 13, color: Colors.$textNeutral }}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {accessory}
        {value ? (
          <Text
            numberOfLines={1}
            style={{ fontSize: 15, color: Colors.$textNeutral, maxWidth: 140 }}
          >
            {value}
          </Text>
        ) : null}
        {chevron ? <ChevronRight size={18} color={Colors.$iconNeutral} /> : null}
      </View>
      {below}
    </View>
  )
  return onPress ? (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.6}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (value ? `${label}, ${value}` : label)}
      style={{ minHeight: ROW_MIN_HEIGHT, justifyContent: 'center' }}
      testID={testID}
    >
      {content}
    </TouchableOpacity>
  ) : (
    <View style={{ minHeight: ROW_MIN_HEIGHT, justifyContent: 'center' }} testID={testID}>
      {content}
    </View>
  )
}

/** A mono caption over a card of rows, with hairlines between them (inset past the icon). */
export function SettingsSection({ label, children }: { label?: string; children: ReactNode }) {
  const rows = Children.toArray(children).filter(isValidElement)
  if (!rows.length) return null
  return (
    <View style={{ gap: 8 }}>
      {label ? (
        <Text
          style={{
            fontFamily: 'SpaceMono',
            fontSize: 11,
            lineHeight: 14,
            letterSpacing: 1,
            textTransform: 'uppercase',
            color: Colors.$textNeutral,
            paddingHorizontal: 4,
          }}
        >
          {label}
        </Text>
      ) : null}
      <View
        style={{
          borderRadius: 16,
          borderWidth: 1,
          borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
          backgroundColor: Colors.$backgroundElevated,
          overflow: 'hidden',
        }}
      >
        {rows.map((row, i) => (
          <Fragment key={row.key ?? i}>
            {i > 0 ? (
              <View
                style={{
                  height: StyleSheet.hairlineWidth,
                  marginLeft: PAD_X + ICON_TILE + 12,
                  backgroundColor: Colors.rgba(Colors.$outlineNeutral, 0.6),
                }}
              />
            ) : null}
            {row}
          </Fragment>
        ))}
      </View>
    </View>
  )
}
