import { useViewCollectionForUser } from '@/client/collections/query'
import { CollectionCard } from '@/components/collections/collection-card'
import { CollectionGroupLabel, CollectionGroupList } from '@/components/collections/group-label'
import { TAB_CONTENT_BOTTOM_SPACING } from '@/components/consts'
import { FolderTabsContainer } from '@/components/tabs/FolderTabs'
import { TCard } from '@/constants/types'
import { CollectionItemQueryView, CollectionRow } from '@/lib/store/functions/types'

import { useIsWishlisted } from '@/client/card/wishlist'
import { useVaultFreshnessLine } from '@/client/collections/valuation'
import {
  COLLECTION_SORTS,
  CollectionItemSort,
  collectionSort,
  useSetCollectionSort,
} from '@/client/collections/order'
import { activeFilterCount, CollectionFilters, EMPTY_FILTERS } from '@/client/collections/filters'
import { useToast } from '@/components/Toast'
import { CardTileBadge } from '@/components/tcg-card/CardTile'
import { Button } from '@/components/ui/button'
import { chunkGridRows, GRID_GAP, gridCellWidth } from '@/features/marketplace/GridCard'
import { useDebounced } from '@/lib/utils'
import { useUserStore } from '@/lib/store/useUserStore'
import { keepPreviousData } from '@tanstack/react-query'
import { CollectionItem, CollectionLike } from '@/client/collections/types'
import { CARD_LIST_GAP, LIST_THUMBNAIL_HEIGHT } from '@/components/tcg-card/consts'
import { FadeScrollView } from '@/components/ui/fade-scroll'
import { Tabs } from '@/components/ui/tabs'
import { Text } from '@/components/ui/text/base-text'
import { useCollectionTourTrigger } from '@/features/onboarding'
import {
  CollectionCardItemEntries,
  EntryActionsFooter,
  EntryActionsSlot,
} from '@/features/tcg-card-views/DetailCardView/pages/add-to-collections/components'
import { CardListView } from '@/features/tcg-card-views/ListCard'
import { useRefresh } from '@/lib/hooks/useRefresh'
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs'
import { ChevronDown, FolderPlus, X } from 'lucide-react-native'
import { router, useLocalSearchParams } from 'expo-router'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, RefreshControl, View } from 'react-native'
import { FlatList, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  FadeIn,
  FadeInLeft,
  FadeInRight,
  FadeOut,
  FadeOutLeft,
  FadeOutRight,
  interpolate,
  LinearTransition,
  useAnimatedStyle,
  useDerivedValue,
  useScrollViewOffset,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BorderRadiuses, Colors } from 'react-native-ui-lib'
import { shallow } from 'zustand/shallow'
import { useDefaultCollectionIds, useGetCollection, useGetCollectionItems } from '../hooks'
import { ModifyCollectionView } from '../pages/modify-collection'
import { defaultPages, getCollectionIdArgs, useCollectionsPageStore } from '../provider'
import { useCollaspableHeader } from '../ui'
import { BreakdownSeries, BUCKET_PAGE } from './CollectionBreakdown'
import { CollectionGroupContainer } from './CollectionGroupContainer'
import { CollectionInfo } from './CollectionInfo'
import { ScreenHeader } from './Header'
import { ReorderBar, useReorderMode } from './reorder/shared'
import { SortableList, SortableOverlay } from './reorder/SortableList'
import { CollectionLayout, CollectionToolbar } from './CollectionToolbar'
import { CollectionFilterSheet } from './FilterSheet'
import { CollectionSortMenu } from './SortMenu'
import { CollectionTabList } from './TabList'
import { ValueDashboard } from './ValueDashboard'

/**
 * A collection_item_query row as the item it describes, for CardListView. The row carries what
 * the views read (grade, quantity, photo, asking price) but not every collection_items column.
 */
const asCollectionItem = (row: CollectionItemQueryView) =>
  ({ ...row, id: row.collection_item_id }) as unknown as CollectionItem

type ListEntry =
  | {
      type: 'group'
      collectionRef: string | null
      collectionName: string
      items: (CollectionItemQueryView & TCard)[]
    }
  | { type: 'item'; data: CollectionItemQueryView & TCard }

export function WishlistDebug({ ids }: { ids: string[] }) {
  const { data, isFetching, fetchStatus, ...rest } = useIsWishlisted('card', ids)

  return (
    <View style={{ padding: 8 }}>
      <Text>fetchStatus: {fetchStatus}</Text>
      <Text>isFetching: {isFetching ? 'yes' : 'no'}</Text>
      <Text>cached: {[...(data ?? new Set())].join(',')}</Text>
    </View>
  )
}

const AnimatedCollectionItemList = Animated.createAnimatedComponent(FlatList<ListEntry>)

