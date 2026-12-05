// The location shown on a profile (ITS-156). The location picker saves a precise place
// (coordinates and viewport) to the user's private settings; user_profile.location is public, so
// it only ever holds a city-level label, and only while the user chooses to show it.
import type { CitySuggestion } from '@/features/settings/client'
import { profileLocationLabel } from './format'
import { useUserStore } from '@/lib/store/useUserStore'
import { QueryClient } from '@tanstack/react-query'
import { invalidateProfileQueries } from './avatar'

export { profileLocationLabel }
import { reportError } from '@/lib/utils/report-error'

/** Shows (label) or hides (null) the location on the signed-in user's profile. */
export async function setProfileLocation(label: string | null, qc: QueryClient) {
  await useUserStore.getState().updateProfile({ location: label })
  invalidateProfileQueries(qc)
}

/** After the user picks a new place: if they show their location, show the new one. */
export async function syncProfileLocation(
  place: CitySuggestion | null | undefined,
  qc: QueryClient
) {
  if (!useUserStore.getState().profile?.location) return
  const label = profileLocationLabel(place)
  if (!label) return
  try {
    await setProfileLocation(label, qc)
  } catch (error) {
    reportError({ context: 'syncProfileLocation', error })
  }
}
