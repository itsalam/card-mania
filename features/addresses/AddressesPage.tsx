import { HeaderTitle } from '@/components/ui/header-title'
// Settings → Buying → Shipping addresses (ITS-151).
//
// Design refs (Mobbin):
// - TikTok, saved addresses list with a "Default" badge and an "Add an address" row:
//   https://mobbin.com/screens/5d9d81ba-e214-466c-9b5f-2605514ec928
// - Thrive Market, default + alternate addresses with Edit / Remove / Make default actions:
//   https://mobbin.com/screens/c8e64a93-f0fc-4211-9999-49e03bc71556
// - SHEIN, default marker and delete on each address row:
//   https://mobbin.com/screens/92734744-6151-4321-ae8a-e45a1af79db3
import {
  addressLines,
  AddressDraft,
  draftFrom,
  DraftErrors,
  emptyDraft,
  MAX_ADDRESSES,
  SavedAddress,
  useDeleteAddress,
  useSaveAddress,
  useSavedAddresses,
  useSetDefaultAddress,
  validateDraft,
} from '@/client/addresses'
import { Text } from '@/components/ui/text/base-text'
import { useUserStore } from '@/lib/store/useUserStore'
import { reportError } from '@/lib/utils/report-error'
import { useRouter } from 'expo-router'
import { ChevronLeft, MapPin, Plus, Square, SquareCheck } from 'lucide-react-native'
import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, TouchableOpacity, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Colors } from 'react-native-ui-lib'
import { AddressForm } from './AddressForm'

type Mode = { kind: 'list' } | { kind: 'new' } | { kind: 'edit'; address: SavedAddress }

export function AddressesPage() {
  const router = useRouter()
  const [mode, setMode] = useState<Mode>({ kind: 'list' })

  const title =
    mode.kind === 'list'
      ? 'Shipping addresses'
      : mode.kind === 'new'
        ? 'Add address'
        : 'Edit address'
  const back = () => {
    if (mode.kind !== 'list') return setMode({ kind: 'list' })
    if (router.canGoBack()) router.back()
    else router.replace('/settings')
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Colors.$backgroundDefault }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingHorizontal: 16,
          paddingVertical: 12,
        }}
      >
        <TouchableOpacity onPress={back} style={{ padding: 4 }} accessibilityLabel="Back">
          <ChevronLeft size={24} color={Colors.$iconDefault} />
        </TouchableOpacity>
        <HeaderTitle style={{ flex: 1 }} caption="Settings" title={title} />
        <View style={{ width: 32 }} />
      </View>

      {mode.kind === 'list' ? (
        <AddressList
          onAdd={() => setMode({ kind: 'new' })}
          onEdit={(address) => setMode({ kind: 'edit', address })}
        />
      ) : (
        <AddressEditor
          address={mode.kind === 'edit' ? mode.address : undefined}
          onDone={() => setMode({ kind: 'list' })}
        />
      )}
    </SafeAreaView>
  )
}

function AddressList({ onAdd, onEdit }: { onAdd: () => void; onEdit: (a: SavedAddress) => void }) {
  const { data: addresses, isLoading, isError, refetch } = useSavedAddresses()
  const setDefault = useSetDefaultAddress()

  if (isLoading) return <ActivityIndicator style={{ marginTop: 40 }} />
  if (isError) {
    return (
      <View style={{ padding: 16, gap: 8 }}>
        <Text style={{ color: Colors.$textDanger }}>Couldn’t load your addresses.</Text>
        <TouchableOpacity onPress={() => refetch()}>
          <Text style={{ color: Colors.$textPrimary, fontWeight: '600' }}>Try again</Text>
        </TouchableOpacity>
      </View>
    )
  }

  const list = addresses ?? []
  const atLimit = list.length >= MAX_ADDRESSES

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Text variant="small" style={{ color: Colors.$textNeutral }}>
        Sellers only see the address you choose for an order, once they’ve accepted your offer.
      </Text>

      {list.length === 0 ? (
        <View
          style={{
            alignItems: 'center',
            gap: 8,
            paddingVertical: 32,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
          }}
        >
          <MapPin size={24} color={Colors.$iconNeutral} />
          <Text style={{ fontWeight: '600' }}>No saved addresses</Text>
          <Text variant="small" style={{ color: Colors.$textNeutral, textAlign: 'center' }}>
            Save one now so checkout is one tap.
          </Text>
        </View>
      ) : (
        list.map((a) => (
          <AddressCard
            key={a.id}
            address={a}
            onEdit={() => onEdit(a)}
            onMakeDefault={() =>
              setDefault.mutate(a.id, {
                onError: (error) => reportError({ context: 'Addresses.setDefault', error }),
              })
            }
          />
        ))
      )}

      <TouchableOpacity
        onPress={onAdd}
        disabled={atLimit}
        accessibilityRole="button"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          paddingVertical: 12,
          borderRadius: 10,
          backgroundColor: Colors.$backgroundPrimaryHeavy,
          opacity: atLimit ? 0.45 : 1,
        }}
      >
        <Plus size={18} color={Colors.$textDefaultLight} />
        <Text style={{ color: Colors.$textDefaultLight, fontWeight: '600' }}>Add an address</Text>
      </TouchableOpacity>
      {atLimit && (
        <Text variant="small" style={{ color: Colors.$textNeutral, textAlign: 'center' }}>
          You can save up to {MAX_ADDRESSES} addresses. Remove one to add another.
        </Text>
      )}
    </ScrollView>
  )
}

