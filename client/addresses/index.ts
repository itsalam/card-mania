// Saved shipping addresses (ITS-151). Canada only at beta; the database enforces the rules
// (one default, valid province and postal code, at most 10) — see
// supabase/migrations/20261204000000_its151_shipping_addresses.sql.
import { getSupabase } from '@/lib/store/client'
import { useUserStore } from '@/lib/store/useUserStore'
import type { SupabaseClient } from '@supabase/supabase-js'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

export type SavedAddress = {
  id: string
  label: string | null
  recipient_name: string
  line1: string
  line2: string | null
  city: string
  province: ProvinceCode
  postal_code: string
  country: 'CA'
  phone: string | null
  is_default: boolean
  created_at: string
}

export type AddressDraft = {
  label: string
  recipient_name: string
  line1: string
  line2: string
  city: string
  province: ProvinceCode | ''
  postal_code: string
  phone: string
}

export const PROVINCES = [
  { code: 'AB', name: 'Alberta' },
  { code: 'BC', name: 'British Columbia' },
  { code: 'MB', name: 'Manitoba' },
  { code: 'NB', name: 'New Brunswick' },
  { code: 'NL', name: 'Newfoundland and Labrador' },
  { code: 'NS', name: 'Nova Scotia' },
  { code: 'NT', name: 'Northwest Territories' },
  { code: 'NU', name: 'Nunavut' },
  { code: 'ON', name: 'Ontario' },
  { code: 'PE', name: 'Prince Edward Island' },
  { code: 'QC', name: 'Quebec' },
  { code: 'SK', name: 'Saskatchewan' },
  { code: 'YT', name: 'Yukon' },
] as const

export type ProvinceCode = (typeof PROVINCES)[number]['code']

export const MAX_ADDRESSES = 10

export const emptyDraft = (name = ''): AddressDraft => ({
  label: '',
  recipient_name: name,
  line1: '',
  line2: '',
  city: '',
  province: '',
  postal_code: '',
  phone: '',
})

export const draftFrom = (a: SavedAddress): AddressDraft => ({
  label: a.label ?? '',
  recipient_name: a.recipient_name,
  line1: a.line1,
  line2: a.line2 ?? '',
  city: a.city,
  province: a.province,
  postal_code: a.postal_code,
  phone: a.phone ?? '',
})

// Canadian postal codes: letter-digit-letter digit-letter-digit, without D F I O Q U, and
// W or Z can't come first. Same rule as the database check.
const POSTAL = /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z] ?\d[ABCEGHJ-NPRSTV-Z]\d$/

/** Uppercases and adds the space as the user types ("v6b1a1" → "V6B 1A1"). */
export function formatPostalCode(input: string): string {
  const raw = input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6)
  return raw.length > 3 ? `${raw.slice(0, 3)} ${raw.slice(3)}` : raw
}

export const isValidPostalCode = (v: string) => POSTAL.test(v.trim().toUpperCase())

export type DraftErrors = Partial<Record<keyof AddressDraft, string>>

export function validateDraft(d: AddressDraft): DraftErrors {
  const e: DraftErrors = {}
  if (!d.recipient_name.trim()) e.recipient_name = 'Enter the name to ship to'
  if (!d.line1.trim()) e.line1 = 'Enter a street address'
  if (!d.city.trim()) e.city = 'Enter a city'
  if (!d.province) e.province = 'Choose a province or territory'
  if (!d.postal_code.trim()) e.postal_code = 'Enter a postal code'
  else if (!isValidPostalCode(d.postal_code)) e.postal_code = 'Not a valid Canadian postal code'
  if (d.phone.trim() && d.phone.replace(/\D/g, '').length < 10) e.phone = 'Enter a 10-digit number'
  return e
}

/** Lines for display: "100 Main St, Apt 4" / "Vancouver, BC V6B 1A1". */
export function addressLines(
  a: Pick<SavedAddress, 'line1' | 'line2' | 'city' | 'province' | 'postal_code'>
) {
  return [
    [a.line1, a.line2].filter(Boolean).join(', '),
    `${a.city}, ${a.province} ${a.postal_code}`,
  ]
}

// The table isn't in the generated types until the staging deploy regenerates them.
const db = () => getSupabase() as unknown as SupabaseClient

export const addressKeys = {
  all: ['shipping-addresses'] as const,
}

export function useSavedAddresses() {
  const userId = useUserStore((s) => s.user?.id)
  return useQuery({
    queryKey: addressKeys.all,
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await db()
        .from('shipping_addresses')
        .select('*')
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as SavedAddress[]
    },
  })
}

function toRow(d: AddressDraft) {
  return {
    label: d.label.trim() || null,
    recipient_name: d.recipient_name.trim(),
    line1: d.line1.trim(),
    line2: d.line2.trim() || null,
    city: d.city.trim(),
    province: d.province,
    postal_code: formatPostalCode(d.postal_code),
    phone: d.phone.trim() || null,
  }
}

/** Creates (no id) or updates (id) an address. A one-time commit: no optimistic state. */
export function useSaveAddress() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      draft,
      makeDefault,
    }: {
      id?: string
      draft: AddressDraft
      makeDefault?: boolean
    }) => {
      const row = { ...toRow(draft), ...(makeDefault ? { is_default: true } : {}) }
      const query = id
        ? db().from('shipping_addresses').update(row).eq('id', id)
        : db().from('shipping_addresses').insert(row)
      const { data, error } = await query.select('*').single()
      if (error) throw error
      return data as SavedAddress
    },
    onSettled: () => qc.invalidateQueries({ queryKey: addressKeys.all }),
  })
}

/** Toggle-style: the default moves immediately and rolls back on error. */
export function useSetDefaultAddress() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db()
        .from('shipping_addresses')
        .update({ is_default: true })
        .eq('id', id)
      if (error) throw error
    },
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: addressKeys.all })
      const previous = qc.getQueryData<SavedAddress[]>(addressKeys.all)
      qc.setQueryData<SavedAddress[]>(addressKeys.all, (list) =>
        list?.map((a) => ({ ...a, is_default: a.id === id }))
      )
      return { previous }
    },
    onError: (_e, _id, ctx) => {
      if (ctx?.previous) qc.setQueryData(addressKeys.all, ctx.previous)
    },
    onSettled: () => qc.invalidateQueries({ queryKey: addressKeys.all }),
  })
}

export function useDeleteAddress() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db().from('shipping_addresses').delete().eq('id', id)
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: addressKeys.all }),
  })
}

/** Ships a pending order to one of the buyer's saved addresses (the order keeps a copy). */
export function useShipToSavedAddress() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ offerId, addressId }: { offerId: string; addressId: string }) => {
      const { data, error } = await db().rpc('set_transaction_shipping_address_from_saved', {
        p_offer_id: offerId,
        p_address_id: addressId,
      })
      if (error) throw error
      return data
    },
    onSuccess: (_d, { offerId }) => {
      qc.invalidateQueries({ queryKey: ['transaction', offerId] })
    },
  })
}
