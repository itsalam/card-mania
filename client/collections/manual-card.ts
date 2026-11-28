// ITS-136: manual entry for cards that aren't in the catalog.
// Decisions: docs/collections/manual-cards.md.
//   * A manual card is a `cards` row with is_manual = true, owned by its creator. Only the
//     creator finds it in search; others see it where the owner shows it.
//   * It never goes to CardHedger. Its price is the owner's optional estimate per copy, for the
//     grade they hold, and it's labeled as an estimate wherever it shows.

import { TCard } from '@/constants/types'
import { getSupabase } from '@/lib/store/client'
import { qk } from '@/lib/store/functions/helpers'
import { reportError } from '@/lib/utils/report-error'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL

/** The categories a manual card can take (public.canonical_genre's names). */
export const MANUAL_CARD_CATEGORIES = [
  'Baseball',
  'Basketball',
  'Football',
  'Hockey',
  'Soccer',
  'Pokemon',
  'Wrestling',
  'Multi-Sport',
  'Other',
] as const
export type ManualCardCategory = (typeof MANUAL_CARD_CATEGORIES)[number]

export type ManualCardForm = {
  name: string
  category: ManualCardCategory | null
  year: string
  setName: string
  player: string
  cardNumber: string
  parallel: string
  gradeConditionId: string | null
  quantity: number
  /** Dollars as typed, e.g. "150" or "12.50". Blank means no estimate. */
  estimate: string
}

export const EMPTY_MANUAL_CARD_FORM: ManualCardForm = {
  name: '',
  category: null,
  year: '',
  setName: '',
  player: '',
  cardNumber: '',
  parallel: '',
  gradeConditionId: null,
  quantity: 1,
  estimate: '',
}

const MONEY_PATTERN = /^\d{1,7}(\.\d{0,2})?$/

export type ManualCardErrors = Partial<Record<'name' | 'category' | 'year' | 'estimate', string>>

/** Checks the form the way create_manual_card does, so the Add button can say why it's off. */
export function validateManualCard(form: ManualCardForm, now = new Date()): ManualCardErrors {
  const errors: ManualCardErrors = {}
  if (!form.name.trim()) errors.name = 'Give the card a title.'
  else if (form.name.trim().length > 200) errors.name = 'Keep the title under 200 characters.'
  if (!form.category) errors.category = 'Pick a category.'
  const year = form.year.trim()
  if (year) {
    const n = Number(year)
    if (!/^\d{4}$/.test(year) || n < 1860 || n > now.getFullYear() + 1) {
      errors.year = `Enter a year between 1860 and ${now.getFullYear() + 1}.`
    }
  }
  const estimate = form.estimate.trim()
  if (estimate && (!MONEY_PATTERN.test(estimate) || Number(estimate) <= 0)) {
    errors.estimate = 'Enter an amount like 150 or 12.50.'
  }
  return errors
}

/** "12.50" → 1250; blank → null. Assumes validateManualCard passed. */
export function estimateToCents(estimate: string) {
  const s = estimate.trim()
  return s ? Math.round(Number(s) * 100) : null
}

const blankToNull = (s: string) => (s.trim() ? s.trim() : null)

