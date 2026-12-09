import {
  ensureCardPhotoRoom,
  ensureUploadRoom,
  explainCardUploadError,
  explainUploadError,
  isCardPhotoLimitError,
  isUploadQuotaError,
  uploadUsageQueryKey,
} from '@/client/upload-quota'
import { getSupabase } from '@/lib/store/client'
import { qk, requireUser } from '@/lib/store/functions/helpers'
import { Database } from '@/lib/store/supabase'
import { reportError } from '@/lib/utils/report-error'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { decode as decodeBase64 } from 'base64-arraybuffer'
import * as crypto from 'expo-crypto'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { ImagePickerAsset } from 'expo-image-picker'

export type CollectionItemImage = Database['public']['Tables']['collection_item_images']['Row']

export const MAX_PHOTOS_PER_ITEM = 6

const MAX_DIMENSION = 2000
const JPEG_QUALITY = 0.8

export const photosQueryKey = (collectionItemId?: string) =>
  [...qk.collectionItemSingle(collectionItemId), 'photos'] as const

/** All photos attached to one collection item, ordered for gallery display. */
export function useCollectionItemPhotos(collectionItemId?: string) {
  return useQuery({
    queryKey: photosQueryKey(collectionItemId),
    enabled: Boolean(collectionItemId),
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from('collection_item_images')
        .select('*')
        .eq('collection_item_id', collectionItemId!)
        .order('position', { ascending: true })
        .order('created_at', { ascending: true })
      if (error) throw error
      return (data ?? []) as CollectionItemImage[]
    },
  })
}

export type PrimaryPhotoRow = {
  collection_item_id: string
  image_cache_id: string
  storage_path: string
  width: number | null
  height: number | null
}

export const primaryPhotoQueryKey = (collectionItemId: string) =>
  ['collection-item-images', 'primary', collectionItemId] as const

/**
 * Coalesces primary-photo lookups across independently-mounted `CardListView`
 * instances into one request per debounce window — same shape as
 * `wishlistBatcher` in `client/card/wishlist.ts`.
 */
class PrimaryPhotoBatcher {
  private pending = new Set<string>()
  private resolvers: ((m: Map<string, PrimaryPhotoRow>) => void)[] = []
  private timer?: number

  request(id: string) {
    this.pending.add(id)
    return new Promise<Map<string, PrimaryPhotoRow>>((resolve) => {
      this.resolvers.push(resolve)
      if (!this.timer) {
        this.timer = setTimeout(() => this.flush(), 0) as unknown as number
      }
    })
  }

  private async flush() {
    const ids = [...this.pending]
    this.pending.clear()
    this.timer = undefined

    if (!ids.length) {
      this.resolvers.splice(0).forEach((r) => r(new Map()))
      return
    }

    const byItemId = new Map<string, PrimaryPhotoRow>()
    const { data, error } = await getSupabase()
      .from('collection_item_images')
      .select('collection_item_id, image_cache_id, storage_path, width, height')
      .in('collection_item_id', ids)
      .eq('is_primary', true)

    if (error) {
      reportError({ context: 'primaryPhotoBatcher', error, metadata: { ids } })
    } else {
      for (const row of data ?? []) byItemId.set(row.collection_item_id, row)
    }

    this.resolvers.splice(0).forEach((r) => r(byItemId))
  }
}

const primaryPhotoBatcher = new PrimaryPhotoBatcher()

/** A collection item's primary custom photo, if it has one — call from wherever the item renders. */
export function usePrimaryPhoto(collectionItemId?: string) {
  return useQuery({
    queryKey: primaryPhotoQueryKey(collectionItemId ?? ''),
    enabled: Boolean(collectionItemId),
    queryFn: async () => {
      const result = await primaryPhotoBatcher.request(collectionItemId!)
      return result.get(collectionItemId!) ?? null
    },
    staleTime: 60_000,
  })
}

