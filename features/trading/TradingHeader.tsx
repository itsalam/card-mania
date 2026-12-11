import { PAGE_HEADER_CONTAINER_STYLE, PAGE_HEADER_TITLE_STYLE } from '@/components/consts'
import { HeaderTitle } from '@/components/ui/header-title'
import { Text } from '@/components/ui/text/base-text'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated, { FadeIn } from 'react-native-reanimated'
import { Colors } from 'react-native-ui-lib'

export type TradingView = 'offers' | 'trades'

export const TRADING_VIEW_LABELS: Record<TradingView, string> = {
  offers: 'Offers',
  trades: 'Trades',
}

/**
 * The Trading tab's header (ITS-232): two page-size titles on one line. The active page's title
 * is on the left with its caption under it; the other page's title is pinned to the right in the
 * muted colour, and tapping it swaps the two. Offers is the main page; Trades (the order list) is
 * the other.
 */
export function TradingHeader({
  view,
  caption,
  onChange,
}: {
  view: TradingView
  caption?: string
  onChange: (view: TradingView) => void
}) {
  const other: TradingView = view === 'offers' ? 'trades' : 'offers'
  return (
    <View style={[PAGE_HEADER_CONTAINER_STYLE, styles.row]}>
      <Animated.View key={view} entering={FadeIn.duration(180)} style={styles.active}>
        <HeaderTitle size="page" title={TRADING_VIEW_LABELS[view]} caption={caption} />
      </Animated.View>
      <Pressable
        onPress={() => onChange(other)}
        accessibilityRole="button"
        accessibilityLabel={`Show ${TRADING_VIEW_LABELS[other]}`}
        hitSlop={8}
        style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
      >
        <Animated.View key={other} entering={FadeIn.duration(180)}>
          <Text
            numberOfLines={1}
            style={[PAGE_HEADER_TITLE_STYLE, { color: Colors.rgba(Colors.$textNeutral, 0.55) }]}
          >
            {TRADING_VIEW_LABELS[other]}
          </Text>
        </Animated.View>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    justifyContent: 'space-between',
    // Both titles share the top line; the caption hangs under the active one only.
    alignItems: 'flex-start',
    gap: 12,
  },
  active: {
    flexShrink: 1,
  },
})
