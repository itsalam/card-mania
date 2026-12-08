// ITS-183: the Market tab's filter sheet. Every choice is applied on the server
// (search_marketplace_listings), over all listed items, with a live count of the matches.
//
// Design refs (Mobbin):
// - OpenTable "Filters": "Sort by" and "Distance" as one-tap rows of options
//   (https://mobbin.com/screens/6cf1afde-800f-47d3-9a56-c97e5de258a6).
// - Klarna "Filter": price as $ min / max fields
//   (https://mobbin.com/screens/05fa51d0-d5d9-412f-b394-f5a2775f00b1).
// - Klook and Peerspace "Filters": "Clear" + "Show N results" footer
//   (https://mobbin.com/screens/0b7f4a4b-17d3-4889-9c54-1dcaf043b9e2,
//   https://mobbin.com/screens/bd7fe3d0-478d-4a90-b2e5-c39cb446d3c0).
// - Shopee "Filter": "4.5 Stars & Up" chips, used here for the minimum grade
//   (https://mobbin.com/screens/f9cbabeb-0bf7-4b17-a230-6709be776283).
// Built from the same parts as the collection filter sheet (ITS-138), so the two match.
//
// The choices are a draft until "Show N listings"; dismissing the sheet drops them.

import { centsToDollarsInput, dollarsToCents, toggleIn } from '@/client/collections/filters'
import {
  DEFAULT_MARKET_FILTERS,
  MARKET_SORT_LABELS,
  MarketFilters,
  MarketSort,
  activeMarketFilterCount,
  filterCountLabel,
  marketFiltersError,
  parseYear,
  useMarketplaceFilterOptions,
  useMarketplaceMatchCount,
  withGrading,
} from '@/client/marketplace/search'
import { Chip } from '@/components/ui/chip'
import { HeaderTitle } from '@/components/ui/header-title'
import { TextField } from '@/components/ui/input/base-input'
import { Modal } from '@/components/ui/modal'
import { SheetButton } from '@/components/ui/sheet-button'
import { Text } from '@/components/ui/text/base-text'
import { useSetting } from '@/features/settings'
import { DollarSign, Search } from 'lucide-react-native'
import React, { useEffect, useMemo, useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { ScrollView } from 'react-native-gesture-handler'
import { Colors } from 'react-native-ui-lib'

const SORTS = Object.entries(MARKET_SORT_LABELS).map(([value, label]) => ({
  value: value as MarketSort,
  label,
}))
const GRADE_MINS = [7, 8, 9, 9.5, 10]
const DISTANCES = [25, 100, 500]
const SETS_SHOWN = 12

function Section({
  title,
  hint,
  children,
}: {
  title: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <View style={{ gap: 10 }}>
      <Text variant="large" style={{ fontWeight: '600' }}>
        {title}
      </Text>
      {children}
      {hint ? (
        <Text variant="small" style={{ color: Colors.$textNeutral }}>
          {hint}
        </Text>
      ) : null}
    </View>
  )
}

function ChipRow({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>
}

const withCount = (label: string, count: number) => `${label} · ${count}`

export function MarketFilterSheet({
  visible,
  onDismiss,
  onApply,
  filters,
}: {
  visible: boolean
  onDismiss: () => void
  onApply: (filters: MarketFilters) => void
  filters: MarketFilters
}) {
  const { height } = useWindowDimensions()
  const location = useSetting('location').value
  const [draft, setDraft] = useState<MarketFilters>(filters)
  const [text, setText] = useState({ priceMin: '', priceMax: '', yearMin: '', yearMax: '' })
  const [setQuery, setSetQuery] = useState('')

  // Start from what's applied each time the sheet opens.
  useEffect(() => {
    if (!visible) return
    setDraft(filters)
    setText({
      priceMin: centsToDollarsInput(filters.priceMin ?? undefined),
      priceMax: centsToDollarsInput(filters.priceMax ?? undefined),
      yearMin: filters.yearMin?.toString() ?? '',
      yearMax: filters.yearMax?.toString() ?? '',
    })
    setSetQuery('')
  }, [visible, filters])

  const priceMin = dollarsToCents(text.priceMin)
  const priceMax = dollarsToCents(text.priceMax)
  const yearMin = parseYear(text.yearMin)
  const yearMax = parseYear(text.yearMax)
  const candidate = useMemo<MarketFilters>(
    () => ({
      ...draft,
      priceMin: priceMin.cents ?? null,
      priceMax: priceMax.cents ?? null,
      yearMin: yearMin.year ?? null,
      yearMax: yearMax.year ?? null,
    }),
    [draft, priceMin.cents, priceMax.cents, yearMin.year, yearMax.year]
  )
  const error =
    priceMin.invalid || priceMax.invalid
      ? 'Enter a price in dollars.'
      : yearMin.invalid || yearMax.invalid
        ? 'Enter a 4-digit year.'
        : marketFiltersError(candidate)

  // The player field searches as you type; wait for a pause before counting.
  const [counted, setCounted] = useState(candidate)
  useEffect(() => {
    const id = setTimeout(() => setCounted(candidate), 300)
    return () => clearTimeout(id)
  }, [candidate])

  const { data: options } = useMarketplaceFilterOptions(visible)
  const { data: matching } = useMarketplaceMatchCount(counted, visible && !error)

  const set = (patch: Partial<MarketFilters>) => setDraft((d) => ({ ...d, ...patch }))

  // Sets: the most common ones, search for the rest; picked ones always stay visible.
  const setOptions = useMemo(() => {
    const all = options?.sets ?? []
    const q = setQuery.trim().toLowerCase()
    const shown = q
      ? all.filter((s) => s.value.toLowerCase().includes(q))
      : all.slice(0, SETS_SHOWN)
    const picked = draft.sets
      .filter((v) => !shown.some((s) => s.value === v))
      .map((v) => all.find((s) => s.value === v) ?? { value: v, count: 0 })
    return [...shown, ...picked]
  }, [options?.sets, setQuery, draft.sets])

  const applyLabel =
    matching == null || error
      ? 'Show listings'
      : matching === 0
        ? 'No matching listings'
        : `Show ${matching} listing${matching === 1 ? '' : 's'}`
  const hasAny =
    activeMarketFilterCount(candidate) > 0 ||
    candidate.sort !== 'newest' ||
    Object.values(text).some(Boolean)
  const ungraded = draft.grading === 'ungraded'

  return (
    <Modal visible={visible} onDismiss={onDismiss}>
      {/* Modal title: centred, caption above (CLAUDE.md → Screen headers). */}
      <HeaderTitle
        caption={filterCountLabel(candidate) ? `${filterCountLabel(candidate)} on` : 'All listings'}
        title="Filters"
        style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 14 }}
      />
      <ScrollView
        style={{ maxHeight: height * 0.6 }}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 16, gap: 22 }}
        keyboardShouldPersistTaps="handled"
        testID="market-filter-sheet"
      >
        <Section title="Sort by">
          <ChipRow>
            {SORTS.map((s) => (
              <Chip
                inSheet
                key={s.value}
                label={s.label}
                active={draft.sort === s.value}
                onPress={() => set({ sort: s.value })}
              />
            ))}
          </ChipRow>
        </Section>

        <Section title="Price">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <TextField
                leadingAccessory={<DollarSign size={16} color={Colors.$textNeutral} />}
                keyboardType="decimal-pad"
                placeholder="Min"
                floatingPlaceholder
                value={text.priceMin}
                onChangeText={(v: string) => setText((t) => ({ ...t, priceMin: v }))}
                accessibilityLabel="Minimum price in US dollars"
              />
            </View>
            <Text style={{ color: Colors.$textNeutral }}>to</Text>
            <View style={{ flex: 1 }}>
              <TextField
                leadingAccessory={<DollarSign size={16} color={Colors.$textNeutral} />}
                keyboardType="decimal-pad"
                placeholder="Max"
                floatingPlaceholder
                value={text.priceMax}
                onChangeText={(v: string) => setText((t) => ({ ...t, priceMax: v }))}
                accessibilityLabel="Maximum price in US dollars"
              />
            </View>
          </View>
        </Section>

        <Section title="Player">
          <TextField
            leadingAccessory={<Search size={16} color={Colors.$textNeutral} />}
            placeholder="Player"
            floatingPlaceholder
            value={draft.player}
            onChangeText={(v: string) => set({ player: v })}
            autoCorrect={false}
            autoCapitalize="words"
            accessibilityLabel="Player name"
            testID="market-filter-player"
          />
        </Section>

        <Section title="Grading">
          <ChipRow>
            {(
              [
                ['all', 'All'],
                ['graded', 'Graded'],
                ['ungraded', 'Ungraded'],
              ] as const
            ).map(([value, label]) => (
              <Chip
                inSheet
                key={value}
                label={label}
                active={draft.grading === value}
                onPress={() => setDraft((d) => withGrading(d, value))}
              />
            ))}
          </ChipRow>
          {!ungraded && (options?.companies.length ?? 0) > 0 && (
            <ChipRow>
              {options!.companies.map((c) => (
                <Chip
                  inSheet
                  key={c.value}
                  label={withCount(c.value.toUpperCase(), c.count)}
                  active={draft.companies.includes(c.value)}
                  onPress={() => set({ companies: toggleIn(draft.companies, c.value) })}
                />
              ))}
            </ChipRow>
          )}
        </Section>

        {!ungraded && (
          <Section title="Minimum grade">
            <ChipRow>
              <Chip
                inSheet
                label="Any"
                active={draft.gradeMin == null}
                onPress={() => set({ gradeMin: null })}
              />
              {GRADE_MINS.map((g) => (
                <Chip
                  inSheet
                  key={g}
                  label={g === 10 ? '10' : `${g}+`}
                  accessibilityLabel={g === 10 ? 'Grade 10' : `Grade ${g} and up`}
                  active={draft.gradeMin === g}
                  onPress={() => set({ gradeMin: g })}
                />
              ))}
            </ChipRow>
          </Section>
        )}

        <Section
          title="Year"
          hint={
            options?.year_min && options.year_max
              ? `Listed cards are from ${options.year_min} to ${options.year_max}.`
              : undefined
          }
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <TextField
                keyboardType="number-pad"
                maxLength={4}
                placeholder="From"
                floatingPlaceholder
                value={text.yearMin}
                onChangeText={(v: string) => setText((t) => ({ ...t, yearMin: v }))}
                accessibilityLabel="First year"
              />
            </View>
            <Text style={{ color: Colors.$textNeutral }}>to</Text>
            <View style={{ flex: 1 }}>
              <TextField
                keyboardType="number-pad"
                maxLength={4}
                placeholder="To"
                floatingPlaceholder
                value={text.yearMax}
                onChangeText={(v: string) => setText((t) => ({ ...t, yearMax: v }))}
                accessibilityLabel="Last year"
              />
            </View>
          </View>
        </Section>

        <Section title="Serial number">
          <ChipRow>
            <Chip
              inSheet
              label="Serial-numbered only"
              active={draft.serialOnly}
              onPress={() => set({ serialOnly: !draft.serialOnly })}
            />
          </ChipRow>
        </Section>

        <Section
          title="Distance"
          hint={
            location
              ? `From ${location.city ?? 'your location'}. Only sellers who show their city on their profile.`
              : 'Set your location in Settings to filter by distance.'
          }
        >
          <ChipRow>
            <Chip
              inSheet
              label="Any"
              active={draft.withinKm == null}
              onPress={() => set({ withinKm: null })}
            />
            {DISTANCES.map((km) => (
              <Chip
                inSheet
                key={km}
                label={`${km} km`}
                accessibilityLabel={`Within ${km} kilometres`}
                disabled={!location}
                active={draft.withinKm === km}
                onPress={() => set({ withinKm: km })}
              />
            ))}
          </ChipRow>
        </Section>

        {(options?.genres.length ?? 0) > 0 && (
          <Section title="Sport">
            <ChipRow>
              {options!.genres.map((g) => (
                <Chip
                  inSheet
                  key={g.value}
                  label={withCount(g.value, g.count)}
                  active={draft.genres.includes(g.value)}
                  onPress={() => set({ genres: toggleIn(draft.genres, g.value) })}
                />
              ))}
            </ChipRow>
          </Section>
        )}

        {(options?.sets.length ?? 0) > 0 && (
          <Section title="Set">
            <TextField
              leadingAccessory={<Search size={16} color={Colors.$textNeutral} />}
              placeholder="Search sets"
              floatingPlaceholder
              value={setQuery}
              onChangeText={setSetQuery}
              autoCorrect={false}
              autoCapitalize="none"
              accessibilityLabel="Search sets"
            />
            {setOptions.length > 0 ? (
              <ChipRow>
                {setOptions.map((s) => (
                  <Chip
                    inSheet
                    key={s.value}
                    label={withCount(s.value, s.count)}
                    active={draft.sets.includes(s.value)}
                    onPress={() => set({ sets: toggleIn(draft.sets, s.value) })}
                  />
                ))}
              </ChipRow>
            ) : (
              <Text variant="small" style={{ color: Colors.$textNeutral }}>
                No sets match “{setQuery.trim()}”.
              </Text>
            )}
          </Section>
        )}
      </ScrollView>

      {error ? (
        <Text
          variant="small"
          style={{ color: Colors.$textDanger, paddingHorizontal: 20, paddingBottom: 8 }}
        >
          {error}
        </Text>
      ) : null}
      <View
        style={{
          flexDirection: 'row',
          gap: 12,
          paddingHorizontal: 20,
          paddingTop: 12,
          borderTopWidth: 1,
          borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
        }}
      >
        <View style={{ flex: 1 }}>
          <SheetButton
            label="Clear"
            variant="outline"
            disabled={!hasAny}
            onPress={() => {
              setDraft(DEFAULT_MARKET_FILTERS)
              setText({ priceMin: '', priceMax: '', yearMin: '', yearMax: '' })
            }}
          />
        </View>
        <View style={{ flex: 2 }}>
          <SheetButton
            label={applyLabel}
            variant="primary"
            disabled={Boolean(error)}
            onPress={() => onApply({ ...candidate, player: candidate.player.trim() })}
          />
        </View>
      </View>
    </Modal>
  )
}
