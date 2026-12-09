// Payment state on an order page (ITS-148), native and web: the buyer's "Pay now", the seller's
// "waiting for payment", or why an order was canceled. Renders nothing for a paid order.
//
// Design ref (Mobbin): Vestiaire Collective's checkout pins the total and the next step above
// the fold; https://mobbin.com/screens/98b5832a-d375-4ca8-bd1a-f84b48821303
import { formatCad, useTimeLeft } from '@/client/checkout'
import { Transaction } from '@/client/offers/types'
import { shortDate } from '@/client/transactions/tracking'
import { Text } from '@/components/ui/text/base-text'
import { useRouter } from 'expo-router'
import { Clock, XCircle } from 'lucide-react-native'
import { StyleSheet, TouchableOpacity, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'

export function PaymentNotice({
  transaction: tx,
  offerId,
  isBuyer,
  totalCents,
}: {
  transaction: Pick<Transaction, 'status' | 'payment_status' | 'payment_due_at'>
  offerId: string
  isBuyer: boolean
  /** The agreed price, before tax and fees. */
  totalCents: number
}) {
  const router = useRouter()
  const awaiting = tx.status === 'pending' && tx.payment_status === 'awaiting_payment'
  const left = useTimeLeft(awaiting ? tx.payment_due_at : null)

  if (tx.status === 'canceled') {
    return (
      <View style={[styles.box, styles.neutral]}>
        <XCircle size={18} color={Colors.$iconNeutral} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.title}>Canceled</Text>
          <Text variant="small" style={{ color: Colors.$textNeutral }}>
            {isBuyer
              ? 'This order was canceled before it was paid. You weren’t charged.'
              : 'The buyer didn’t pay in time. The card is back on sale.'}
          </Text>
        </View>
      </View>
    )
  }
  if (!awaiting) return null

  const due = tx.payment_due_at
  if (!isBuyer) {
    return (
      <View style={[styles.box, styles.warning]}>
        <Clock size={18} color={Colors.$outlineWarning} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.title}>Waiting for payment</Text>
          <Text variant="small" style={{ color: Colors.$textNeutral }}>
            {`Don’t ship yet. The buyer has${left ? ` ${left}` : ' until ' + shortDate(due)} to pay; if they don’t, the card goes back on sale.`}
          </Text>
        </View>
      </View>
    )
  }

  return (
    <View style={[styles.box, styles.warning]}>
      <Clock size={18} color={Colors.$outlineWarning} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.title}>{`Pay ${formatCad(totalCents)} + tax`}</Text>
        <Text variant="small" style={{ color: Colors.$textNeutral }}>
          {left
            ? `${left} left. The card is held for you until then.`
            : 'The time to pay has run out.'}
        </Text>
      </View>
      {left ? (
        <TouchableOpacity
          onPress={() => router.push(`/checkout/${offerId}`)}
          accessibilityRole="button"
          style={[styles.payButton, { backgroundColor: Colors.$backgroundPrimaryHeavy }]}
        >
          <Text style={{ color: Colors.$textOnFill, fontFamily: 'Montserrat_600SemiBold' }}>
            Pay now
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 16,
    marginVertical: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  warning: {
    borderColor: Colors.rgba(Colors.$outlineWarning, 0.5),
    backgroundColor: Colors.rgba(Colors.$outlineWarning, 0.08),
  },
  neutral: {
    borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
    backgroundColor: Colors.rgba(Colors.$backgroundDefault, 0.92),
  },
  title: { fontFamily: 'Montserrat_600SemiBold', fontSize: 15 },
  payButton: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999 },
})
