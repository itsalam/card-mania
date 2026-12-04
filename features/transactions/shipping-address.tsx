// Shipping address on an order (ITS-151). The buyer picks one of their saved addresses (or adds
// one); the order keeps its own copy, so later edits to the saved address don't change it.
// The seller only sees the copy.
//
// Design refs (Mobbin):
// - Thrive Market, "Edit shipping" radio list of saved addresses with "Add new address":
//   https://mobbin.com/screens/5533e127-71a7-40b8-88f4-d61d1dcdf9ad
// - Target, delivery address picker with Edit and "Add delivery address":
//   https://mobbin.com/screens/812cf3ca-1666-4851-9c0a-550156e3f0bc
import {
  addressLines,
  SavedAddress,
  useSavedAddresses,
  useShipToSavedAddress,
} from '@/client/addresses'
import { useToast } from '@/components/Toast'
import { useSectionWarning } from '@/components/ui/collapsible-section'
import { Text } from '@/components/ui/text/base-text'
import { AddressEditor, DefaultBadge } from '@/features/addresses/AddressesPage'
import { reportError } from '@/lib/utils/report-error'
import { CheckCircle, Circle, CircleDot, MapPin, Plus } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, TouchableOpacity, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'

type OrderAddress = {
  name?: string
  street: string
  apt?: string
  city: string
  state: string
  postal_code: string
  country: string
  phone?: string
  address_id?: string
}

function parseOrderAddress(raw: unknown): OrderAddress | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.street !== 'string' || typeof r.city !== 'string') return null
  const str = (v: unknown) => (typeof v === 'string' ? v : undefined)
  return {
    name: str(r.name),
    street: r.street,
    apt: str(r.apt),
    city: r.city,
    state: str(r.state) ?? '',
    postal_code: str(r.postal_code) ?? '',
    country: str(r.country) ?? '',
    phone: str(r.phone),
    address_id: str(r.address_id),
  }
}

function ConfirmedAddressBadge({ address }: { address: OrderAddress }) {
  const lines = [
    address.name,
    [address.street, address.apt].filter(Boolean).join(', '),
    `${address.city}, ${address.state} ${address.postal_code}`.trim(),
    address.country,
    address.phone,
  ].filter(Boolean)

  return (
    <View style={styles.badge}>
      <View style={styles.row}>
        <CheckCircle size={16} color={Colors.$backgroundSuccessHeavy} />
        <Text variant="small" style={{ color: Colors.$backgroundSuccessHeavy, fontWeight: '600' }}>
          Ship to
        </Text>
      </View>
      {lines.map((l, i) => (
        <Text key={i} variant="default" style={{ color: Colors.$textNeutral }}>
          {l}
        </Text>
      ))}
    </View>
  )
}

// ── Main section ──────────────────────────────────────────────────────────────

export function ShippingAddressSection({
  offerId,
  isBuyer,
  confirmedAddress,
  canEdit = true,
}: {
  offerId: string
  isBuyer: boolean
  confirmedAddress: unknown
  /** False once the order has shipped — the server only accepts changes while pending. */
  canEdit?: boolean
}) {
  const { setWarning } = useSectionWarning()
  const saved = parseOrderAddress(confirmedAddress)

  useEffect(() => {
    setWarning(saved ? null : { type: 'warning', message: isBuyer ? 'Required' : 'Pending' })
  }, [isBuyer, saved, setWarning])

  // Sellers only see what the buyer confirmed.
  if (!isBuyer) {
    return (
      <View style={styles.container}>
        {saved ? (
          <ConfirmedAddressBadge address={saved} />
        ) : (
          <View style={[styles.row, styles.pending]}>
            <MapPin size={16} color={Colors.$iconNeutralLight} />
            <Text variant="muted" style={{ color: Colors.$textNeutralLight }}>
              {'Awaiting buyer’s shipping address'}
            </Text>
          </View>
        )}
      </View>
    )
  }

  return <BuyerAddress offerId={offerId} saved={saved} canEdit={canEdit} />
}

function BuyerAddress({
  offerId,
  saved,
  canEdit,
}: {
  offerId: string
  saved: OrderAddress | null
  canEdit: boolean
}) {
  const [picking, setPicking] = useState(!saved)

  if (!picking && saved) {
    return (
      <View style={styles.container}>
        <ConfirmedAddressBadge address={saved} />
        {canEdit && (
          <TouchableOpacity onPress={() => setPicking(true)} style={styles.link}>
            <Text variant="small" style={{ color: Colors.$textPrimary, fontWeight: '600' }}>
              Change address
            </Text>
          </TouchableOpacity>
        )}
      </View>
    )
  }

  return (
    <AddressPicker
      offerId={offerId}
      currentId={saved?.address_id}
      onCancel={saved ? () => setPicking(false) : undefined}
      onConfirmed={() => setPicking(false)}
    />
  )
}

