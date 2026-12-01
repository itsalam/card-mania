import { useCollectionTotal, useWishlistTotal } from '@/client/collections/query'
import {
  bucketChange,
  bucketHistory,
  rangeStartMs,
  splitOwnedValue,
  ValueBucket,
} from '@/client/collections/valuation'
import { TIME_PERIODS_DURATION } from '@/components/graphs/constants'
import { useTimeRange } from '@/components/graphs/hooks/useDateRange'
import { ChartPressProvider, DateRangeProvider, PriceGraph } from '@/components/graphs/PriceGraph'
import { Text } from '@/components/ui/text/base-text'
import { formatPrice } from '@/components/utils'
import { X } from 'lucide-react-native'
import { ReactNode, useMemo, useState } from 'react'
import { StyleProp, TouchableOpacity, View, ViewStyle } from 'react-native'
import { Colors } from 'react-native-ui-lib'
import { useCollectionHistory } from '../hooks'
import CollectionBreakdown, {
  BREAKDOWN_SERIES_COLORS,
  BucketChange,
  formatBucketChange,
} from './CollectionBreakdown'

/** What the dashboard shows: what you own (PC + For sale) or one bucket. */
export type DashboardBucket = 'all' | ValueBucket

const SHOWN: Record<DashboardBucket, readonly ValueBucket[]> = {
  all: ['pc', 'for_sale'],
  pc: ['pc'],
  for_sale: ['for_sale'],
  wishlist: ['wishlist'],
}

const HEADLINE_LABEL: Record<DashboardBucket, string> = {
  all: 'Total Value',
  pc: 'PC · kept',
  for_sale: 'For sale',
  wishlist: 'Wishlist · not owned',
}

const RANGE_LABEL: Record<string, string> = {
  '1W': 'past week',
  '1M': 'past month',
  '3M': 'past 3 months',
  '1Y': 'past year',
  all: 'all time',
}

const SERIES_Y_KEY = {
  pc: 'pc_price',
  for_sale: 'for_sale_price',
  wishlist: 'wishlist_price',
} as const satisfies Record<ValueBucket, string>
type SeriesYKey = (typeof SERIES_Y_KEY)[ValueBucket]
type ChartRow = { day: string } & Partial<Record<SeriesYKey, number>>

function changeColor(cents: number) {
  if (cents > 0) return Colors.$textSuccess
  if (cents < 0) return Colors.$textDanger
  return Colors.$textNeutral
}

/**
 * ITS-139: the collection dashboard at the top of the Collection tab. Tapping a row below the
 * chart (PC / For sale / Wishlist) puts that bucket on the headline and the chart; tapping it
 * again, or "Show all", goes back to PC + For sale. The headline's change and each row's
 * follow the chart's range. Each row's chevron opens its cards (`onOpenBucket`).
 *
 * Layout: value + range change above the chart, then per-bucket rows (Fidelity
 * https://mobbin.com/screens/0dd015e1-3253-461b-bbd5-6625be377fb5, Quicken
 * https://mobbin.com/screens/85953064-3237-46c2-acf4-c129a6547d36, Acorns
 * https://mobbin.com/screens/0dd296f5-10aa-4298-b24b-1eefb3cd110b). Rows under the chart as
 * the chart's own picker, each with an arrow into its holdings: Wealthfront
 * https://mobbin.com/screens/bd34d095-d9cd-437e-b48b-301c5955f8ab, Lightyear
 * https://mobbin.com/screens/d36fefed-0b87-42cc-98b1-a907c39bf2f5.
 */
export function ValueDashboard({
  graphHeight = 180,
  footnote,
  onOpenBucket,
  style,
}: {
  graphHeight?: number
  footnote?: string
  onOpenBucket?: (bucket: ValueBucket) => void
  style?: StyleProp<ViewStyle>
}) {
  const { data: wishlistHistory, isLoading: wLoading } = useCollectionHistory({
    collectionType: 'wishlist',
  })
  const { data: sellingHistory, isLoading: sLoading } = useCollectionHistory({
    collectionType: 'selling',
  })
  const { data: vaultHistory, isLoading: vLoading } = useCollectionHistory({
    collectionType: 'vault',
  })
  const rows = useMemo(
    () => bucketHistory(vaultHistory, sellingHistory, wishlistHistory),
    [vaultHistory, sellingHistory, wishlistHistory]
  )
  const [bucket, setBucket] = useState<DashboardBucket>('all')

  return (
    <DateRangeProvider
      compact
      isLoading={wLoading || sLoading || vLoading}
      renderChildren={(rangeControl) => (
        <DashboardBody
          rows={rows}
          bucket={bucket}
          onBucketChange={setBucket}
          rangeControl={rangeControl}
          graphHeight={graphHeight}
          footnote={footnote}
          onOpenBucket={onOpenBucket}
          style={style}
        />
      )}
    />
  )
}

