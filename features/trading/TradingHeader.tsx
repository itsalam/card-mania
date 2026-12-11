import { PAGE_HEADER_CONTAINER_STYLE } from '@/components/consts'
import { HeaderTitle } from '@/components/ui/header-title'
import { Text } from '@/components/ui/text/base-text'
import { ArrowLeftRight } from 'lucide-react-native'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated, { FadeIn } from 'react-native-reanimated'
import { Colors } from 'react-native-ui-lib'

export type TradingView = 'offers' | 'trades'

export const TRADING_VIEW_LABELS: Record<TradingView, string> = {
  offers: 'Offers',
  trades: 'Trades',
}

/**
 * The Trading tab's header (ITS-232): the active page's title on the left with its caption under
 * it, and the other page's title on the right as a smaller button that swaps the two. Offers is
 * the main page; Trades (the order list) is the other.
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
      <Animated.View key={view} entering={FadeIn.duration(180)} style={styles.title}>
        <HeaderTitle size="page" title={TRADING_VIEW_LABELS[view]} caption={caption} />
      </Animated.View>
      <Pressable
        onPress={() => onChange(other)}
        accessibilityRole="button"
        accessibilityLabel={`Show ${TRADING_VIEW_LABELS[other]}`}
        hitSlop={8}
        style={({ pressed }) => [
          styles.switch,
          {
            backgroundColor: Colors.rgba(Colors.$backgroundDefault, 0.92),
            borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
            opacity: pressed ? 0.6 : 1,
          },
        ]}
      >
        <Animated.View key={other} entering={FadeIn.duration(180)} style={styles.switchInner}>
          <Text style={[styles.switchLabel, { color: Colors.$textNeutral }]}>
            {TRADING_VIEW_LABELS[other]}
          </Text>
          <ArrowLeftRight size={14} color={Colors.$iconPrimary} strokeWidth={2.5} />
        </Animated.View>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    justifyContent: 'space-between',
    // Line the switch up with the title, not the title + caption block.
    alignItems: 'flex-start',
    gap: 12,
  },
  title: {
    flexShrink: 1,
  },
  switch: {
    marginTop: 2,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  switchInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  switchLabel: {
    fontSize: 18,
    lineHeight: 22,
    fontFamily: 'Montserrat_600SemiBold',
  },
})
