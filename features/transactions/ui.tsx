import { Transaction, TransactionStatus, TransactionWithOffer } from '@/client/offers/types'
import { shortDate, timelineSteps } from '@/client/transactions/tracking'
import { collectionTransferLabel } from '@/client/transactions/transfer'
import { formatPrice } from '@/components/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { SkeletonText } from '@/components/ui/text'
import { Text } from '@/components/ui/text/base-text'
import { PublicProfile, useProfiles } from '@/features/users/client/load-user'
import { UserContact } from '@/features/users/components/UserAvatars'
import { getTransactionActions } from './actions'
import { AlertTriangle, Check, CheckSquare, Lock, Package, ShoppingBag } from 'lucide-react-native'
import { StyleSheet, TouchableOpacity, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'

// ── Status timeline ───────────────────────────────────────────────────────────
//
// ITS-225: Accepted → Shipped → Delivered → Completed, with the date under each step reached.
// Design refs (Mobbin): eBay order details "Delivery info" stepper with dates under each step,
// https://mobbin.com/screens/89829246-6804-4535-9160-e1a644a662d2 ; Depop purchase status
// stepper, https://mobbin.com/screens/8daf3647-e09c-421f-9a8b-0695d61c243c

export function TransactionStatusTimeline({ transaction }: { transaction: Transaction }) {
  // ITS-148: an unpaid or canceled order hasn't started; PaymentNotice explains it.
  if (transaction.status === 'canceled' || transaction.payment_status === 'awaiting_payment')
    return null
  if (transaction.status === 'disputed') {
    return (
      <View style={timelineStyles.disputedBanner}>
        <AlertTriangle size={16} color={Colors.$outlineWarning} />
        <Text variant="default" style={{ color: Colors.$outlineWarning, fontWeight: '600' }}>
          This transaction is under review
        </Text>
      </View>
    )
  }

  const steps = timelineSteps(transaction)
  return (
    <View style={[timelineStyles.container, { paddingTop: 24 }]}>
      {steps.map((step, idx) => {
        const isDone = step.state === 'done'
        const isActive = step.state === 'current'
        const date = isDone ? shortDate(step.at) : null
        return (
          <View
            key={step.key}
            style={timelineStyles.step}
            accessible
            accessibilityLabel={`${step.label}${isDone ? `, done${date ? ` ${date}` : ''}` : isActive ? ', in progress' : ''}`}
          >
            <View
              style={[
                timelineStyles.dot,
                isDone && { backgroundColor: Colors.$backgroundSuccessHeavy },
                isActive && { backgroundColor: Colors.$backgroundPrimaryHeavy },
                !isDone && !isActive && { backgroundColor: Colors.$backgroundNeutralMedium },
              ]}
            >
              {isDone ? (
                <Check size={12} color={Colors.$iconOnFill} strokeWidth={3} />
              ) : isActive ? (
                <Package size={12} color={Colors.$iconOnFill} />
              ) : null}
            </View>
            <Text
              variant="info"
              style={[
                timelineStyles.stepLabel,
                isActive && { color: Colors.$textDefault, fontWeight: '600' },
                isDone && { color: Colors.$textNeutral },
                !isDone && !isActive && { color: Colors.$textNeutralLight },
              ]}
            >
              {step.label}
            </Text>
            <Text variant="info" style={timelineStyles.stepDate}>
              {date ?? ' '}
            </Text>
            {idx < steps.length - 1 && (
              <View
                style={[
                  timelineStyles.connector,
                  isDone && steps[idx + 1].state === 'done'
                    ? { backgroundColor: Colors.$backgroundSuccessHeavy }
                    : { backgroundColor: Colors.$backgroundNeutralMedium },
                ]}
              />
            )}
          </View>
        )
      })}
    </View>
  )
}

const timelineStyles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    gap: 0,
  },
  step: {
    flex: 1,
    alignItems: 'center',
    position: 'relative',
  },
  dot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  stepLabel: {
    marginTop: 6,
    textAlign: 'center',
    fontSize: 11,
  },
  stepDate: {
    marginTop: 2,
    textAlign: 'center',
    fontSize: 10,
    color: Colors.$textNeutralLight,
  },
  connector: {
    position: 'absolute',
    top: 14,
    left: '50%',
    right: '-50%',
    height: 2,
    zIndex: 0,
  },
  disputedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginVertical: 12,
    padding: 12,
    borderRadius: 8,
    backgroundColor: Colors.rgba(Colors.$outlineWarning, 0.12),
  },
})

