// A post's body (ITS-157/158/159): author, photos, Like · Comment · Share, the attached card
// with Buy Now · Make Offer · Trade when it's for sale, the caption and the comments. Shared by
// the app's post screen, the public web page and (compact) the Home following feed.
//
// Design refs (Mobbin):
// - Instagram post: author row, full-width photos with page dots, caption led by the name;
//   double-tap a photo to like: https://mobbin.com/screens/daf08d43-f000-4927-a9ef-4846151d4443
// - Facebook post: a Like · Comment · Share row under the photo, counts above the comments:
//   https://mobbin.com/screens/19816ded-666a-48bf-9bbe-20a069ce4b48
// - Bluesky thread: comments inline under the post, avatar + name + age, then the text:
//   https://mobbin.com/screens/cbfd4148-81b5-4610-a394-a9c29385a65c
// - Nextdoor: the attached item as a bordered row card:
//   https://mobbin.com/screens/465bcf0a-4a4f-4111-a4c2-d1ad20c47167
import {
  countLabel,
  Post,
  PostComment,
  postAge,
  postAspectRatio,
  postImageUrl,
  useDeletePostComment,
  usePostComments,
  useTogglePostLike,
} from '@/client/posts'
import { useToast } from '@/components/Toast'
import { Text } from '@/components/ui/text/base-text'
import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import { Heart, LucideIcon, MessageCircle, Share2, Trash2 } from 'lucide-react-native'
import { useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, TouchableOpacity, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'
import { confirmDestructive, sharePost } from '../lib/actions'
import { CardArt, CardAttachment } from './CardAttachment'
import { ListingActions } from './ListingActions'
import { PostAvatar } from './PostAvatar'

const displayName = (a: Post['author']) => a.display_name || a.username || 'Collector'

export function PostView({
  post,
  width,
  viewerId,
  onCommentPress,
  onSignInRequired,
  compact,
  onOpen,
}: {
  post: Post
  /** Width of the photo area (the screen, or the web column). */
  width: number
  /** The signed-in viewer, if any. */
  viewerId?: string | null
  onCommentPress?: () => void
  /** Signed-out visitors (web) who try to like. */
  onSignInRequired?: () => void
  /** Feed card (ITS-159): a short caption and a link to the comments instead of the list. */
  compact?: boolean
  /** Opens the full post (compact only). */
  onOpen?: () => void
}) {
  const router = useRouter()
  const toggleLike = useTogglePostLike()
  const { showToast } = useToast()
  const name = displayName(post.author)

  const like = (onlyIfNotLiked = false) => {
    if (!viewerId) return onSignInRequired?.()
    if (onlyIfNotLiked && post.liked_by_me) return
    toggleLike.mutate(post.id, {
      onError: () => showToast({ title: "Couldn't update like", message: 'Please try again.' }),
    })
  }

  const share = async () => {
    const result = await sharePost(post.id).catch(() => 'dismissed' as const)
    if (result === 'copied') showToast({ message: 'Link copied to clipboard!' })
  }

  const openCard = () => {
    if (!post.card) return
    router.push({ pathname: '/cards/[card]', params: { card: post.card.card_id } } as never)
  }

  return (
    <View>
      <TouchableOpacity
        onPress={() => router.push(`/user/${post.user_id}` as never)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          paddingHorizontal: 16,
          paddingBottom: 12,
        }}
        accessibilityRole="link"
      >
        <PostAvatar size={36} url={post.author.avatar_url} name={name} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: 'Montserrat_600SemiBold', fontSize: 15 }}>{name}</Text>
          {post.author.username && post.author.display_name ? (
            <Text style={{ fontSize: 13, color: Colors.$textNeutral }}>
              @{post.author.username}
            </Text>
          ) : null}
        </View>
        <Text style={{ fontSize: 13, color: Colors.$textNeutral }}>{postAge(post.created_at)}</Text>
      </TouchableOpacity>

      {post.images.length ? (
        <PhotoPager post={post} width={width} onDoubleTap={() => like(true)} />
      ) : post.card ? (
        // A card-only post: the card's art stands in for a photo.
        <TouchableOpacity
          onPress={openCard}
          style={{
            alignItems: 'center',
            paddingVertical: 24,
            backgroundColor: Colors.$backgroundElevated,
          }}
        >
          <CardArt cardId={post.card.card_id} height={320} />
        </TouchableOpacity>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: 8, paddingTop: 6 }}>
        <ActionButton
          icon={Heart}
          label={post.liked_by_me ? 'Liked' : 'Like'}
          active={post.liked_by_me}
          onPress={() => like()}
          accessibilityLabel={post.liked_by_me ? 'Unlike' : 'Like'}
        />
        <ActionButton
          icon={MessageCircle}
          label="Comment"
          onPress={() => (viewerId ? onCommentPress?.() : onSignInRequired?.())}
        />
        <ActionButton icon={Share2} label="Share" onPress={share} />
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 4, gap: 14 }}>
        {post.like_count || post.comment_count ? (
          <Text style={{ fontSize: 14, fontFamily: 'Montserrat_600SemiBold' }}>
            {[
              post.like_count ? countLabel(post.like_count, 'like', 'likes') : null,
              post.comment_count ? countLabel(post.comment_count, 'comment', 'comments') : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        ) : null}
        {post.card ? (
          <View style={{ gap: 8 }}>
            <CardAttachment card={post.card} onPress={openCard} />
            <ListingActions post={post} viewerId={viewerId} onSignInRequired={onSignInRequired} />
          </View>
        ) : null}
        {post.caption ? (
          <Text
            style={{ fontSize: 15, lineHeight: 21 }}
            numberOfLines={compact ? 3 : undefined}
            onPress={compact ? onOpen : undefined}
          >
            <Text style={{ fontFamily: 'Montserrat_600SemiBold', fontSize: 15 }}>{name} </Text>
            {post.caption}
          </Text>
        ) : null}
        {compact ? (
          <TouchableOpacity onPress={onOpen} accessibilityRole="link">
            <Text style={{ fontSize: 14, color: Colors.$textNeutral }}>
              {post.comment_count
                ? `View ${post.comment_count === 1 ? 'the comment' : `all ${post.comment_count} comments`}`
                : 'Add a comment…'}
            </Text>
          </TouchableOpacity>
        ) : (
          <Text style={{ fontSize: 12, color: Colors.$textNeutralLight }}>
            {new Date(post.created_at).toLocaleDateString(undefined, {
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            })}
          </Text>
        )}
      </View>

      {compact ? null : <Comments post={post} viewerId={viewerId} />}
    </View>
  )
}

