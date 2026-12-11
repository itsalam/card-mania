import { PAGE_HEADER_CONTAINER_STYLE, PAGE_HEADER_TITLE_STYLE } from '@/components/consts'
import { Text } from '@/components/ui/text/base-text'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated, { SharedValue, interpolate, useAnimatedStyle } from 'react-native-reanimated'
import { Colors } from 'react-native-ui-lib'

export type TradingView = 'offers' | 'trades'

export const TRADING_VIEWS: TradingView[] = ['offers', 'trades']

export const TRADING_VIEW_LABELS: Record<TradingView, string> = {
  offers: 'Offers',
  trades: 'Trades',
}

/** Opacity of the title that isn't the active page. */
const INACTIVE_TITLE_OPACITY = 0.35

/**
 * The Trading tab's header (ITS-232): two page-size titles that stay in place, Offers on the left
 * and Trades on the right. The active one is full strength with its caption under it; the other
 * fades back, and tapping it switches pages. `progress` runs 0 (Offers) → 1 (Trades) and drives
 * both this header and the sliding content below it.
 */
export function TradingHeader({
  view,
  progress,
  captions,
  onChange,
}: {
  view: TradingView
  progress: SharedValue<number>
  captions: Record<TradingView, string>
  onChange: (view: TradingView) => void
}) {
  return (
    <View style={[PAGE_HEADER_CONTAINER_STYLE, styles.row]}>
      {TRADING_VIEWS.map((v, i) => (
        <HeaderTab
          key={v}
          index={i}
          label={TRADING_VIEW_LABELS[v]}
          caption={captions[v]}
          active={view === v}
          progress={progress}
          align={i === 0 ? 'left' : 'right'}
          onPress={() => onChange(v)}
        />
      ))}
    </View>
  )
}

function HeaderTab({
  index,
  label,
  caption,
  active,
  progress,
  align,
  onPress,
}: {
  index: number
  label: string
  caption: string
  active: boolean
  progress: SharedValue<number>
  align: 'left' | 'right'
  onPress: () => void
}) {
  // 1 when this title's page is showing, 0 when the other is.
  const titleStyle = useAnimatedStyle(() => {
    const shown = 1 - Math.abs(progress.value - index)
    return { opacity: interpolate(shown, [0, 1], [INACTIVE_TITLE_OPACITY, 1]) }
  })
  const captionStyle = useAnimatedStyle(() => ({
    opacity: 1 - Math.abs(progress.value - index),
  }))
  const alignItems = align === 'left' ? 'flex-start' : 'flex-end'

  return (
    <Pressable
      onPress={onPress}
      disabled={active}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
      hitSlop={8}
      style={[styles.tab, { alignItems }]}
    >
      <Animated.View style={titleStyle}>
        <Text numberOfLines={1} style={[PAGE_HEADER_TITLE_STYLE, { color: Colors.$textDefault }]}>
          {label}
        </Text>
      </Animated.View>
      <Animated.View style={captionStyle}>
        <Text
          numberOfLines={1}
          style={[styles.caption, { color: Colors.$textNeutral, textAlign: align }]}
        >
          {caption}
        </Text>
      </Animated.View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: {
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  tab: {
    flexShrink: 1,
  },
  // Matches HeaderTitle's page caption (mono, uppercase, under the title).
  caption: {
    fontFamily: 'SpaceMono',
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginTop: 2,
  },
})
