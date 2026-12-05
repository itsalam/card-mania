// Profile photo upload (ITS-156). Avatars live in the public `images` bucket next to collection
// photos, under the owner's folder (user-uploads/{user_id}/avatar/{uuid}.jpg), which the existing
// storage policies already scope to the signed-in user. user_profile.avatar_url holds the public
// URL, which every avatar in the app already reads.
import { getSupabase } from '@/lib/store/client'
import { qk, requireUser } from '@/lib/store/functions/helpers'
import { useUserStore } from '@/lib/store/useUserStore'
import { reportError } from '@/lib/utils/report-error'
import { QueryClient, useMutation, useQueryClient } from '@tanstack/react-query'
import { decode as decodeBase64 } from 'base64-arraybuffer'
import * as crypto from 'expo-crypto'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { ImagePickerAsset } from 'expo-image-picker'

import { AVATAR_BUCKET as BUCKET, avatarStoragePath } from './format'

const AVATAR_SIZE = 512
const JPEG_QUALITY = 0.85

/** Centre square crop, scaled down to AVATAR_SIZE. The iOS picker already crops to a square, but
 *  web and Android pickers may hand back the whole photo. */
async function prepareAvatar(asset: ImagePickerAsset) {
  const side = Math.min(asset.width, asset.height)
  let context = ImageManipulator.manipulate(asset.uri)
  if (asset.width !== asset.height) {
    context = context.crop({
      originX: Math.floor((asset.width - side) / 2),
      originY: Math.floor((asset.height - side) / 2),
      width: side,
      height: side,
    })
  }
  if (side > AVATAR_SIZE) context = context.resize({ width: AVATAR_SIZE, height: AVATAR_SIZE })
  const rendered = await context.renderAsync()
  // base64 rather than fetch(uri).blob(), which uploads empty files on native (see photos.ts).
  return rendered.saveAsync({ compress: JPEG_QUALITY, format: SaveFormat.JPEG, base64: true })
}

/** Every cached copy of a profile: the profile page (['user-profile', id]) and the public
 *  profile lookups ([qk.profile, id]). */
export function invalidateProfileQueries(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: ['user-profile'] })
  qc.invalidateQueries({ queryKey: [qk.profile] })
}

/** Points the profile at a new avatar (or none), then deletes the old file. A file left behind
 *  is harmless, so a failed delete is only reported. */
async function replaceAvatarUrl(userId: string, next: string | null) {
  const supabase = getSupabase()
  const previous = useUserStore.getState().profile?.avatar_url ?? null
  const { error } = await supabase
    .from('user_profile')
    .update({ avatar_url: next })
    .eq('user_id', userId)
  if (error) throw error

  const oldPath = avatarStoragePath(previous)
  if (oldPath && previous !== next) {
    const { error: removeError } = await supabase.storage.from(BUCKET).remove([oldPath])
    if (removeError) reportError({ context: 'replaceAvatarUrl.remove', error: removeError })
  }
  await useUserStore.getState().loadProfile(userId)
}

/** Uploads a picked photo as the signed-in user's avatar. */
export function useSetAvatar() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (asset: ImagePickerAsset) => {
      const user = await requireUser()
      const supabase = getSupabase()
      const prepared = await prepareAvatar(asset)
      if (!prepared.base64) throw new Error('Could not read that photo.')

      const path = `user-uploads/${user.id}/avatar/${crypto.randomUUID()}.jpg`
      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(path, decodeBase64(prepared.base64), { contentType: 'image/jpeg' })
      if (uploadError) throw uploadError

      const url = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
      try {
        await replaceAvatarUrl(user.id, url)
      } catch (err) {
        // The profile still points at the old photo; don't leave the new file orphaned.
        await supabase.storage.from(BUCKET).remove([path])
        throw err
      }
      return url
    },
    onError: (error) => reportError({ context: 'useSetAvatar', error }),
    onSettled: () => invalidateProfileQueries(qc),
  })
}

/** Removes the signed-in user's avatar; their initial shows instead. */
export function useRemoveAvatar() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const user = await requireUser()
      await replaceAvatarUrl(user.id, null)
    },
    onError: (error) => reportError({ context: 'useRemoveAvatar', error }),
    onSettled: () => invalidateProfileQueries(qc),
  })
}