function DashboardBody({
  rows,
  bucket,
  onBucketChange,
  rangeControl,
  graphHeight,
  footnote,
  onOpenBucket,
  style,
}: {
  rows: ReturnType<typeof bucketHistory>
  bucket: DashboardBucket
  onBucketChange: (bucket: DashboardBucket) => void
  rangeControl: ReactNode
  graphHeight: number
  footnote?: string
  onOpenBucket?: (bucket: ValueBucket) => void
  style?: StyleProp<ViewStyle>
}) {
  const { timePeriod } = useTimeRange()
  const { data: wishlistTotal = 0 } = useWishlistTotal()
  const { data: sellingTotal = 0 } = useCollectionTotal({ collectionType: 'selling' })
  const { data: vaultTotal = 0 } = useCollectionTotal({ collectionType: 'vault' })

  // Today's values are the live totals; the range's start comes from the history.
  const { pc, forSale } = splitOwnedValue(vaultTotal, sellingTotal)
  const now: Record<ValueBucket, number> = { pc, for_sale: forSale, wishlist: wishlistTotal }
  const startMs = rangeStartMs(timePeriod, TIME_PERIODS_DURATION)

  const shown = SHOWN[bucket]
  const headlineCents = shown.reduce((sum, b) => sum + now[b], 0)
  const headlineChange = bucketChange(rows, shown, headlineCents, startMs)
  const changes: Record<ValueBucket, BucketChange> = {
    pc: bucketChange(rows, ['pc'], now.pc, startMs),
    for_sale: bucketChange(rows, ['for_sale'], now.for_sale, startMs),
    wishlist: bucketChange(rows, ['wishlist'], now.wishlist, startMs),
  }

  const chartData = useMemo<ChartRow[] | undefined>(() => {
    if (!rows.length) return undefined
    return rows.map((r) => ({
      day: String(r.day),
      pc_price: r.pc,
      for_sale_price: r.for_sale,
      wishlist_price: r.wishlist,
    }))
  }, [rows])

  return (
    <View style={[{ gap: 8 }, style]}>
      {/* Label and value on the left, the range pill top right; the change spans the width
          under both so it never wraps beside the pill. */}
      <View style={{ gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text variant="small" style={{ color: Colors.$textNeutral }}>
              {HEADLINE_LABEL[bucket]}
            </Text>
            <Text
              variant="h2"
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{ fontSize: 34, lineHeight: 40 }}
            >
              {headlineCents > 0 ? formatPrice(headlineCents) : '$0.00'}
            </Text>
          </View>
          {/* Tucked into the card's top-right corner, closer than the card's 12pt padding;
              the pill's round ends still clear the card's 20pt corner. */}
          <View style={{ marginTop: -6, marginRight: -6 }}>{rangeControl}</View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 24 }}>
          {headlineChange ? (
            <Text variant="small" style={{ flex: 1, color: changeColor(headlineChange.cents) }}>
              {formatBucketChange(headlineChange)}
              <Text variant="small" style={{ color: Colors.$textNeutral }}>
                {`  ${RANGE_LABEL[timePeriod] ?? ''}`}
              </Text>
            </Text>
          ) : (
            <Text variant="small" style={{ flex: 1, color: Colors.$textNeutral }}>
              No history yet
            </Text>
          )}
          {bucket !== 'all' ? (
            // A tinted chip with an ✕, so it reads as a button that clears the picked bucket.
            // (TouchableOpacity: NativeWind's Pressable drops a style given as a function.)
            <TouchableOpacity
              onPress={() => onBucketChange('all')}
              hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel="Show all on the chart"
              activeOpacity={0.7}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingLeft: 8,
                paddingRight: 10,
                paddingVertical: 4,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: Colors.rgba(Colors.$outlinePrimary, 0.5),
                backgroundColor: Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.12),
              }}
            >
              <X size={12} color={Colors.$iconPrimary} />
              <Text
                variant="small"
                style={{
                  color: Colors.$textPrimary,
                  fontWeight: '600',
                  fontSize: 12,
                  lineHeight: 14,
                }}
              >
                Show all
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <View style={{ height: graphHeight }}>
        <ChartPressProvider>
          <PriceGraph<ChartRow>
            xKey="day"
            yKeys={shown.map((b) => SERIES_Y_KEY[b])}
            data={chartData}
            colors={shown.map((b) => BREAKDOWN_SERIES_COLORS[b][0])}
            height={graphHeight}
          />
        </ChartPressProvider>
      </View>

      <CollectionBreakdown
        selectedSeries={shown}
        highlighted={bucket === 'all' ? null : bucket}
        changes={changes}
        onOpenBucket={onOpenBucket}
        onSelectBucket={(b) => onBucketChange(bucket === b ? 'all' : b)}
        footnote={footnote}
        style={{ marginTop: 2 }}
      />
    </View>
  )
}
