import { BrandBar } from '@/components/ui/brand-bar'
import { FadeScrollView } from '@/components/ui/fade-scroll'
import { Tabs, TabsContent, TabsLabel, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CollapsibleHeaderEventsProvider, useCollaspableHeader } from '@/features/collection/ui'
import { MainSearchBar } from '@/features/mainSearchbar'
import { OnboardingTarget } from '@/features/onboarding'
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs'
import { Compass, History, LucideIcon, Newspaper, Search, Sheet } from 'lucide-react-native'
import React, { useEffect } from 'react'
import { RefreshControl, StyleSheet, TouchableOpacity, View } from 'react-native'
import { GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  interpolate,
  useAnimatedReaction,
  useAnimatedStyle,
} from 'react-native-reanimated'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Colors } from 'react-native-ui-lib'
import { scheduleOnRN } from 'react-native-worklets'
import { RecentlyViewed } from './cards/RecentlyViewed'
import { useExploreSections } from './ExplorePage'
import { useFeedSections } from './FeedPage'
import { PortfolioSummary } from './PortfolioSummary'

import { TabValue, tabValues, useHomePageStore } from './provider'
import { HomeRefreshProvider, useHomeRefreshControl } from './refresh-provider'
import { TickerTape } from './TickerTape'

// Search is the primary action: a step larger than the bar's round buttons and raised off the
// background.
const HOME_SEARCH_SIZE = 44

