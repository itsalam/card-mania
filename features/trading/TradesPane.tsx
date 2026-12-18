import { useMyTransactions } from '@/client/transactions'
import { TAB_CONTENT_BOTTOM_SPACING } from '@/components/consts'
import { Text } from '@/components/ui/text/base-text'
import { TradingLoadingScreen, isFirstLoad } from '@/features/trading/LoadingScreen'
import { SubTabs } from '@/features/trading/SubTabs'
import { TransactionListCard } from '@/features/transactions/ui'
import { useProfiles } from '@/features/users/client/load-user'
import { useRefresh } from '@/lib/hooks/useRefresh'
import { useUserStore } from '@/lib/store/useUserStore'
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'

type Side = 'buying' | 'selling'

const EMPTY_MESSAGE: Record<Side, string> = {
  buying: 'Accepted offers you make and Buy Now purchases will appear here.',
  selling: 'Offers you accept and items you sell will appear here.',
}

/** Trades counts for the Trading header's caption. */
export function useTradesCaption() {
  const { data: buying } = useMyTransactions('buyer')
  const { data: selling } = useMyTransactions('seller')
  return `${buying?.length ?? 0} buying · ${selling?.length ?? 0} selling`
}

/** The Trades page of the Trading tab: orders you're buying and selling (formerly the Trades tab). */
export function TradesPane() {
  const tabBarHeight = useBottomTabBarHeight()
  const router = useRouter()
  const currentUserId = useUserStore((s) => s.user?.id)
  const [side, setSide] = useState<Side>('buying')

  const buyingQuery = useMyTransactions('buyer')
  const sellingQuery = useMyTransactions('seller')
  const { refreshing, onRefresh } = useRefresh([buyingQuery.refetch, sellingQuery.refetch])

  const active = side === 'buying' ? buyingQuery : sellingQuery
  const list = active.data ?? []

  // One request for everyone in both lists; it also seeds each row's own profile lookup.
  const counterpartyIds = [...(buyingQuery.data ?? []), ...(sellingQuery.data ?? [])].map((tx) =>
    tx.offer.seller_id === currentUserId ? tx.offer.buyer_id : tx.offer.seller_id
  )
  const profilesQuery = useProfiles(counterpartyIds)
  const firstLoad = isFirstLoad(active, profilesQuery)

  return (
    <View style={styles.container}>
      <SubTabs
        value={side}
        onChange={setSide}
        options={[
          { value: 'buying', label: 'Buying', count: buyingQuery.data?.length },
          { value: 'selling', label: 'Selling', count: sellingQuery.data?.length },
        ]}
      />
      <ScrollView
        contentContainerStyle={{
          paddingTop: 8,
          paddingBottom: TAB_CONTENT_BOTTOM_SPACING + tabBarHeight,
        }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {firstLoad ? (
          <TradingLoadingScreen label="Loading trades" />
        ) : list.length === 0 ? (
          <View style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: Colors.$textNeutral }]}>No trades yet</Text>
            <Text style={[styles.emptyText, { color: Colors.$textNeutral }]}>
              {EMPTY_MESSAGE[side]}
            </Text>
          </View>
        ) : (
          list.map((tx) => (
            <TransactionListCard
              key={tx.id}
              transaction={tx}
              currentUserId={currentUserId}
              onPress={() => router.push(`/transactions/${tx.offer_id}`)}
            />
          ))
        )}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  empty: {
    alignItems: 'center',
    paddingVertical: 48,
    paddingHorizontal: 32,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
  },
})