export const CollectionsPageLayout = () => {
  const insets = useSafeAreaInsets()
  const tabBarHeight = useBottomTabBarHeight()
  const {
    currentPage,
    setCurrentPage,
    openPage,
    pinnedCollectionsState,
    setShowEditView,
    showEditView,
  } = useCollectionsPageStore()

  // ITS-139: Home's breakdown rows link here with ?page=vault|selling|wishlist and, for PC,
  // &listing=unlisted. Open that page once, then drop the params so returning to the tab
  // doesn't reopen it.
  const params = useLocalSearchParams<{ page?: string; listing?: string }>()
  useEffect(() => {
    const page = params.page
    if (!page || !(defaultPages as readonly string[]).includes(page)) return
    const listing = params.listing
    openPage(page, listing === 'listed' || listing === 'unlisted' ? { listing } : undefined)
    router.setParams({ page: undefined, listing: undefined })
  }, [params.page, params.listing, openPage])
  // Fires the Collections-tab guided tour (ITS-104) the first time this screen mounts for a
  // user who hasn't seen it yet — see useCollectionTourTrigger's own comment for gating details.
  useCollectionTourTrigger()
  const { data: defaultIds } = useDefaultCollectionIds()

  const { data: collection } = useGetCollection(getCollectionIdArgs(currentPage))

  const orderedPages = useMemo(() => {
    const defaultIdValues = Object.values(defaultIds ?? {}).filter(Boolean) as string[]
    const customTabs = pinnedCollectionsState.data
      .map((row) => row.collection_id)
      .filter((id): id is string => !!id && !defaultIdValues.includes(id))
    const merged = [...defaultPages]
    for (const tab of customTabs) {
      if (!merged.includes(tab as any)) merged.push(tab as any)
    }
    return merged
  }, [pinnedCollectionsState.data, defaultIds])

  const prevPageIndexRef = useRef(orderedPages.indexOf(currentPage as any) ?? 0)
  const direction = useMemo(() => {
    const nextIndex = orderedPages.indexOf(currentPage as any)
    const prevIndex = prevPageIndexRef.current
    if (nextIndex >= 0) {
      const dir = nextIndex >= prevIndex ? 'forward' : 'backward'
      prevPageIndexRef.current = nextIndex
      return dir
    }
    return 'forward'
  }, [currentPage, orderedPages])

  return (
    <View style={{ paddingTop: insets.top }} className="flex-1 w-full overflow-hidden">
      <Tabs
        style={{ flex: 1, display: 'flex', height: '100%' }}
        value={currentPage}
        onValueChange={setCurrentPage}
      >
        <ScreenHeader />

        <CollectionTabList />

        {currentPage === 'default' ? (
          // flex:1/height:100% — Tabs is a plain flex-column container (TabsPrimitive.Root,
          // "flex flex-col"), so a direct child claims exactly its own content height by
          // default, not "whatever's left after ScreenHeader/CollectionTabList". Without this
          // bound, DefaultCollectionView's own root (no flex:1 of its own) renders at full
          // content height regardless of actual screen space — the same missing bound
          // ModifyCollectionView already gets below, just never applied to this branch or
          // DetailCollectionView's. This is also what lets the FadeScrollView inside actually
          // claim a real bounded viewport (see that component's own flex:1 comment) instead of
          // its flex:1 having nothing real to grow into.
          <Animated.View style={{ flex: 1, height: '100%' }}>
            <DefaultCollectionView direction={direction} />
          </Animated.View>
        ) : !showEditView ? (
          <Animated.View style={{ flex: 1, height: '100%' }}>
            <DetailCollectionView direction={direction} />
          </Animated.View>
        ) : currentPage === 'new' ? (
          <NewCollectionView />
        ) : (
          <Animated.View style={{ flex: 1, height: '100%' }}>
            <ModifyCollectionView
              //@ts-ignore
              collection={collection}
              onSubmit={() => setShowEditView(false)}
              onBack={() => setShowEditView(false)}
              bottomInset={tabBarHeight}
            />
          </Animated.View>
        )}
      </Tabs>
    </View>
  )
}

// Fetches its own collection data — used for "Shared with me", where each id
// comes from saved_collections rather than a single already-fetched list.
function SharedCollectionCard({
  collectionId,
  onPress,
}: {
  collectionId: string
  onPress: (collection: CollectionRow) => void
}) {
  const { data: collection, isLoading } = useGetCollection({ collectionId })

  if (isLoading || !collection) {
    return <CollectionCard collection={{} as CollectionRow} onPress={() => {}} isLoading />
  }

  return <CollectionCard collection={collection} onPress={() => onPress(collection)} />
}

// ─── Home cards ──────────────────────────────────────────────────────────────

/**
 * The Collections home is a stack of cards: the value dashboard, then one per section
 * (My Collections / Shared with me), each with its title inside. Vault / Wishlist / Selling
 * have no section: the pinned bar and the dashboard's rows already show them.
 *
 * Design refs (Mobbin): Phantom, each group in its own rounded card with a title row over its
 * items (https://mobbin.com/screens/255541d9-4a70-465a-916b-e72f3101afb3); Copilot, stacked
 * section cards on one screen (https://mobbin.com/screens/7865b767-7c28-4180-9d67-860eefb6c147).
 */
const HOME_CARD_STYLE = {
  marginHorizontal: 12,
  padding: 12,
  borderRadius: 20,
  borderWidth: 1,
  borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
  backgroundColor: Colors.rgba(Colors.$backgroundElevated, 0.6),
}

/**
 * In place of My Collections while you have none of your own, so the space under the dashboard
 * isn't blank. Design refs (Mobbin): Expedia "No saves yet", an icon in a tinted circle over a
 * title, a line of copy and one filled button, all in a card
 * (https://mobbin.com/screens/33bf9027-9cf1-4b67-a3a0-7af0918b2dfc); IKEA "No designs yet",
 * the empty state as its section's card with "Create new"
 * (https://mobbin.com/screens/3f778413-2535-41f8-a70e-c9ccc4af7a47).
 */
