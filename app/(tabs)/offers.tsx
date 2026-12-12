import { GradientBackground } from '@/components/Background'
import { BrandBar } from '@/components/ui/brand-bar'
import { OffersPane, useOffersCaption } from '@/features/trading/OffersPane'
import { TradesPane, useTradesCaption } from '@/features/trading/TradesPane'
import { TradingHeader, TradingView } from '@/features/trading/TradingHeader'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

// A short ease-out, no spring: quick enough to flip back and forth, and it settles without
// overshoot.
const SWITCH = { duration: 120, easing: Easing.out(Easing.quad) }
// How far the incoming page drifts in from the side that was tapped.
const DRIFT = 8

const indexOf = (view: TradingView) => (view === 'trades' ? 1 : 0)

/**
 * The Trading tab (ITS-232): Offers and Trades combined into one page, as the founder asked.
 * The header keeps Offers on the left and Trades on the right; tapping the faded one switches
 * pages. `/offers?view=trades` (and the old `/transactions` route, which redirects there) opens
 * Trades directly.
 *
 * Both pages stay mounted so each keeps its filters and scroll position; the hidden one is
 * transparent. A tap starts the switch in its own handler (a 120ms fade with an 8px drift from
 * the tapped side) and only then updates the URL, so nothing waits on a route re-render. Layout
 * reference: Grailed's Messages with a Buy/Sell toggle
 * (https://mobbin.com/screens/7468a29a-69f2-41cb-bd28-fc4ff2c3f030).
 */
export default function TradingRoute() {
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const params = useLocalSearchParams<{ view?: string }>()
  const paramView: TradingView = params.view === 'trades' ? 'trades' : 'offers'
  const [view, setView] = useState<TradingView>(paramView)

  // 0 (Offers) → 1 (Trades): the header's title and caption fades.
  const progress = useSharedValue(indexOf(paramView))
  // 0 → 1 as the incoming page fades in; `direction` is the side it drifts in from.
  const enter = useSharedValue(1)
  const direction = useSharedValue(0)
  // Which page is showing (0 Offers, 1 Trades); flips at the start of a switch.
  const shown = useSharedValue(indexOf(paramView))

  const show = useCallback(
    (next: TradingView) => {
      const i = indexOf(next)
      if (shown.value === i) return
      direction.value = i === 1 ? 1 : -1
      shown.value = i
      enter.value = 0
      enter.value = withTiming(1, SWITCH)
      progress.value = withTiming(i, SWITCH)
      setView(next)
    },
    [direction, enter, progress, shown]
  )

  // Deep links (and the URL catching up after a tap, which is then a no-op).
  useEffect(() => show(paramView), [paramView, show])

  // The URL follows a tap once the switch has finished, so its re-render never competes with it.
  const urlTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(urlTimer.current), [])
  const onChange = (next: TradingView) => {
    show(next)
    clearTimeout(urlTimer.current)
    urlTimer.current = setTimeout(() => router.setParams({ view: next }), SWITCH.duration + 50)
  }

  const captions = { offers: useOffersCaption(), trades: useTradesCaption() }
  // Built once: re-rendering the route (a caption count, the URL) leaves the lists alone.
  const offersPane = useMemo(() => <OffersPane />, [])
  const tradesPane = useMemo(() => <TradesPane />, [])

  return (
    <GradientBackground style={{ flex: 1 }}>
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <BrandBar />
        <TradingHeader view={view} progress={progress} captions={captions} onChange={onChange} />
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
            {offersPane}
          </Page>
          <Page
            index={1}
            active={view === 'trades'}
            shown={shown}
            enter={enter}
            direction={direction}
          >
            {tradesPane}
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
