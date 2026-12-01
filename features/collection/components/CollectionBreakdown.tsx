'use client'
import {
  formatGain,
  formatGainPercent,
  gainRatio,
  usePortfolioGain,
} from '@/client/collections/item-details'
import { CollectionFilters } from '@/client/collections/filters'
import { useCollectionTotal, useWishlistTotal } from '@/client/collections/query'
import {
  splitOwnedValue,
  useCollectionValuation,
  ValueBucket,
} from '@/client/collections/valuation'
import { Text } from '@/components/ui/text/base-text'
import { formatCompactPrice } from '@/components/utils'
import { ChevronRight } from 'lucide-react-native'
import { MotiView } from 'moti'
import { Pressable, StyleProp, View, ViewStyle } from 'react-native'
import { Colors } from 'react-native-ui-lib'
import { DefaultCollectionData } from '../helpers'

/** The value series the breakdown and the Home chart share. */
export type BreakdownSeries = ValueBucket
export const BREAKDOWN_SERIES: readonly BreakdownSeries[] = ['pc', 'for_sale', 'wishlist']

export const BREAKDOWN_SERIES_COLORS: Record<BreakdownSeries, [string, string]> = {
  pc: DefaultCollectionData[2].colors as [string, string],
  for_sale: DefaultCollectionData[1].colors as [string, string],
  wishlist: DefaultCollectionData[0].colors as [string, string],
}

export type BucketChange = { cents: number; ratio: number | null } | null

/** "+$12.50 (+3.1%)", or just the amount when there's nothing to take a percentage of. */
export function formatBucketChange(change: NonNullable<BucketChange>) {
  return change.ratio == null
    ? formatGain(change.cents)
    : `${formatGain(change.cents)} (${formatGainPercent(change.ratio)})`
}

function cardCount(n: number) {
  return `${n} ${n === 1 ? 'card' : 'cards'}`
}

