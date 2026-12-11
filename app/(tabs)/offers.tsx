import { GradientBackground } from '@/components/Background'
import { BrandBar } from '@/components/ui/brand-bar'
import { OffersPane, useOffersCaption } from '@/features/trading/OffersPane'
import { TradesPane, useTradesCaption } from '@/features/trading/TradesPane'
import { TradingHeader, TradingView } from '@/features/trading/TradingHeader'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useRef } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

// A short ease-out, no spring: the incoming page settles without overshoot.
const SWITCH = { duration: 200, easing: Easing.out(Easing.cubic) }
// How far the incoming page drifts in from the side that was tapped.
const DRIFT = 12

/**
 * The Trading tab (ITS-232): Offers and Trades combined into one page, as the founder asked.
 * The header keeps Offers on the left and Trades on the right; tapping the faded one switches
 * pages. The active page lives in the `view` search param, so `/offers?view=trades` (and the old
 * `/transactions` route, which redirects there) open Trades directly.
 *
 * Both pages stay mounted so each keeps its filters and scroll position; the hidden one is
 * transparent. The switch is a 200ms fade with a 12px drift from the tapped side, so
 * only one page animates. Layout reference: Grailed's Messages with a Buy/Sell toggle
 * (https://mobbin.com/screens/7468a29a-69f2-41cb-bd28-fc4ff2c3f030).
 */
export default function TradingRoute() {
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const params = useLocalSearchParams<{ view?: string }>()
  const view: TradingView = params.view === 'trades' ? 'trades' : 'offers'
  const target = view === 'trades' ? 1 : 0

  // 0 (Offers) → 1 (Trades): the header's title and caption fades.
  const progress = useSharedValue(target)
  // 0 → 1 as the incoming page fades in; `direction` is the side it drifts in from.
  const enter = useSharedValue(1)
  const direction = useSharedValue(0)
  // Which page is showing (0 Offers, 1 Trades); flips instantly, unlike `progress`.
  const shown = useSharedValue(target)
  const first = useRef(true)
  const primed = useRef(false)

  // Hide the page before the switch renders, so the incoming one never paints at full opacity
  // for a frame before its fade starts.
  const prime = (next: TradingView) => {
    direction.value = next === 'trades' ? 1 : -1
    enter.value = 0
    shown.value = next === 'trades' ? 1 : 0
    primed.current = true
  }

  useEffect(() => {
    progress.value = withTiming(target, SWITCH)
    if (first.current) {
      first.current = false
      return
    }
    // A deep link changes the view without a tap: prime here instead.
    if (!primed.current) prime(target === 1 ? 'trades' : 'offers')
    primed.current = false
    enter.value = withTiming(1, SWITCH)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target])

  const captions = { offers: useOffersCaption(), trades: useTradesCaption() }

  return (
    <GradientBackground style={{ flex: 1 }}>
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <BrandBar />
        <TradingHeader
          view={view}
          progress={progress}
          captions={captions}
          onChange={(next) => {
            prime(next)
            router.setParams({ view: next })
          }}
        />
        <View style={styles.page}>
          {/* Both pages stay laid out (so each keeps its state and measured sizes, e.g. the
              sub-tab pill), stacked; the hidden one is fully transparent and ignores touches. */}
          <Page
            index={0}
            active={view === 'offers'}
            shown={shown}
            enter={enter}
            direction={direction}
          >
            <OffersPane />
          </Page>
          <Page
            index={1}
            active={view === 'trades'}
            shown={shown}
            enter={enter}
            direction={direction}
          >
            <TradesPane />
          </Page>
        </View>
      </View>
    </GradientBackground>
  )
}

/**
 * One page of the Trading tab. Visible only while it's the shown page, fading and drifting in
 * with `enter`; otherwise transparent and untouchable.
 */
function Page({
  index,
  active,
  shown,
  enter,
  direction,
  children,
}: {
  index: number
  active: boolean
  shown: SharedValue<number>
  enter: SharedValue<number>
  direction: SharedValue<number>
  children: React.ReactNode
}) {
  const style = useAnimatedStyle(() => {
    return shown.value === index
      ? {
          opacity: enter.value,
          transform: [{ translateX: (1 - enter.value) * DRIFT * direction.value }],
        }
      : { opacity: 0, transform: [{ translateX: 0 }] }
  })
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, style]}
      pointerEvents={active ? 'auto' : 'none'}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      accessibilityElementsHidden={!active}
    >
      {children}
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  page: { flex: 1 },
})
