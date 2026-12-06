// Pure helpers for posts (ITS-157), kept free of React Native imports so jest can load them.
import { WEB_ORIGIN } from '@/lib/web-origin'

export const POSTS_BUCKET = 'images'
export const MAX_POST_PHOTOS = 10
export const MAX_CAPTION_LENGTH = 2200

/** Longest side of an uploaded post photo, in pixels. */
export const POST_PHOTO_MAX_SIDE = 1440

/** Instagram's limits: photos display between 4:5 (portrait) and 1.91:1 (landscape). */
export const MIN_POST_ASPECT = 4 / 5
export const MAX_POST_ASPECT = 1.91

/** The aspect ratio (w/h) a post shows its photos at: the first photo's, kept within limits. */
export function postAspectRatio(image?: { width?: number | null; height?: number | null }) {
  if (!image?.width || !image?.height) return 1
  return Math.min(MAX_POST_ASPECT, Math.max(MIN_POST_ASPECT, image.width / image.height))
}

/** Size to resize a photo to so its longest side is at most `maxSide`; null if it's already small. */
export function fitWithin(width: number, height: number, maxSide = POST_PHOTO_MAX_SIDE) {
  const longest = Math.max(width, height)
  if (!longest || longest <= maxSide) return null
  const scale = maxSide / longest
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

/** "now", "5m", "3h", "2d", "4w", then a short date: the compact age social feeds use. */
export function postAge(iso: string, now = new Date()) {
  const then = new Date(iso)
  const seconds = Math.max(0, (now.getTime() - then.getTime()) / 1000)
  if (seconds < 60) return 'now'
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`
  if (seconds < 7 * 86400) return `${Math.floor(seconds / 86400)}d`
  if (seconds < 5 * 7 * 86400) return `${Math.floor(seconds / (7 * 86400))}w`
  return then.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(then.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  })
}

/** "$12" or "$12.50" from cents. */
export function formatCents(cents: number) {
  return `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`
}

/** The public link to a post: opens the web post page, which anyone can view. */
export function postShareUrl(postId: string, origin = WEB_ORIGIN) {
  return `${origin}/post/${postId}`
}

/** "1 like", "12 likes", "1.2K likes". */
export function countLabel(n: number, one: string, many: string) {
  const value =
    n >= 10_000
      ? `${Math.floor(n / 1000)}K`
      : n >= 1000
        ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`
        : String(n)
  return `${value} ${n === 1 ? one : many}`
}

// ── Buying from a post (ITS-159) ────────────────────────────────────────────────────────────

/** Cents from a typed amount: "45", "$45.50", "1,200". Null unless it's a number above zero. */
export function parseAmountCents(input: string) {
  const cleaned = input.replace(/[$,\s]/g, '')
  if (!/^\d*\.?\d{0,2}$/.test(cleaned) || !cleaned || cleaned === '.') return null
  const cents = Math.round(parseFloat(cleaned) * 100)
  return cents > 0 ? cents : null
}

/**
 * The note on a trade offer. Offers hold only the seller's items, so the card the buyer puts up
 * travels as text the seller reads with the offer: "Trade: my Charizard (PSA 10) + $20. Note".
 */
export function tradeNote(
  card: { name: string; grade_label?: string | null; set_name?: string | null },
  cashCents: number,
  note = ''
) {
  const detail = card.grade_label || card.set_name
  const what = `Trade: my ${card.name}${detail ? ` (${detail})` : ''}`
  const cash = cashCents > 0 ? ` + ${formatCents(cashCents)}` : ''
  const extra = note.trim() ? ` ${note.trim()}` : ''
  return `${what}${cash}.${extra}`.slice(0, 1000)
}

/** Whether a viewer can buy from a post: a listed card for sale, by someone else. */
export function canBuyFromPost(
  post: { user_id: string; card: { for_sale: boolean; listing_item_id: string | null } | null },
  viewerId?: string | null
) {
  return Boolean(post.card?.for_sale && post.card.listing_item_id && post.user_id !== viewerId)
}
