// ITS-138: the collection's filter sheet: grade, category, listing status and value range, with
// a live count of the cards the choices match.
//
// Design refs (Mobbin):
// - Klook "Filters": chip sections, a price range, and a "Clear / Show N results" footer
//   (https://mobbin.com/screens/36216a1a-acec-4a99-8015-1262338b6af5).
// - Insight Timer "Filter by..": chip groups per section, "Clear all" + "Show 169 results"
//   (https://mobbin.com/screens/f532c0e9-58ed-44c0-9d6e-572b20aeba58).
// - Airbnb and Venmo filters: minimum / maximum typed into two fields
//   (https://mobbin.com/screens/48992aea-f113-4e2b-98e9-9de88e38e136,
//   https://mobbin.com/screens/db276549-497a-43ff-93ea-54a5de06f8e0).
//
// The choices are a draft until "Show N cards"; dismissing the sheet drops them.

import {
  CollectionFilters,
  activeFilterCount,
  centsToDollarsInput,
  dollarsToCents,
  normalizeFilters,
  toggleIn,
  useCollectionFacets,
  valueRangeError,
} from '@/client/collections/filters'
import { Chip } from '@/components/ui/chip'
import { HeaderTitle } from '@/components/ui/header-title'
import { TextField } from '@/components/ui/input/base-input'
import { Modal } from '@/components/ui/modal'
import { SheetButton } from '@/components/ui/sheet-button'
import { Text } from '@/components/ui/text/base-text'
import { formatPrice } from '@/components/utils'
import { DollarSign } from 'lucide-react-native'
import React, { useEffect, useMemo, useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { ScrollView } from 'react-native-gesture-handler'
import { Colors } from 'react-native-ui-lib'

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Text variant="large" style={{ fontWeight: '600' }}>
        {title}
      </Text>
      {children}
    </View>
  )
}

