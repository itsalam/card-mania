// Pure helpers for profile photos and locations (ITS-156), kept free of native imports so they
// can be unit tested.
import type { CitySuggestion } from '@/features/settings/client'

export const AVATAR_BUCKET = 'images'

/** The storage path behind one of our avatar URLs, or null for anything else (e.g. an OAuth
 *  provider's photo), which is never ours to delete. */
export function avatarStoragePath(url: string | null | undefined): string | null {
  if (!url) return null
  const marker = `/storage/v1/object/public/${AVATAR_BUCKET}/`
  const i = url.indexOf(marker)
  if (i < 0) return null
  const path = decodeURIComponent(url.slice(i + marker.length).split('?')[0])
  return /^user-uploads\/[^/]+\/avatar\//.test(path) ? path : null
}

/** "Vancouver, BC" or "Lyon, France": the city plus its region, else its country. */
export function profileLocationLabel(place: CitySuggestion | null | undefined): string | null {
  const city = place?.city?.trim()
  if (!city) return null
  const area = place?.state?.trim() || place?.country?.trim()
  const cased = city.charAt(0).toUpperCase() + city.slice(1)
  return area ? `${cased}, ${area}` : cased
}
