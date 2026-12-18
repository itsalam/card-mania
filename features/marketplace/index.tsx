import { HeaderTitle } from '@/components/ui/header-title'
import { BrandBar } from '@/components/ui/brand-bar'
import { useMarketplaceSections, usePublicStorefronts } from '@/client/marketplace'
import {
  DEFAULT_MARKET_FILTERS,
  MARKET_SORT_LABELS,
  MarketFilters,
  activeMarketFilterCount,
  filterCountLabel,
  isMarketSearchActive,
  useMarketplaceSearch,
} from '@/client/marketplace/search'
import { CARD_ASPECT_RATIO, PAGE_HEADER_CONTAINER_STYLE } from '@/components/consts'
import { FadeScrollView } from '@/components/ui/fade-scroll'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text/base-text'
import { useRefresh } from '@/lib/hooks/useRefresh'
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs'
import {
  Columns2,
  Grid2x2,
  LayoutGrid,
  LayoutList,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react-native'
import React, { useMemo, useState } from 'react'
import {
  ActivityIndicator,
  NativeScrollEvent,
  NativeSyntheticEvent,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Colors } from 'react-native-ui-lib'
import { FeaturedCard, type FeaturedCardItem } from './FeaturedCard'
import { chunkGridRows, GRID_COLUMNS, GRID_GAP, GridCard, gridCellWidth } from './GridCard'
import { MarketFilterSheet } from './MarketFilterSheet'
import { MarketListItem } from './MarketListItem'
import { SellerCard } from './SellerCard'

const COMPACT_CARD_WIDTH = 80
const GALLERY_CARD_WIDTH = 120

type ViewMode = 'compact' | 'gallery' | 'grid' | 'list'
type MarketSection = { key: string; title: string; items: FeaturedCardItem[] }

// Skeleton placeholders shown before the first fetch resolves (the real
// titles/order come from the DB once `useMarketplaceSections` returns).
const PLACEHOLDER_SECTIONS: { key: string; title: string }[] = [
  { key: 'featured', title: 'Featured' },
  { key: 'auctions_graded', title: 'Auctions · Graded' },
  { key: 'auctions_sealed', title: 'Auctions · Sealed' },
]

const VIEW_MODES: { mode: ViewMode; Icon: React.ComponentType<any> }[] = [
  { mode: 'compact', Icon: LayoutGrid },
  { mode: 'gallery', Icon: Columns2 },
  { mode: 'grid', Icon: Grid2x2 },
  { mode: 'list', Icon: LayoutList },
]

// ── Sub-components ────────────────────────────────────────────────────────────

function ViewToggle({ value, onChange }: { value: ViewMode; onChange: (m: ViewMode) => void }) {
  return (
    <View style={styles.toggle}>
      {VIEW_MODES.map(({ mode, Icon }) => {
        const active = value === mode
        return (
          <TouchableOpacity
            key={mode}
            onPress={() => onChange(mode)}
            style={[styles.toggleBtn, active && styles.toggleBtnActive]}
            activeOpacity={0.7}
          >
            <Icon
              size={14}
              color={active ? Colors.$iconDefault : Colors.$iconNeutral}
              strokeWidth={active ? 2.5 : 2}
            />
          </TouchableOpacity>
        )
      })}
    </View>
  )
}

function CardContainer({ children }: { children: React.ReactNode }) {
  return <View style={styles.card}>{children}</View>
}

function SectionHeader({ label, count }: { label: string; count: number }) {
  return (
    <View style={[styles.sectionHeader, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
      <Text variant="h4" style={{ fontWeight: '700' }}>
        {label}
      </Text>
      {count > 0 && (
        <View style={styles.countBadge}>
          <Text style={styles.countBadgeText}>{count}</Text>
        </View>
      )}
    </View>
  )
}

function SectionEmpty({ message }: { message: string }) {
  return (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyText}>{message}</Text>
    </View>
  )
}

function CardRowSkeleton({ mode }: { mode: ViewMode }) {
  const cardWidth = mode === 'compact' ? COMPACT_CARD_WIDTH : GALLERY_CARD_WIDTH
  const cardHeight = Math.round(cardWidth / CARD_ASPECT_RATIO)
  return (
    <ScrollView
      horizontal
      scrollEnabled={false}
      contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }}
      style={{ height: cardHeight, marginBottom: 16 }}
    >
      {Array.from({ length: 6 }).map((_, i) => (
        <Skeleton key={i} style={{ width: cardWidth, height: cardHeight, borderRadius: 8 }} />
      ))}
    </ScrollView>
  )
}

