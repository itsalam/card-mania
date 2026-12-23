/**
 * Web home — shadowbx.app's `/`, for signed-in and signed-out visitors alike (ITS-217).
 *
 * The marketing landing page now lives on shadowbx.io (ITS-238), so the product's front page is
 * the app itself: search first, then the same marketplace data as the native Home and Market tabs
 * (Trending, the other marketplace sections, For You), laid out as full-width card rows.
 *
 * Design refs:
 * - Search bar on top, then titled rows of collectible tiles: Reddit Collectibles' browse page
 *   (https://mobbin.com/screens/6ed2a73b-9e6e-4a92-8464-e1c0bbcab7ea).
 * - Discovery-first home of a collectibles marketplace, trending above everything else: OpenSea
 *   (https://mobbin.com/screens/76a014c5-3291-4eb3-aeb4-33dc2d68c068) and Coinbase's onchain
 *   home (https://mobbin.com/screens/902339f9-2fd2-4993-9ca8-9775dc7a26e8).
 * - Section data and order reuse Home → Explore (features/home/ExplorePage.tsx, ITS-108).
 */
import { GradientBackground } from '@/components/Background'
import { useImageProxy } from '@/client/image-proxy'
import {
  FeaturedListing,
  useMarketplaceSections,
  useRecommendedListings,
} from '@/client/marketplace'
import { useCardQuery } from '@/client/card'
import { CardTile } from '@/components/tcg-card/CardTile'
import { HeaderTitle } from '@/components/ui/header-title'
import { SearchBar } from '@/components/ui/search'
import { Text } from '@/components/ui/text/base-text'
import { type FeaturedCardItem } from '@/features/marketplace/FeaturedCard'
import { GRID_GAP, GridCard } from '@/features/marketplace/GridCard'
import { useRecentViews } from '@/lib/store/functions/hooks'
import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import { History, LayoutGrid, LucideIcon, Sparkles, TrendingUp } from 'lucide-react-native'
import React, { useMemo, useState } from 'react'
import { ScrollView, View, useWindowDimensions } from 'react-native'
import { Colors } from 'react-native-ui-lib'
import { AuthModal } from './AuthModal'
import { useWebUser } from './hooks/useWebUser'
import { NAV_CLEARANCE, NAV_TOP } from './layout-constants'
import { WebNav } from './WebNav'

const CONTENT_MAX_WIDTH = 1200
const PAGE_PADDING = 24
const MIN_TILE_WIDTH = 168
// Two rows per section: enough to browse, short enough that every section shows on one screen.
const ROWS_PER_SECTION = 2

const toItem = (l: FeaturedListing): FeaturedCardItem => ({ ...l, id: l.collection_item_id })

function useColumns() {
  const { width } = useWindowDimensions()
  const contentWidth = Math.min(width, CONTENT_MAX_WIDTH) - PAGE_PADDING * 2
  const columns = Math.max(2, Math.floor((contentWidth + GRID_GAP) / (MIN_TILE_WIDTH + GRID_GAP)))
  const tileWidth = Math.floor((contentWidth - GRID_GAP * (columns - 1)) / columns)
  return { columns, tileWidth }
}

function SectionTitle({ icon: Icon, title }: { icon: LucideIcon; title: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
      <Icon size={18} color={Colors.$iconPrimary} />
      <Text style={{ fontFamily: 'Montserrat_600SemiBold', fontSize: 18 }}>{title}</Text>
    </View>
  )
}

function Section({
  icon,
  title,
  isLoading,
  emptyMessage,
  children,
  count,
}: {
  icon: LucideIcon
  title: string
  isLoading: boolean
  emptyMessage: string
  count: number
  children: React.ReactNode
}) {
  return (
    <View style={{ marginBottom: 40 }}>
      <SectionTitle icon={icon} title={title} />
      {isLoading ? (
        <Text variant="small" style={{ color: Colors.$textNeutral }}>
          Loading…
        </Text>
      ) : count === 0 ? (
        <Text variant="small" style={{ color: Colors.$textNeutral }}>
          {emptyMessage}
        </Text>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP }}>{children}</View>
      )}
    </View>
  )
}