function ActionButton({
  icon: Icon,
  label,
  active,
  onPress,
  accessibilityLabel,
}: {
  icon: LucideIcon
  label: string
  active?: boolean
  onPress: () => void
  accessibilityLabel?: string
}) {
  const color = active ? Colors.$iconDanger : Colors.$iconDefault
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={active !== undefined ? { selected: active } : undefined}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 8,
        height: 40,
      }}
    >
      <Icon size={22} color={color} fill={active ? color : 'transparent'} />
      <Text style={{ fontSize: 14, color: active ? Colors.$textDanger : Colors.$textDefault }}>
        {label}
      </Text>
    </TouchableOpacity>
  )
}

function Comments({ post, viewerId }: { post: Post; viewerId?: string | null }) {
  const { data: comments, isPending } = usePostComments(post.id)
  const remove = useDeletePostComment(post.id)
  const { showToast } = useToast()

  const confirmRemove = async (c: PostComment) => {
    if (!(await confirmDestructive('Delete this comment?', "This can't be undone."))) return
    remove.mutate(c.id, {
      onError: () => showToast({ title: "Couldn't delete comment", message: 'Please try again.' }),
    })
  }

  return (
    <View
      style={{
        marginTop: 16,
        paddingTop: 12,
        paddingHorizontal: 16,
        gap: 16,
        borderTopWidth: 1,
        borderColor: Colors.rgba(Colors.$outlineNeutral, 0.25),
      }}
    >
      {isPending ? (
        <ActivityIndicator color={Colors.$iconNeutral} />
      ) : !comments?.length ? (
        <Text style={{ fontSize: 14, color: Colors.$textNeutral, textAlign: 'center' }}>
          No comments yet.{viewerId ? ' Start the conversation.' : ''}
        </Text>
      ) : (
        comments.map((c) => {
          const canDelete = Boolean(
            viewerId && (viewerId === c.user_id || viewerId === post.user_id)
          )
          const deleting = remove.isPending && remove.variables === c.id
          return (
            <View key={c.id} style={{ flexDirection: 'row', gap: 10, opacity: deleting ? 0.5 : 1 }}>
              <PostAvatar size={30} url={c.author.avatar_url} name={displayName(c.author)} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: 13 }}>
                  <Text style={{ fontFamily: 'Montserrat_600SemiBold', fontSize: 13 }}>
                    {displayName(c.author)}
                  </Text>
                  <Text style={{ fontSize: 13, color: Colors.$textNeutral }}>
                    {'  '}
                    {postAge(c.created_at)}
                    {c.user_id === post.user_id ? ' · Author' : ''}
                  </Text>
                </Text>
                <Text style={{ fontSize: 15, lineHeight: 20 }}>{c.body}</Text>
              </View>
              {canDelete ? (
                <TouchableOpacity
                  onPress={() => confirmRemove(c)}
                  disabled={deleting}
                  hitSlop={8}
                  accessibilityLabel="Delete comment"
                  style={{ paddingTop: 2 }}
                >
                  <Trash2 size={16} color={Colors.$iconNeutral} />
                </TouchableOpacity>
              ) : null}
            </View>
          )
        })
      )}
    </View>
  )
}

function PhotoPager({
  post,
  width,
  onDoubleTap,
}: {
  post: Post
  width: number
  onDoubleTap: () => void
}) {
  const height = width / postAspectRatio(post.images[0])
  const [page, setPage] = useState(0)
  const lastTap = useRef(0)

  // Double-tap likes (never unlikes), as on Instagram.
  const onPress = () => {
    const now = Date.now()
    if (now - lastTap.current < 300) {
      lastTap.current = 0
      onDoubleTap()
    } else {
      lastTap.current = now
    }
  }

  return (
    <View>
      <FlatList
        data={post.images}
        keyExtractor={(i) => i.path}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item, index }) => (
          <Pressable onPress={onPress}>
            <Image
              source={{ uri: postImageUrl(item.path) }}
              style={{ width, height, backgroundColor: Colors.$backgroundElevated }}
              contentFit="cover"
              transition={150}
              accessibilityLabel={`Photo ${index + 1} of ${post.images.length}`}
            />
          </Pressable>
        )}
      />
      {post.images.length > 1 ? (
        <View
          style={{ flexDirection: 'row', justifyContent: 'center', gap: 5, paddingTop: 10 }}
          accessibilityLabel={`Photo ${page + 1} of ${post.images.length}`}
        >
          {post.images.map((i, n) => (
            <View
              key={i.path}
              style={{
                width: 6,
                height: 6,
                borderRadius: 3,
                backgroundColor:
                  n === page
                    ? Colors.$backgroundPrimaryHeavy
                    : Colors.rgba(Colors.$outlineNeutral, 0.5),
              }}
            />
          ))}
        </View>
      ) : null}
    </View>
  )
}