function ChipRow({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>
}

const withCount = (label: string, count: number) => `${label} · ${count}`

/** "PSA (Professional Sports Authenticator)" → "PSA": the chip shows the short name. */
const companyLabel = (slug: string) => slug.toUpperCase()

export function CollectionFilterSheet({
  visible,
  onDismiss,
  onApply,
  collectionId,
  search,
  filters,
  showListing,
}: {
  visible: boolean
  onDismiss: () => void
  onApply: (filters: CollectionFilters) => void
  collectionId: string | undefined
  search?: string
  filters: CollectionFilters
  /** Only collections that can hold listed copies (the Vault) offer a listing filter. */
  showListing: boolean
}) {
  const { height } = useWindowDimensions()
  const [draft, setDraft] = useState<CollectionFilters>(filters)
  const [minText, setMinText] = useState('')
  const [maxText, setMaxText] = useState('')

  // Start from what's applied each time the sheet opens.
  useEffect(() => {
    if (!visible) return
    setDraft(filters)
    setMinText(centsToDollarsInput(filters.min_value))
    setMaxText(centsToDollarsInput(filters.max_value))
  }, [visible, filters])

  const min = dollarsToCents(minText)
  const max = dollarsToCents(maxText)
  const candidate = useMemo<CollectionFilters>(
    () => ({ ...draft, min_value: min.cents, max_value: max.cents }),
    [draft, min.cents, max.cents]
  )
  const rangeError =
    min.invalid || max.invalid ? 'Enter an amount in dollars.' : valueRangeError(candidate)

  // Option counts are for the whole collection (within the search); `matching` follows the draft.
  const { data: facets } = useCollectionFacets(
    collectionId,
    search,
    rangeError ? draft : candidate,
    visible
  )

  const grades = draft.grades ?? []
  const genres = draft.genres ?? []
  const set = (patch: Partial<CollectionFilters>) => setDraft((d) => ({ ...d, ...patch }))

  // Offer what the collection holds, plus anything already picked (so it can be cleared).
  const companies = useMemo(() => {
    const list = [...(facets?.companies ?? [])]
    for (const g of grades) {
      if (g !== 'raw' && g !== 'graded' && !list.some((c) => c.slug === g)) {
        list.push({ slug: g, name: g, count: 0 })
      }
    }
    return list
  }, [facets?.companies, grades])
  const genreOptions = useMemo(() => {
    const list = [...(facets?.genres ?? [])]
    for (const g of genres) {
      if (!list.some((o) => o.value === g)) list.push({ value: g, count: 0 })
    }
    return list
  }, [facets?.genres, genres])

  const matching = facets?.matching
  // No count while the range is invalid: it would be for the choices without it.
  const applyLabel =
    matching == null || rangeError
      ? 'Show cards'
      : matching === 0
        ? 'No matching cards'
        : `Show ${matching} card${matching === 1 ? '' : 's'}`
  const onCount = activeFilterCount(candidate)
  const hasAny = normalizeFilters(candidate) != null || Boolean(minText || maxText)

  return (
    <Modal visible={visible} onDismiss={onDismiss}>
      {/* Modal title: centred, caption above (CLAUDE.md → Screen headers). */}
      <HeaderTitle
        caption={onCount ? `${onCount} filter${onCount === 1 ? '' : 's'} on` : 'All cards'}
        title="Filters"
        style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 14 }}
      />
      <ScrollView
        style={{ maxHeight: height * 0.55 }}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 16, gap: 22 }}
        keyboardShouldPersistTaps="handled"
      >
        <Section title="Grade">
          <ChipRow>
            <Chip
              inSheet
              label={withCount('Raw', facets?.raw ?? 0)}
              active={grades.includes('raw')}
              onPress={() => set({ grades: toggleIn(grades, 'raw') })}
            />
            <Chip
              inSheet
              label={withCount('Graded', facets?.graded ?? 0)}
              accessibilityLabel="Graded, any company"
              active={grades.includes('graded')}
              onPress={() => set({ grades: toggleIn(grades, 'graded') })}
            />
            {companies.map((c) => (
              <Chip
                inSheet
                key={c.slug}
                label={withCount(companyLabel(c.slug), c.count)}
                accessibilityLabel={c.name}
                active={grades.includes(c.slug)}
                onPress={() => set({ grades: toggleIn(grades, c.slug) })}
              />
            ))}
          </ChipRow>
        </Section>

        {genreOptions.length > 0 && (
          <Section title="Category">
            <ChipRow>
              {genreOptions.map((g) => (
                <Chip
                  inSheet
                  key={g.value}
                  label={withCount(g.value, g.count)}
                  active={genres.includes(g.value)}
                  onPress={() => set({ genres: toggleIn(genres, g.value) })}
                />
              ))}
            </ChipRow>
          </Section>
        )}

        {showListing && (
          <Section title="Listing">
            <ChipRow>
              {(
                [
                  ['listed', 'Listed for sale', facets?.listed ?? 0],
                  ['unlisted', 'Not listed', facets?.unlisted ?? 0],
                ] as const
              ).map(([value, label, count]) => (
                <Chip
                  inSheet
                  key={value}
                  label={withCount(label, count)}
                  active={draft.listing === value}
                  // One at a time; tapping the active one clears it.
                  onPress={() => set({ listing: draft.listing === value ? undefined : value })}
                />
              ))}
            </ChipRow>
          </Section>
        )}

        <Section title="Value per copy">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <TextField
                leadingAccessory={<DollarSign size={16} color={Colors.$textNeutral} />}
                keyboardType="decimal-pad"
                placeholder="Min"
                floatingPlaceholder
                value={minText}
                onChangeText={setMinText}
                accessibilityLabel="Minimum value in US dollars"
              />
            </View>
            <Text style={{ color: Colors.$textNeutral }}>to</Text>
            <View style={{ flex: 1 }}>
              <TextField
                leadingAccessory={<DollarSign size={16} color={Colors.$textNeutral} />}
                keyboardType="decimal-pad"
                placeholder="Max"
                floatingPlaceholder
                value={maxText}
                onChangeText={setMaxText}
                accessibilityLabel="Maximum value in US dollars"
              />
            </View>
          </View>
          <Text
            variant="small"
            style={{ color: rangeError ? Colors.$textDanger : Colors.$textNeutral }}
          >
            {rangeError ??
              (facets?.max_value
                ? `Market value of each copy at its grade. Highest here: ${formatPrice(facets.max_value)}.`
                : 'Market value of each copy at its grade.')}
          </Text>
        </Section>
      </ScrollView>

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
              setDraft({})
              setMinText('')
              setMaxText('')
            }}
          />
        </View>
        <View style={{ flex: 2 }}>
          <SheetButton
            label={applyLabel}
            variant="primary"
            disabled={Boolean(rangeError)}
            onPress={() => onApply(normalizeFilters(candidate) ?? {})}
          />
        </View>
      </View>
    </Modal>
  )
}