// ── Parties ───────────────────────────────────────────────────────────────────

export function TransactionParties({
  buyerId,
  sellerId,
  currentUserId,
}: {
  buyerId: string
  sellerId: string
  currentUserId: string | undefined
}) {
  const { data: profiles } = useProfiles([buyerId, sellerId])

  return (
    <View style={partyStyles.container}>
      <PartyCard
        label="Buyer"
        user={profiles?.[buyerId]}
        userId={buyerId}
        isYou={currentUserId === buyerId}
      />
      <ShoppingBag size={26} color={Colors.$iconNeutral} />
      <PartyCard
        label="Seller"
        user={profiles?.[sellerId]}
        userId={sellerId}
        isYou={currentUserId === sellerId}
      />
    </View>
  )
}

function PartyCard({
  label,
  user,
  userId,
  isYou,
}: {
  label: string
  user: PublicProfile | undefined
  userId: string
  isYou: boolean
}) {
  return (
    <View style={partyStyles.party}>
      <View style={partyStyles.labelRow}>
        <Text variant="info" style={{ color: Colors.$textNeutralLight }}>
          {label}
        </Text>
        {isYou && (
          <Badge
            label="You"
            variant="square"
            size={{ height: 18 }}
            backgroundColor={Colors.$backgroundPrimaryHeavy}
            labelStyle={{ fontSize: 10 }}
          />
        )}
      </View>
      <UserContact user={user} fallbackId={userId} size="md" variant="outline" />
    </View>
  )
}

const partyStyles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 16,
  },
  party: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
})

// ── Action buttons ─────────────────────────────────────────────────────────────

export function TransactionActionButtons({
  isSeller,
  status,
  isPending,
  showDispute = false,
  hasTracking = false,
  unpaid = false,
  onMarkShipped,
  onMarkDelivered,
  onConfirmReceipt,
  onDispute,
}: {
  isSeller: boolean
  status: TransactionStatus
  isPending: boolean
  showDispute?: boolean
  hasTracking?: boolean
  /** ITS-148: waiting for the buyer's payment (no actions until then). */
  unpaid?: boolean
  onMarkShipped: () => void
  onMarkDelivered?: () => void
  onConfirmReceipt: () => void
  onDispute: () => void
}) {
  const actions = getTransactionActions({
    isSeller,
    status,
    disputesEnabled: showDispute,
    hasTracking,
    unpaid,
  })
  if (!actions) return null
  const markDelivered = actions.markDelivered && onMarkDelivered

  return (
    <View style={actionStyles.container}>
      {actions.markShipped && (
        <Button
          size="lg"
          variant="primary"
          disabled={isPending}
          onPress={onMarkShipped}
          style={actionStyles.button}
        >
          <Text style={actionStyles.primaryLabel}>Mark as Shipped</Text>
        </Button>
      )}
      {actions.confirmReceipt && (
        <Button
          size="lg"
          variant="primary"
          disabled={isPending}
          onPress={onConfirmReceipt}
          style={actionStyles.button}
        >
          <Text style={actionStyles.primaryLabel}>Confirm Receipt</Text>
        </Button>
      )}
      {markDelivered && (
        <Button
          size={actions.confirmReceipt ? 'sm' : 'lg'}
          variant="outline"
          disabled={isPending}
          onPress={markDelivered}
          style={actionStyles.button}
        >
          <Text>{isSeller ? 'Mark as Delivered' : 'It arrived, still checking'}</Text>
        </Button>
      )}
      {actions.dispute && (
        <Button
          size="sm"
          variant="outline"
          disabled={isPending}
          onPress={onDispute}
          style={actionStyles.button}
        >
          <Text style={{ color: Colors.$textDanger }}>Open Dispute</Text>
        </Button>
      )}
    </View>
  )
}

