// The home summary's "View breakdown" panel: the Collection tab's value chart and bucket prices,
// summarized so the whole summary fits in about half the screen. No gain section.
//
// Layout: a donut of what you own beside a row per bucket (Acorns,
// https://mobbin.com/screens/0dd296f5-10aa-4298-b24b-1eefb3cd110b), over a short trend chart
// with half the usual gridlines. The range comes from the summary's own range pill.

import { useCollectionTotal, useWishlistTotal } from '@/client/collections/query'
import {
  bucketHistory,
  splitOwnedValue,
  useCollectionValuation,
  ValueBucket,
} from '@/client/collections/valuation'
import { ChartPressProvider, PriceGraph } from '@/components/graphs/PriceGraph'
import { Text } from '@/components/ui/text/base-text'
import { formatCompactPrice } from '@/components/utils'
import { useCollectionHistory } from '@/features/collection/hooks'
import { BREAKDOWN_SERIES_COLORS } from '@/features/collection/components/CollectionBreakdown'
import { ChevronRight } from 'lucide-react-native'
import { useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import Svg, { Circle } from 'react-native-svg'
import { Colors } from 'react-native-ui-lib'

const LABEL: Record<ValueBucket, string> = { pc: 'PC', for_sale: 'For sale', wishlist: 'Wishlist' }
const OPENS: Record<ValueBucket, string> = {
  pc: 'your Vault, cards not listed',
  for_sale: 'Selling',
  wishlist: 'your Wishlist',
}
const OWNED: ValueBucket[] = ['pc', 'for_sale']
const ALL: ValueBucket[] = ['pc', 'for_sale', 'wishlist']
type ChartRow = { day: string; pc_price?: number; for_sale_price?: number }

const DONUT_SIZE = 120
const DONUT_STROKE = 12
const CHART_HEIGHT = 120

const color = (b: ValueBucket) => BREAKDOWN_SERIES_COLORS[b][0]

/** Values, card counts and chart rows for PC / For sale / Wishlist. */
export function useBreakdownData() {
  const { data: wishlistHistory, isLoading: w } = useCollectionHistory({
    collectionType: 'wishlist',
  })
  const { data: sellingHistory, isLoading: s } = useCollectionHistory({
    collectionType: 'selling',
  })
  const { data: vaultHistory, isLoading: v } = useCollectionHistory({ collectionType: 'vault' })
  const rows = useMemo(
    () => bucketHistory(vaultHistory, sellingHistory, wishlistHistory),
    [vaultHistory, sellingHistory, wishlistHistory]
  )
  const { data: wishlistTotal = 0 } = useWishlistTotal()
  const { data: sellingTotal = 0 } = useCollectionTotal({ collectionType: 'selling' })
  const { data: vaultTotal = 0 } = useCollectionTotal({ collectionType: 'vault' })
  const { pc, forSale, total } = splitOwnedValue(vaultTotal, sellingTotal)
  const value: Record<ValueBucket, number> = { pc, for_sale: forSale, wishlist: wishlistTotal }

  // Copies, priced or not. Selling copies are mirrored into the Vault, so PC is the difference.
  const { data: vaultVal } = useCollectionValuation({ collectionType: 'vault' })
  const { data: sellingVal } = useCollectionValuation({ collectionType: 'selling' })
  const { data: wishlistVal } = useCollectionValuation({ collectionType: 'wishlist' })
  const qty = (x?: { pricedQuantity: number; unpricedQuantity: number }) =>
    x ? x.pricedQuantity + x.unpricedQuantity : 0
  const count: Record<ValueBucket, number> = {
    pc: Math.max(0, qty(vaultVal) - qty(sellingVal)),
    for_sale: qty(sellingVal),
    wishlist: qty(wishlistVal),
  }

  const chartData = useMemo<ChartRow[] | undefined>(
    () =>
      rows.length
        ? rows.map((r) => ({ day: String(r.day), pc_price: r.pc, for_sale_price: r.for_sale }))
        : undefined,
    [rows]
  )
  return { rows, value, count, total, chartData, vaultHistory, isLoading: w || s || v }
}

export type BreakdownData = ReturnType<typeof useBreakdownData>

/** PC and For sale as arcs of one ring, with what you own in the middle. */
function OwnedDonut({ data }: { data: BreakdownData }) {
  const size = DONUT_SIZE
  const r = (size - DONUT_STROKE) / 2
  const circ = 2 * Math.PI * r
  const both = data.value.pc > 0 && data.value.for_sale > 0
  let offset = 0
  return (
    <View
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      accessible
      accessibilityLabel={`Owned ${formatCompactPrice(data.total)}`}
    >
      <Svg
        width={size}
        height={size}
        style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}
      >
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={Colors.$backgroundNeutral}
          strokeWidth={DONUT_STROKE}
          fill="none"
        />
        {data.total > 0
          ? OWNED.map((b) => {
              const len = (data.value[b] / data.total) * circ
              if (len <= 0) return null
              // Round caps overhang each end by half the stroke; trim them (plus a gap) when
              // two arcs meet. A single arc is a full ring, so no caps.
              const trim = both ? DONUT_STROKE + 4 : 0
              const seg = (
                <Circle
                  key={b}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  stroke={color(b)}
                  strokeWidth={DONUT_STROKE}
                  fill="none"
                  strokeLinecap={both ? 'round' : 'butt'}
                  strokeDasharray={`${Math.max(len - trim, 1)} ${circ}`}
                  strokeDashoffset={-offset - trim / 2}
                />
              )
              offset += len
              return seg
            })
          : null}
      </Svg>
      <Text variant="small" style={{ color: Colors.$textNeutral, fontSize: 11 }}>
        Owned
      </Text>
      <Text
        variant="h4"
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{ maxWidth: size - 2 * DONUT_STROKE - 8 }}
      >
        {formatCompactPrice(data.total)}
      </Text>
    </View>
  )
}

