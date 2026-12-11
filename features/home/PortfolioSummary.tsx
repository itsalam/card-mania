import { formatGain, formatGainPercent } from '@/client/collections/item-details'
import { bucketChange, countChange, rangeStartMs } from '@/client/collections/valuation'
import { TIME_PERIODS_DURATION } from '@/components/graphs/constants'
import { useTimeRange } from '@/components/graphs/hooks/useDateRange'
import { DateRangeProvider } from '@/components/graphs/PriceGraph'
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
import { ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { Pressable, StyleProp, View, ViewStyle } from 'react-native'
import { Colors } from 'react-native-ui-lib'
import { useCollapsibleHeaderEvent, useCollapsibleHeaderEvents } from '../collection/ui'
import { BreakdownSeries, BUCKET_PAGE } from '../collection/components/CollectionBreakdown'
import { router } from 'expo-router'
import { BreakdownCompact, BreakdownData, useBreakdownData } from './BreakdownCompact'

const BORDER_COLOR_COLLAPSED = Colors.$outlineNeutral
const BORDER_COLOR_EXPANDED = Colors.$outlinePrimary
const BORDER_WIDTH = 2
const CHIP_HEIGHT = 24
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
  '3M': 'past 3 months',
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
  large,
  corner,
  loading,
  hero,
  style,
}: {
  label: string
  value: string
  valueColor?: string
  delta: string | null
  deltaTone?: number | null
  range: string
  large?: boolean
  corner?: ReactNode
  /** Totals still loading: a dash and a blank delta line, not "$0" / "No history yet". */
  loading?: boolean
  /** The purple headline card. */
  hero?: boolean
  style?: StyleProp<ViewStyle>
}) {
  const onFill = (alpha: number) => Colors.rgba(Colors.$textOnFill, alpha)
  const labelColor = hero ? onFill(0.75) : Colors.$textNeutral
  const Container = hero ? HeroCard : View
  return (
    <Container style={[hero ? HERO_CARD_STYLE : SUMMARY_CARD_STYLE, { gap: 2 }, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[CAPTION_STYLE, { color: labelColor }]}>{label}</Text>
          <Text
            variant={large ? 'h2' : 'h3'}
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[
              large ? { fontSize: 34, lineHeight: 40 } : { fontSize: 24, lineHeight: 30 },
              valueColor && !loading ? { color: valueColor } : null,
              hero ? { color: Colors.$textOnFill } : null,
            ]}
          >
            {loading ? '—' : value}
          </Text>
        </View>
        {corner}
      </View>
      <Text
        variant="small"
        numberOfLines={1}
        style={{ color: hero ? onFill(0.92) : deltaColor(deltaTone) }}
      >
        {loading ? ' ' : (delta ?? 'No history yet')}
        {delta && !loading ? (
          <Text variant="small" style={{ color: labelColor }}>{`  ${range}`}</Text>
        ) : null}
      </Text>
    </Container>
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

/** Total Value, Cards and Change, all over the range picked in the corner pill. */
function SummaryStats({ data, rangeControl }: { data: BreakdownData; rangeControl: ReactNode }) {
  const { timePeriod } = useTimeRange()
  const startMs = rangeStartMs(timePeriod, TIME_PERIODS_DURATION)
  const range = RANGE_LABEL[timePeriod] ?? ''

  const value = bucketChange(data.rows, ['pc', 'for_sale'], data.total, startMs)
  const cardCount = Number(data.vaultHistory?.[data.vaultHistory.length - 1]?.quantity_total ?? 0)
  const added = countChange(data.vaultHistory, cardCount, startMs)
  const pct = value?.ratio ?? null

  return (
    <View style={{ gap: 8 }}>
      <SummaryStatCard
        large
        hero
        label="Total Value"
        loading={data.isLoading}
        value={formatCompactPrice(data.total)}
        delta={value ? formatGain(value.cents) : null}
        deltaTone={value?.cents}
        range={range}
        // Tucked into the card's corner, as on the Collection tab.
        corner={<View style={{ marginTop: -6, marginRight: -6 }}>{rangeControl}</View>}
      />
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
      events?.emit({ type: 'resize', extra: h > 0 ? (expandedRef.current ? h : 0) : undefined })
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
      {/* Single bordered card containing all content */}
      <MotiView
        animate={{ borderColor: expanded ? BORDER_COLOR_EXPANDED : BORDER_COLOR_COLLAPSED }}
        transition={{ type: 'timing', duration: instant ? 0 : BREAKDOWN_TOGGLE_MS }}
        style={{
          borderWidth: BORDER_WIDTH,
          borderRadius: 20,
          padding: 12,
          paddingBottom: 12 + CHIP_HEIGHT / 2,
        }}
      >
        <SummaryStats data={data} rangeControl={rangeControl} />

        {/* Accordion — expands inside the card; outer page ScrollView handles scrolling */}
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
              style={{ paddingTop: 12 }}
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
              {/* ITS-139: the value chart is on the Collection tab; each row opens its cards
                  there (PC → Vault, not listed). */}
              <BreakdownCompact data={data} onOpenBucket={openBucket} />
            </View>
          </OnboardingTarget>
        </MotiView>
      </MotiView>

      {/* Chip straddling the bottom border of the card */}
      <View style={{ alignItems: 'center', marginTop: -(CHIP_HEIGHT / 2 + BORDER_WIDTH) }}>
        <Pressable
          onPress={() => setOpen(!expandedRef.current)}
          style={{
            height: CHIP_HEIGHT,
            borderRadius: 99,
            paddingHorizontal: 10,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            backgroundColor: expanded ? BORDER_COLOR_EXPANDED : BORDER_COLOR_COLLAPSED,
          }}
        >
          <Text variant="small" style={{ color: Colors.$textDefault, lineHeight: CHIP_HEIGHT }}>
            View breakdown
          </Text>
          <ChevronIcon size={12} color={Colors.$textDefault} />
        </Pressable>
      </View>
    </View>
  )
}
