// Checkout (ITS-148): pay for a Buy Now order or an accepted offer. One screen for native and
// web; only the pay control differs (PayButton.tsx / PayButton.web.tsx). On native the Pay
// button is pinned in the footer and opens the Payment Sheet; on web the card form needs room,
// so it sits in the page as a Payment section (PAY_IN_BODY).
//
// Item → ship to → summary (item, buyer fee, tax, total) → buyer protection → Pay. Paying is a
// one-time commit action: the button shows a pending state, and the order only shows as paid
// once the webhook confirms it.
//
// Design refs (Mobbin):
// - Vinted, "Payment": line items with the buyer protection fee and tax, then the address, a
//   "secure payment" note and one full-width Pay button:
//   https://mobbin.com/screens/f145846c-fb81-4cd6-9f01-7504da0b04ec
// - Vestiaire Collective, "Checkout": the item on top, numbered shipping and payment steps and
//   "Total including fees & taxes" pinned above the button:
//   https://mobbin.com/screens/98b5832a-d375-4ca8-bd1a-f84b48821303
// - SSENSE, "Checkout": the order total labelled with its currency:
//   https://mobbin.com/screens/ed6cef20-18f0-4c37-af10-685ab5e8a2c5
import {
  CHECKOUT_ERROR_COPY,
  CheckoutError,
  formatCad,
  startCheckout,
  useCancelUnpaidOrder,
  useTimeLeft,
} from '@/client/checkout'
import { paymentMethodKeys } from '@/client/payments/methods'
import { useTransaction, useTransactionStatusRealtime } from '@/client/transactions'
import { useToast } from '@/components/Toast'
import { CollapsibleSection } from '@/components/ui/collapsible-section'
import { HeaderTitle } from '@/components/ui/header-title'
import { Separator } from '@/components/ui/separator'
import { Text } from '@/components/ui/text/base-text'
import { OfferItemRow } from '@/features/offers/ui'
import { ShippingAddressSection } from '@/features/transactions/shipping-address'
import { TransactionSkeletonCard } from '@/features/transactions/ui'
import { useUserStore } from '@/lib/store/useUserStore'
import { reportError } from '@/lib/utils/report-error'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { ChevronLeft, Clock, Lock, ShieldCheck } from 'lucide-react-native'
import { ReactNode, useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Colors } from 'react-native-ui-lib'
import { PAY_IN_BODY, PayButton } from './PayButton'

/** How long to wait for the webhook before showing the order anyway. */
const CONFIRM_TIMEOUT_MS = 30_000