function AddressPicker({
  offerId,
  currentId,
  onCancel,
  onConfirmed,
}: {
  offerId: string
  currentId?: string
  onCancel?: () => void
  onConfirmed: () => void
}) {
  const { showToast } = useToast()
  const { data: addresses, isLoading } = useSavedAddresses()
  const shipTo = useShipToSavedAddress()
  const [selectedId, setSelectedId] = useState<string | undefined>(currentId)
  const [adding, setAdding] = useState(false)

  const list = addresses ?? []
  // Preselect the order's current address, else the default.
  const selected = selectedId ?? list.find((a) => a.is_default)?.id

  const confirm = (addressId: string) => {
    shipTo.mutate(
      { offerId, addressId },
      {
        onSuccess: () => {
          showToast({ title: 'Shipping address saved', message: '' })
          onConfirmed()
        },
        onError: (error) => {
          reportError({ context: 'ShippingAddress.shipTo', error, metadata: { offerId } })
          showToast({ title: 'Error', message: 'Could not save the address.' })
        },
      }
    )
  }

  if (isLoading) return <ActivityIndicator style={{ marginVertical: 16 }} />

  // No saved addresses yet: go straight to the form.
  if (adding || list.length === 0) {
    return (
      <View style={[styles.container, styles.padded]}>
        <AddressEditor
          embedded
          submitLabel="Save and ship here"
          onSaved={(a) => {
            setSelectedId(a.id)
            confirm(a.id)
          }}
          onDone={() => setAdding(false)}
        />
        {(list.length > 0 || onCancel) && (
          <TouchableOpacity
            onPress={() => (list.length > 0 ? setAdding(false) : onCancel?.())}
            style={styles.centerLink}
          >
            <Text variant="small" style={{ color: Colors.$textNeutral }}>
              Cancel
            </Text>
          </TouchableOpacity>
        )}
      </View>
    )
  }

  return (
    <View style={[styles.container, styles.padded, { gap: 10 }]}>
      {list.map((a) => (
        <AddressOption
          key={a.id}
          address={a}
          selected={a.id === selected}
          onPress={() => setSelectedId(a.id)}
        />
      ))}
      <Pressable onPress={() => setAdding(true)} style={[styles.row, { paddingVertical: 8 }]}>
        <Plus size={18} color={Colors.$textPrimary} />
        <Text style={{ color: Colors.$textPrimary, fontWeight: '600' }}>Add a new address</Text>
      </Pressable>

      <View style={styles.buttonRow}>
        {onCancel && (
          <TouchableOpacity onPress={onCancel} style={styles.cancelBtn}>
            <Text style={{ color: Colors.$textNeutral }}>Cancel</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          onPress={() => selected && confirm(selected)}
          disabled={!selected || shipTo.isPending}
          accessibilityRole="button"
          style={[
            styles.confirmBtn,
            { backgroundColor: Colors.$backgroundPrimaryHeavy },
            (!selected || shipTo.isPending) && { opacity: 0.45 },
          ]}
        >
          <Text style={{ color: Colors.$textDefaultLight, fontWeight: '600' }}>
            {shipTo.isPending ? 'Saving…' : 'Ship to this address'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  )
}

function AddressOption({
  address: a,
  selected,
  onPress,
}: {
  address: SavedAddress
  selected: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      style={{
        flexDirection: 'row',
        gap: 12,
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: selected
          ? Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.6)
          : Colors.rgba(Colors.$outlineNeutral, 0.4),
        backgroundColor: selected
          ? Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.12)
          : 'transparent',
      }}
    >
      {selected ? (
        <CircleDot size={20} color={Colors.$backgroundPrimaryHeavy} />
      ) : (
        <Circle size={20} color={Colors.$iconNeutral} />
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <View style={styles.row}>
          <Text style={{ fontWeight: '600', flexShrink: 1 }} numberOfLines={1}>
            {a.label ? `${a.label} · ${a.recipient_name}` : a.recipient_name}
          </Text>
          {a.is_default && <DefaultBadge />}
        </View>
        {addressLines(a).map((l) => (
          <Text key={l} variant="small" style={{ color: Colors.$textNeutral }}>
            {l}
          </Text>
        ))}
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  container: { paddingTop: 8, paddingBottom: 4 },
  padded: { paddingHorizontal: 16, paddingBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pending: { paddingHorizontal: 16, paddingBottom: 12 },
  badge: { paddingHorizontal: 16, paddingBottom: 12, gap: 4 },
  link: { paddingHorizontal: 16, paddingBottom: 10 },
  centerLink: { alignItems: 'center', paddingTop: 8 },
  buttonRow: { flexDirection: 'row', gap: 10, justifyContent: 'flex-end', paddingTop: 4 },
  cancelBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8 },
  confirmBtn: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 },
})