function NoCollectionsCard({ onCreate }: { onCreate: () => void }) {
  return (
    <View style={[HOME_CARD_STYLE, { gap: 12 }]}>
      <CollectionGroupLabel style={{ paddingHorizontal: 4 }}>My Collections</CollectionGroupLabel>
      <View style={{ alignItems: 'center', gap: 4, paddingBottom: 4 }}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            marginBottom: 4,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.12),
          }}
        >
          <FolderPlus size={20} color={Colors.$iconPrimary} />
        </View>
        <Text style={{ fontWeight: '600' }}>No collections yet</Text>
        <Text
          variant="small"
          style={{ color: Colors.$textNeutral, textAlign: 'center', maxWidth: 280 }}
        >
          {"Group cards your own way, like a set you're chasing or a player you collect."}
        </Text>
        <Button size="sm" variant="primary" onPress={onCreate} style={{ marginTop: 8 }}>
          {/* The Button's primary variant leaves text at $textDefault (dark on blue). */}
          <Text style={{ color: Colors.$textDefaultLight, fontWeight: '600' }}>New collection</Text>
        </Button>
      </View>
    </View>
  )
}

// ─── Collapseable section card ───────────────────────────────────────────────

const AnimatedPressable = Animated.createAnimatedComponent(Pressable)

