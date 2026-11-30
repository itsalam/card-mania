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
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Text } from '@/components/ui/text/base-text'
import { formatPrice } from '@/components/utils'
import { router } from 'expo-router'
import { ReactNode, useCallback, useMemo, useState } from 'react'
import { View } from 'react-native'
import { Colors } from 'react-native-ui-lib'
import CollectionBreakdown, {
  BREAKDOWN_SERIES_COLORS,
  BucketChange,
  formatBucketChange,
} from '../collection/components/CollectionBreakdown'
import { useCollectionHistory } from '../collection/hooks'

/** What the dashboard shows: what you own (PC + For sale) or one bucket. */
export type DashboardBucket = 'all' | ValueBucket

const SHOWN: Record<DashboardBucket, readonly ValueBucket[]> = {
  all: ['pc', 'for_sale'],
  pc: ['pc'],
  for_sale: ['for_sale'],
  wishlist: ['wishlist'],
}

const BUCKET_OPTIONS: { value: DashboardBucket; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'pc', label: 'PC' },
  { value: 'for_sale', label: 'For sale' },
  { value: 'wishlist', label: 'Wishlist' },
]

const HEADLINE_LABEL: Record<DashboardBucket, string> = {
  all: 'Total Value change',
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

// Where each row leads on the Collection tab: PC is the Vault without the cards listed for sale.
const OPEN_PARAMS: Record<ValueBucket, { page: string; listing?: string }> = {
  pc: { page: 'vault', listing: 'unlisted' },
  for_sale: { page: 'selling' },
  wishlist: { page: 'wishlist' },
}

function changeColor(cents: number) {
  if (cents > 0) return Colors.$textSuccess
  if (cents < 0) return Colors.$textDanger
  return Colors.$textNeutral
}

/**
 * ITS-139: the collection dashboard inside Home's breakdown. A bucket pill (All / PC / For sale
 * / Wishlist) picks what the headline and the chart show; the headline's change and each row's
 * follow the chart's range. Rows open their cards on the Collection tab.
 *
 * Layout: value + range change above the chart, then per-bucket rows (Fidelity
 * https://mobbin.com/screens/0dd015e1-3253-461b-bbd5-6625be377fb5, Quicken
 * https://mobbin.com/screens/85953064-3237-46c2-acf4-c129a6547d36, Acorns
 * https://mobbin.com/screens/0dd296f5-10aa-4298-b24b-1eefb3cd110b).
 */
export function ValueDashboard({
  graphHeight = 232,
  footnote,
}: {
  graphHeight?: number
  footnote?: string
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
      isLoading={wLoading || sLoading || vLoading}
      renderChildren={(rangeControl) => (
        <DashboardBody
          rows={rows}
          bucket={bucket}
          onBucketChange={setBucket}
          rangeControl={rangeControl}
          graphHeight={graphHeight}
          footnote={footnote}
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
}: {
  rows: ReturnType<typeof bucketHistory>
  bucket: DashboardBucket
  onBucketChange: (bucket: DashboardBucket) => void
  rangeControl: ReactNode
  graphHeight: number
  footnote?: string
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

  const openBucket = useCallback((b: ValueBucket) => {
    router.navigate({ pathname: '/collection', params: OPEN_PARAMS[b] })
  }, [])

  return (
    <View style={{ gap: 10 }}>
      <View style={{ gap: 2, paddingHorizontal: 4 }}>
        <Text variant="small" style={{ color: Colors.$textNeutral }}>
          {HEADLINE_LABEL[bucket]}
        </Text>
        {/* "All" is the Total Value card right above, so only a single bucket repeats a value. */}
        {bucket !== 'all' ? (
          <Text variant="h3" numberOfLines={1} adjustsFontSizeToFit>
            {headlineCents > 0 ? formatPrice(headlineCents) : '$0.00'}
          </Text>
        ) : null}
        {headlineChange ? (
          <Text variant="small" style={{ color: changeColor(headlineChange.cents) }}>
            {formatBucketChange(headlineChange)}
            <Text variant="small" style={{ color: Colors.$textNeutral }}>
              {`  ${RANGE_LABEL[timePeriod] ?? ''}`}
            </Text>
          </Text>
        ) : (
          <Text variant="small" style={{ color: Colors.$textNeutral }}>
            No history yet
          </Text>
        )}
      </View>

      {/* Same pill as the range control below (DateRangeProvider pads it 12px too). */}
      <View style={{ paddingHorizontal: 12 }}>
        <Tabs value={bucket} onValueChange={(v) => onBucketChange(v as DashboardBucket)}>
          <TabsList>
            {BUCKET_OPTIONS.map((o) => (
              <TabsTrigger key={o.value} value={o.value} style={{ paddingHorizontal: 10 }}>
                <Text variant="small" style={{ fontSize: 13, lineHeight: 16 }}>
                  {o.label}
                </Text>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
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
      {rangeControl}

      <CollectionBreakdown
        selectedSeries={shown}
        highlighted={bucket === 'all' ? null : bucket}
        changes={changes}
        onOpenBucket={openBucket}
        footnote={footnote}
        style={{ marginTop: 4 }}
      />
    </View>
  )
}