export function BreakdownCompact({
  data,
  onOpenBucket,
}: {
  data: BreakdownData
  onOpenBucket?: (bucket: ValueBucket) => void
}) {
  const [width, setWidth] = useState<number>()
  return (
    <View style={{ gap: 12 }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <OwnedDonut data={data} />
        <View style={{ flex: 1 }}>
          {ALL.map((b) => (
            <Pressable
              key={b}
              onPress={onOpenBucket ? () => onOpenBucket(b) : undefined}
              accessibilityRole="button"
              accessibilityLabel={`${LABEL[b]} ${formatCompactPrice(data.value[b])}, opens ${OPENS[b]}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                minHeight: 40,
                // Not owned, so it sits apart from the two arcs.
                borderTopWidth: b === 'wishlist' ? 1 : 0,
                borderTopColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
              }}
            >
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color(b) }} />
              <View style={{ flex: 1 }}>
                <Text variant="small" style={{ fontWeight: '600' }}>
                  {LABEL[b]}
                </Text>
                <Text variant="small" style={{ color: Colors.$textNeutral, fontSize: 11 }}>
                  {b === 'wishlist'
                    ? 'Not owned'
                    : `${data.count[b]} ${data.count[b] === 1 ? 'card' : 'cards'}`}
                </Text>
              </View>
              <Text variant="small" style={{ fontWeight: '600' }}>
                {formatCompactPrice(data.value[b])}
              </Text>
              <ChevronRight size={14} color={Colors.$iconNeutral} />
            </Pressable>
          ))}
        </View>
      </View>
      <View style={{ height: CHART_HEIGHT }}>
        {width ? (
          <ChartPressProvider>
            <PriceGraph<ChartRow>
              xKey="day"
              yKeys={['pc_price', 'for_sale_price']}
              data={data.chartData}
              colors={OWNED.map(color)}
              height={CHART_HEIGHT}
              width={width}
              yTickCount={2}
            />
          </ChartPressProvider>
        ) : null}
      </View>
    </View>
  )
}