function RecentTile({ cardId, width }: { cardId: string; width: number }) {
  const router = useRouter()
  const { data: card } = useCardQuery(cardId)
  const { data: image } = useImageProxy({
    variant: 'tiny',
    shape: 'card',
    cardId,
    imageType: 'front',
  })
  if (!card) return null
  return (
    <CardTile
      width={width}
      title={card.name}
      subtitle={card.set_name}
      onPress={() => router.push({ pathname: '/cards/[card]', params: { card: cardId } } as any)}
      renderArt={({ width: w, height: h }) =>
        image?.url ? (
          <Image source={{ uri: image.url }} style={{ width: w, height: h }} contentFit="cover" />
        ) : null
      }
    />
  )
}

export default function WebHomePage() {
  const [showAuthModal, setShowAuthModal] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const currentUser = useWebUser()
  const router = useRouter()
  const { width } = useWindowDimensions()
  const isPortrait = width < 768
  const { columns, tileWidth } = useColumns()
  const limit = columns * ROWS_PER_SECTION

  const { data: sections = [], isLoading: sectionsLoading } = useMarketplaceSections()
  const { data: recommended = [], isLoading: recommendedLoading } = useRecommendedListings(20)
  const { data: recentViews = [] } = useRecentViews(limit)

  const trending = useMemo(
    () => (sections.find((s) => s.section_key === 'featured')?.items ?? []).map(toItem),
    [sections]
  )
  // The marketplace's other cached sections (graded/sealed auctions, promos), in their own order
  // and under their own titles. Empty ones are left out rather than shown as "nothing here".
  const otherSections = useMemo(
    () =>
      sections
        .filter((s) => s.section_key !== 'featured' && s.items.length > 0)
        .sort((a, b) => a.sort_order - b.sort_order),
    [sections]
  )
  const forYou = useMemo(() => recommended.map(toItem), [recommended])

  const submitSearch = () => {
    const q = searchQuery.trim()
    if (q.length >= 2) router.push(`/search?q=${encodeURIComponent(q)}` as any)
  }

  const tiles = (items: FeaturedCardItem[]) =>
    items.slice(0, limit).map((item) => <GridCard key={item.id} item={item} width={tileWidth} />)

  return (
    <GradientBackground style={{ flex: 1 }}>
      <WebNav
        currentUser={currentUser}
        scrolled={scrolled}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSignInPress={() => setShowAuthModal(true)}
      />
      {showAuthModal && <AuthModal onClose={() => setShowAuthModal(false)} />}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingTop: (isPortrait ? 8 : NAV_CLEARANCE + NAV_TOP) + 24,
          paddingBottom: 48,
          paddingHorizontal: PAGE_PADDING,
          width: '100%',
          maxWidth: CONTENT_MAX_WIDTH,
          alignSelf: 'center',
        }}
        onScroll={(e) => setScrolled(e.nativeEvent.contentOffset.y > 10)}
        scrollEventThrottle={16}
      >
        <View style={{ gap: 16, marginBottom: 32 }}>
          <HeaderTitle
            size="page"
            title="Market"
            caption={currentUser ? 'Picked for you' : 'Sports cards, graded and raw'}
          />
          <View style={{ maxWidth: 640 }}>
            <SearchBar
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search cards, sets, players…"
              hideSideButton
              onLeftIconPress={submitSearch}
              onSubmitEditing={submitSearch}
              returnKeyType="search"
              style={{ borderRadius: 16 }}
            />
          </View>
        </View>

        {currentUser && recentViews.length > 0 && (
          <Section
            icon={History}
            title="Recently viewed"
            isLoading={false}
            count={recentViews.length}
            emptyMessage=""
          >
            {recentViews.slice(0, columns).map((v) => (
              <RecentTile key={v.item_id} cardId={v.item_id} width={tileWidth} />
            ))}
          </Section>
        )}

        {currentUser && forYou.length > 0 && (
          <Section
            icon={Sparkles}
            title="For you"
            isLoading={recommendedLoading}
            count={forYou.length}
            emptyMessage=""
          >
            {tiles(forYou)}
          </Section>
        )}

        <Section
          icon={TrendingUp}
          title="Trending"
          isLoading={sectionsLoading}
          count={trending.length}
          emptyMessage="Nothing trending right now — check back soon."
        >
          {tiles(trending)}
        </Section>

        {otherSections.map((section) => (
          <Section
            key={section.section_key}
            icon={LayoutGrid}
            title={section.title}
            isLoading={false}
            count={section.items.length}
            emptyMessage=""
          >
            {tiles(section.items.map(toItem))}
          </Section>
        ))}
      </ScrollView>
    </GradientBackground>
  )
}
