import { useMyOffers } from '@/client/offers'
import {
  OFFER_STATUS_FILTERS,
  OfferStatusFilter,
  matchesStatusFilters,
} from '@/client/offers/state'
import { Offer } from '@/client/offers/types'
import { TAB_CONTENT_BOTTOM_SPACING } from '@/components/consts'
import { ChipRowContainer, ToggleBadge } from '@/components/ui/badge'
import { SearchBar } from '@/components/ui/search'
import { Text } from '@/components/ui/text/base-text'
import { BuyerOfferCard } from '@/features/offers/buyer-history'
import { InboxOfferCard } from '@/features/offers/index'
import { TradingLoadingScreen, isFirstLoad } from '@/features/trading/LoadingScreen'
import { SubTabs } from '@/features/trading/SubTabs'
import { useProfiles } from '@/features/users/client/load-user'
import { X } from 'lucide-react-native'
import { useRefresh } from '@/lib/hooks/useRefresh'
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs'
import { useRef, useState } from 'react'
import {
  Dimensions,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native'
import { Colors } from 'react-native-ui-lib'

type ViewFilter = 'inbox' | 'my-offers'
type SortOption = 'newest' | 'oldest' | 'amount-asc' | 'amount-desc'

const VIEW_FILTERS: { value: ViewFilter; label: string }[] = [
  { value: 'inbox', label: 'Inbox' },
  { value: 'my-offers', label: 'My Offers' },
]

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'amount-asc', label: 'Amount ↑' },
  { value: 'amount-desc', label: 'Amount ↓' },
]

function sortOffers(offers: Offer[], sort: SortOption): Offer[] {
  return [...offers].sort((a, b) => {
    switch (sort) {
      case 'newest':
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      case 'oldest':
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      case 'amount-asc':
        return a.total_amount - b.total_amount
      case 'amount-desc':
        return b.total_amount - a.total_amount
    }
  })
}

/** Offers counts for the Trading header's caption. */
export function useOffersCaption() {
  const { data: inbox } = useMyOffers('seller')
  const { data: sent } = useMyOffers('buyer')
  return `${inbox?.length ?? 0} received · ${sent?.length ?? 0} sent`
}

