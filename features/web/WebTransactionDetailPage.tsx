import {
  useTransaction,
  useUpdateTransactionStatus,
  useConfirmShippingAddress,
  useTransactionStatusRealtime,
} from '@/client/transactions'
import {
  useTransactionMessages,
  useSendTransactionMessage,
  useTransactionMessageRealtime,
} from '@/client/transactions/messages'
import { useToast } from '@/components/Toast'
import { HeaderTitle } from '@/components/ui/header-title'
import { PaymentNotice } from '@/features/checkout/PaymentNotice'
import { FEATURES } from '@/constants/features'
import { AutoConfirmNotice, ShipDialog, ShipmentDetails } from '@/features/transactions/shipment'
import { ShippingAddressSection } from '@/features/transactions/shipping-address'
import { Text } from '@/components/ui/text/base-text'
import { formatPrice } from '@/components/utils'
import {
  orderCaption,
  orderStarted,
  TransactionActionButtons,
  TransactionParties,
  TransactionStatusTimeline,
} from '@/features/transactions/ui'
import { useUserStore } from '@/lib/store/useUserStore'
import { Link, useLocalSearchParams } from 'expo-router'
import { Send } from 'lucide-react-native'
import { useRef, useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native'
import { Colors } from 'react-native-ui-lib'
import { GradientBackground } from '@/components/Background'
import { AuthModal } from './AuthModal'
import { useWebUser } from './hooks/useWebUser'
import { NAV_CLEARANCE, NAV_TOP } from './layout-constants'
import { WebNav } from './WebNav'

// Web order page (ITS-226): the same order chain as native (ITS-225): ship dialog with carrier and
// tracking, tracking row, Delivered step, auto-confirm notice, and Mark as Delivered.
// Design refs (Mobbin):
// - Dollar Shave Club order details: back link, then status and order number as the header:
//   https://mobbin.com/screens/1acfd77f-e05a-4582-9593-e9d11f2d5a73
// - ZARA order: order number over a step timeline:
//   https://mobbin.com/screens/63466732-a1d1-44ce-ae1a-e8e073cfbc43
// - GetYourGuide: a centred dialog over the page for a short form (the ship dialog):
//   https://mobbin.com/screens/243c4ac4-d0f2-44b5-8d7c-33a2eb8bce38
export default function WebTransactionDetailPage() {
  const { offerId } = useLocalSearchParams<{ offerId: string }>()
  const { width } = useWindowDimensions()
  const isPortrait = width < 768
  const currentUser = useWebUser()
  const userId = useUserStore((s) => s.user?.id)
  const [showAuthModal, setShowAuthModal] = useState(false)
  const [navQuery, setNavQuery] = useState('')
  const [scrolled, setScrolled] = useState(false)
  const [message, setMessage] = useState('')
  const chatScrollRef = useRef<ScrollView>(null)
  const { showToast } = useToast()
  const [shipDialogOpen, setShipDialogOpen] = useState(false)
  const [shipError, setShipError] = useState<string | null>(null)

  const { data: transaction, isLoading } = useTransaction(offerId)
  useTransactionStatusRealtime(offerId)

  const { data: messages = [] } = useTransactionMessages(transaction?.id)
  useTransactionMessageRealtime(transaction?.id)

  const updateStatus = useUpdateTransactionStatus()
  const sendMessage = useSendTransactionMessage()
  const confirmShipping = useConfirmShippingAddress()

  const handleUpdate = (status: 'delivered' | 'completed' | 'disputed', label: string) => {
    if (!transaction) return
    updateStatus.mutate(
      { offerId: transaction.offer_id, status },
      {
        onSuccess: () => showToast({ title: label, message: '' }),
        onError: () =>
          showToast({ title: 'Error', message: 'Failed to update. Please try again.' }),
      }
    )
  }

  if (!currentUser) {
    return (
      <GradientBackground style={{ flex: 1 }}>
        <WebNav
          currentUser={null}
          scrolled={scrolled}
          onSignInPress={() => setShowAuthModal(true)}
        />
        {showAuthModal && <AuthModal onClose={() => setShowAuthModal(false)} />}
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          <Text variant="h2">Sign in to view this transaction</Text>
          <Pressable
            onPress={() => setShowAuthModal(true)}
            style={{
              paddingHorizontal: 24,
              paddingVertical: 12,
              borderRadius: 12,
              backgroundColor: Colors.$backgroundPrimaryHeavy,
            }}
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
        <View
          style={{
            maxWidth: 720,
            width: '100%',
            alignSelf: 'center',
            paddingHorizontal: 16,
            gap: 20,
          }}
        >
          {/* Back */}
          <Link href="/transactions">
            <Text variant="muted" style={{ fontSize: 13, paddingTop: 8 }}>
              ← Transactions
            </Text>
          </Link>

          {isLoading || !transaction ? (
            <View style={{ paddingVertical: 60, alignItems: 'center' }}>
              <ActivityIndicator size="large" />
            </View>
          ) : (
            <>
              {/* A page, not a modal: left-aligned, caption under the title (CLAUDE.md). */}
              <HeaderTitle
                size="page"
                title={`Order #${transaction.id.slice(0, 8).toUpperCase()}`}
                caption={orderCaption(transaction)}
              />

              {/* ITS-148: pay now / waiting for payment / canceled. */}
              <View style={{ marginHorizontal: -16, marginVertical: -12 }}>
                <PaymentNotice
                  transaction={transaction}
                  offerId={transaction.offer_id}
                  isBuyer={transaction.offer.buyer_id === userId}
                  totalCents={Math.round(transaction.offer.total_amount)}
                />
              </View>

              {/* Status timeline, tracking and the auto-confirm date (none until paid, ITS-148) */}
              {orderStarted(transaction) ? (
                <SectionCard label="Status">
                  <TransactionStatusTimeline transaction={transaction} />
                  <View style={{ marginHorizontal: -16, marginBottom: -12 }}>
                    <ShipmentDetails transaction={transaction} />
                    <AutoConfirmNotice
                      transaction={transaction}
                      isBuyer={transaction.offer.buyer_id === userId}
                    />
                  </View>
                </SectionCard>
              ) : null}

              {/* Parties */}
              <SectionCard label="Parties">
                <TransactionParties
                  buyerId={transaction.offer.buyer_id}
                  sellerId={transaction.offer.seller_id}
                  currentUserId={userId}
                />
              </SectionCard>

              {/* Items */}
              <SectionCard label="Items">
                <View style={{ gap: 8 }}>
                  {(transaction.offer?.offer_items ?? []).map((item: any) => (
                    <View
                      key={item.id}
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontWeight: '500' }}>
                          {item.card_snapshot?.title ?? '—'}
                        </Text>
                        <Text variant="muted" style={{ fontSize: 12 }}>
                          Qty: {item.quantity}
                        </Text>
                      </View>
                      <Text style={{ fontWeight: '600' }}>
                        {formatPrice(item.offered_price_per_unit * item.quantity)}
                      </Text>
                    </View>
                  ))}
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      borderTopWidth: 1,
                      borderTopColor: Colors.$outlineNeutralLight,
                      paddingTop: 8,
                    }}
                  >
                    <Text style={{ fontWeight: '600' }}>Total</Text>
                    <Text style={{ fontWeight: '700' }}>
                      {formatPrice(transaction.offer?.total_amount ?? 0)}
                    </Text>
                  </View>
                </View>
              </SectionCard>

              {/* Shipping address (ITS-151): web buyers had no way to give one before */}
              <SectionCard label="Shipping address">
                <View style={{ marginHorizontal: -16 }}>
                  <ShippingAddressSection
                    offerId={transaction.offer_id}
                    isBuyer={transaction.offer.buyer_id === userId}
                    confirmedAddress={transaction.buyer_shipping_address}
                    canEdit={transaction.status === 'pending'}
                  />
                </View>
              </SectionCard>

              {/* Actions */}
              <TransactionActionButtons
                isSeller={transaction.offer.seller_id === userId}
                status={transaction.status}
                isPending={updateStatus.isPending || confirmShipping.isPending}
                showDispute={FEATURES.disputes}
                hasTracking={Boolean(transaction.tracking_number)}
                unpaid={transaction.payment_status === 'awaiting_payment'}
                onMarkShipped={() => {
                  setShipError(null)
                  setShipDialogOpen(true)
                }}
                onMarkDelivered={() => handleUpdate('delivered', 'Marked as Delivered')}
                onConfirmReceipt={() => handleUpdate('completed', 'Deal Complete!')}
                onDispute={() => handleUpdate('disputed', 'Dispute Opened')}
              />

              {/* Chat */}
              <SectionCard label="Messages">
                <ScrollView
                  ref={chatScrollRef}
                  style={{ maxHeight: 320 }}
                  onContentSizeChange={() => chatScrollRef.current?.scrollToEnd({ animated: true })}
                >
                  <View style={{ gap: 8, padding: 4 }}>
                    {messages.length === 0 && (
                      <Text variant="muted" style={{ textAlign: 'center', paddingVertical: 16 }}>
                        No messages yet.
                      </Text>
                    )}
                    {messages.map((msg: any) => {
                      const isMe = msg.sender_id === userId
                      return (
                        <View key={msg.id} style={{ alignItems: isMe ? 'flex-end' : 'flex-start' }}>
                          <View
                            style={{
                              maxWidth: '75%',
                              backgroundColor: isMe
                                ? Colors.$backgroundPrimaryHeavy
                                : Colors.$backgroundElevated,
                              borderRadius: 12,
                              padding: 10,
                            }}
                          >
                            <Text
                              style={{
                                color: isMe ? Colors.$textOnFill : Colors.$textDefault,
                                fontSize: 14,
                              }}
                            >
                              {msg.content}
                            </Text>
                          </View>
                        </View>
                      )
                    })}
                  </View>
                </ScrollView>

                {/* Message input */}
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, alignItems: 'center' }}>
                  <TextInput
                    value={message}
                    onChangeText={setMessage}
                    placeholder="Send a message…"
                    placeholderTextColor={Colors.$textNeutralLight}
                    style={
                      {
                        flex: 1,
                        borderWidth: 1,
                        borderColor: Colors.$outlineNeutral,
                        borderRadius: 20,
                        paddingHorizontal: 14,
                        paddingVertical: 8,
                        fontSize: 14,
                        color: Colors.$textDefault,
                        outlineStyle: 'none',
                      } as any
                    }
                    onSubmitEditing={() => {
                      if (!message.trim()) return
                      sendMessage.mutate({
                        transactionId: transaction.id,
                        senderId: userId ?? '',
                        content: message.trim(),
                      })
                      setMessage('')
                    }}
                  />
                  <Pressable
                    onPress={() => {
                      if (!message.trim()) return
                      sendMessage.mutate({
                        transactionId: transaction.id,
                        senderId: userId ?? '',
                        content: message.trim(),
                      })
                      setMessage('')
                    }}
                    style={{ padding: 8 }}
                  >
                    <Send size={18} color={Colors.$backgroundPrimaryHeavy} />
                  </Pressable>
                </View>
              </SectionCard>
            </>
          )}
        </View>
      </ScrollView>
      <ShipDialog
        visible={shipDialogOpen}
        isPending={updateStatus.isPending}
        serverError={shipError}
        onDismiss={() => setShipDialogOpen(false)}
        onSubmit={(shipment) => {
          if (!transaction) return
          setShipError(null)
          updateStatus.mutate(
            { offerId: transaction.offer_id, status: 'shipped', shipment },
            {
              onSuccess: () => {
                setShipDialogOpen(false)
                showToast({ title: 'Marked as Shipped', message: '' })
              },
              onError: (err) => {
                // The RPC's own wording for a bad carrier or tracking number (PostgrestError
                // isn't an Error instance, so read .message directly).
                const msg = (err as { message?: string } | null)?.message ?? ''
                setShipError(
                  /tracking|carrier/i.test(msg) ? msg : 'Failed to update. Please try again.'
                )
              },
            }
          )
        }}
      />
    </GradientBackground>
  )
}

function SectionCard({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: Colors.$outlineNeutral,
        borderRadius: 16,
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          paddingHorizontal: 16,
          paddingVertical: 10,
          borderBottomWidth: 1,
          borderBottomColor: Colors.$outlineNeutralLight,
        }}
      >
        <Text
          style={{
            fontSize: 12,
            fontWeight: '600',
            letterSpacing: 0.5,
            textTransform: 'uppercase',
            color: Colors.$textNeutral,
          }}
        >
          {label}
        </Text>
      </View>
      <View style={{ padding: 16 }}>{children}</View>
    </View>
  )
}
