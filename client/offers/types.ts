import { z } from 'zod'

export const OfferStatus = z.enum([
  'pending',
  'countered',
  'accepted',
  'declined',
  'cancelled',
  'expired',
  'completed',
])
export type OfferStatus = z.infer<typeof OfferStatus>

export const TransactionStatus = z.enum([
  'pending',
  'shipped',
  'delivered',
  'completed',
  'disputed',
  // ITS-148: an unpaid order that ran out of time or that the buyer canceled.
  'canceled',
])
export type TransactionStatus = z.infer<typeof TransactionStatus>

export const CardSnapshot = z.object({
  title: z.string().optional(),
  set_name: z.string().optional(),
  image_url: z.string().optional(),
  card_id: z.string().optional(),
  listing_price: z.number().optional(),
})
export type CardSnapshot = z.infer<typeof CardSnapshot>

export const OfferItem = z.object({
  id: z.string().uuid(),
  offer_id: z.string().uuid(),
  collection_item_id: z.string().uuid().nullable(),
  quantity: z.number().int().positive(),
  offered_price_per_unit: z.number(),
  card_snapshot: CardSnapshot.nullable(),
})
export type OfferItem = z.infer<typeof OfferItem>

// ITS-142: each proposal (the original offer, then every counter) is one revision.
export const OfferRevision = z.object({
  id: z.string().uuid(),
  offer_id: z.string().uuid(),
  author_id: z.string().uuid(),
  author_role: z.enum(['buyer', 'seller']),
  total_amount: z.number(),
  note: z.string().nullable(),
  created_at: z.string(),
})
export type OfferRevision = z.infer<typeof OfferRevision>

export const Offer = z.object({
  id: z.string().uuid(),
  buyer_id: z.string().uuid(),
  seller_id: z.string().uuid(),
  status: OfferStatus,
  buyer_note: z.string().nullable(),
  total_amount: z.number(),
  created_at: z.string(),
  updated_at: z.string(),
  expires_at: z.string(),
  // ITS-148: 'buy_now' orders were bought at the asking price, with no accept step.
  kind: z.enum(['offer', 'buy_now']).optional(),
  offer_items: z.array(OfferItem).optional(),
  offer_revisions: z.array(OfferRevision).optional(),
})
export type Offer = z.infer<typeof Offer>

export const Transaction = z.object({
  id: z.string().uuid(),
  offer_id: z.string().uuid(),
  status: TransactionStatus,
  buyer_shipping_address: z.unknown().nullable().optional(),
  // ITS-227: set by mark_transaction_shipped / _delivered / confirm_transaction_receipt.
  carrier: z.string().nullable().optional(),
  tracking_number: z.string().nullable().optional(),
  tracking_url: z.string().nullable().optional(),
  shipped_at: z.string().nullable().optional(),
  delivered_at: z.string().nullable().optional(),
  completed_at: z.string().nullable().optional(),
  auto_confirm_at: z.string().nullable().optional(),
  // ITS-223: 'buyer' (confirmed receipt) or 'auto' (resolution window ended).
  completed_by: z.enum(['buyer', 'auto']).nullable().optional(),
  // ITS-148: whether the order is waiting for the buyer to pay, and until when.
  payment_status: z.enum(['not_required', 'awaiting_payment', 'paid', 'expired']).optional(),
  payment_due_at: z.string().nullable().optional(),
  paid_at: z.string().nullable().optional(),
  created_at: z.string(),
  updated_at: z.string(),
})
export type Transaction = z.infer<typeof Transaction>

export const TransactionWithOffer = Transaction.extend({
  offer: Offer.extend({ offer_items: z.array(OfferItem) }),
})
export type TransactionWithOffer = z.infer<typeof TransactionWithOffer>

export type SubmitOfferPayload = {
  seller_id: string
  buyer_note?: string
  total_amount?: number
  items: Array<{
    collection_item_id: string | null
    quantity: number
    offered_price_per_unit: number
    card_snapshot?: CardSnapshot
  }>
}