/** Resize (only if oversized) + re-encode as JPEG — also normalizes HEIC input. */
async function prepareImageForUpload(asset: ImagePickerAsset) {
  let context = ImageManipulator.manipulate(asset.uri)
  if (asset.width > MAX_DIMENSION || asset.height > MAX_DIMENSION) {
    const landscape = asset.width >= asset.height
    context = context.resize(landscape ? { width: MAX_DIMENSION } : { height: MAX_DIMENSION })
  }
  const rendered = await context.renderAsync()
  // base64: true avoids RN's fetch(uri).blob(), which silently produces
  // corrupted/empty uploads to Supabase Storage on native — see
  // https://supabase.com/blog/react-native-storage
  return rendered.saveAsync({ compress: JPEG_QUALITY, format: SaveFormat.JPEG, base64: true })
}

export function useUploadCollectionItemPhoto(collectionItemId: string) {
  const qc = useQueryClient()

  return useMutation({
    mutationFn: async ({
      asset,
      isPrimary,
    }: {
      asset: ImagePickerAsset
      /** Caller decides — e.g. true when this is the item's first photo. */
      isPrimary?: boolean
    }) => {
      const user = await requireUser()
      const supabase = getSupabase()
      // ITS-101: say why up front rather than after encoding and a refused upload.
      await ensureUploadRoom(qc)

      const prepared = await prepareImageForUpload(asset)
      if (!prepared.base64) throw new Error('Failed to encode uploaded image')

      const bytes = decodeBase64(prepared.base64)
      // ITS-101: each card's photos have their own limit; check with this photo's exact size.
      await ensureCardPhotoRoom(collectionItemId, bytes.byteLength)

      const storagePath = `user-uploads/${user.id}/${collectionItemId}/${crypto.randomUUID()}.jpg`
      const { error: uploadError } = await supabase.storage
        .from('images')
        .upload(storagePath, bytes, { contentType: 'image/jpeg' })
      if (uploadError) throw await explainCardUploadError(uploadError, collectionItemId, qc)

      const { data: cacheRow, error: cacheError } = await supabase
        .from('image_cache')
        .insert({
          source_url: null,
          storage_path: storagePath,
          status: 'READY',
          mime: 'image/jpeg',
          width: prepared.width,
          height: prepared.height,
        })
        .select()
        .single()
      if (cacheError || !cacheRow) throw cacheError ?? new Error('Failed to cache uploaded image')

      const { data: photoRow, error: photoError } = await supabase
        .from('collection_item_images')
        .insert({
          collection_item_id: collectionItemId,
          user_id: user.id,
          image_cache_id: cacheRow.id,
          storage_path: storagePath,
          width: prepared.width,
          height: prepared.height,
        })
        .select()
        .single()
      if (photoError || !photoRow) throw photoError ?? new Error('Failed to attach photo')

      if (isPrimary) {
        // Inserting straight in as primary would violate the one-primary-
        // per-item unique index whenever another photo already holds it.
        // The RPC atomically unsets the old primary first.
        const { error: primaryError } = await supabase.rpc('set_primary_collection_item_photo', {
          p_photo_id: photoRow.id,
        })
        if (primaryError) throw primaryError
        photoRow.is_primary = true
      }

      return photoRow as CollectionItemImage
    },
    onError: (error, vars) => {
      // Expected; the caller shows the message.
      if (isUploadQuotaError(error) || isCardPhotoLimitError(error)) return
      reportError({
        context: 'useUploadCollectionItemPhoto',
        error,
        metadata: { collectionItemId, isPrimary: vars.isPrimary },
      })
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: photosQueryKey(collectionItemId) })
      qc.invalidateQueries({ queryKey: primaryPhotoQueryKey(collectionItemId) })
      qc.invalidateQueries({ queryKey: uploadUsageQueryKey })
    },
  })
}