export function CheckoutScreen({ offerId }: { offerId: string }) {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { showToast } = useToast()
  const userId = useUserStore((s) => s.user?.id)
  const [confirming, setConfirming] = useState(false)
  const [payError, setPayError] = useState<string | null>(null)

  const queryClient = useQueryClient()
  const { data: tx, isLoading, refetch } = useTransaction(offerId)
  useTransactionStatusRealtime(offerId)
  // Realtime can miss an update, so poll while waiting for the webhook too.
  useEffect(() => {
    if (!confirming) return
    const poll = setInterval(() => refetch(), 2000)
    const giveUp = setTimeout(() => {
      showToast({
        title: 'Payment received',
        message: "We're still confirming it. Your order will update shortly.",
      })
      router.replace(`/transactions/${offerId}`)
    }, CONFIRM_TIMEOUT_MS)
    return () => {
      clearInterval(poll)
      clearTimeout(giveUp)
    }
  }, [confirming, offerId, refetch, router, showToast])

  const paid = tx?.payment_status === 'paid'
  useEffect(() => {
    if (!paid) return
    if (confirming) showToast({ title: 'Paid', message: 'The seller has been told to ship it.' })
    router.replace(`/transactions/${offerId}`)
  }, [paid, confirming, offerId, router, showToast])

  const awaiting = tx?.payment_status === 'awaiting_payment' && tx.status === 'pending'
  const isBuyer = Boolean(tx && userId && tx.offer.buyer_id === userId)
  const address = tx?.buyer_shipping_address ?? null
  const addressKey = address ? JSON.stringify(address) : null

  // Priced once there's an address (tax depends on it); again whenever it changes.
  const checkout = useQuery({
    queryKey: ['checkout', tx?.id, addressKey] as const,
    enabled: Boolean(tx?.id && awaiting && isBuyer && addressKey && !confirming),
    retry: false,
    staleTime: 5 * 60_000,
    // A CustomerSession (saved cards) lasts 30 minutes; renew it on a page left open longer.
    refetchInterval: 20 * 60_000,
    queryFn: () => startCheckout(tx!.id),
  })
  const sessionSecret = checkout.data?.customer_session_client_secret
  const customerId = checkout.data?.customer_id
  const customer = useMemo(
    () =>
      sessionSecret && customerId ? { id: customerId, sessionClientSecret: sessionSecret } : null,
    [sessionSecret, customerId]
  )
  const checkoutError =
    checkout.error instanceof CheckoutError
      ? checkout.error.code
      : checkout.error
        ? 'UNKNOWN'
        : null

  const countdown = useTimeLeft(tx?.payment_due_at)
  const cancel = useCancelUnpaidOrder()

  const onCancel = () => {
    const run = () =>
      cancel.mutate(offerId, {
        onSuccess: () => {
          showToast({ title: 'Order canceled', message: 'The card is back on sale.' })
          router.back()
        },
        onError: (error) => {
          reportError({ context: 'Checkout.cancel', error, metadata: { offerId } })
          showToast({ title: "Couldn't cancel", message: 'Please try again.' })
        },
      })
    const message = 'The card goes back on sale and you won’t be charged.'
    if (Platform.OS === 'web') {
      if (window.confirm(`Cancel this order? ${message}`)) run()
      return
    }
    Alert.alert('Cancel this order?', message, [
      { text: 'Keep order', style: 'cancel' },
      { text: 'Cancel order', style: 'destructive', onPress: run },
    ])
  }

  const pricing = checkout.data?.pricing
  const items = tx?.offer.offer_items ?? []
  const itemCents = pricing?.item_cents ?? Math.round(tx?.offer.total_amount ?? 0)
  const totalCents = pricing?.buyer_total_cents ?? null

  const payControl = (
    <>
      {!address ? (
        <Notice>Add a shipping address to see your total.</Notice>
      ) : checkoutError ? (
        <Notice danger>{CHECKOUT_ERROR_COPY[checkoutError].message}</Notice>
      ) : payError ? (
        <Notice danger>{payError}</Notice>
      ) : null}
      {confirming ? (
        <View style={styles.confirming}>
          <ActivityIndicator color={Colors.$iconNeutral} />
          <Text style={{ color: Colors.$textNeutral }}>Confirming your payment…</Text>
        </View>
      ) : (
        <PayButton
          clientSecret={checkout.data?.client_secret ?? null}
          customer={customer}
          label={totalCents != null ? `Pay ${formatCad(totalCents)}` : 'Pay'}
          disabled={!countdown || cancel.isPending}
          onPaid={() => {
            // A card saved with this payment shows up in Settings → Payment methods.
            queryClient.invalidateQueries({ queryKey: paymentMethodKeys.all })
            setPayError(null)
            setConfirming(true)
          }}
          onError={(message) => setPayError(message)}
        />
      )}
    </>
  )

  return (
    <View style={[styles.container, { paddingTop: Platform.OS === 'web' ? 0 : insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.side}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <ChevronLeft size={24} color={Colors.$iconDefault} />
        </TouchableOpacity>
        <HeaderTitle
          caption={awaiting && countdown ? `Held for ${countdown}` : 'Checkout'}
          title="Pay for your order"
        />
        <View style={styles.side} />
      </View>
      <Separator orientation="horizontal" />

      {isLoading || !tx ? (
        <ScrollView contentContainerStyle={styles.body}>
          <TransactionSkeletonCard />
        </ScrollView>
      ) : !isBuyer || !awaiting ? (
        <ClosedNotice
          paid={paid}
          canceled={tx.status === 'canceled' || tx.payment_status === 'expired'}
          onViewOrder={() => router.replace(`/transactions/${offerId}`)}
        />
      ) : (
        <>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body}>
            <View style={styles.page}>
              <CollapsibleSection title={items.length === 1 ? 'Item' : `Items (${items.length})`}>
                {items.map((item, idx) => (
                  <OfferItemRow key={item.id} item={item} isLast={idx === items.length - 1} />
                ))}
              </CollapsibleSection>
              <Separator orientation="horizontal" />

              <CollapsibleSection title="Ship to">
                <ShippingAddressSection
                  offerId={offerId}
                  isBuyer
                  confirmedAddress={address}
                  canEdit
                />
              </CollapsibleSection>
              <Separator orientation="horizontal" />

              <CollapsibleSection title="Summary">
                <View style={styles.summary}>
                  <Line label="Item price" value={formatCad(itemCents)} hint="Includes shipping" />
                  {pricing && pricing.buyer_fee_cents > 0 ? (
                    <Line label="Service fee" value={formatCad(pricing.buyer_fee_cents)} />
                  ) : null}
                  <Line
                    label="Tax"
                    value={
                      pricing
                        ? formatCad(pricing.tax_cents)
                        : checkout.isFetching
                          ? 'Calculating…'
                          : 'Added at the next step'
                    }
                    muted={!pricing}
                  />
                  <View style={[styles.rule, { backgroundColor: Colors.$outlineNeutral }]} />
                  <Line
                    label="Total (CAD)"
                    value={totalCents != null ? formatCad(totalCents) : '—'}
                    strong
                  />
                </View>
              </CollapsibleSection>

              {PAY_IN_BODY ? (
                <>
                  <Separator orientation="horizontal" />
                  <CollapsibleSection title="Payment">
                    <View style={styles.payBody}>{payControl}</View>
                  </CollapsibleSection>
                </>
              ) : null}

              <View style={styles.protection}>
                <ShieldCheck size={18} color={Colors.$backgroundSuccessHeavy} />
                <Text variant="small" style={{ flex: 1, color: Colors.$textNeutral }}>
                  Buyer protection: the seller is paid only after you confirm the card arrived as
                  described.
                </Text>
              </View>
            </View>
          </ScrollView>

          <View
            style={[
              styles.footer,
              { paddingBottom: Math.max(insets.bottom, 16), borderColor: Colors.$outlineNeutral },
            ]}
          >
            <View style={[styles.page, { gap: 10 }]}>
              {PAY_IN_BODY ? null : payControl}
              <View style={styles.footerLinks}>
                <View style={styles.secure}>
                  <Lock size={12} color={Colors.$iconNeutral} />
                  <Text variant="info" style={{ color: Colors.$textNeutral }}>
                    Secure payment by Stripe
                  </Text>
                </View>
                {!confirming ? (
                  <TouchableOpacity
                    onPress={onCancel}
                    disabled={cancel.isPending}
                    accessibilityRole="button"
                  >
                    <Text variant="info" style={{ color: Colors.$textNeutral }}>
                      {cancel.isPending ? 'Canceling…' : 'Cancel order'}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          </View>
        </>
      )}
    </View>
  )
}

function Line({
  label,
  value,
  hint,
  strong,
  muted,
}: {
  label: string
  value: string
  hint?: string
  strong?: boolean
  muted?: boolean
}) {
  return (
    <View style={styles.line}>
      <View style={{ flex: 1 }}>
        <Text
          style={
            strong
              ? { fontFamily: 'Montserrat_600SemiBold', fontSize: 16 }
              : { color: Colors.$textNeutral }
          }
        >
          {label}
        </Text>
        {hint ? (
          <Text variant="info" style={{ color: Colors.$textNeutralLight }}>
            {hint}
          </Text>
        ) : null}
      </View>
      <Text
        style={[
          strong ? { fontFamily: 'Montserrat_700Bold', fontSize: 18 } : null,
          muted ? { color: Colors.$textNeutralLight } : null,
        ]}
      >
        {value}
      </Text>
    </View>
  )
}

function Notice({ children, danger }: { children: ReactNode; danger?: boolean }) {
  return (
    <Text
      variant="small"
      style={{ color: danger ? Colors.$textDanger : Colors.$textNeutral, textAlign: 'center' }}
    >
      {children}
    </Text>
  )
}

function ClosedNotice({
  paid,
  canceled,
  onViewOrder,
}: {
  paid: boolean
  canceled: boolean
  onViewOrder: () => void
}) {
  const copy = paid
    ? { title: 'Already paid', message: 'This order is paid.' }
    : canceled
      ? CHECKOUT_ERROR_COPY.EXPIRED
      : CHECKOUT_ERROR_COPY.NOT_PAYABLE
  return (
    <View style={styles.closed}>
      <Clock size={28} color={Colors.$iconNeutral} />
      <Text style={{ fontFamily: 'Montserrat_600SemiBold', fontSize: 17 }}>{copy.title}</Text>
      <Text style={{ color: Colors.$textNeutral, textAlign: 'center' }}>{copy.message}</Text>
      <TouchableOpacity onPress={onViewOrder} accessibilityRole="button" style={{ padding: 8 }}>
        <Text style={{ color: Colors.$textPrimary, fontWeight: '600' }}>View order</Text>
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.$backgroundDefault },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 12,
  },
  side: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  body: { paddingBottom: 24 },
  // Web: a readable column in the middle of the page.
  page: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  summary: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 10 },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  rule: { height: StyleSheet.hairlineWidth, marginVertical: 2 },
  protection: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    marginHorizontal: 16,
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
    backgroundColor: Colors.rgba(Colors.$backgroundSuccessHeavy, 0.08),
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 10,
  },
  confirming: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  footerLinks: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
  },
  secure: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  payBody: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 10 },
  closed: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 32 },
})