function CollectionSection({
  title,
  children,
  defaultExpanded = true,
  isEmpty,
}: {
  title: string
  children: React.ReactNode
  defaultExpanded?: boolean
  isEmpty?: boolean
}) {
  const [expanded, setExpanded] = useState(defaultExpanded)
  const progress = useSharedValue(defaultExpanded ? 1 : 0)

  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${progress.value * 180}deg` }],
  }))

  const toggle = () => {
    const next = !expanded
    setExpanded(next)
    progress.value = withDelay(next ? 0 : 50, withTiming(next ? 1 : 0, { duration: 150 }))
  }

  if (isEmpty) return null

  const items = React.Children.toArray(children)

  return (
    <Animated.View layout={LinearTransition.duration(100)} style={[HOME_CARD_STYLE, { gap: 12 }]}>
      <AnimatedPressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={title}
        // The whole title row toggles; padding keeps it 44pt tall without moving the label.
        hitSlop={{ top: 12, bottom: 8 }}
        style={{
          paddingHorizontal: 4,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <CollectionGroupLabel style={{ flex: 1 }}>{title}</CollectionGroupLabel>
        <Animated.View style={chevronStyle}>
          <ChevronDown size={14} color={Colors.$textNeutral} />
        </Animated.View>
      </AnimatedPressable>

      {expanded ? (
        <CollectionGroupList>
          {items.map((child, index) => (
            <Animated.View
              key={(child as React.ReactElement).key ?? index}
              layout={LinearTransition.duration(150)}
              entering={FadeIn.delay(index * 40).duration(220)}
              exiting={FadeOut.delay(index * 20).duration(110)}
            >
              {React.isValidElement(child)
                ? React.cloneElement(child as React.ReactElement<any>, { compact: false })
                : child}
            </Animated.View>
          ))}
        </CollectionGroupList>
      ) : (
        <FadeScrollView
          horizontal
          // Runs to the card's edges (past its padding) so the cards scroll under them. No
          // fixed height: the compact cards are taller than COMPACT_COLLECTION_CARD_HEIGHT
          // (avatar + name + count), so a fixed one cut their bottoms off.
          style={{ flexGrow: 0, marginHorizontal: -12 }}
          contentContainerStyle={{
            gap: 10,
            paddingHorizontal: 12,
          }}
        >
          {items.map((child, index) => (
            <Animated.View
              key={(child as React.ReactElement).key ?? index}
              layout={LinearTransition.duration(150)}
              entering={FadeIn.delay(index * 40).duration(220)}
              exiting={FadeOut.delay(index * 20).duration(110)}
            >
              {React.isValidElement(child)
                ? React.cloneElement(child as React.ReactElement<any>, { compact: true })
                : child}
            </Animated.View>
          ))}
        </FadeScrollView>
      )}
    </Animated.View>
  )
}

// ─── Default view: grouped, card-style list ──────────────────────────────────

const DefaultCollectionView = ({ direction }: { direction: 'forward' | 'backward' }) => {
  const tabBarHeight = useBottomTabBarHeight()
  const {
    currentPage,
    setCurrentPage,
    openPage,
    preferenceState,
    savedCollectionsState,
    pinnedCollectionsState,
  } = useCollectionsPageStore()
  const freshnessLine = useVaultFreshnessLine()
  const openBucket = useCallback(
    (bucket: BreakdownSeries) => openPage(BUCKET_PAGE[bucket].page, BUCKET_PAGE[bucket].filters),
    [openPage]
  )

  const {
    headerAnimatedStyle,
    composedGestures,
    scrollViewRef,
    onListLayout,
    onContentSizeChange,
    onHeaderLayout,
    virtualOffset,
    headerCollapsing,
  } = useCollaspableHeader()

  const {
    data: collections,
    isLoading: isLoadingCollections,
    refetch,
  } = useViewCollectionForUser(false)

  const { refreshing, onRefresh } = useRefresh([refetch], () => {
    virtualOffset.value = 0
  })

  // Vault / Wishlist / Selling aren't listed here: they're always in the pinned bar and in the
  // dashboard's rows above.
  const customCollections = useMemo(
    () => (collections ?? []).filter((c) => !c.is_vault && !c.is_wishlist && !c.is_selling),
    [collections]
  )

  // Saved collections not owned by the current user — bookmarked from someone
  // else's storefront (see AddToCollectionToggle in CollectionInfo.tsx).
  const sharedWithMeIds = useMemo(() => {
    const ownedIds = new Set((collections ?? []).map((c) => c.id))
    return savedCollectionsState.data
      .map((row) => row.collection_id)
      .filter((id) => !ownedIds.has(id))
  }, [collections, savedCollectionsState.data])

  const navigateTo = useCallback(
    (item: CollectionRow) => {
      const defaultValues = Object.entries(preferenceState.preferences.defaultIds)
      const defaultPage = defaultValues.find(([, id]) => id && id === item.id)
      pinnedCollectionsState.touch(item.id)
      setCurrentPage(defaultPage?.[0] ?? item.id)
    },
    [preferenceState, pinnedCollectionsState, setCurrentPage]
  )

  const skeletons = Array(3).fill(null)

  return (
    <GestureDetector gesture={composedGestures}>
      <Animated.View
        key={currentPage}
        // flex:1 — claims the bounded height its own new wrapper in CollectionsPageLayout now
        // provides (see that wrapper's own comment); without it, this root sizes to its own
        // content regardless of the bound one level up, same issue one level lower.
        style={{ flex: 1 }}
        entering={direction === 'forward' ? FadeInRight.duration(200) : FadeInLeft.duration(200)}
        exiting={direction === 'forward' ? FadeOutLeft.duration(180) : FadeOutRight.duration(180)}
      >
        <Animated.View
          key={`header-${currentPage}`}
          style={[headerAnimatedStyle, { overflow: 'hidden' }]}
        >
          <View onLayout={onHeaderLayout}>
            {/* ITS-139: value by bucket with its chart (docs/collections/dashboard.md). */}
            <View style={[HOME_CARD_STYLE, { marginTop: 12 }]}>
              <ValueDashboard footnote={freshnessLine} onOpenBucket={openBucket} />
            </View>
          </View>
        </Animated.View>

        <FadeScrollView
          animated
          // Matches GradientBackground's own default colors (this screen's actual background,
          // wrapped in app/(tabs)/collection/index.tsx) — the default fadeColor
          // ($backgroundElevatedLight) doesn't match either end of that gradient.
          fadeColor={Colors.$backgroundNeutralMedium}
          // Bounded (flex:1), not sizeToContent — CollectionsPageLayout now wraps this whole
          // view in flex:1/height:100% (and this view's own root carries flex:1 too, above),
          // giving this ScrollView a genuine visible-viewport bound to fill instead of an
          // unbounded ancestor. That's actually required, not just tolerated: onListLayout's
          // measured height (containerHeight) feeds useCollaspableHeader's own
          // scrollableContent/decay-clamp math, which needs it to mean "the real visible
          // viewport" — content-sizing this (the previous fix here) left it unbounded, which is
          // what made this view render taller than the screen instead of properly clipping and
          // scrolling within it.
          manualStart={headerCollapsing}
          ref={scrollViewRef}
          onLayout={onListLayout}
          onContentSizeChange={onContentSizeChange}
          scrollEnabled={false}
          bounces={false}
          style={{ flex: 1, marginBottom: 24 }}
          contentContainerStyle={{
            gap: 12,
            paddingTop: 12,
            paddingBottom: TAB_CONTENT_BOTTOM_SPACING + tabBarHeight,
          }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {!isLoadingCollections && customCollections.length === 0 ? (
            <NoCollectionsCard onCreate={() => setCurrentPage('new')} />
          ) : null}
          <CollectionSection
            title="My Collections"
            defaultExpanded
            isEmpty={!isLoadingCollections && customCollections.length === 0}
          >
            {isLoadingCollections
              ? skeletons.map((_, i) => (
                  <CollectionCard
                    key={`skeleton-custom-${i}`}
                    collection={{} as CollectionRow}
                    onPress={() => {}}
                    isLoading
                  />
                ))
              : customCollections.map((c) => (
                  <CollectionCard key={c.id} collection={c} onPress={() => navigateTo(c)} />
                ))}
          </CollectionSection>

          <CollectionSection
            title="Shared with me"
            defaultExpanded
            isEmpty={!savedCollectionsState.isLoading && sharedWithMeIds.length === 0}
          >
            {savedCollectionsState.isLoading
              ? skeletons.map((_, i) => (
                  <CollectionCard
                    key={`skeleton-shared-${i}`}
                    collection={{} as CollectionRow}
                    onPress={() => {}}
                    isLoading
                  />
                ))
              : sharedWithMeIds.map((id) => (
                  <SharedCollectionCard key={id} collectionId={id} onPress={navigateTo} />
                ))}
          </CollectionSection>
        </FadeScrollView>
      </Animated.View>
    </GestureDetector>
  )
}

const DetailCollectionView = ({ direction }: { direction: 'forward' | 'backward' }) => {
  const {
    currentPage,
    setCurrentPage,
    preferenceState,
    pinnedCollectionsState,
    reorderingId,
    setReorderingId,
    searchQuery,
    pendingFilters,
    clearPendingFilters,
  } = useCollectionsPageStore()
  const tabBarHeight = useBottomTabBarHeight()

  // 'default' is a UI-only page with no backing collection; only wishlist/selling/vault have real IDs
  const isBackedDefaultPage =
    currentPage === 'wishlist' || currentPage === 'selling' || currentPage === 'vault'
  const { data: defaultIds } = useDefaultCollectionIds(isBackedDefaultPage)

  // For backed default pages (wishlist/selling/vault), use the resolved actual collection UUID
  // so the infinite items query key is a flat, ID-based key consistent with regular collections.
  // This ensures onDelete can find and update the query via prefix matching.
  const collectionItemsArgs = useMemo(() => {
    if (isBackedDefaultPage) {
      const resolvedId = defaultIds?.[currentPage as keyof typeof defaultIds]
      if (resolvedId) return { collectionId: resolvedId }
    }
    return getCollectionIdArgs(currentPage)
  }, [isBackedDefaultPage, defaultIds, currentPage])

  const { data: collection } = useGetCollection(getCollectionIdArgs(currentPage))
  const { data: allCollections } = useViewCollectionForUser()
  // ITS-200: the owner's sort is saved on the collection; anyone else can re-sort it for
  // themselves (not saved).
  const authUserId = useUserStore((s) => s.user?.id)
  const isOwner = !!collection && collection.user_id === authUserId
  const [viewerSort, setViewerSort] = useState<CollectionItemSort | null>(null)
  useEffect(() => setViewerSort(null), [collection?.id])
  const savedSort = collectionSort(collection)
  const sort: CollectionItemSort = isOwner ? savedSort : (viewerSort ?? savedSort)
  const { mutate: saveSort } = useSetCollectionSort(collection?.id)
  const { showToast } = useToast()
  const changeSort = useCallback(
    (next: CollectionItemSort) => {
      if (!isOwner) {
        setViewerSort(next)
        return
      }
      saveSort(next, {
        onError: () =>
          showToast({ title: "Couldn't change the sort", message: 'Please try again.' }),
      })
    },
    [isOwner, saveSort, showToast]
  )

  // ITS-138: filters are the viewer's own, per collection (not saved); the header's search box
  // filters the cards too. The list/grid choice is a saved preference, the same everywhere.
  const [filters, setFilters] = useState<CollectionFilters>(EMPTY_FILTERS)
  const [filterSheetOpen, setFilterSheetOpen] = useState(false)
  useEffect(() => setFilters(EMPTY_FILTERS), [collection?.id])
  // ITS-139: opened with filters (Home's PC row → Vault, not listed). Declared after the reset
  // so, when the collection loads in the same commit, these win.
  useEffect(() => {
    if (!pendingFilters || pendingFilters.page !== currentPage || !collection?.id) return
    setFilters(pendingFilters.filters)
    clearPendingFilters()
  }, [pendingFilters, currentPage, collection?.id, clearPendingFilters])
  const search = useDebounced(searchQuery?.trim() || undefined, 300)
  const filterCount = activeFilterCount(filters)
  const isFiltering = filterCount > 0 || Boolean(search)
  const layout: CollectionLayout = preferenceState.preferences.layout === 'grid' ? 'grid' : 'list'
  const setLayout = useCallback(
    (next: CollectionLayout) => {
      preferenceState.updatePreferences({ layout: next })
    },
    [preferenceState]
  )

  const { query: collectionItemsQuery } = useGetCollectionItems<CollectionItemQueryView & TCard>(
    collectionItemsArgs,
    {
      pageSize: 20,
      sort,
      search,
      filters,
      // Wait for the collection so the first fetch already uses its sort.
      enabled: !!collection,
      // Keep showing the current cards while a new sort loads.
      placeholderData: keepPreviousData,
    },
    true
  )
  const { isLoading: isLoadingItems, refetch: refetchCollectionItems } = collectionItemsQuery
  const { refreshing, onRefresh: handleRefresh } = useRefresh([refetchCollectionItems])

  const collectionItems = useMemo(() => {
    return collectionItemsQuery.data?.pages.flat() ?? []
  }, [collectionItemsQuery.data])

  // ITS-200: reorder mode runs on this same list. The page only loads its first page of cards,
  // so reorder mode loads them all and works on that copy until Done.
  const reordering = !!collection?.id && reorderingId === collection.id && !collection.is_selling
  const exitReorder = useCallback(() => setReorderingId(null), [setReorderingId])
  const reorder = useReorderMode(collection?.id, reordering, exitReorder, sort)
  const sortableItems = useMemo<(CollectionItemQueryView & TCard)[]>(() => {
    if (isLoadingItems) return Array(4).fill({ kind: 'skeleton' })
    if (reordering && reorder.rows) return reorder.rows as (CollectionItemQueryView & TCard)[]
    return collectionItems
  }, [isLoadingItems, reordering, reorder.rows, collectionItems])

  const listData = useMemo<ListEntry[]>(() => {
    if (isLoadingItems) {
      return Array(4).fill({ type: 'item', data: { kind: 'skeleton' } })
    }

    if (collection?.is_selling && collectionItems.length > 0) {
      const groups = new Map<string | null, (CollectionItemQueryView & TCard)[]>()
      for (const item of collectionItems) {
        const key = item.collection_ref ?? null
        if (!groups.has(key)) groups.set(key, [])
        groups.get(key)!.push(item)
      }
      const entries: ListEntry[] = []
      for (const [ref, items] of groups) {
        const name = ref
          ? (allCollections?.find((c) => c.id === ref)?.name ?? 'Collection')
          : 'Direct'
        entries.push({ type: 'group', collectionRef: ref, collectionName: name, items })
      }
      return entries
    }

    return collectionItems.map((d) => ({ type: 'item', data: d }))
  }, [collectionItems, isLoadingItems, collection?.is_selling, allCollections])

  const {
    headerAnimatedStyle,
    composedGestures,
    scrollViewRef,
    onListLayout,
    onContentSizeChange,
    onHeaderLayout,
    expandProgress,
    headerCollapsing,
    virtualOffset,
    measuredHeaderHeight,
    contentHeight,
    containerHeight,
  } = useCollaspableHeader({
    disable: collectionItems.length > 0,
    resetKeys: [currentPage, collection?.id],
  })

  // Auto-scroll while dragging a card near the top or bottom edge.
  const maxVirtualOffset = useDerivedValue(
    () => measuredHeaderHeight.value + Math.max(0, contentHeight.value - containerHeight.value)
  )
  // The scroll view also scrolls natively, so virtualOffset can lag its real position; the
  // drag re-syncs from this before it auto-scrolls.
  const realScrollY = useScrollViewOffset(scrollViewRef)
  const syncedOffset = useDerivedValue(
    () => expandProgress.value * measuredHeaderHeight.value + realScrollY.value
  )
  const autoScroll = useMemo(
    () => ({
      offset: virtualOffset,
      max: maxVirtualOffset,
      current: syncedOffset,
      viewport: scrollViewRef,
      bottomInset: tabBarHeight,
    }),
    [virtualOffset, maxVirtualOffset, syncedOffset, scrollViewRef, tabBarHeight]
  )

  const borderAnimatedStyle = useAnimatedStyle(() => ({
    borderTopWidth: interpolate(expandProgress.value, [0, 1], [2, 0]),
  }))

  const navigateToCollection = useCallback(
    (collectionRef: string | null) => {
      if (!collectionRef) return
      const refCollection = allCollections?.find((c) => c.id === collectionRef)
      if (!refCollection) return
      const defaultValues = Object.entries(preferenceState.preferences.defaultIds)
      const defaultPage = defaultValues.find(([, id]) => id && id === collectionRef)
      pinnedCollectionsState.touch(collectionRef)
      setCurrentPage(defaultPage?.[0] ?? collectionRef)
    },
    [allCollections, preferenceState, pinnedCollectionsState, setCurrentPage]
  )

  const renderCardItem = useCallback(
    (data: CollectionItemQueryView & TCard, isLast: boolean) => {
      // The collection_item_query JOIN may return null card fields when the card row
      // isn't in the DB yet (fetched only via edge function). Fall back to ref_id so
      // CardListView / CollectionCardItemEntries can resolve the card via useCardQuery.
      const cardId = data.id ?? data.ref_id
      const card = { ...data, id: cardId } as CollectionItemQueryView & TCard

      return (
        <View style={{ position: 'relative', paddingLeft: 12 }}>
          <View
            style={{
              position: 'absolute',
              left: 4,
              // Rows have no inset now — the art starts at the row's top edge.
              top: LIST_THUMBNAIL_HEIGHT,
              bottom: 0,
              width: 3,
              marginTop: 8,
              marginBottom: 20,
              backgroundColor: Colors.$outlineNeutral,
              opacity: 0.7,
              borderRadius: 999,
            }}
          />
          {isLast && (
            <View
              style={{
                position: 'absolute',
                bottom: 0,
                left: 0,
                right: 0,
                height: 0,
                backgroundColor: Colors.$outlineNeutral,
              }}
            />
          )}
          {/* The entries hand "+ Grade" / Options to the row's footer, a bar across the row's
              full width under the art (hidden while reordering). */}
          <EntryActionsSlot>
            <CardListView
              itemId={card.id}
              card={card}
              collectionItem={asCollectionItem(data)}
              navigateTo="/profile/[shop-item]"
              renderFooter={reordering ? undefined : () => <EntryActionsFooter />}
              renderAccessories={({ isLoading }) => (
                // ITS-200: in reorder mode SortableOverlay dims just these entries, with the drag
                // icon on top; the art and title stay clear.
                // flexGrow: the entries fill the accessory column, so the wrapper has to as well
                // for the overlay to cover all of them.
                <View style={{ position: 'relative', alignSelf: 'stretch', flexGrow: 1 }}>
                  <CollectionCardItemEntries
                    key={`${collection?.id}-${cardId}`}
                    isLoading={isLoading}
                    card={card}
                    //@ts-ignore
                    collection={collection!}
                    isShown
                    editable
                  />
                  <SortableOverlay />
                </View>
              )}
              isLoading={isLoadingItems}
            />
          </EntryActionsSlot>
        </View>
      )
    },
    [collection, isLoadingItems, reordering]
  )

  const renderItem = useCallback(
    ({ item }: { item: ListEntry }) => {
      if (item.type === 'group') {
        return (
          <CollectionGroupContainer
            name={item.collectionName}
            onNavigate={
              item.collectionRef ? () => navigateToCollection(item.collectionRef) : undefined
            }
          >
            {layout === 'grid' ? (
              <View style={{ paddingHorizontal: 12 }}>
                <CollectionCardGrid items={item.items} isLoading={isLoadingItems} />
              </View>
            ) : (
              item.items.map((d, i) => (
                <React.Fragment key={d.collection_item_id ?? d.id ?? i}>
                  {renderCardItem(d, i === item.items.length - 1)}
                </React.Fragment>
              ))
            )}
          </CollectionGroupContainer>
        )
      }
      return renderCardItem(item.data, false)
    },
    [renderCardItem, navigateToCollection, layout, isLoadingItems]
  )

  const emptyList = isFiltering ? (
    <FilteredEmptyList
      search={search}
      onClearFilters={filterCount > 0 ? () => setFilters(EMPTY_FILTERS) : undefined}
    />
  ) : (
    <EmptyColelctionList />
  )

  const sortableKey = useCallback(
    (d: CollectionItemQueryView & TCard, index: number) =>
      d?.ref_id ? `card-${d.ref_id}` : `skeleton-${index}`,
    []
  )

  const keyExtractor = useCallback(
    (item: ListEntry, index: number) => {
      if (item.type === 'group') return `group-${item.collectionRef ?? 'direct'}`
      return `item-${currentPage}-${item.data?.collection_item_id ?? item.data?.id ?? `skeleton-${index}`}`
    },
    [currentPage]
  )

  return (
    <GestureDetector gesture={composedGestures}>
      <FadeScrollView
        animated
        // Same GradientBackground-matching reasoning as DefaultCollectionView's instance above —
        // the fade edges here blend around the rounded card's OWN paddingVertical:16 margin, into
        // the page's actual background, not the card's own $backgroundElevatedLight.
        fadeColor={Colors.$backgroundNeutralMedium}
        manualStart={headerCollapsing}
        key={currentPage}
        ref={scrollViewRef}
        onLayout={onListLayout}
        onContentSizeChange={onContentSizeChange}
        entering={direction === 'forward' ? FadeInRight.duration(200) : FadeInLeft.duration(200)}
        exiting={direction === 'forward' ? FadeOutLeft.duration(180) : FadeOutRight.duration(180)}
        style={{ flex: 1, paddingVertical: 16 }}
        contentContainerStyle={{ paddingBottom: tabBarHeight }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
      >
        <View
          style={{
            backgroundColor: Colors.$backgroundElevatedLight,
            borderRadius: BorderRadiuses.br60,
            borderTopRightRadius: BorderRadiuses.br60,
            overflow: 'hidden',
            borderTopWidth: 2,
            borderColor: Colors.$outlineNeutral,
            borderWidth: 2,
            marginHorizontal: -2,
          }}
        >
          <Animated.View
            key={`header-${currentPage}`}
            style={[
              headerAnimatedStyle,
              {
                overflow: 'hidden',
              },
            ]}
          >
            <View onLayout={onHeaderLayout}>
              <CollectionInfo />
            </View>
          </Animated.View>
          <Animated.View style={[borderAnimatedStyle, { borderColor: Colors.$outlineNeutral }]}>
            <FolderTabsContainer>
              {reordering && (
                <ReorderBar
                  onCancel={reorder.cancel}
                  onDone={reorder.done}
                  changed={reorder.changed}
                  isLoading={reorder.isLoading}
                  error={reorder.error}
                  sort={sort}
                />
              )}
              {!reordering &&
                collection &&
                (isLoadingItems || collectionItems.length > 0 || isFiltering) && (
                  <View style={{ paddingHorizontal: 16, paddingTop: 14 }}>
                    <CollectionToolbar
                      sortMenu={
                        <CollectionSortMenu
                          value={sort}
                          onChange={changeSort}
                          // Selling mirrors the storefront and can't be hand-ordered.
                          options={
                            collection.is_selling
                              ? COLLECTION_SORTS.filter((o) => o.value !== 'custom')
                              : COLLECTION_SORTS
                          }
                          isUpdating={collectionItemsQuery.isPlaceholderData}
                          hint={!isOwner && viewerSort ? 'Only for you' : undefined}
                        />
                      }
                      filterCount={filterCount}
                      onOpenFilters={() => setFilterSheetOpen(true)}
                      layout={layout}
                      onLayoutChange={setLayout}
                    />
                  </View>
                )}
              {collection?.is_selling ? (
                <AnimatedCollectionItemList
                  initialNumToRender={10}
                  scrollEnabled={false}
                  style={{ flex: 1 }}
                  bounces={false}
                  data={listData}
                  contentContainerStyle={{
                    display: 'flex',
                    gap: CARD_LIST_GAP,
                    paddingTop: 12,
                    paddingBottom: 20,
                  }}
                  ListEmptyComponent={emptyList}
                  keyExtractor={keyExtractor}
                  renderItem={renderItem}
                />
              ) : layout === 'grid' && !reordering ? (
                // Reordering always uses the list (drag handles); the grid is browse-only.
                <View style={{ paddingHorizontal: 12, paddingTop: 12, paddingBottom: 20 }}>
                  {sortableItems.length === 0 ? (
                    emptyList
                  ) : (
                    <CollectionCardGrid items={sortableItems} isLoading={isLoadingItems} />
                  )}
                </View>
              ) : (
                <SortableList
                  items={sortableItems}
                  keyOf={sortableKey}
                  renderItem={(d) => renderCardItem(d, false)}
                  reordering={reordering}
                  dragEnabled={reordering && !!reorder.rows}
                  onMove={reorder.move}
                  gap={CARD_LIST_GAP}
                  itemLabel={(d) => d.name ?? 'card'}
                  autoScroll={autoScroll}
                  style={{ paddingTop: reordering ? 18 : 12, paddingBottom: 20 }}
                  ListEmptyComponent={emptyList}
                />
              )}
            </FolderTabsContainer>
            <CollectionFilterSheet
              visible={filterSheetOpen}
              onDismiss={() => setFilterSheetOpen(false)}
              onApply={(next) => {
                setFilters(next)
                setFilterSheetOpen(false)
              }}
              collectionId={collection?.id}
              search={search}
              filters={filters}
              showListing={Boolean(collection?.is_vault)}
            />
          </Animated.View>
        </View>
      </FadeScrollView>
    </GestureDetector>
  )
}

const NewCollectionView = () => {
  const { setNewCollectionInfo, setCurrentPage, setShowEditView } = useCollectionsPageStore()
  const tabBarHeight = useBottomTabBarHeight()
  const lastRef = useRef<Partial<CollectionLike> | null>(null)

  const handleChange = useCallback(
    (ci: CollectionLike) => {
      const next = {
        name: ci.name,
        description: ci.description,
        visibility: ci.visibility,
        tags_cache: ci.tags_cache,
        // any other fields you track
      }
      if (lastRef.current && shallow(lastRef.current, next)) return
      lastRef.current = next
      setNewCollectionInfo(next)
    },
    [setNewCollectionInfo]
  )

  return (
    <Animated.View style={{ flex: 1, height: '100%', paddingBottom: 16 }}>
      <ModifyCollectionView
        onChange={(ci) => handleChange(ci)}
        onSubmit={(res) => {
          setCurrentPage(res.collection.id)
        }}
        onBack={() => {
          setShowEditView(false)
          setCurrentPage('default')
        }}
        bottomInset={tabBarHeight}
      />
    </Animated.View>
  )
}

const EmptyColelctionList = () => {
  return (
    <View
      style={{
        justifyContent: 'center',
        alignItems: 'center',
        width: '80%',
        alignSelf: 'center',
        paddingVertical: 12,
        gap: 12,
      }}
    >
      <X size={32} color={Colors.$iconDisabled} />
      <Text style={{ color: Colors.$iconDisabled, textAlign: 'center' }}>
        {'No items currently in this collection. Start adding some with the "Add +" button.'}
      </Text>
    </View>
  )
}

/** Nothing matches the search or filters (the collection itself isn't empty). */
const FilteredEmptyList = ({
  search,
  onClearFilters,
}: {
  search?: string
  onClearFilters?: () => void
}) => (
  <View
    style={{
      justifyContent: 'center',
      alignItems: 'center',
      width: '80%',
      alignSelf: 'center',
      paddingVertical: 12,
      gap: 12,
    }}
  >
    <X size={32} color={Colors.$iconDisabled} />
    <Text style={{ color: Colors.$textNeutral, textAlign: 'center' }}>
      {search && !onClearFilters
        ? `No cards match "${search}".`
        : search
          ? `No cards match "${search}" with these filters.`
          : 'No cards match these filters.'}
    </Text>
    {onClearFilters && (
      <Button size="sm" variant="outline" onPress={onClearFilters}>
        <Text>Clear filters</Text>
      </Button>
    )}
  </View>
)

// ITS-138: grid view. Browse-only tiles (art, name, what the copies are worth together, and a
// copy count); tapping one opens the card. Editing grades, quantities and listings stays in the
// list view. Same 3-column grid as Marketplace and Explore (GridCard's helpers).
function CollectionCardGrid({
  items,
  isLoading,
}: {
  items: (CollectionItemQueryView & TCard)[]
  isLoading: boolean
}) {
  const [width, setWidth] = useState(0)
  const cellWidth = width ? gridCellWidth(width) : 0
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ gap: GRID_GAP }}>
      {cellWidth > 0 &&
        chunkGridRows(items).map((row, r) => (
          <View key={r} style={{ flexDirection: 'row', gap: GRID_GAP }}>
            {row.map((data, i) => (
              <CollectionGridTile
                key={data?.ref_id ?? `skeleton-${r}-${i}`}
                data={data}
                width={cellWidth}
                isLoading={isLoading}
              />
            ))}
          </View>
        ))}
    </View>
  )
}

function CollectionGridTile({
  data,
  width,
  isLoading,
}: {
  data: CollectionItemQueryView & TCard
  width: number
  isLoading: boolean
}) {
  // Same fallback as the list rows: the card join can be empty for cards fetched only via the
  // edge function, so resolve by ref_id.
  const cardId = data.id ?? data.ref_id
  const card = { ...data, id: cardId } as CollectionItemQueryView & TCard
  const quantity = data.card_quantity ?? data.quantity ?? 1
  return (
    <CardListView
      itemId={cardId}
      card={card}
      collectionItem={asCollectionItem(data)}
      navigateTo="/profile/[shop-item]"
      expanded={false}
      isLoading={isLoading}
      tileWidth={width}
      // The copies together (they can be different grades); no price shows as none.
      tilePrice={data.card_value || null}
      tileTrailingBadge={quantity > 1 ? <CardTileBadge label={`×${quantity}`} /> : undefined}
      // One grade badge only when every copy shares it.
      hide={{
        title: false,
        subtitle: false,
        price: false,
        grade: data.card_single_grade === false,
      }}
    />
  )
}