function Row({
  series,
  label,
  value,
  detail,
  count,
  change,
  highlighted,
  onPress,
  onSelect,
}: {
  series: BreakdownSeries
  label: string
  value: number
  detail: string
  count?: number
  /** ITS-139: change over the chart's range (Collection tab dashboard only). */
  change?: BucketChange
  highlighted?: boolean
  /** Opens the bucket's cards. */
  onPress?: () => void
  /** Collection tab dashboard: the row picks what the chart shows; the chevron opens the cards. */
  onSelect?: () => void
}) {
  const [color] = BREAKDOWN_SERIES_COLORS[series]
  const subtitle = [count != null ? cardCount(count) : null, detail].filter(Boolean).join(' · ')
  const changeText = change ? formatBucketChange(change) : null
  const content = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        minHeight: 44,
        paddingVertical: 4,
        paddingHorizontal: 8,
        marginHorizontal: -8,
        borderRadius: 10,
        backgroundColor: highlighted
          ? Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.12)
          : 'transparent',
      }}
    >
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      <View style={{ flex: 1, gap: 1 }}>
        <Text variant="small" style={{ fontWeight: '600' }}>
          {label}
        </Text>
        <Text variant="small" style={{ color: Colors.$textNeutral, fontSize: 12 }}>
          {subtitle}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 1 }}>
        <Text variant="small" style={{ fontWeight: '600' }}>
          {formatCompactPrice(value)}
        </Text>
        {changeText ? (
          <Text variant="small" style={{ color: gainColor(change!.cents), fontSize: 12 }}>
            {changeText}
          </Text>
        ) : null}
      </View>
      {onPress && onSelect ? (
        // Its own target beside the row's: 44pt tall, widened into the row's padding.
        <Pressable
          onPress={onPress}
          hitSlop={{ top: 6, bottom: 6, left: 10, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={`Open ${OPENS[series]}`}
          style={{ height: 32, width: 24, alignItems: 'center', justifyContent: 'center' }}
        >
          <ChevronRight size={16} color={Colors.$iconNeutral} />
        </Pressable>
      ) : onPress ? (
        <ChevronRight size={16} color={Colors.$iconNeutral} />
      ) : null}
    </View>
  )
  const summary = [`${label} ${formatCompactPrice(value)}`, subtitle, changeText]
    .filter(Boolean)
    .join(', ')
  if (onSelect) {
    return (
      <Pressable
        onPress={onSelect}
        accessibilityRole="button"
        accessibilityState={{ selected: !!highlighted }}
        accessibilityLabel={summary}
        accessibilityHint={
          highlighted ? 'Shows everything on the chart' : `Shows ${label} on the chart`
        }
      >
        {content}
      </Pressable>
    )
  }
  return onPress ? (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${summary}, Opens ${OPENS[series]}`}
    >
      {content}
    </Pressable>
  ) : (
    content
  )
}

/**
 * Where each bucket's cards are on the Collection tab (ITS-139): PC is the Vault without the
 * cards listed for sale.
 */
export const BUCKET_PAGE: Record<
  BreakdownSeries,
  { page: 'vault' | 'selling' | 'wishlist'; filters?: CollectionFilters }
> = {
  pc: { page: 'vault', filters: { listing: 'unlisted' } },
  for_sale: { page: 'selling' },
  wishlist: { page: 'wishlist' },
}

const OPENS: Record<BreakdownSeries, string> = {
  pc: 'your Vault, cards not listed',
  for_sale: 'Selling',
  wishlist: 'your Wishlist',
}

function gainColor(cents: number) {
  if (cents > 0) return Colors.$textSuccess
  if (cents < 0) return Colors.$textDanger
  return Colors.$textDefault
}

function GainRow({ label, cents, detail }: { label: string; cents: number; detail: string }) {
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
      accessible
      accessibilityLabel={`${label} ${formatGain(cents)}, ${detail}`}
    >
      <Text variant="small" style={{ color: Colors.$textNeutral }}>
        {label}
      </Text>
      <Text variant="small" style={{ color: gainColor(cents) }}>
        {formatGain(cents)}
        <Text variant="small" style={{ color: Colors.$textNeutralLight }}>
          {`  ${detail}`}
        </Text>
      </Text>
    </View>
  )
}

/**
 * ITS-137: gain on what you own (copies with a cost basis) and on what you've sold in the app.
 * Copies without a cost are left out and counted, so the figure never guesses.
 */
const DIVIDER_STYLE = {
  height: 1,
  marginVertical: 2,
  backgroundColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
}

function GainSection() {
  const { data: gain } = usePortfolioGain()
  if (!gain) return null
  const owned = gain.withCostQuantity + gain.withoutCostQuantity
  const sold = gain.realizedQuantity + gain.realizedWithoutCostQuantity
  if (gain.withCostQuantity === 0 && gain.realizedQuantity === 0) {
    return owned > 0 ? (
      <>
        <View style={DIVIDER_STYLE} />
        <Text variant="small" style={{ color: Colors.$textNeutralLight }}>
          {"Add what you paid (a card's Options → Cost, serial & notes) to see your gain."}
        </Text>
      </>
    ) : null
  }
  const ratio = gainRatio(gain.unrealizedCents, gain.costCents)
  return (
    <>
      <View style={DIVIDER_STYLE} />
      {gain.withCostQuantity > 0 ? (
        <GainRow
          label="Unrealized gain"
          cents={gain.unrealizedCents}
          detail={[
            ratio == null ? null : formatGainPercent(ratio),
            gain.withoutCostQuantity > 0 ? `${gain.withCostQuantity} of ${owned} copies` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        />
      ) : null}
      {gain.realizedQuantity > 0 ? (
        <GainRow
          label="Realized gain"
          cents={gain.realizedCents}
          detail={`${gain.realizedQuantity} of ${sold} sold`}
        />
      ) : null}
    </>
  )
}

/**
 * What you own, split into PC and For sale (they add up to Total Value, the Vault), with the
 * Wishlist below it as a separate, not-owned figure. The Vault already contains the Selling
 * cards, so the three collections can't be shown as shares of one sum without counting the
 * for-sale cards twice (ITS-133, docs/collections/valuation.md).
 *
 * Each row shows its card count and, with `onOpenBucket`, opens its cards (ITS-139). In the
 * Collection tab's dashboard the rows also show their change over the chart's range, a tap on
 * a row puts that bucket on the chart (`onSelectBucket`, tap again for everything), the
 * chevron opens the cards, and `highlighted` marks the bucket the chart is showing.
 */
export default function CollectionBreakdown({
  style,
  className,
  selectedSeries,
  highlighted,
  changes,
  onOpenBucket,
  onSelectBucket,
  footnote,
  showGain = true,
}: {
  style?: StyleProp<ViewStyle>
  className?: string
  /** Buckets drawn on the chart; the others fade in the split bar. */
  selectedSeries?: readonly string[]
  highlighted?: BreakdownSeries | null
  changes?: Partial<Record<BreakdownSeries, BucketChange>>
  onOpenBucket?: (series: BreakdownSeries) => void
  /** Rows pick the chart's bucket; with `onOpenBucket` the chevron opens the cards. */
  onSelectBucket?: (series: BreakdownSeries) => void
  footnote?: string
  /** ITS-137: unrealized and realized gain below the split. */
  showGain?: boolean
}) {
  const { data: wishlistTotal = 0 } = useWishlistTotal()
  const { data: sellingTotal = 0 } = useCollectionTotal({ collectionType: 'selling' })
  const { data: vaultTotal = 0 } = useCollectionTotal({ collectionType: 'vault' })
  const { total, pc, forSale } = splitOwnedValue(vaultTotal, sellingTotal)

  // Copies, priced or not. Selling copies are mirrored into the Vault, so PC is the difference.
  const { data: vaultVal } = useCollectionValuation({ collectionType: 'vault' })
  const { data: sellingVal } = useCollectionValuation({ collectionType: 'selling' })
  const { data: wishlistVal } = useCollectionValuation({ collectionType: 'wishlist' })
  const qty = (v?: { pricedQuantity: number; unpricedQuantity: number }) =>
    v ? v.pricedQuantity + v.unpricedQuantity : undefined
  const vaultQty = qty(vaultVal)
  const sellingQty = qty(sellingVal)
  const counts: Partial<Record<BreakdownSeries, number>> = {
    pc: vaultQty != null ? Math.max(0, vaultQty - (sellingQty ?? 0)) : undefined,
    for_sale: sellingQty,
    wishlist: qty(wishlistVal),
  }

  const selected = selectedSeries ?? BREAKDOWN_SERIES
  const owned = [
    { key: 'pc' as const, label: 'PC', value: pc },
    { key: 'for_sale' as const, label: 'For sale', value: forSale },
  ]
  const rowProps = (key: BreakdownSeries) => ({
    series: key,
    count: counts[key],
    change: changes?.[key],
    highlighted: highlighted === key,
    onPress: onOpenBucket ? () => onOpenBucket(key) : undefined,
    onSelect: onSelectBucket ? () => onSelectBucket(key) : undefined,
  })

  return (
    <View
      className={className}
      style={[
        {
          padding: 12,
          gap: 6,
          borderRadius: 12,
          backgroundColor: Colors.rgba(Colors.$backgroundNeutral, 0.5),
          borderWidth: 1,
          borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
        },
        style,
      ]}
    >
      {/* Owned value: PC + For sale = Total Value */}
      <View
        style={{
          flexDirection: 'row',
          height: 6,
          borderRadius: 99,
          overflow: 'hidden',
          gap: total > 0 ? 2 : 0,
          backgroundColor: Colors.$backgroundNeutral,
        }}
      >
        {owned.map((r) =>
          total > 0 && r.value > 0 ? (
            <MotiView
              key={r.key}
              animate={{ opacity: selected.includes(r.key) ? 1 : 0.15 }}
              transition={{ type: 'timing', duration: 200 }}
              style={{ flex: r.value / total, backgroundColor: BREAKDOWN_SERIES_COLORS[r.key][0] }}
            />
          ) : null
        )}
      </View>
      {owned.map((r) => (
        <Row
          key={r.key}
          {...rowProps(r.key)}
          label={r.label}
          value={r.value}
          detail={`${total > 0 ? Math.round((r.value / total) * 100) : 0}%`}
        />
      ))}

      {/* Not owned, so it sits apart from the split and has no share of it. */}
      <View
        style={{
          height: 1,
          marginVertical: 2,
          backgroundColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
        }}
      />
      <Row {...rowProps('wishlist')} label="Wishlist" value={wishlistTotal} detail="Not owned" />

      {showGain ? <GainSection /> : null}

      {footnote ? (
        <Text
          variant="small"
          numberOfLines={1}
          style={{ color: Colors.$textNeutralLight, fontSize: 11 }}
        >
          {footnote}
        </Text>
      ) : null}
    </View>
  )
}
