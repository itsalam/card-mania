import { useMyTransactions } from '@/client/transactions'
import { Text } from '@/components/ui/text/base-text'
import { TransactionListCard } from '@/features/transactions/ui'
import { useUserStore } from '@/lib/store/useUserStore'
import { useRouter } from 'expo-router'
import { ActivityIndicator, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'

/**
 * The Trades segment of the web Trading page (ITS-234): orders you're buying and selling, each
 * opening its `/transactions/<id>` detail page. Rendered inside `WebTradingPage`, which owns the
 * nav, scroll view and page header.
 */
export function WebTradesPane() {
  const userId = useUserStore((s) => s.user?.id)
  const router = useRouter()

  const { data: buying, isLoading: buyingLoading } = useMyTransactions('buyer')
  const { data: selling, isLoading: sellingLoading } = useMyTransactions('seller')

  return (
    <View style={{ gap: 24 }}>
      <Section
        label="Buying"
        isLoading={buyingLoading}
        transactions={buying ?? []}
        currentUserId={userId}
        onPress={(t) => router.push(`/transactions/${t.offer_id}` as any)}
      />
      <Section
        label="Selling"
        isLoading={sellingLoading}
        transactions={selling ?? []}
        currentUserId={userId}
        onPress={(t) => router.push(`/transactions/${t.offer_id}` as any)}
      />
    </View>
  )
}

function Section({
  label,
  isLoading,
  transactions,
  currentUserId,
  onPress,
}: {
  label: string
  isLoading: boolean
  transactions: any[]
  currentUserId: string | undefined
  onPress: (t: any) => void
}) {
  return (
    <View style={{ gap: 8 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingHorizontal: 2,
        }}
      >
        <Text
          style={{
            fontSize: 13,
            fontWeight: '600',
            letterSpacing: 0.5,
            textTransform: 'uppercase',
            color: Colors.$textNeutral,
          }}
        >
          {label}
        </Text>
        {!isLoading && transactions.length > 0 && (
          <View
            style={{
              backgroundColor: Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.12),
              borderRadius: 999,
              paddingHorizontal: 7,
              paddingVertical: 2,
            }}
          >
            <Text
              style={{ fontSize: 11, fontWeight: '600', color: Colors.$backgroundPrimaryHeavy }}
            >
              {transactions.length}
            </Text>
          </View>
        )}
      </View>
      {isLoading ? (
        <ActivityIndicator style={{ alignSelf: 'flex-start', marginLeft: 4 }} />
      ) : transactions.length === 0 ? (
        <Text variant="muted" style={{ paddingHorizontal: 2 }}>
          No {label.toLowerCase()} transactions.
        </Text>
      ) : (
        <View
          style={{
            borderWidth: 1,
            borderColor: Colors.$outlineNeutral,
            borderRadius: 12,
            overflow: 'hidden',
          }}
        >
          {transactions.map((t) => (
            <TransactionListCard
              key={t.id}
              transaction={t}
              currentUserId={currentUserId}
              onPress={() => onPress(t)}
            />
          ))}
        </View>
      )}
    </View>
  )
}
