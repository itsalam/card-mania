import { GradientBackground } from '@/components/Background'
import { BrandBar } from '@/components/ui/brand-bar'
import { OffersPane, useOffersCaption } from '@/features/trading/OffersPane'
import { TradesPane, useTradesCaption } from '@/features/trading/TradesPane'
import { TradingHeader, TradingView } from '@/features/trading/TradingHeader'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

/**
 * The Trading tab (ITS-232): Offers and Trades combined into one page, as the founder asked.
 * Offers is the main page; the header's right-hand button switches to Trades and back. The
 * active page lives in the `view` search param, so `/offers?view=trades` (and the old
 * `/transactions` route, which redirects there) open Trades directly.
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
  const offersCaption = useOffersCaption()
  const tradesCaption = useTradesCaption()

  return (
    <GradientBackground style={{ flex: 1 }}>
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <BrandBar />
        <TradingHeader
          view={view}
          caption={view === 'offers' ? offersCaption : tradesCaption}
          onChange={(next) => router.setParams({ view: next })}
        />
        <View style={[styles.pane, view !== 'offers' && styles.hidden]}>
          <OffersPane />
        </View>
        <View style={[styles.pane, view !== 'trades' && styles.hidden]}>
          <TradesPane />
        </View>
      </View>
    </GradientBackground>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  pane: { flex: 1 },
  hidden: { display: 'none' },
})