/** The Offers page of the Trading tab: Inbox (offers on your items) and My Offers (ones you sent). */
export function OffersPane() {
  const [view, setView] = useState<ViewFilter>('inbox')
  const [activeStatuses, setActiveStatuses] = useState<Set<OfferStatusFilter>>(new Set())
  const [sort, setSort] = useState<SortOption>('newest')
  const [searchQuery, setSearchQuery] = useState('')
  const [sortModalVisible, setSortModalVisible] = useState(false)
  const [sortButtonLayout, setSortButtonLayout] = useState<{
    x: number
    y: number
    width: number
    height: number
  } | null>(null)
  const sortButtonRef = useRef<View>(null)
  const tabBarHeight = useBottomTabBarHeight()

  const {
    data: inboxOffers,
    isPending: inboxPending,
    refetch: refetchInbox,
  } = useMyOffers('seller')
  const {
    data: myOffers,
    isPending: myOffersPending,
    refetch: refetchMyOffers,
  } = useMyOffers('buyer')
  const { refreshing, onRefresh } = useRefresh([refetchInbox, refetchMyOffers])

  const listPending = view === 'inbox' ? inboxPending : myOffersPending
  const baseOffers = view === 'inbox' ? (inboxOffers ?? []) : (myOffers ?? [])

  // Collect all unique counterparty IDs from both lists so the profile cache
  // is warm regardless of which tab the user is on.
  const allOffers = [...(inboxOffers ?? []), ...(myOffers ?? [])]
  const counterpartyIds = [...new Set(allOffers.flatMap((o) => [o.buyer_id, o.seller_id]))]
  const profilesQuery = useProfiles(counterpartyIds)
  const profiles = profilesQuery.data ?? {}
  const firstLoad = isFirstLoad({ isPending: listPending }, profilesQuery)

  const query = searchQuery.trim().toLowerCase()
  const filtered = sortOffers(
    baseOffers.filter((o) => {
      if (!matchesStatusFilters(o, activeStatuses)) return false
      if (!query) return true

      // card title (snapshot stored on offer item at offer time)
      const itemMatch = (o.offer_items ?? []).some((item) =>
        (item.card_snapshot?.title ?? '').toLowerCase().includes(query)
      )

      // buyer note
      const noteMatch =
        (o.buyer_note ?? '').toLowerCase().includes(query) ||
        (o.offer_revisions ?? []).some((r) => (r.note ?? '').toLowerCase().includes(query))

      // counterparty display name or username (resolved from user_profile)
      const counterpartyId = view === 'inbox' ? o.buyer_id : o.seller_id
      const profile = profiles[counterpartyId]
      const nameMatch =
        (profile?.display_name ?? '').toLowerCase().includes(query) ||
        (profile?.username ?? '').toLowerCase().includes(query)

      return itemMatch || noteMatch || nameMatch
    }),
    sort
  )

  const currentSortLabel = SORT_OPTIONS.find((s) => s.value === sort)?.label ?? 'Newest'

  return (
    <View style={styles.container}>
      <SubTabs
        value={view}
        onChange={setView}
        options={VIEW_FILTERS.map((f) => ({
          ...f,
          count: (f.value === 'inbox' ? inboxOffers : myOffers)?.length,
        }))}
      />

      {/* Status filter chips */}
      <View style={styles.filterContents}>
        <SearchBar
          placeholder="Search offers..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          customRightElement={
            <Pressable
              ref={sortButtonRef}
              style={styles.sortButton}
              onPress={() => {
                sortButtonRef.current?.measureInWindow((x, y, width, height) => {
                  setSortButtonLayout({ x, y, width, height })
                  setSortModalVisible(true)
                })
              }}
            >
              <Text style={[styles.sortLabel, { color: Colors.$textNeutral }]}>
                {currentSortLabel}
              </Text>
              <Text style={[styles.sortChevron, { color: Colors.$textNeutral }]}>›</Text>
            </Pressable>
          }
        />
      </View>
      <ChipRowContainer label={'Statuses'}>
        {OFFER_STATUS_FILTERS.map((f) => (
          <ToggleBadge
            key={f.value}
            onPress={() => {
              if (f.value === 'all') {
                setActiveStatuses(new Set())
              } else {
                setActiveStatuses((prev) => {
                  const next = new Set(prev)
                  if (next.has(f.value as OfferStatusFilter)) {
                    next.delete(f.value as OfferStatusFilter)
                  } else {
                    next.add(f.value as OfferStatusFilter)
                  }
                  return next
                })
              }
            }}
            style={styles.chip}
            label={f.label}
            checked={
              f.value === 'all'
                ? activeStatuses.size === 0
                : activeStatuses.has(f.value as OfferStatusFilter)
            }
            rightElement={
              f.value !== 'all' && activeStatuses.has(f.value) ? (
                <X
                  size={16}
                  color={Colors.$textDefault}
                  style={{ marginRight: 0, paddingRight: 0 }}
                  strokeWidth={3}
                />
              ) : null
            }
          />
        ))}
      </ChipRowContainer>
      {/* Offer list */}
      <ScrollView
        contentContainerStyle={[
          styles.list,
          { paddingBottom: TAB_CONTENT_BOTTOM_SPACING + tabBarHeight },
          filtered.length === 0 && { flex: 1 },
        ]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {firstLoad ? (
          <TradingLoadingScreen label="Loading offers" />
        ) : filtered.length === 0 ? (
          <EmptyState hasQuery={!!query} />
        ) : (
          filtered.map((offer) =>
            view === 'inbox' ? (
              <InboxOfferCard key={offer.id} offer={offer} />
            ) : (
              <BuyerOfferCard key={offer.id} offer={offer} />
            )
          )
        )}
      </ScrollView>

      {/* Sort modal */}
      <Modal
        visible={sortModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSortModalVisible(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setSortModalVisible(false)}>
          <View
            style={[
              styles.modalContent,
              {
                backgroundColor: Colors.$backgroundElevated,
                borderColor: Colors.$outlineNeutral,
                ...(sortButtonLayout && {
                  position: 'absolute',
                  top: sortButtonLayout.y + sortButtonLayout.height + 4,
                  right:
                    Dimensions.get('window').width - sortButtonLayout.x - sortButtonLayout.width,
                }),
              },
            ]}
          >
            <Text style={[styles.modalTitle, { color: Colors.$textDefault }]}>Sort by</Text>
            {SORT_OPTIONS.map((option) => (
              <TouchableOpacity
                key={option.value}
                style={[
                  styles.modalOption,
                  sort === option.value && {
                    backgroundColor: Colors.$backgroundPrimaryHeavy,
                  },
                ]}
                onPress={() => {
                  setSort(option.value)
                  setSortModalVisible(false)
                }}
              >
                <Text
                  style={[
                    styles.modalOptionText,
                    { color: Colors.$textDefault },
                    sort === option.value && { fontWeight: '600' },
                  ]}
                >
                  {option.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </Pressable>
      </Modal>
    </View>
  )
}

function EmptyState({ hasQuery }: { hasQuery?: boolean }) {
  return (
    <View style={styles.empty}>
      <Text variant="h3" style={[styles.emptyTitle, { color: Colors.$textNeutral }]}>
        No offers
      </Text>
      <Text variant="default" style={[styles.emptySubtitle, { color: Colors.$textNeutral }]}>
        {hasQuery ? 'No offers match your search.' : 'No offers match the current filters.'}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  sortButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  sortLabel: {
    fontSize: 14,
  },
  sortChevron: {
    fontSize: 18,
    lineHeight: 20,
  },
  chip: {
    gap: 0,
    // paddingRight: 12,
    // marginRight: 12,
  },
  chipText: {
    fontSize: 13,
  },
  chipTextActive: {
    fontSize: 13,
    fontWeight: '600',
  },
  list: {
    gap: 12,
    paddingHorizontal: 16,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    paddingHorizontal: 32,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    width: 220,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  modalTitle: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    fontSize: 12,
    fontWeight: '600',
  },
  modalOption: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  modalOptionText: {
    fontSize: 14,
  },

  filterContents: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingBottom: 4,
    overflow: 'visible',
    gap: 12,
  },
})
