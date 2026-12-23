import { useMyOffers } from '@/client/offers'
import { useMyTransactions } from '@/client/transactions'
import { GradientBackground } from '@/components/Background'
import { HeaderTitle } from '@/components/ui/header-title'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Text } from '@/components/ui/text/base-text'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native'
import { Colors } from 'react-native-ui-lib'
import { AuthModal } from './AuthModal'
import { useWebUser } from './hooks/useWebUser'
import { NAV_CLEARANCE, NAV_TOP } from './layout-constants'
import { WebNav } from './WebNav'
import { WebOffersPane } from './WebOffersPane'
import { WebTradesPane } from './WebTradesPane'

export type TradingTab = 'offers' | 'trades'

const TABS: { value: TradingTab; label: string }[] = [
  { value: 'offers', label: 'Offers' },
  { value: 'trades', label: 'Trades' },
]

/** `?tab=trades` (or the native app's `?view=trades`) opens Trades; anything else, Offers. */
export function parseTradingTab(params: { tab?: string | string[]; view?: string | string[] }) {
  const raw = [params.tab, params.view].flat().find(Boolean)
  return raw === 'trades' ? 'trades' : 'offers'
}

/**
 * The website's Trading page (ITS-234), the web twin of the app's Trading tab (ITS-232): Offers
 * and Trades on one page behind the shared pill segment toggle (`TabsList`/`TabsTrigger`,
 * CLAUDE.md toggle styling). `/trading?tab=trades` opens Trades; the old `/offers` and
 * `/transactions` routes redirect here, and `/transactions/<id>` detail pages are unchanged.
 *
 * Both segments stay mounted (the hidden one is `display: none`) so each keeps its filters, as
 * the app's Trading tab does. A tap flips the segment at once and then updates the URL.
 *
 * Layout reference: Snowflake's Marketplace Consumer Hub, which puts "Your orders" and "Private
 * offers" on one page under a single title
 * (https://mobbin.com/screens/926e6578-ed0b-41f0-b1d6-ba9409ebb0b2), and Uniswap's pill
 * segments for Swap/Limit/Buy/Sell (https://mobbin.com/screens/6e0c9717-a7c0-4595-834a-6cb3646ebeb9).
 */
export default function WebTradingPage() {
  const currentUser = useWebUser()
  const router = useRouter()
  const params = useLocalSearchParams<{ tab?: string; view?: string }>()
  const paramTab = parseTradingTab(params)
  const [tab, setTab] = useState<TradingTab>(paramTab)
  const [showAuthModal, setShowAuthModal] = useState(false)
  const [navQuery, setNavQuery] = useState('')
  const [scrolled, setScrolled] = useState(false)
  const { width } = useWindowDimensions()
  const isPortrait = width < 768

  // Back/forward and links that change `?tab=` while the page is open.
  useEffect(() => setTab(paramTab), [paramTab])

  const onChange = (next: TradingTab) => {
    setTab(next)
    router.setParams({ tab: next, view: undefined })
  }

  const { data: received } = useMyOffers('seller')
  const { data: sent } = useMyOffers('buyer')
  const { data: buying } = useMyTransactions('buyer')
  const { data: selling } = useMyTransactions('seller')
  // Same captions as the app's Trading header.
  const caption =
    tab === 'offers'
      ? `${received?.length ?? 0} received · ${sent?.length ?? 0} sent`
      : `${buying?.length ?? 0} buying · ${selling?.length ?? 0} selling`

  if (!currentUser) {
    return (
      <GradientBackground style={{ flex: 1 }}>
        <WebNav
          currentUser={null}
          scrolled={scrolled}
          onSignInPress={() => setShowAuthModal(true)}
        />
        {showAuthModal && <AuthModal onClose={() => setShowAuthModal(false)} />}
        <View style={styles.signedOut}>
          <Text variant="h2">Sign in to view your offers and trades</Text>
          <Pressable
            onPress={() => setShowAuthModal(true)}
            style={[styles.signInButton, { backgroundColor: Colors.$backgroundPrimaryHeavy }]}
          >
            <Text style={{ color: Colors.$textOnFill, fontWeight: '600' }}>Sign in</Text>
          </Pressable>
        </View>
      </GradientBackground>
    )
  }

  return (
    <GradientBackground style={{ flex: 1 }}>
      <WebNav
        currentUser={currentUser}
        scrolled={scrolled}
        searchQuery={navQuery}
        onSearchChange={setNavQuery}
        onSignInPress={() => setShowAuthModal(true)}
      />
      {showAuthModal && <AuthModal onClose={() => setShowAuthModal(false)} />}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingTop: isPortrait ? 8 : NAV_CLEARANCE + NAV_TOP,
          paddingBottom: 60,
        }}
        onScroll={(e) => setScrolled(e.nativeEvent.contentOffset.y > 10)}
        scrollEventThrottle={16}
      >
        <View style={styles.column}>
          {/* A tab page: left-aligned title, caption under it (CLAUDE.md screen headers). */}
          <HeaderTitle size="page" style={{ paddingTop: 8 }} title="Trading" caption={caption} />

          <Tabs value={tab} onValueChange={(v) => onChange(v as TradingTab)}>
            <TabsList style={[styles.list, isPortrait && styles.listStretch]}>
              {TABS.map((t) => {
                const active = t.value === tab
                return (
                  <TabsTrigger
                    key={t.value}
                    value={t.value}
                    accessibilityLabel={t.label}
                    style={[styles.trigger, isPortrait && styles.triggerStretch]}
                  >
                    <Text
                      style={{
                        fontSize: 15,
                        fontWeight: active ? '600' : '400',
                        color: active ? Colors.$textDefault : Colors.$textNeutral,
                      }}
                    >
                      {t.label}
                    </Text>
                  </TabsTrigger>
                )
              })}
            </TabsList>
          </Tabs>

          <View style={tab === 'offers' ? undefined : styles.hidden}>
            <WebOffersPane />
          </View>
          <View style={tab === 'trades' ? undefined : styles.hidden}>
            <WebTradesPane />
          </View>
        </View>
      </ScrollView>
    </GradientBackground>
  )
}

const styles = StyleSheet.create({
  column: {
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: 16,
    gap: 16,
  },
  list: {
    alignSelf: 'flex-start',
    padding: 3,
  },
  listStretch: {
    alignSelf: 'stretch',
    width: '100%',
  },
  trigger: {
    paddingVertical: 10,
    paddingHorizontal: 24,
  },
  triggerStretch: {
    flex: 1,
  },
  hidden: {
    display: 'none',
  },
  signedOut: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  signInButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
})
