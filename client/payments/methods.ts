// Saved cards (ITS-148 part 3). Server side: supabase/functions/payment-methods.
//
// Cards are saved by the payment form's "Save payment details" box at checkout and kept by Stripe on
// the buyer's Customer; we only ever see brand, last 4 and expiry.
import { getSupabase } from '@/lib/store/client'
import { useUserStore } from '@/lib/store/useUserStore'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

export type SavedCard = {
  id: string
  brand: string
  last4: string
  exp_month: number
  exp_year: number
  expired: boolean
}

export const paymentMethodKeys = {
  all: ['payment-methods'] as const,
  list: (userId: string | undefined) => ['payment-methods', 'list', userId] as const,
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await getSupabase().functions.invoke('payment-methods', { body })
  if (error) throw error
  return data as T
}

const BRANDS: Record<string, string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  amex: 'American Express',
  discover: 'Discover',
  diners: 'Diners Club',
  jcb: 'JCB',
  unionpay: 'UnionPay',
  cartes_bancaires: 'Cartes Bancaires',
  interac: 'Interac',
}

/** "visa" → "Visa"; unknown brands are title-cased. */
export function cardBrandLabel(brand: string) {
  return (
    BRANDS[brand] ?? brand.replace(/(^|_)(\w)/g, (_m, sep, c) => (sep ? ' ' : '') + c.toUpperCase())
  )
}

/** 3, 2030 → "03/30". */
export function cardExpiry(card: Pick<SavedCard, 'exp_month' | 'exp_year'>) {
  return `${String(card.exp_month).padStart(2, '0')}/${String(card.exp_year % 100).padStart(2, '0')}`
}

export function useSavedCards() {
  const userId = useUserStore((s) => s.user?.id)
  return useQuery({
    queryKey: paymentMethodKeys.list(userId),
    enabled: Boolean(userId),
    queryFn: async () => (await call<{ cards: SavedCard[] }>({ action: 'list' })).cards,
  })
}

/** Removes a card: it leaves the list at once and comes back if Stripe refuses. */
export function useRemoveCard() {
  const qc = useQueryClient()
  const userId = useUserStore((s) => s.user?.id)
  const key = paymentMethodKeys.list(userId)
  return useMutation({
    mutationFn: (id: string) =>
      call<{ removed: string }>({ action: 'remove', payment_method_id: id }),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: key })
      const previous = qc.getQueryData<SavedCard[]>(key)
      qc.setQueryData<SavedCard[]>(key, (cards) => cards?.filter((c) => c.id !== id))
      return { previous }
    },
    onError: (_e, _id, ctx) => {
      if (ctx?.previous) qc.setQueryData(key, ctx.previous)
    },
    onSettled: () => qc.invalidateQueries({ queryKey: paymentMethodKeys.all }),
  })
}
