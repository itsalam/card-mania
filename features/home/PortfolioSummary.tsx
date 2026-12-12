import { formatGain, formatGainPercent } from '@/client/collections/item-details'
import {
  bucketChange,
  bucketSeries,
  countChange,
  rangeStartMs,
} from '@/client/collections/valuation'
import { TIME_PERIODS_DURATION } from '@/components/graphs/constants'
import { useTimeRange } from '@/components/graphs/hooks/useDateRange'
import { DateRangeProvider } from '@/components/graphs/PriceGraph'
import { ValueSparkline } from '@/components/graphs/ValueSparkline'
import { STAT_CARD_STYLE } from '@/components/ui/stat-card'
import { Text } from '@/components/ui/text/base-text'
import { formatCompactPrice } from '@/components/utils'
import { OnboardingTarget } from '@/features/onboarding/OnboardingTarget'
import { useOnboardingStore } from '@/features/onboarding/OnboardingProvider'
import { TOURS } from '@/features/onboarding/steps'
import { ChevronDown, ChevronUp } from 'lucide-react-native'
import { BRAND_PURPLE } from '@/lib/constants'
import { LinearGradient } from 'expo-linear-gradient'
import { MotiView } from 'moti'
import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { StyleProp, TouchableOpacity, View, ViewStyle } from 'react-native'
import { Colors } from 'react-native-ui-lib'
import { useCollapsibleHeaderEvent, useCollapsibleHeaderEvents } from '../collection/ui'
import { BreakdownSeries, BUCKET_PAGE } from '../collection/components/CollectionBreakdown'
import { router } from 'expo-router'
import { BreakdownCompact, BreakdownData, useBreakdownData } from './BreakdownCompact'

const CHIP_HEIGHT = 28
const BORDER_WIDTH = 2
// Closed, the Total Value card stands alone: the border fades out rather than outlining it.
// (Still 2px wide, so nothing shifts when it comes back.)
const BORDER_COLOR_COLLAPSED = Colors.rgba(Colors.$outlinePrimary, 0) ?? 'transparent'
const BORDER_COLOR_EXPANDED = Colors.$outlinePrimary
// The condensed value chart beside the total.
const SPARK_HEIGHT = 84
// The range pill's row, which opens above the chart when the breakdown does.
const RANGE_ROW_HEIGHT = 34
// Open height until the breakdown has been measured; after that it opens to exactly its
// measured height, so nothing is cut off.
const BREAKDOWN_FALLBACK_HEIGHT = 300

function openBucket(bucket: BreakdownSeries) {
  const { page, filters } = BUCKET_PAGE[bucket]
  router.navigate({ pathname: '/collection', params: { page, listing: filters?.listing } })
}
const BREAKDOWN_TOGGLE_MS = 280

const RANGE_LABEL: Record<string, string> = {
  '1W': 'past week',
  '1M': 'past month',
  '3M': 'past quarter',
  '1Y': 'past year',
  all: 'all time',
}

function deltaColor(n: number | null | undefined) {
  if (!n) return Colors.$textNeutral
  return n > 0 ? Colors.$textSuccess : Colors.$textDanger
}

// The shared stat tile (the Collection tab's value-card look), with room inside.
const SUMMARY_CARD_STYLE: ViewStyle = { ...STAT_CARD_STYLE, padding: 12 }

// The headline value card: a brand-purple gradient, as in the adjusted Master File mockup
// (ITS-169/170). Fixed brand colours, the same in light and dark, so text on it is $textOnFill.
const HERO_GRADIENT = [BRAND_PURPLE[50], BRAND_PURPLE[30], BRAND_PURPLE[10]] as const

/** Label, value, then a delta line over the chosen range, as on the Collection tab's card. */
function SummaryStatCard({
  label,
  value,
  valueColor,
  delta,
  deltaTone,
  range,
  loading,
  style,
}: {
  label: string
  value: string
  valueColor?: string
  delta: string | null
  deltaTone?: number | null
  range: string
  /** Totals still loading: a dash and a blank delta line, not "$0" / "No history yet". */
  loading?: boolean
  style?: StyleProp<ViewStyle>
}) {
  return (
    <View style={[SUMMARY_CARD_STYLE, { gap: 2 }, style]}>
      <Text style={[CAPTION_STYLE, { color: Colors.$textNeutral }]}>{label}</Text>
      <Text
        variant="h3"
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[
          { fontSize: 24, lineHeight: 30 },
          valueColor && !loading ? { color: valueColor } : null,
        ]}
      >
        {loading ? '—' : value}
      </Text>
      <Text variant="small" numberOfLines={1} style={{ color: deltaColor(deltaTone) }}>
        {loading ? ' ' : (delta ?? 'No history yet')}
        {delta && !loading ? (
          <Text variant="small" style={{ color: Colors.$textNeutral }}>{`  ${range}`}</Text>
        ) : null}
      </Text>
    </View>
  )
}