const actionStyles = StyleSheet.create({
  container: {
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 20,
  },
  button: {
    width: '100%',
    minHeight: 52,
  },
  // Light label on the primary fill, as in SheetButton.
  primaryLabel: {
    color: Colors.$textOnFill,
    fontFamily: 'Montserrat_600SemiBold',
  },
})

// ── Skeleton ──────────────────────────────────────────────────────────────────

export function TransactionSkeletonCard() {
  return (
    <View style={skeletonStyles.container}>
      <View style={skeletonStyles.partiesRow}>
        <Skeleton style={skeletonStyles.avatar} />
        <Skeleton style={skeletonStyles.connector} />
        <Skeleton style={skeletonStyles.avatar} />
      </View>
      <View style={skeletonStyles.timeline}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={skeletonStyles.timelineStep}>
            <Skeleton style={skeletonStyles.dot} />
            <Skeleton style={skeletonStyles.stepLabel} />
          </View>
        ))}
      </View>
      <Separator orientation="horizontal" />
      {[0, 1].map((i) => (
        <View key={i} style={skeletonStyles.itemRow}>
          <Skeleton style={skeletonStyles.cardThumb} />
          <View style={{ flex: 1, gap: 4 }}>
            <SkeletonText variant="default" placeholderTextLength={20} />
            <SkeletonText variant="info" placeholderTextLength={14} />
          </View>
          <SkeletonText variant="default" placeholderTextLength={6} />
        </View>
      ))}
    </View>
  )
}

const skeletonStyles = StyleSheet.create({
  container: { gap: 4 },
  partiesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    padding: 16,
  },
  avatar: { width: 80, height: 48, borderRadius: 8 },
  connector: { flex: 1, height: 2, marginHorizontal: 8 },
  timeline: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  timelineStep: { alignItems: 'center', gap: 6 },
  dot: { width: 28, height: 28, borderRadius: 14 },
  stepLabel: { width: 60, height: 12, borderRadius: 4 },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
  },
  cardThumb: { width: 48, aspectRatio: 5 / 7 },
})

// ── Collection transfer status ───────────────────────────────────────────────

// ITS-135: the server holds the seller's copies when the offer is accepted and moves them to
// the buyer's Vault when the buyer confirms receipt (docs/collections/ownership-transfer.md).
// This only reports where the cards are; there's nothing to tap.
export function CollectionTransferStatus({
  isBuyer,
  status,
}: {
  isBuyer: boolean
  status: TransactionStatus
}) {
  const done = status === 'completed'
  const Icon = done ? CheckSquare : Lock
  return (
    <View style={tickStyles.row} accessibilityRole="text">
      <Icon size={16} color={done ? Colors.$backgroundSuccessHeavy : Colors.$iconNeutral} />
      <Text variant="small" style={done ? tickStyles.labelDone : tickStyles.label}>
        {collectionTransferLabel(isBuyer, status)}
      </Text>
    </View>
  )
}

const tickStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  label: {
    color: Colors.$textNeutralLight,
    fontSize: 13,
  },
  labelDone: {
    color: Colors.$backgroundSuccessHeavy,
    fontSize: 13,
    fontWeight: '500',
  },
})

// ── Transaction list card ─────────────────────────────────────────────────────

/** The order header's status caption (native and web order pages). */
export const ORDER_STATUS_CAPTION: Record<TransactionStatus, string> = {
  pending: 'To ship',
  shipped: 'Shipped',
  delivered: 'Delivered',
  completed: 'Completed',
  disputed: 'Disputed',
  canceled: 'Canceled',
}

