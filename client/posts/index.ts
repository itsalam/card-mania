// Posts (ITS-157): photos and a caption, optionally attached to a card in the poster's
// collection. Schema and rules: supabase/migrations/20261210000000_its157_posts.sql.
//
// Photos upload first to the poster's folder in the public `images` bucket
// (user-uploads/{uid}/posts/{key}/{n}.jpg); create_post() then records the post. If that fails,
// the uploads are removed again.
import { getSupabase } from '@/lib/store/client'
import { requireUser } from '@/lib/store/functions/helpers'
import { reportError } from '@/lib/utils/report-error'
import {
  InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { decode as decodeBase64 } from 'base64-arraybuffer'
import * as crypto from 'expo-crypto'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { ImagePickerAsset } from 'expo-image-picker'

import { fitWithin, POSTS_BUCKET } from './format'

export * from './format'

export type PostImage = { path: string; width: number | null; height: number | null }

export type PostCard = {
  card_id: string
  name: string
  set_name: string
  grade_label: string | null
  for_sale: boolean
  asking_price_cents: number | null
  listing_item_id: string | null
  listing_collection_id: string | null
}

export type Post = {
  id: string
  user_id: string
  caption: string
  created_at: string
  author: { username: string | null; display_name: string | null; avatar_url: string | null }
  images: PostImage[]
  card: PostCard | null
}

export type PostableItem = {
  collection_item_id: string
  card_id: string
  name: string
  set_name: string
  grade_label: string | null
  quantity: number
  for_sale: boolean
  asking_price_cents: number | null
  collection_name: string
}

const PAGE_SIZE = 30

export const postKeys = {
  all: ['posts'] as const,
  user: (userId?: string) => ['posts', 'user', userId] as const,
  one: (postId?: string) => ['posts', 'one', postId] as const,
  postable: (search: string) => ['posts', 'postable', search] as const,
}

// The new RPCs aren't in the generated types until CI regenerates them after deploy.
const rpc = (fn: string, args: Record<string, unknown>) =>
  (getSupabase().rpc as unknown as (f: string, a: Record<string, unknown>) => any)(fn, args)

export function postImageUrl(path: string) {
  return getSupabase().storage.from(POSTS_BUCKET).getPublicUrl(path).data.publicUrl
}

/** One user's posts, newest first. */
export function useUserPosts(userId?: string) {
  return useInfiniteQuery({
    queryKey: postKeys.user(userId),
    enabled: Boolean(userId),
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await rpc('get_posts', {
        p_user_id: userId,
        p_before: pageParam,
        p_limit: PAGE_SIZE,
      })
      if (error) throw error
      return (data ?? []) as Post[]
    },
    getNextPageParam: (last) =>
      last.length < PAGE_SIZE ? undefined : last[last.length - 1].created_at,
  })
}

/** A single post. Seeded from any loaded profile grid so it opens without a spinner. */
export function usePost(postId?: string) {
  const qc = useQueryClient()
  return useQuery({
    queryKey: postKeys.one(postId),
    enabled: Boolean(postId),
    queryFn: async () => {
      const { data, error } = await rpc('get_posts', { p_post_id: postId })
      if (error) throw error
      return ((data ?? []) as Post[])[0] ?? null
    },
    initialData: () => {
      for (const [, cached] of qc.getQueriesData<InfiniteData<Post[]>>({
        queryKey: ['posts', 'user'],
      })) {
        const hit = cached?.pages.flat().find((p) => p.id === postId)
        if (hit) return hit
      }
      return undefined
    },
  })
}

/** Cards from the signed-in user's collection that a post can attach. */
export function usePostableItems(search: string, enabled = true) {
  return useQuery({
    queryKey: postKeys.postable(search.trim()),
    enabled,
    queryFn: async () => {
      const { data, error } = await rpc('get_postable_items', { p_search: search.trim() || null })
      if (error) throw error
      return (data ?? []) as PostableItem[]
    },
    placeholderData: (prev) => prev,
  })
}

/** One of the signed-in user's items, ready to attach (null if it can't be attached). */
export function usePostableItem(itemId?: string | null) {
  return useQuery({
    queryKey: [...postKeys.all, 'postable-item', itemId],
    enabled: Boolean(itemId),
    queryFn: async () => {
      const { data, error } = await rpc('get_postable_items', { p_item_id: itemId })
      if (error) throw error
      return ((data ?? []) as PostableItem[])[0] ?? null
    },
  })
}

/** Scale down to POST_PHOTO_MAX_SIDE and re-encode as JPEG (also turns HEIC into JPEG). */
async function preparePostPhoto(asset: ImagePickerAsset) {
  let context = ImageManipulator.manipulate(asset.uri)
  const size = fitWithin(asset.width, asset.height)
  if (size) context = context.resize(size)
  const rendered = await context.renderAsync()
  // base64 rather than fetch(uri).blob(), which uploads empty files on native (see photos.ts).
  return rendered.saveAsync({ compress: 0.85, format: SaveFormat.JPEG, base64: true })
}

async function removeFiles(paths: string[], context: string) {
  if (!paths.length) return
  const { error } = await getSupabase().storage.from(POSTS_BUCKET).remove(paths)
  if (error) reportError({ context, error, metadata: { paths } })
}

export type CreatePostInput = {
  caption: string
  photos: ImagePickerAsset[]
  collectionItemId?: string | null
}

/** A one-time commit: the composer shows "Posting…" until the server confirms. */
export function useCreatePost() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ caption, photos, collectionItemId }: CreatePostInput) => {
      const user = await requireUser()
      const supabase = getSupabase()
      const key = crypto.randomUUID()
      const uploaded: PostImage[] = []
      try {
        // In order, so a failure partway leaves a short list to clean up.
        for (const [i, asset] of photos.entries()) {
          const prepared = await preparePostPhoto(asset)
          if (!prepared.base64) throw new Error('Could not read one of the photos.')
          const path = `user-uploads/${user.id}/posts/${key}/${i}.jpg`
          const { error } = await supabase.storage
            .from(POSTS_BUCKET)
            .upload(path, decodeBase64(prepared.base64), { contentType: 'image/jpeg' })
          if (error) throw error
          uploaded.push({ path, width: prepared.width, height: prepared.height })
        }
        const { data, error } = await rpc('create_post', {
          p_caption: caption,
          p_images: uploaded,
          p_collection_item_id: collectionItemId ?? null,
        })
        if (error) throw error
        return data as string
      } catch (error) {
        await removeFiles(
          uploaded.map((u) => u.path),
          'useCreatePost.cleanup'
        )
        throw error
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: postKeys.all }),
    onError: (error) => reportError({ context: 'useCreatePost', error }),
  })
}

/** Deletes a post and then its photo files (a file left behind is only reported). */
export function useDeletePost() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (post: Pick<Post, 'id' | 'images'>) => {
      const { error, count } = await getSupabase()
        .from('posts' as never)
        .delete({ count: 'exact' })
        .eq('id', post.id)
      if (error) throw error
      if (!count) throw new Error("This post couldn't be deleted.")
      await removeFiles(
        post.images.map((i) => i.path),
        'useDeletePost.remove'
      )
    },
    onSuccess: (_, post) => {
      qc.removeQueries({ queryKey: postKeys.one(post.id) })
      qc.invalidateQueries({ queryKey: ['posts', 'user'] })
    },
    onError: (error) => reportError({ context: 'useDeletePost', error }),
  })
}