export function AddressCard({
  address: a,
  onEdit,
  onMakeDefault,
}: {
  address: SavedAddress
  onEdit?: () => void
  onMakeDefault?: () => void
}) {
  return (
    <View
      style={{
        padding: 14,
        gap: 4,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: a.is_default
          ? Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.6)
          : Colors.rgba(Colors.$outlineNeutral, 0.4),
        backgroundColor: Colors.$backgroundElevated,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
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
      {a.phone && (
        <Text variant="small" style={{ color: Colors.$textNeutral }}>
          {a.phone}
        </Text>
      )}
      {(onEdit || (onMakeDefault && !a.is_default)) && (
        <View style={{ flexDirection: 'row', gap: 20, marginTop: 6 }}>
          {onEdit && (
            <TouchableOpacity onPress={onEdit} hitSlop={8}>
              <Text variant="small" style={{ color: Colors.$textPrimary, fontWeight: '600' }}>
                Edit
              </Text>
            </TouchableOpacity>
          )}
          {onMakeDefault && !a.is_default && (
            <TouchableOpacity onPress={onMakeDefault} hitSlop={8}>
              <Text variant="small" style={{ color: Colors.$textPrimary, fontWeight: '600' }}>
                Make default
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  )
}

export function DefaultBadge() {
  return (
    <View
      style={{
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 999,
        backgroundColor: Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.35),
      }}
    >
      <Text variant="small" style={{ fontSize: 11, fontWeight: '600' }}>
        Default
      </Text>
    </View>
  )
}

/** Add or edit one address. Also used inline by the order address picker. */
export function AddressEditor({
  address,
  onDone,
  onSaved,
  submitLabel,
  embedded = false,
}: {
  address?: SavedAddress
  onDone: () => void
  onSaved?: (a: SavedAddress) => void
  submitLabel?: string
  /** Render without its own ScrollView, inside another scrolling screen. */
  embedded?: boolean
}) {
  const profileName = useUserStore((s) => s.profile?.display_name ?? '')
  const [draft, setDraft] = useState<AddressDraft>(
    address ? draftFrom(address) : emptyDraft(profileName ?? '')
  )
  const [makeDefault, setMakeDefault] = useState(false)
  const [errors, setErrors] = useState<DraftErrors>({})
  const [tried, setTried] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const save = useSaveAddress()
  const remove = useDeleteAddress()
  // A first address becomes the default on its own, so there's nothing to choose.
  const { data: existing } = useSavedAddresses()
  const canChooseDefault = !address?.is_default && (existing?.length ?? 0) > (address ? 1 : 0)

  const onChange = (next: AddressDraft) => {
    setDraft(next)
    if (tried) setErrors(validateDraft(next))
  }

  const onSave = () => {
    setTried(true)
    const errs = validateDraft(draft)
    setErrors(errs)
    if (Object.keys(errs).length) return
    save.mutate(
      { id: address?.id, draft, makeDefault },
      {
        onSuccess: (saved) => {
          onSaved?.(saved)
          onDone()
        },
        onError: (error) => reportError({ context: 'Addresses.save', error }),
      }
    )
  }

  const onDelete = () => {
    if (!address) return
    if (!confirmDelete) return setConfirmDelete(true)
    remove.mutate(address.id, {
      onSuccess: onDone,
      onError: (error) => reportError({ context: 'Addresses.delete', error }),
    })
  }

  const busy = save.isPending || remove.isPending
  const failed = save.isError || remove.isError

  const Container = embedded ? View : ScrollView
  const containerProps = embedded
    ? { style: { gap: 16 } }
    : {
        contentContainerStyle: { padding: 16, gap: 16 },
        keyboardShouldPersistTaps: 'handled' as const,
      }

  return (
    <Container {...containerProps}>
      <AddressForm value={draft} onChange={onChange} errors={errors} />

      {canChooseDefault && (
        <Pressable
          onPress={() => setMakeDefault((v) => !v)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: makeDefault }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
        >
          {makeDefault ? (
            <SquareCheck size={20} color={Colors.$backgroundPrimaryHeavy} />
          ) : (
            <Square size={20} color={Colors.$iconNeutral} />
          )}
          <Text>Use as my default address</Text>
        </Pressable>
      )}

      {failed && (
        <Text variant="small" style={{ color: Colors.$textDanger }}>
          {save.isError
            ? 'Couldn’t save the address. Try again.'
            : 'Couldn’t remove it. Try again.'}
        </Text>
      )}

      <TouchableOpacity
        onPress={onSave}
        disabled={busy}
        accessibilityRole="button"
        style={{
          alignItems: 'center',
          paddingVertical: 12,
          borderRadius: 10,
          backgroundColor: Colors.$backgroundPrimaryHeavy,
          opacity: busy ? 0.6 : 1,
        }}
      >
        <Text style={{ color: Colors.$textDefaultLight, fontWeight: '600' }}>
          {save.isPending ? 'Saving…' : (submitLabel ?? 'Save address')}
        </Text>
      </TouchableOpacity>

      {address && (
        <TouchableOpacity
          onPress={onDelete}
          disabled={busy}
          accessibilityRole="button"
          style={{ alignItems: 'center', paddingVertical: 8 }}
        >
          <Text style={{ color: Colors.$textDanger, fontWeight: '600' }}>
            {remove.isPending
              ? 'Removing…'
              : confirmDelete
                ? 'Tap again to remove'
                : 'Remove address'}
          </Text>
        </TouchableOpacity>
      )}
    </Container>
  )
}
