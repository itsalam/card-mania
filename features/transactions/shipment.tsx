// Shipping on an order (ITS-225): the seller's ship sheet (carrier + optional tracking), the
// tracking row both parties see, and the auto-confirm notice.
//
// Design refs (Mobbin):
// - Klarna "Add delivery" sheet: tracking number field, carrier, one full-width action:
//   https://mobbin.com/screens/710d2b65-29cd-4303-a693-392bacadb734
// - Shopify "Mark as fulfilled": tracking information block (tracking number, carrier):
//   https://mobbin.com/screens/ea6cee27-c7c6-4d15-8b65-a67b801989e1
// - Thrive Market shipment details: "Shipped with OnTrac · Tracking #" under a Track button:
//   https://mobbin.com/screens/1212eea7-7c05-4ed4-a465-8f8b232b2c69
// - Vestiaire Collective order status: the deadline spelled out as a sentence with its date:
//   https://mobbin.com/screens/a1064e36-1dbe-4daf-a43d-86bc2e23081f
//
// Six carriers fit as chips, so there's no picker screen. Tracking is optional: cards often go
// as untracked lettermail.
import { Transaction } from '@/client/offers/types'
import {
  CARRIERS,
  Carrier,
  carrierLabel,
  shipmentError,
  shortDate,
} from '@/client/transactions/tracking'
import { Chip } from '@/components/ui/chip'
import { TextField } from '@/components/ui/input/base-input'
import { Modal } from '@/components/ui/modal'
import { SheetButton } from '@/components/ui/sheet-button'
import { Text } from '@/components/ui/text/base-text'
import { Clock, ExternalLink, Truck } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { Linking, Pressable, Modal as RNModal, StyleSheet, View } from 'react-native'
import { Colors, TouchableOpacity } from 'react-native-ui-lib'

// ── Ship sheet ─────────────────────────────────────────────────────────────────

type Shipment = { carrier: Carrier | null; trackingNumber: string }

/** Carrier chips, optional tracking number and the submit button: shared by the native bottom
 *  sheet and the web dialog. Resets whenever it's shown again. */
function ShipForm({
  visible,
  isPending,
  serverError,
  onSubmit,
}: {
  visible: boolean
  isPending: boolean
  /** The RPC's own wording when it rejects the shipment (web shows it inline). */
  serverError?: string | null
  onSubmit: (shipment: Shipment) => void
}) {
  const [carrier, setCarrier] = useState<Carrier | null>(null)
  const [tracking, setTracking] = useState('')
  const [tried, setTried] = useState(false)

  useEffect(() => {
    if (visible) {
      setCarrier(null)
      setTracking('')
      setTried(false)
    }
  }, [visible])

  const error = (tried ? shipmentError(carrier, tracking) : null) ?? serverError ?? null
  const untracked = tracking.trim() === ''

  return (
    <>
      <View style={sheetStyles.body}>
        <View style={sheetStyles.titleRow}>
          <View style={sheetStyles.titleIcon}>
            <Truck size={20} color={Colors.$iconPrimary} />
          </View>
          <View style={{ flexShrink: 1 }}>
            <Text style={sheetStyles.title}>Mark as shipped</Text>
            <Text variant="small" style={sheetStyles.subtitle}>
              {"Tell the buyer how it's coming."}
            </Text>
          </View>
        </View>

        <Text variant="small" style={sheetStyles.label}>
          Carrier
        </Text>
        <View style={sheetStyles.chips}>
          {CARRIERS.map((c) => (
            <Chip
              inSheet
              key={c.value}
              label={c.label}
              active={carrier === c.value}
              onPress={() => setCarrier(carrier === c.value ? null : c.value)}
            />
          ))}
        </View>

        <View style={{ marginTop: 16 }}>
          <TextField
            placeholder="Tracking number (optional)"
            floatingPlaceholder
            value={tracking}
            onChangeText={setTracking}
            autoCapitalize="characters"
            autoCorrect={false}
            accessibilityLabel="Tracking number, optional"
          />
        </View>
        {error ? (
          <Text variant="small" style={sheetStyles.error}>
            {error}
          </Text>
        ) : (
          <Text variant="small" style={sheetStyles.hint}>
            {untracked
              ? 'Shipping untracked? Only the buyer can then mark it delivered.'
              : 'The buyer gets a link to follow the package.'}
          </Text>
        )}
      </View>

      <View style={sheetStyles.footer}>
        <SheetButton
          label={isPending ? 'Marking as shipped…' : 'Mark as Shipped'}
          variant="primary"
          disabled={isPending}
          onPress={() => {
            setTried(true)
            if (shipmentError(carrier, tracking)) return
            onSubmit({ carrier, trackingNumber: tracking })
          }}
        />
      </View>
    </>
  )
}