/** SpaceMono uppercase caption over a stat value, as in the mockup's stat tiles. */
const CAPTION_STYLE = {
  fontFamily: 'SpaceMono',
  fontSize: 11,
  lineHeight: 16,
  letterSpacing: 1,
  textTransform: 'uppercase',
} as const

const HERO_CARD_STYLE: ViewStyle = { borderRadius: 18, padding: 14, overflow: 'hidden' }

function HeroCard({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <LinearGradient
      colors={HERO_GRADIENT}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={style}
    >
      {children}
    </LinearGradient>
  )
}

/** Values over the range picked in the pill, shared by the hero card and the two below it. */
function useSummaryValues(data: BreakdownData) {
  const { timePeriod } = useTimeRange()
  const startMs = rangeStartMs(timePeriod, TIME_PERIODS_DURATION)
  const value = bucketChange(data.rows, ['pc', 'for_sale'], data.total, startMs)
  const cardCount = Number(data.vaultHistory?.[data.vaultHistory.length - 1]?.quantity_total ?? 0)
  const added = countChange(data.vaultHistory, cardCount, startMs)
  const series = useMemo(
    () => bucketSeries(data.rows, ['pc', 'for_sale'], data.total, startMs),
    [data.rows, data.total, startMs]
  )
  return {
    range: RANGE_LABEL[timePeriod] ?? '',
    value,
    cardCount,
    added,
    pct: value?.ratio ?? null,
    series,
  }
}

/**
 * The Total Value card, full width: the value and its change, with a condensed white chart of
 * the range beside them (high, low and week-ago values marked only when they differ much from
 * now). Opening the breakdown reveals the range pill under them.
 */
function HeroValueCard({
  data,
  rangeControl,
  expanded,
  instant,
}: {
  data: BreakdownData
  rangeControl: ReactNode
  expanded: boolean
  instant: boolean
}) {
  const { range, value, series } = useSummaryValues(data)
  const onFill = (alpha: number) => Colors.rgba(Colors.$textOnFill, alpha)
  return (
    <HeroCard style={[HERO_CARD_STYLE, { paddingBottom: CHIP_HEIGHT / 2 + 6 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[CAPTION_STYLE, { color: onFill(0.75) }]}>Total Value</Text>
          <Text
            variant="h2"
            numberOfLines={1}
            adjustsFontSizeToFit
            style={{ fontSize: 34, lineHeight: 40, color: Colors.$textOnFill }}
          >
            {data.isLoading ? '—' : formatCompactPrice(data.total)}
          </Text>
          <Text variant="small" numberOfLines={1} style={{ color: onFill(0.92) }}>
            {data.isLoading ? ' ' : value ? formatGain(value.cents) : 'No history yet'}
            {value && !data.isLoading ? (
              // The breakdown's smaller size, so the change and its range fit beside the chart.
              <Text variant="small" style={{ color: onFill(0.75), fontSize: 11 }}>
                {`  ${range}`}
              </Text>
            ) : null}
          </Text>
        </View>
        {/* Condensed chart of the range, beside the total. */}
        <View style={{ width: '46%', height: SPARK_HEIGHT }}>
          {series.length >= 2 ? (
            <ValueSparkline
              data={series}
              height={SPARK_HEIGHT}
              color={Colors.$textOnFill}
              labelColor={Colors.$textOnFill}
            />
          ) : null}
        </View>
      </View>
      <MotiView
        animate={{ height: expanded ? RANGE_ROW_HEIGHT : 0, opacity: expanded ? 1 : 0 }}
        transition={{ type: 'timing', duration: instant ? 0 : BREAKDOWN_TOGGLE_MS }}
        style={{ overflow: 'hidden' }}
        pointerEvents={expanded ? 'auto' : 'none'}
      >
        {/* Pinned at its full height inside the growing row, so the pill is revealed rather
            than squeezed: it lays out (and its tab highlight measures) once, at its real size,
            and never stretches while the row opens or closes. */}
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: RANGE_ROW_HEIGHT,
            justifyContent: 'flex-end',
            alignItems: 'flex-start',
          }}
        >
          {rangeControl}
        </View>
      </MotiView>
    </HeroCard>
  )
}