/** ITS-148: false for an order that's unpaid or canceled, which has no status timeline yet. */
export function orderStarted(tx: Pick<Transaction, 'status' | 'payment_status'>) {
  return tx.status !== 'canceled' && tx.payment_status !== 'awaiting_payment'
}

/** The header caption, with ITS-148's "Awaiting payment" for an order that isn't paid yet. */
export function orderCaption(tx: Pick<Transaction, 'status' | 'payment_status'>) {
  return tx.status === 'pending' && tx.payment_status === 'awaiting_payment'
    ? 'Awaiting payment'
    : ORDER_STATUS_CAPTION[tx.status]
}

const STATUS_LABEL: Record<TransactionStatus, string> = {
  pending: 'Pending',
  shipped: 'Shipped',
  delivered: 'Delivered',
  completed: 'Completed',
  disputed: 'Disputed',
  canceled: 'Canceled',
}

const STATUS_COLOR: Record<TransactionStatus, string> = {
  pending: Colors.$outlineWarning,
  shipped: Colors.$backgroundPrimaryHeavy,
  delivered: Colors.$backgroundPrimaryHeavy,
  completed: Colors.$backgroundSuccessHeavy,
  disputed: Colors.$textDanger,
  canceled: Colors.$textNeutral,
}

export function TransactionListCard({
  transaction,
  currentUserId,
  onPress,
}: {
  transaction: TransactionWithOffer
  currentUserId: string | undefined
  onPress: () => void
}) {
  const offer = transaction.offer
  const isSeller = offer.seller_id === currentUserId
  const counterpartyId = isSeller ? offer.buyer_id : offer.seller_id
  const { data: profiles } = useProfiles([counterpartyId])
  const counterparty = profiles?.[counterpartyId]

  const itemCount = offer.offer_items?.length ?? 0
  // Open orders complete on their own at auto_confirm_at (ITS-223).
  const open = transaction.status === 'shipped' || transaction.status === 'delivered'
  const completesOn = open ? shortDate(transaction.auto_confirm_at) : null
  // ITS-148: an order still waiting for the buyer's payment.
  const unpaid =
    transaction.status === 'pending' && transaction.payment_status === 'awaiting_payment'
  const statusColor = unpaid
    ? Colors.$outlineWarning
    : (STATUS_COLOR[transaction.status as TransactionStatus] ?? Colors.$backgroundNeutralMedium)

  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.75} style={listCardStyles.container}>
      <View style={listCardStyles.row}>
        <UserContact user={counterparty} fallbackId={counterpartyId} size="sm" />
        <View style={listCardStyles.meta}>
          <View style={listCardStyles.statusRow}>
            <View style={[listCardStyles.statusDot, { backgroundColor: statusColor }]} />
            <Text variant="small" style={[listCardStyles.statusLabel, { color: statusColor }]}>
              {unpaid
                ? 'Awaiting payment'
                : (STATUS_LABEL[transaction.status as TransactionStatus] ?? transaction.status)}
            </Text>
            <Text variant="muted" style={listCardStyles.role}>
              {isSeller ? '· Selling' : '· Buying'}
            </Text>
          </View>
          <Text variant="muted" style={listCardStyles.detail}>
            {itemCount} {itemCount === 1 ? 'item' : 'items'} · {formatPrice(offer.total_amount)}
          </Text>
          {completesOn ? (
            <Text variant="muted" style={listCardStyles.detail}>
              Completes {completesOn}
            </Text>
          ) : null}
        </View>
      </View>
    </TouchableOpacity>
  )
}

const listCardStyles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.$outlineDefault,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  meta: {
    gap: 4,
    alignItems: 'flex-end',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusLabel: {
    fontWeight: '600',
    fontSize: 13,
  },
  role: {
    fontSize: 12,
    color: Colors.$textNeutralLight,
  },
  detail: {
    fontSize: 12,
    color: Colors.$textNeutralLight,
  },
})