export function useDeleteCollectionItemPhoto(collectionItemId: string) {
  const qc = useQueryClient()
  const queryKey = photosQueryKey(collectionItemId)

  return useMutation({
    mutationFn: async (photo: CollectionItemImage) => {
      const supabase = getSupabase()
      // ITS-135: a sold card's photos are shared with the buyer's copy, so the server deletes
      // the row and only hands back the file path once nothing else uses it.
      const { data: orphanPath, error } = await supabase.rpc('delete_collection_item_photo', {
        p_photo_id: photo.id,
      })
      if (error) throw error
      if (orphanPath) {
        // The row is already gone; a file left behind is harmless, so don't fail the delete.
        const { error: removeError } = await supabase.storage.from('images').remove([orphanPath])
        if (removeError) {
          reportError({ context: 'useDeleteCollectionItemPhoto.remove', error: removeError })
        }
      }
    },
    onMutate: async (photo) => {
      await qc.cancelQueries({ queryKey })
      const prev = qc.getQueryData<CollectionItemImage[]>(queryKey)
      if (prev) {
        qc.setQueryData(
          queryKey,
          prev.filter((p) => p.id !== photo.id)
        )
      }
      return { prev }
    },
    onError: (error, photo, ctx) => {
      if (ctx?.prev) qc.setQueryData(queryKey, ctx.prev)
      reportError({
        context: 'useDeleteCollectionItemPhoto',
        error,
        metadata: { collectionItemId, photoId: photo.id },
      })
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey })
      qc.invalidateQueries({ queryKey: primaryPhotoQueryKey(collectionItemId) })
      qc.invalidateQueries({ queryKey: uploadUsageQueryKey })
    },
  })
}

export function useSetPrimaryCollectionItemPhoto(collectionItemId: string) {
  const qc = useQueryClient()
  const queryKey = photosQueryKey(collectionItemId)

  return useMutation({
    mutationFn: async (photoId: string) => {
      const { error } = await getSupabase().rpc('set_primary_collection_item_photo', {
        p_photo_id: photoId,
      })
      if (error) throw error
    },
    onMutate: async (photoId) => {
      await qc.cancelQueries({ queryKey })
      const prev = qc.getQueryData<CollectionItemImage[]>(queryKey)
      if (prev) {
        qc.setQueryData(
          queryKey,
          prev.map((p) => ({ ...p, is_primary: p.id === photoId }))
        )
      }
      return { prev }
    },
    onError: (error, photoId, ctx) => {
      if (ctx?.prev) qc.setQueryData(queryKey, ctx.prev)
      reportError({
        context: 'useSetPrimaryCollectionItemPhoto',
        error,
        metadata: { collectionItemId, photoId },
      })
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey })
      qc.invalidateQueries({ queryKey: primaryPhotoQueryKey(collectionItemId) })
    },
  })
}

/**
 * Uploads a collection background image (ITS-98) and returns its image_cache id, which the
 * caller stores on the collection draft — the collection row itself is only written on Save.
 * Same storage path family and image_cache contract as item photos:
 * user-uploads/{user_id}/collections/{uuid}.jpg.
 */
export function useUploadCollectionBackground() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (asset: ImagePickerAsset) => {
      const user = await requireUser()
      const supabase = getSupabase()
      await ensureUploadRoom(qc)

      const prepared = await prepareImageForUpload(asset)
      if (!prepared.base64) throw new Error('Failed to encode uploaded image')

      const storagePath = `user-uploads/${user.id}/collections/${crypto.randomUUID()}.jpg`
      const { error: uploadError } = await supabase.storage
        .from('images')
        .upload(storagePath, decodeBase64(prepared.base64), { contentType: 'image/jpeg' })
      if (uploadError) throw await explainUploadError(uploadError, qc)

      const { data: cacheRow, error: cacheError } = await supabase
        .from('image_cache')
        .insert({
          source_url: null,
          storage_path: storagePath,
          status: 'READY',
          mime: 'image/jpeg',
          width: prepared.width,
          height: prepared.height,
        })
        .select('id')
        .single()
      if (cacheError || !cacheRow) throw cacheError ?? new Error('Failed to cache uploaded image')
      return cacheRow.id as string
    },
    onError: (error) => {
      if (isUploadQuotaError(error)) return // Expected; the editor shows the message.
      reportError({ context: 'useUploadCollectionBackground', error })
    },
    onSettled: () => qc.invalidateQueries({ queryKey: uploadUsageQueryKey }),
  })
}
