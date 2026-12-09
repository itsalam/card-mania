// Posts (ITS-157): photos and a caption, optionally attached to a card in the poster's
// collection. Schema and rules: supabase/migrations/20261210000000_its157_posts.sql.
//
// Photos upload first to the poster's folder in the public `images` bucket
// (user-uploads/{uid}/posts/{key}/{n}.jpg); create_post() then records the post. If that fails,
// the uploads are removed again.
import {
  ensureUploadRoom,
  explainUploadError,
  isUploadQuotaError,
  uploadUsageQueryKey,
} from '@/client/upload-quota'
import { getSupabase } from '@/lib/store/client'
import { requireUser } from '@/lib/store/functions/helpers'
import { reportError } from '@/lib/utils/report-error'
import {
  InfiniteData,
  QueryClient,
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
  like_count: number
  comment_count: number
  liked_by_me: boolean
}

export type PostAuthor = Post['author']

export type PostComment = {
  id: string
  user_id: string
  body: string
  created_at: string
  author: PostAuthor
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
  comments: (postId?: string) => ['posts', 'comments', postId] as const,
  feed: (userId?: string) => ['posts', 'feed', userId] as const,
}

// Post lists: profile grids and the following feed.
const POST_LISTS = [
  ['posts', 'user'],
  ['posts', 'feed'],
] as const

/** A post from any cache: its own page, a profile grid or the feed. */
function findCachedPost(qc: QueryClient, postId?: string) {
  const own = qc.getQueryData<Post | null>(postKeys.one(postId))
  if (own) return own
  for (const queryKey of POST_LISTS) {
    for (const [, cached] of qc.getQueriesData<InfiniteData<Post[]>>({ queryKey })) {
      const hit = cached?.pages.flat().find((p) => p.id === postId)
      if (hit) return hit
    }
  }
  return undefined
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

/**
 * Posts by the people the signed-in user follows, plus their own, newest first (ITS-159).
 * Keyed by the viewer so a different account never sees the last one's feed.
 */
export function useFollowingFeed(viewerId?: string | null, pageSize = 10) {
  return useInfiniteQuery({
    queryKey: postKeys.feed(viewerId ?? undefined),
    enabled: Boolean(viewerId),
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await rpc('get_posts', {
        p_following: true,
        p_before: pageParam,
        p_limit: pageSize,
      })
      if (error) throw error
      return (data ?? []) as Post[]
    },
    getNextPageParam: (last) =>
      last.length < pageSize ? undefined : last[last.length - 1].created_at,
  })
}

/** A single post. Seeded from any loaded grid or feed so it opens without a spinner. */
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
    initialData: () => findCachedPost(qc, postId),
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
      // ITS-101: photo posts count toward the upload storage limit.
      if (photos.length > 0) await ensureUploadRoom(qc)
      try {
        // In order, so a failure partway leaves a short list to clean up.
        for (const [i, asset] of photos.entries()) {
          const prepared = await preparePostPhoto(asset)
          if (!prepared.base64) throw new Error('Could not read one of the photos.')
          const path = `user-uploads/${user.id}/posts/${key}/${i}.jpg`
          const { error } = await supabase.storage
            .from(POSTS_BUCKET)
            .upload(path, decodeBase64(prepared.base64), { contentType: 'image/jpeg' })
          if (error) throw await explainUploadError(error, qc)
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
    onError: (error) => {
      if (!isUploadQuotaError(error)) reportError({ context: 'useCreatePost', error })
    },
    onSettled: () => qc.invalidateQueries({ queryKey: uploadUsageQueryKey }),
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
      for (const queryKey of POST_LISTS) qc.invalidateQueries({ queryKey })
      qc.invalidateQueries({ queryKey: uploadUsageQueryKey })
    },
    onError: (error) => reportError({ context: 'useDeletePost', error }),
  })
}

// ── Likes, comments, sharing (ITS-158) ──────────────────────────────────────────────────────

/** Applies `fn` to a post wherever it's cached: its own page, profile grids and the feed. */
function patchPost(qc: QueryClient, postId: string, fn: (p: Post) => Post) {
  qc.setQueryData<Post | null>(postKeys.one(postId), (p) => (p ? fn(p) : p))
  for (const queryKey of POST_LISTS) {
    qc.setQueriesData<InfiniteData<Post[]>>({ queryKey }, (data) =>
      data
        ? {
            ...data,
            pages: data.pages.map((page) => page.map((p) => (p.id === postId ? fn(p) : p))),
          }
        : data
    )
  }
}

/** A toggle (CLAUDE.md): the heart and count flip on tap, and roll back if the server refuses. */
export function useTogglePostLike() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (postId: string) => {
      const { data, error } = await rpc('toggle_post_like', { p_post_id: postId })
      if (error) throw error
      const row = (data as { liked: boolean; like_count: number }[])[0]
      return { postId, liked: row.liked, likeCount: Number(row.like_count) }
    },
    onMutate: async (postId) => {
      await qc.cancelQueries({ queryKey: postKeys.one(postId) })
      // From any cache: a post liked in the feed may never have had its own page loaded.
      const before = findCachedPost(qc, postId)
      patchPost(qc, postId, (p) => ({
        ...p,
        liked_by_me: !p.liked_by_me,
        like_count: Math.max(0, p.like_count + (p.liked_by_me ? -1 : 1)),
      }))
      return { before }
    },
    onError: (error, postId, ctx) => {
      if (ctx?.before) {
        const { liked_by_me, like_count } = ctx.before
        patchPost(qc, postId, (p) => ({ ...p, liked_by_me, like_count }))
      }
      reportError({ context: 'useTogglePostLike', error, metadata: { postId } })
    },
    onSuccess: ({ postId, liked, likeCount }) =>
      patchPost(qc, postId, (p) => ({ ...p, liked_by_me: liked, like_count: likeCount })),
  })
}

/** A post's comments, oldest first. */
export function usePostComments(postId?: string) {
  return useQuery({
    queryKey: postKeys.comments(postId),
    enabled: Boolean(postId),
    queryFn: async () => {
      const { data, error } = await rpc('get_post_comments', { p_post_id: postId, p_limit: 200 })
      if (error) throw error
      return (data ?? []) as PostComment[]
    },
  })
}

/** A one-time commit: the input shows a spinner until the server has the comment. */
export function useAddPostComment(postId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: string) => {
      const { error } = await rpc('add_post_comment', { p_post_id: postId, p_body: body })
      if (error) throw error
    },
    onSuccess: () => {
      patchPost(qc, postId, (p) => ({ ...p, comment_count: p.comment_count + 1 }))
      return qc.invalidateQueries({ queryKey: postKeys.comments(postId) })
    },
    onError: (error) => reportError({ context: 'useAddPostComment', error, metadata: { postId } }),
  })
}

/** Deletes a comment (your own, or any on your post). */
export function useDeletePostComment(postId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (commentId: string) => {
      const { error, count } = await getSupabase()
        .from('post_comments' as never)
        .delete({ count: 'exact' })
        .eq('id', commentId)
      if (error) throw error
      if (!count) throw new Error("This comment couldn't be deleted.")
      return commentId
    },
    onSuccess: (commentId) => {
      qc.setQueryData<PostComment[]>(postKeys.comments(postId), (list) =>
        list?.filter((c) => c.id !== commentId)
      )
      patchPost(qc, postId, (p) => ({ ...p, comment_count: Math.max(0, p.comment_count - 1) }))
    },
    onError: (error) =>
      reportError({ context: 'useDeletePostComment', error, metadata: { postId } }),
  })
}
