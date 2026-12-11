import { GradientBackground } from '@/components/Background'
import { BrandBar } from '@/components/ui/brand-bar'
import { OffersPane, useOffersCaption } from '@/features/trading/OffersPane'
import { TradesPane, useTradesCaption } from '@/features/trading/TradesPane'
import { TradingHeader, TradingView } from '@/features/trading/TradingHeader'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { LayoutChangeEvent, StyleSheet, View } from 'react-native'
import Animated, {
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

// CLAUDE.md "tab-slide" spring preset: an indicator moving between fixed positions.
const TAB_SLIDE = { damping: 24, stiffness: 300, mass: 0.6 }

/**
 * The Trading tab (ITS-232): Offers and Trades combined into one page, as the founder asked.
 * The header keeps Offers on the left and Trades on the right; tapping the faded one slides its
 * content in from that side. The active page lives in the `view` search param, so
 * `/offers?view=trades` (and the old `/transactions` route, which redirects there) open Trades.
 *
 * Both pages stay mounted so each keeps its filters and scroll position when you switch.
 * Layout reference: Grailed's Messages with a Buy/Sell toggle
 * (https://mobbin.com/screens/7468a29a-69f2-41cb-bd28-fc4ff2c3f030).
 */
export default function TradingRoute() {
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const params = useLocalSearchParams<{ view?: string }>()
  const view: TradingView = params.view === 'trades' ? 'trades' : 'offers'
  const target = view === 'trades' ? 1 : 0

  const progress = useSharedValue(target)
  const width = useSharedValue(0)
  const [measured, setMeasured] = useState(false)

  useEffect(() => {
    progress.value = withSpring(target, TAB_SLIDE)
  }, [target, progress])

  const captions = { offers: useOffersCaption(), trades: useTradesCaption() }

  const onLayout = (e: LayoutChangeEvent) => {
    width.value = e.nativeEvent.layout.width
    setMeasured(true)
  }

  return (
    <GradientBackground style={{ flex: 1 }}>
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <BrandBar />
        <TradingHeader
          view={view}
          progress={progress}
          captions={captions}
          onChange={(next) => router.setParams({ view: next })}
        />
        <View style={styles.pager} onLayout={onLayout}>
          <SlidingPane index={0} active={view === 'offers'} progress={progress} width={width}>
            <OffersPane />
          </SlidingPane>
          {/* Trades waits for the first layout so it doesn't flash over Offers before it has a width to sit off-screen at. */}
          {measured ? (
            <SlidingPane index={1} active={view === 'trades'} progress={progress} width={width}>
              <TradesPane />
            </SlidingPane>
          ) : null}
        </View>
      </View>
    </GradientBackground>
  )
}

/** One page of the pager: slides by its distance from `progress` and fades as it leaves. */
function SlidingPane({
  index,
  active,
  progress,
  width,
  children,
}: {
  index: number
  active: boolean
  progress: SharedValue<number>
  width: SharedValue<number>
  children: React.ReactNode
}) {
  const style = useAnimatedStyle(() => {
    const offset = index - progress.value
    return {
      opacity: 1 - Math.min(1, Math.abs(offset)),
      transform: [{ translateX: offset * width.value }],
    }
  })
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, style]}
      pointerEvents={active ? 'auto' : 'none'}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
    >
      {children}
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  pager: { flex: 1, overflow: 'hidden' },
})