/** Cards and Change, shown with the breakdown. */
function SecondaryStats({ data }: { data: BreakdownData }) {
  const { range, value, cardCount, added, pct } = useSummaryValues(data)
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <SummaryStatCard
        style={{ flex: 1 }}
        label="Cards"
        loading={data.isLoading}
        value={String(cardCount)}
        delta={added == null ? null : `${added >= 0 ? '+' : '−'}${Math.abs(added)} added`}
        deltaTone={added}
        range={range}
      />
      <SummaryStatCard
        style={{ flex: 1 }}
        label="Change"
        loading={data.isLoading}
        value={pct == null ? '—' : formatGainPercent(pct)}
        valueColor={deltaColor(pct)}
        delta={value ? formatGain(value.cents) : null}
        deltaTone={value?.cents}
        range={range}
      />
    </View>
  )
}

/** The home summary; the range pill drives the stat cards and the breakdown's chart. */
export function PortfolioSummary({ style }: { style?: StyleProp<ViewStyle> }) {
  const data = useBreakdownData()
  return (
    <DateRangeProvider
      compact
      isLoading={data.isLoading}
      renderChildren={(rangeControl) => (
        <PortfolioSummaryBody style={style} data={data} rangeControl={rangeControl} />
      )}
    />
  )
}

function PortfolioSummaryBody({
  style,
  data,
  rangeControl,
}: {
  style?: StyleProp<ViewStyle>
  data: BreakdownData
  rangeControl: ReactNode
}) {
  const [expanded, setExpanded] = useState(false)
  // Closes with no animation after a dismiss-all, since the card is already off screen.
  const [instant, setInstant] = useState(false)
  // The breakdown's natural height (its content lays out fully even while clipped to 0), so
  // the collapsing header can be told how much the card is about to grow or shrink.
  const breakdownHeight = useRef(0)
  const [breakdownOpenHeight, setBreakdownOpenHeight] = useState(BREAKDOWN_FALLBACK_HEIGHT)
  const events = useCollapsibleHeaderEvents()

  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => clearTimeout(settleTimer.current ?? undefined), [])

  // Source of truth for open/closed, updated on the tap itself. `expanded` state lags until the
  // next render, so rapid taps compared against it could report a change that never happened.
  const expandedRef = useRef(false)

  // Brackets a size change with 'resize' (the breakdown's absolute extra height, sent before the
  // layout moves) and 'resized' (once the maxHeight animation has finished), so the collapsing
  // header never measures the card mid-animation. The animation runs on the UI thread and fires
  // no layouts of its own, so the end is timed from its known duration; rapid toggles keep
  // pushing it back, so 'resized' only goes out once things are still.
  const reportSize = useCallback(
    (settleMs: number) => {
      const h = breakdownHeight.current
      events?.emit({
        type: 'resize',
        extra: h > 0 ? (expandedRef.current ? h + RANGE_ROW_HEIGHT : 0) : undefined,
      })
      if (settleTimer.current) clearTimeout(settleTimer.current)
      settleTimer.current = setTimeout(() => events?.emit({ type: 'resized' }), settleMs + 50)
    },
    [events]
  )

  const setOpen = useCallback(
    (next: boolean, opts?: { instant?: boolean }) => {
      if (next === expandedRef.current) return
      expandedRef.current = next
      const instantNext = Boolean(opts?.instant)
      setInstant(instantNext)
      setExpanded(next)
      reportSize(instantNext ? 0 : BREAKDOWN_TOGGLE_MS)
    },
    [reportSize]
  )

  // Open breakdown: one scroll dismisses the whole card. Once it's gone, close the breakdown so
  // the card comes back compact.
  useEffect(() => {
    events?.emit({ type: 'dismissible', value: expanded })
  }, [events, expanded])
  useEffect(() => () => events?.emit({ type: 'dismissible', value: false }), [events])
  useCollapsibleHeaderEvent((event) => {
    if (event.type === 'dismissed') setOpen(false, { instant: true })
  })

  // The tour's "Track Your Items" step spotlights the expanded breakdown, which is clipped while
  // collapsed — open it when the tour reaches that step.
  const graphsStepActive = useOnboardingStore(
    (s) => s.active && TOURS[s.tourId][s.currentIndex]?.id === 'collection-graphs'
  )
  useEffect(() => {
    if (graphsStepActive) setOpen(true)
  }, [graphsStepActive, setOpen])

  const ChevronIcon = expanded ? ChevronUp : ChevronDown

  return (
    <View style={style}>
      {/* The bordered card: the Total Value card fills it edge to edge, and the breakdown opens
          inside it, padded, under that card. */}
      <MotiView
        animate={{ borderColor: expanded ? BORDER_COLOR_EXPANDED : BORDER_COLOR_COLLAPSED }}
        transition={{ type: 'timing', duration: instant ? 0 : BREAKDOWN_TOGGLE_MS }}
        style={{ borderWidth: BORDER_WIDTH, borderRadius: 20 }}
      >
        <HeroValueCard
          data={data}
          rangeControl={rangeControl}
          expanded={expanded}
          instant={instant}
        />

        {/* Accordion under the card; the outer page ScrollView handles scrolling. */}
        <MotiView
          animate={{ height: expanded ? breakdownOpenHeight : 0, opacity: expanded ? 1 : 0 }}
          transition={{ type: 'timing', duration: instant ? 0 : BREAKDOWN_TOGGLE_MS }}
          style={{ overflow: 'hidden' }}
        >
          {/* The whole expanded breakdown is the tour's "Track Your Items" spotlight. */}
          {/* Absolute, so the closed (height 0) container can't squeeze it: it always lays out
              at full height, which is what the container opens to. */}
          <OnboardingTarget
            id="collection-graphs"
            style={{ position: 'absolute', top: 0, left: 0, right: 0 }}
          >
            <View
              style={{
                paddingHorizontal: 12,
                paddingTop: 12,
                paddingBottom: 12 + CHIP_HEIGHT / 2,
                gap: 12,
              }}
              onLayout={(e) => {
                const h = Math.ceil(e.nativeEvent.layout.height)
                if (h === breakdownHeight.current) return
                breakdownHeight.current = h
                if (h > 0) setBreakdownOpenHeight(h)
                // Content grew or shrank while open (e.g. the charts loaded): the header's
                // height changes with it.
                if (expandedRef.current) reportSize(BREAKDOWN_TOGGLE_MS)
              }}
            >
              <SecondaryStats data={data} />
              {/* ITS-139: each row opens its cards on the Collection tab (PC → Vault, not
                  listed). */}
              <BreakdownCompact data={data} onOpenBucket={openBucket} />
            </View>
          </OnboardingTarget>
        </MotiView>
      </MotiView>

      {/* Chip straddling the border's bottom edge (the Total Value card's own bottom edge while
          closed). Outlined, on an opaque base with the accent tint over it, and raised, so it reads
          as a button against the purple card. */}
      <View style={{ alignItems: 'center', marginTop: -(CHIP_HEIGHT / 2 + BORDER_WIDTH) }}>
        <TouchableOpacity
          onPress={() => setOpen(!expandedRef.current)}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          hitSlop={{ top: 8, bottom: 8 }}
          style={{
            height: CHIP_HEIGHT,
            borderRadius: 999,
            borderWidth: 1.5,
            borderColor: Colors.$outlinePrimary,
            backgroundColor: Colors.$backgroundDefault,
            overflow: 'hidden',
            shadowColor: '#000',
            shadowOpacity: 0.18,
            shadowRadius: 6,
            shadowOffset: { width: 0, height: 2 },
            elevation: 3,
          }}
        >
          <View
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              paddingHorizontal: 12,
              backgroundColor: Colors.rgba(Colors.$backgroundPrimaryHeavy, expanded ? 0.22 : 0.12),
            }}
          >
            <Text
              variant="small"
              style={{ color: Colors.$textPrimary, fontWeight: '600', lineHeight: CHIP_HEIGHT - 3 }}
            >
              {expanded ? 'Hide breakdown' : 'View breakdown'}
            </Text>
            <ChevronIcon size={14} color={Colors.$iconPrimary} />
          </View>
        </TouchableOpacity>
      </View>
    </View>
  )
}