const styles = StyleSheet.create({
  searchButton: {
    width: HOME_SEARCH_SIZE,
    height: HOME_SEARCH_SIZE,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
})

const tabIcons: Record<TabValue, LucideIcon> = {
  feed: Newspaper,
  explore: Compass,
  sheets: Sheet,
}

// 'feed' and 'sheets' (a placeholder reusing the feed for now) flatten their sections directly
// into the ScrollView for sticky headers, bypassing TabsContent; 'explore' does the same via
// useExploreSections (its sticky element is the layout-toggle toolbar, not a section header).
// Only 'Recents' still goes through TabsContent.
const FEED_TAB_VALUES: TabValue[] = ['feed', 'sheets']

export default function HomeScreen() {
  const { currentPage, setCurrentPage } = useHomePageStore()

  return (
    <SafeAreaView className="flex-1 w-full h-full overflow-visible">
      {/* The logo bar shared by the main tabs, plus Home's raised search button. */}
      <BrandBar
        tourTargets
        trailing={
          <OnboardingTarget id="search-bar">
            <MainSearchBar
              renderTrigger={(open) => (
                <TouchableOpacity
                  onPress={open}
                  accessibilityLabel="Search"
                  style={[
                    styles.searchButton,
                    {
                      backgroundColor: Colors.$backgroundElevated,
                      borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
                    },
                  ]}
                >
                  <Search size={20} color={Colors.$iconDefault} />
                </TouchableOpacity>
              )}
            />
          </OnboardingTarget>
        }
      />

      <HomeRefreshProvider>
        <HomeContent currentPage={currentPage} setCurrentPage={setCurrentPage} />
      </HomeRefreshProvider>
    </SafeAreaView>
  )
}

function HomeContent({
  currentPage,
  setCurrentPage,
}: {
  currentPage: string
  setCurrentPage: (v: string) => void
}) {
  const tabBarHeight = useBottomTabBarHeight()
  const { refreshing, onRefresh } = useHomeRefreshControl()
  const feed = useFeedSections()
  const explore = useExploreSections()
  const isFeedTab = FEED_TAB_VALUES.includes(currentPage as TabValue)
  const isExploreTab = currentPage === 'explore'

  // Same collapsing header as Collection and Profile (features/collection/ui.tsx): one pan
  // gesture drives a virtual offset that first collapses PortfolioSummary (with its breakdown,
  // if open) and only then scrolls the feed, via scrollTo on the UI thread. Scrolling back up
  // reverses it: the feed returns to its top before the summary re-expands.
  const {
    composedGestures,
    scrollViewRef,
    onListLayout,
    onContentSizeChange,
    onHeaderLayout,
    virtualOffset,
    expandProgress,
    measuredHeaderHeight,
    headerCollapsing,
    pullRefreshTrigger,
    headerEvents,
  } = useCollaspableHeader({ showOnUpscroll: true })

  // The hook's own headerAnimatedStyle pins the header to its measured height even at rest,
  // which would clip the breakdown while it opens. At rest (progress 0) the height is left to
  // layout, so opening/closing the breakdown sizes naturally and is re-measured; the measured
  // height is only used while the header is actually collapsing.
  const headerStyle = useAnimatedStyle(() => {
    const p = expandProgress.value
    // Every key is returned in both branches: Reanimated keeps the last value of a key a style
    // stops returning, so leaving `height` out at rest kept the last collapse height applied and
    // clipped the breakdown when it next opened. 'auto' hands the height back to layout.
    if (p === 0 || measuredHeaderHeight.value <= 0) {
      return { height: 'auto', opacity: 1, transform: [{ translateY: 0 }] }
    }
    return {
      height: interpolate(p, [0, 1], [measuredHeaderHeight.value, 0]),
      opacity: 1 - p,
      transform: [{ translateY: interpolate(p, [0, 1], [0, -12]) }],
    }
  })

  // The ScrollView is driven by scrollTo (scrollEnabled={false}), so the native RefreshControl
  // never sees a pull; the hook's pull gesture counts it instead.
  useAnimatedReaction(
    () => pullRefreshTrigger.value,
    (next, prev) => {
      if (prev != null && next > prev) scheduleOnRN(onRefresh)
    },
    [onRefresh]
  )

  // A different tab is different content: start it from the top with the summary open.
  useEffect(() => {
    virtualOffset.value = 0
    scrollViewRef.current?.scrollTo({ y: 0, animated: false })
  }, [currentPage, virtualOffset, scrollViewRef])

  return (
    // PortfolioSummary and the ticker are the collapsing header; the tab-list row stays fixed
    // between it and the ScrollView. The feed's section headers and Explore's layout-toggle toolbar are
    // what use stickyHeaderIndices.
    <Tabs value={currentPage} onValueChange={setCurrentPage} style={{ flex: 1 }}>
      {/* One gesture surface for the whole screen, as on Collection: a vertical drag anywhere
          (the summary and its breakdown, the ticker, the tab row or the feed) drives the same
          virtual offset, so the header collapses and the feed scrolls no matter where the drag
          starts. Horizontal drags (ticker, rails, chart scrubbing) fail the pan and stay with
          their own scroll views. */}
      <GestureDetector gesture={composedGestures}>
        <Animated.View style={{ flex: 1 }}>
          <Animated.View style={[{ overflow: 'hidden' }, headerStyle]}>
            <View onLayout={onHeaderLayout}>
              <CollapsibleHeaderEventsProvider value={headerEvents}>
                <OnboardingTarget id="collection-breakdown">
                  <PortfolioSummary
                    style={{ paddingTop: 12, paddingBottom: 8, marginHorizontal: 12 }}
                  />
                </OnboardingTarget>
              </CollapsibleHeaderEventsProvider>
              {/* Lift the ticker so its left shoulder tab rises into the empty space beside the
                  breakdown's centered "View breakdown" chip. PortfolioSummary leaves 18px below
                  its card's border (the chip's lower half + padding); this lift tucks the tab
                  into that space. */}
              <TickerTape style={{ marginTop: -(10 + 1), marginBottom: 8 }} />
            </View>
          </Animated.View>

          <OnboardingTarget id="tab-list">
            <View style={{ flexDirection: 'row', paddingHorizontal: 8 }}>
              <TabsList
                className="overflow-visible items-start justify-start"
                style={{ paddingHorizontal: 4 }}
              >
                {tabValues.map((tab) => (
                  <TabsTrigger key={tab} value={tab}>
                    <TabsLabel
                      label={tab}
                      value={tab}
                      leftElement={(isCurrent) =>
                        React.createElement(tabIcons[tab], {
                          size: 13,
                          color: isCurrent ? Colors.$backgroundPrimaryHeavy : Colors.$textNeutral,
                        })
                      }
                      containerStyle={{
                        padding: 4,
                      }}
                      style={{
                        padding: 1,
                      }}
                    />
                  </TabsTrigger>
                ))}
              </TabsList>

              <TabsList>
                <TabsTrigger key={'Recents'} value={'Recents'} style={{ aspectRatio: 1 }}>
                  <TabsLabel
                    value={'Recents'}
                    leftElement={(isCurrent) =>
                      React.createElement(History, {
                        size: 13,
                        color: isCurrent ? Colors.$backgroundPrimaryHeavy : Colors.$textNeutral,
                      })
                    }
                  />
                </TabsTrigger>
              </TabsList>
            </View>
          </OnboardingTarget>

          <FadeScrollView
            animated
            // Matches GradientBackground (app/(tabs)/index.tsx), as on the Collection tab.
            fadeColor={Colors.$backgroundNeutralMedium}
            manualStart={headerCollapsing}
            ref={scrollViewRef}
            onLayout={onListLayout}
            onContentSizeChange={onContentSizeChange}
            scrollEnabled={false}
            bounces={false}
            style={{ flex: 1 }}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
            contentContainerStyle={{ paddingTop: 12, paddingBottom: tabBarHeight + 16 }}
            stickyHeaderIndices={
              isFeedTab
                ? feed.stickyHeaderIndices
                : isExploreTab
                  ? explore.stickyHeaderIndices
                  : undefined
            }
          >
            {isFeedTab && feed.children}
            {isExploreTab && explore.children}
            <TabsContent value={'Recents'}>
              <RecentlyViewed />
            </TabsContent>
          </FadeScrollView>
        </Animated.View>
      </GestureDetector>
    </Tabs>
  )
}