function GridSkeleton() {
  const { width: windowWidth } = useWindowDimensions()
  const cellWidth = gridCellWidth(windowWidth - 32 - 24)
  const cellHeight = Math.round(cellWidth / CARD_ASPECT_RATIO)
  return (
    <View style={{ padding: 12, gap: GRID_GAP }}>
      {[0, 1].map((row) => (
        <View key={row} style={{ flexDirection: 'row', gap: GRID_GAP }}>
          {Array.from({ length: GRID_COLUMNS }, (_, col) => col).map((col) => (
            <Skeleton
              key={col}
              style={{ width: cellWidth, height: cellHeight, borderRadius: 10 }}
            />
          ))}
        </View>
      ))}
    </View>
  )
}

function ListSkeleton() {
  return (
    <View style={{ paddingHorizontal: 16, paddingBottom: 16, gap: 0 }}>
      {Array.from({ length: 3 }).map((_, i) => (
        <View key={i}>
          {i > 0 && (
            <View
              style={{
                height: StyleSheet.hairlineWidth,
                backgroundColor: Colors.rgba(Colors.$outlineNeutral, 0.25),
                marginVertical: 10,
              }}
            />
          )}
          <Skeleton style={{ height: 80, borderRadius: 10 }} />
        </View>
      ))}
    </View>
  )
}

function SectionSkeleton({ mode }: { mode: ViewMode }) {
  if (mode === 'grid') return <GridSkeleton />
  if (mode === 'list') return <ListSkeleton />
  return <CardRowSkeleton mode={mode} />
}

function SectionItems({ items, mode }: { items: FeaturedCardItem[]; mode: ViewMode }) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions()

  if (mode === 'grid') {
    const cellWidth = gridCellWidth(windowWidth - 32 - 24)
    return (
      <View style={styles.gridContent}>
        {chunkGridRows(items).map((row, rowIdx) => (
          <View key={rowIdx} style={styles.gridRow}>
            {row.map((item) => (
              <GridCard key={item.id} item={item} width={cellWidth} />
            ))}
          </View>
        ))}
      </View>
    )
  }

  if (mode === 'list') {
    const cropHeight = Math.round(windowHeight * 0.42)
    return (
      <FadeScrollView
        key={cropHeight}
        nestedScrollEnabled
        style={{ maxHeight: cropHeight }}
        contentContainerStyle={styles.listContent}
      >
        {items.map((item) => (
          <MarketListItem key={item.id} item={item} />
        ))}
      </FadeScrollView>
    )
  }

  const cardWidth = mode === 'compact' ? COMPACT_CARD_WIDTH : GALLERY_CARD_WIDTH
  const cardHeight = Math.round(cardWidth / CARD_ASPECT_RATIO)

  return (
    <FadeScrollView
      horizontal
      contentContainerStyle={styles.scrollContent}
      style={{ height: cardHeight, marginBottom: 16 }}
    >
      {items.map((item) => (
        <FeaturedCard key={item.id} item={item} width={cardWidth} />
      ))}
    </FadeScrollView>
  )
}

/** Filtered results: every page, in a grid (list mode keeps rows), not a cropped strip. */
function ResultItems({ items, mode }: { items: FeaturedCardItem[]; mode: ViewMode }) {
  const { width: windowWidth } = useWindowDimensions()
  if (mode === 'list') {
    return (
      <View style={styles.listContent}>
        {items.map((item) => (
          <MarketListItem key={item.id} item={item} />
        ))}
      </View>
    )
  }
  const cellWidth = gridCellWidth(windowWidth - 32 - 24)
  return (
    <View style={styles.gridContent}>
      {chunkGridRows(items).map((row, rowIdx) => (
        <View key={rowIdx} style={styles.gridRow}>
          {row.map((item) => (
            <GridCard key={item.id} item={item} width={cellWidth} />
          ))}
        </View>
      ))}
    </View>
  )
}

// ── Screen ────────────────────────────────────────────────────────────────────