/** Native: the ship form in a bottom sheet. */
export function ShipSheet({
  visible,
  isPending,
  onDismiss,
  onSubmit,
}: {
  visible: boolean
  isPending: boolean
  onDismiss: () => void
  onSubmit: (shipment: Shipment) => void
}) {
  return (
    <Modal visible={visible} onDismiss={onDismiss}>
      <ShipForm visible={visible} isPending={isPending} onSubmit={onSubmit} />
    </Modal>
  )
}

/** Web: the ship form in a centred dialog, like the web app's other dialogs (AuthModal). A
 *  backdrop click or Escape closes it. */
export function ShipDialog({
  visible,
  isPending,
  serverError,
  onDismiss,
  onSubmit,
}: {
  visible: boolean
  isPending: boolean
  serverError?: string | null
  onDismiss: () => void
  onSubmit: (shipment: Shipment) => void
}) {
  return (
    <RNModal visible={visible} transparent animationType="fade" onRequestClose={onDismiss}>
      <View style={dialogStyles.container}>
        {/* The backdrop is a sibling behind the card, not its parent: on web a pressable renders
            as a button, and the card's own buttons can't nest inside one. */}
        <Pressable
          style={[StyleSheet.absoluteFill, dialogStyles.backdrop]}
          onPress={onDismiss}
          accessibilityLabel="Close"
        />
        <View style={dialogStyles.card}>
          <ShipForm
            visible={visible}
            isPending={isPending}
            serverError={serverError}
            onSubmit={onSubmit}
          />
        </View>
      </View>
    </RNModal>
  )
}

const dialogStyles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  backdrop: { backgroundColor: Colors.rgba(Colors.$backgroundDefault, 0.6) },
  card: {
    width: '100%',
    maxWidth: 440,
    paddingTop: 20,
    paddingBottom: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
    backgroundColor: Colors.$backgroundDefault,
  },
})

const sheetStyles = StyleSheet.create({
  body: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 12 },
  // Weighted family by name: iOS ignores fontWeight on custom fonts.
  title: { fontFamily: 'Montserrat_600SemiBold', fontSize: 20, lineHeight: 26 },
  subtitle: { color: Colors.$textNeutral, marginTop: 6, lineHeight: 18 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 20 },
  titleIcon: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.15),
  },
  label: { color: Colors.$textNeutral, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hint: { color: Colors.$textNeutralLight, marginTop: 6, lineHeight: 18 },
  error: { color: Colors.$textDanger, marginTop: 6, lineHeight: 18 },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
  },
})

// ── Tracking row ───────────────────────────────────────────────────────────────

/** Carrier and tracking once the order has shipped; nothing before. */
export function ShipmentDetails({ transaction }: { transaction: Transaction }) {
  if (!transaction.shipped_at) return null
  const carrier = carrierLabel(transaction.carrier)
  const tracking = transaction.tracking_number
  const url = transaction.tracking_url

  const line = tracking
    ? `${carrier ?? 'Shipped'} · Tracking # ${tracking}`
    : carrier
      ? `Shipped with ${carrier}, no tracking`
      : 'Shipped without tracking'

  return (
    <View style={shipmentStyles.container}>
      <View style={shipmentStyles.row}>
        <Truck size={16} color={Colors.$iconNeutral} />
        <Text variant="small" style={shipmentStyles.line} selectable>
          {line}
        </Text>
      </View>
      {url ? (
        <TouchableOpacity
          onPress={() => Linking.openURL(url)}
          style={shipmentStyles.trackButton}
          accessibilityRole="link"
          accessibilityLabel={`Track package on ${carrier ?? 'the carrier'}'s site`}
        >
          <Text variant="small" style={{ fontWeight: '600' }}>
            Track package
          </Text>
          <ExternalLink size={14} color={Colors.$iconDefault} />
        </TouchableOpacity>
      ) : null}
    </View>
  )
}

const shipmentStyles = StyleSheet.create({
  container: { gap: 10, paddingHorizontal: 16, paddingBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  line: { color: Colors.$textNeutral, flexShrink: 1 },
  trackButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
  },
})

// ── Auto-confirm notice ────────────────────────────────────────────────────────

/** When an open order completes on its own (ITS-223), worded for whoever is looking. */
export function AutoConfirmNotice({
  transaction,
  isBuyer,
}: {
  transaction: Transaction
  isBuyer: boolean
}) {
  const open = transaction.status === 'shipped' || transaction.status === 'delivered'
  const date = shortDate(transaction.auto_confirm_at)
  if (!open || !date) return null

  const text = isBuyer
    ? `This order completes automatically on ${date}. Confirm receipt sooner once you've checked the cards.`
    : `This order completes automatically on ${date} if the buyer doesn't confirm sooner.`

  return (
    <View style={noticeStyles.container}>
      <Clock size={16} color={Colors.$iconNeutral} />
      <Text variant="small" style={noticeStyles.text}>
        {text}
      </Text>
    </View>
  )
}

const noticeStyles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
    backgroundColor: Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.08),
  },
  text: { color: Colors.$textNeutral, flexShrink: 1 },
})