/** The card's details on one line: "2019 · Ja Morant · #249 · Silver". */
export function manualCardDetails(
  card: Pick<TCard, 'year' | 'player' | 'card_number' | 'parallel'> | null | undefined
) {
  if (!card) return ''
  const number = card.card_number?.trim()
  return [
    card.year ? String(card.year) : null,
    card.player?.trim() || null,
    number ? (number.startsWith('#') ? number : `#${number}`) : null,
    card.parallel?.trim() || null,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** How a manual card's price is labeled for the viewer. */
export function estimateLabel(card: Pick<TCard, 'created_by'>, viewerId?: string | null) {
  return card.created_by && card.created_by === viewerId ? 'Your estimate' : "Seller's estimate"
}

function formArgs(form: ManualCardForm) {
  return {
    p_name: form.name.trim(),
    p_genre: form.category ?? '',
    // Generated types mark function args non-null; null clears or skips the field.
    p_year: (form.year.trim() ? Number(form.year.trim()) : null) as number,
    p_set_name: form.setName.trim(),
    p_player: blankToNull(form.player) as string,
    p_card_number: blankToNull(form.cardNumber) as string,
    p_parallel: blankToNull(form.parallel) as string,
    p_grade_condition_id: form.gradeConditionId as string,
    p_estimate_cents: estimateToCents(form.estimate) as number,
  }
}

export const manualCardKey = (cardId?: string) =>
  [...qk.collections, 'manual-card', cardId] as const

/**
 * A manual card straight from `cards` (RLS decides who can read it). Not through fetch-card:
 * manual cards have nothing to fetch, and edit rights need created_by.
 */
export function useManualCard(cardId?: string, enabled = true) {
  return useQuery<TCard | null>({
    enabled: Boolean(cardId) && enabled,
    queryKey: manualCardKey(cardId),
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from('cards')
        .select('*')
        .eq('id', cardId!)
        .eq('is_manual', true)
        .maybeSingle()
      if (error) throw error
      return (data as unknown as TCard) ?? null
    },
  })
}

function useInvalidateCollections() {
  const qc = useQueryClient()
  return (cardId?: string) => {
    qc.invalidateQueries({ queryKey: qk.collections })
    qc.invalidateQueries({ queryKey: [supabaseUrl, 'collection-item'] })
    if (cardId) qc.invalidateQueries({ queryKey: qk.card(cardId) })
  }
}

// Adding is a one-time commit (CLAUDE.md): the button shows "Adding…" from the tap and the
// screen only closes once the server confirms.
export function useCreateManualCard() {
  const invalidate = useInvalidateCollections()
  return useMutation({
    mutationFn: async (args: { collectionId: string; form: ManualCardForm }) => {
      const { data, error } = await getSupabase().rpc('create_manual_card', {
        p_collection_id: args.collectionId,
        p_quantity: args.form.quantity,
        ...formArgs(args.form),
      })
      if (error) throw error
      const row = Array.isArray(data) ? data[0] : data
      return row as { card_id: string; item_id: string }
    },
    onSuccess: (row) => invalidate(row?.card_id),
    onError: (error, vars) =>
      reportError({
        context: 'useCreateManualCard',
        error,
        metadata: { collectionId: vars.collectionId },
      }),
  })
}

export function useUpdateManualCard() {
  const invalidate = useInvalidateCollections()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (args: { cardId: string; form: ManualCardForm }) => {
      const { data, error } = await getSupabase().rpc('update_manual_card', {
        p_card_id: args.cardId,
        ...formArgs(args.form),
      })
      if (error) throw error
      return data
    },
    onSuccess: (_data, vars) => {
      invalidate(vars.cardId)
      qc.removeQueries({ queryKey: qk.card(vars.cardId) })
    },
    onError: (error, vars) =>
      reportError({ context: 'useUpdateManualCard', error, metadata: { cardId: vars.cardId } }),
  })
}

/** Prefills the form from a manual card and the grade the row holds. */
export function formFromCard(
  card: TCard,
  gradeConditionId: string | null,
  priceKey: string,
  quantity = 1
): ManualCardForm {
  const estimate = (card.grades_prices ?? {})[priceKey]
  const category = MANUAL_CARD_CATEGORIES.find((c) => c === card.genre) ?? 'Other'
  return {
    name: card.name ?? '',
    category,
    year: card.year ? String(card.year) : '',
    setName: card.set_name ?? '',
    player: card.player ?? '',
    cardNumber: card.card_number ?? '',
    parallel: card.parallel ?? '',
    gradeConditionId,
    quantity,
    estimate: estimate ? (estimate / 100).toFixed(2) : '',
  }
}