export default function MarketplaceScreen() {
  const insets = useSafeAreaInsets()
  const tabBarHeight = useBottomTabBarHeight()
  const [viewMode, setViewMode] = useState<ViewMode>('gallery')
  const [filterOpen, setFilterOpen] = useState(false)
  const [filters, setFilters] = useState<MarketFilters>(DEFAULT_MARKET_FILTERS)

  // ITS-183: any filter or sort swaps the cached sections for one server-filtered result list.
  const searching = isMarketSearchActive(filters)
  const filterCount = activeMarketFilterCount(filters)

  const {
    data: sections = [],
    isLoading: sectionsLoading,
    error: sectionsError,
    refetch: refetchSections,
  } = useMarketplaceSections()
  const { data: storefronts = [], refetch: refetchStorefronts } = usePublicStorefronts()
  const results = useMarketplaceSearch(filters, searching)
  const { refreshing, onRefresh } = useRefresh(
    searching ? [results.refetch] : [refetchSections, refetchStorefronts]
  )

  const sectionsToRender: MarketSection[] = useMemo(
    () =>
      sectionsLoading && sections.length === 0
        ? PLACEHOLDER_SECTIONS.map((p) => ({ key: p.key, title: p.title, items: [] }))
        : sections.map((s) => ({
            key: s.section_key,
            title: s.title,
            items: s.items.map((l) => ({ ...l, id: l.collection_item_id })),
          })),
    [sections, sectionsLoading]
  )

  // Unique listings across all sections (drives the header subtitle count).
  const totalListings = useMemo(
    () => new Set(sectionsToRender.flatMap((s) => s.items.map((i) => i.id))).size,
    [sectionsToRender]
  )

  const resultItems: FeaturedCardItem[] = useMemo(() => {
    const seen = new Set<string>()
    const out: FeaturedCardItem[] = []
    for (const page of results.data?.pages ?? []) {
      for (const l of page) {
        if (seen.has(l.collection_item_id)) continue
        seen.add(l.collection_item_id)
        out.push({ ...l, id: l.collection_item_id })
      }
    }
    return out
  }, [results.data])
  const resultCount = results.data?.pages[0]?.[0]?.total_count ?? 0
  const resultsLoading = searching && results.isLoading

  const error = searching ? results.error : sectionsError
  const caption = searching
    ? resultsLoading
      ? 'Searching…'
      : `${resultCount} result${resultCount !== 1 ? 's' : ''}`
    : sectionsLoading
      ? 'Loading…'
      : `${totalListings} listing${totalListings !== 1 ? 's' : ''} · ${storefronts.length} seller${storefronts.length !== 1 ? 's' : ''}`

  // Load the next page when the results scroll near the bottom.
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!searching || !results.hasNextPage || results.isFetchingNextPage) return
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent
    if (contentOffset.y + layoutMeasurement.height >= contentSize.height - 600) {
      results.fetchNextPage()
    }
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <BrandBar />
      {/* ── Header ── */}
      <View style={styles.header}>
        <HeaderTitle size="page" style={{ flex: 1 }} caption={caption} title="Market" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <ViewToggle value={viewMode} onChange={setViewMode} />
          <TouchableOpacity
            style={styles.filterButton}
            activeOpacity={0.7}
            onPress={() => setFilterOpen(true)}
            accessibilityLabel={filterCount > 0 ? `Filters, ${filterCount} on` : 'Filters'}
            testID="market-filter-button"
          >
            <SlidersHorizontal size={16} color={Colors.$iconDefault} />
            {filterCount > 0 && (
              <View style={styles.filterBadge}>
                <Text style={styles.filterBadgeText}>{filterCount}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* ── Error ── */}
      {error && (
        <View style={styles.errorRow}>
          <Text style={styles.errorText}>
            {String((error as any)?.message ?? 'Something went wrong')}
          </Text>
          <TouchableOpacity
            onPress={() => (searching ? results.refetch() : refetchSections())}
            activeOpacity={0.75}
            style={styles.retryBtn}
          >
            <RotateCcw size={13} color={Colors.$textDefault} />
            <Text style={styles.retryBtnText}>Retry</Text>
          </TouchableOpacity>
        </View>
      )}

      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={[styles.list, { paddingBottom: 32 + tabBarHeight }]}
        onScroll={onScroll}
        scrollEventThrottle={200}
      >
        {searching ? (
          /* ── Filtered results (server-side, paginated) ── */
          <CardContainer>
            <View style={[styles.sectionHeader, styles.resultsHeader]}>
              {/* Inline in the tab: left-aligned, caption under the title. */}
              <HeaderTitle
                title="Results"
                align="left"
                caption={[MARKET_SORT_LABELS[filters.sort], filterCountLabel(filters)]
                  .filter(Boolean)
                  .join(' · ')}
                style={{ flex: 1 }}
              />
              <TouchableOpacity
                onPress={() => setFilters(DEFAULT_MARKET_FILTERS)}
                hitSlop={8}
                accessibilityRole="button"
                testID="market-clear-filters"
              >
                <Text style={styles.clearText}>Clear filters</Text>
              </TouchableOpacity>
            </View>
            {resultsLoading ? (
              <SectionSkeleton mode={viewMode === 'list' ? 'list' : 'grid'} />
            ) : resultItems.length === 0 ? (
              <SectionEmpty message="No listings match your filters." />
            ) : (
              <ResultItems items={resultItems} mode={viewMode} />
            )}
            {results.isFetchingNextPage && (
              <ActivityIndicator style={{ paddingBottom: 16 }} color={Colors.$iconNeutral} />
            )}
          </CardContainer>
        ) : (
          <>
            {/* Top Sellers */}
            {storefronts.length > 0 && (
              <CardContainer>
                <View style={{ paddingTop: 16, paddingBottom: 12 }}>
                  <Text
                    variant="h4"
                    style={{ fontWeight: '700', marginBottom: 14, paddingHorizontal: 16 }}
                  >
                    Top Sellers
                  </Text>
                  <FadeScrollView
                    horizontal
                    contentContainerStyle={{ gap: 16, paddingHorizontal: 16 }}
                  >
                    {storefronts.map((sf) => (
                      <SellerCard key={sf.storefront_id} storefront={sf} />
                    ))}
                  </FadeScrollView>
                </View>
              </CardContainer>
            )}

            {/* Sections (Featured / Auctions·Graded / Auctions·Sealed) from cache */}
            {sectionsToRender.map((section) => {
              const isFeatured = section.key === 'featured'
              // Featured always renders (even empty, to show the empty state);
              // secondary sections hide once loaded with nothing to show.
              if (!sectionsLoading && !isFeatured && section.items.length === 0) return null
              return (
                <CardContainer key={section.key}>
                  <SectionHeader label={section.title} count={section.items.length} />
                  {sectionsLoading ? (
                    <SectionSkeleton mode={viewMode} />
                  ) : section.items.length === 0 ? (
                    <SectionEmpty message="No listings available right now." />
                  ) : (
                    <SectionItems items={section.items} mode={viewMode} />
                  )}
                </CardContainer>
              )
            })}
          </>
        )}
      </ScrollView>

      <MarketFilterSheet
        visible={filterOpen}
        onDismiss={() => setFilterOpen(false)}
        filters={filters}
        onApply={(next) => {
          setFilters(next)
          setFilterOpen(false)
        }}
      />
    </View>
  )
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1 },

  header: PAGE_HEADER_CONTAINER_STYLE,

  filterButton: {
    padding: 8,
    borderRadius: 999,
    backgroundColor: Colors.rgba(Colors.$backgroundNeutral, 1),
    borderWidth: 1,
    borderColor: Colors.rgba(Colors.$outlineNeutral, 1),
  },
  filterBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: Colors.$backgroundPrimaryHeavy,
    borderRadius: 999,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: Colors.$backgroundDefault,
  },
  filterBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: Colors.$textOnFill,
    lineHeight: 11,
  },

  // View mode pill toggle (matches CLAUDE.md toggle convention)
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
    backgroundColor: Colors.rgba(Colors.$backgroundDefault, 0.92),
    padding: 3,
    gap: 2,
  },
  toggleBtn: {
    borderRadius: 999,
    padding: 6,
  },
  toggleBtnActive: {
    backgroundColor: Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.35),
  },

  list: {
    paddingHorizontal: 16,
    gap: 12,
  },

  card: {
    backgroundColor: Colors.$backgroundNeutral,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.rgba(Colors.$outlineNeutral, 0.15),
    overflow: 'hidden',
  },

  sectionHeader: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 14,
  },
  resultsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  clearText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.$textPrimary,
  },

  // Horizontal scroll modes
  scrollContent: { gap: 12, paddingHorizontal: 16 },

  // Two-column grid mode
  gridContent: {
    padding: 12,
    gap: GRID_GAP,
  },
  gridRow: {
    flexDirection: 'row',
    gap: GRID_GAP,
  },

  // List mode
  // Rows are self-contained glass cards (ItemListView), so they're spaced rather than divided.
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: GRID_GAP,
  },

  countBadge: {
    backgroundColor: Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.15),
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.35),
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  countBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.$backgroundPrimaryHeavy,
  },

  // Error row
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 8,
    gap: 10,
  },
  errorText: {
    flex: 1,
    color: Colors.$textDanger,
    fontSize: 13,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: Colors.rgba(Colors.$backgroundNeutral, 1),
    borderWidth: 1,
    borderColor: Colors.rgba(Colors.$outlineNeutral, 1),
  },
  retryBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.$textDefault,
  },

  // Empty state
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 16,
  },
  emptyText: {
    fontSize: 13,
    color: Colors.$textNeutral,
    textAlign: 'center',
  },
})
