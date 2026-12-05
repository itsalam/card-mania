// ITS-157: the profile Posts tab, a three-column grid of square tiles, newest first.
//
// Design refs (Mobbin):
// - Instagram "All posts": a tight 3-column square grid, with an icon on tiles that hold several
//   photos: https://mobbin.com/screens/daf08d43-f000-4927-a9ef-4846151d4443
// - Cosmos profile: the same grid under the profile's tabs:
//   https://mobbin.com/screens/c307b6a4-fc0a-4b49-adf9-82e64b95a029
//
// The owner gets a "New post" tile first. A card-only post shows the card's art.
import { Post, postImageUrl, useUserPosts } from '@/client/posts'
import { Text } from '@/components/ui/text/base-text'
import { CardArt } from '@/features/posts/components/CardAttachment'
import { useUserStore } from '@/lib/store/useUserStore'
import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import { Copy, Plus, Tag } from 'lucide-react-native'
import React, { useState } from 'react'
import { ActivityIndicator, TouchableOpacity, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'
import { useUserProfilePage } from '../providers'

const COLUMNS = 3
const GAP = 3

export function PostsPage() {
  const router = useRouter()
  const profile = useUserProfilePage((s) => s.user)
  const authUserId = useUserStore((s) => s.user?.id)
  const isOwn = Boolean(authUserId && authUserId === profile?.user_id)
  const { data, isPending, hasNextPage, fetchNextPage, isFetchingNextPage } = useUserPosts(
    profile?.user_id
  )
  const [width, setWidth] = useState(0)
  const tile = width ? Math.floor((width - GAP * (COLUMNS - 1)) / COLUMNS) : 0
  const posts = data?.pages.flat() ?? []
  const newPost = () => router.push('/post/new' as never)

  if (isPending) {
    return <ActivityIndicator color={Colors.$iconNeutral} style={{ marginTop: 32 }} />
  }

  if (!posts.length) {
    return (
      <View style={{ alignItems: 'center', paddingVertical: 48, paddingHorizontal: 32, gap: 8 }}>
        <Text variant="h3" style={{ color: Colors.$textNeutral }}>
          No posts yet
        </Text>
        <Text variant="default" style={{ color: Colors.$textNeutralLight, textAlign: 'center' }}>
          {isOwn
            ? 'Share your pulls, your display, or a card you just listed.'
            : "This collector hasn't posted anything yet."}
        </Text>
        {isOwn ? (
          <TouchableOpacity
            onPress={newPost}
            accessibilityRole="button"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              marginTop: 12,
              paddingHorizontal: 18,
              height: 40,
              borderRadius: 999,
              backgroundColor: Colors.$backgroundPrimaryHeavy,
            }}
          >
            <Plus size={18} color={Colors.$iconOnFill} />
            <Text
              style={{
                fontFamily: 'Montserrat_600SemiBold',
                fontSize: 15,
                lineHeight: 19,
                color: Colors.$textOnFill,
              }}
            >
              New post
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
    )
  }

  return (
    <View style={{ padding: 6, gap: 12 }}>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}
      >
        {tile > 0 ? (
          <>
            {isOwn ? (
              <TouchableOpacity
                onPress={newPost}
                accessibilityRole="button"
                accessibilityLabel="New post"
                style={{
                  width: tile,
                  height: tile,
                  borderRadius: 6,
                  borderWidth: 1,
                  borderStyle: 'dashed',
                  borderColor: Colors.rgba(Colors.$outlineNeutral, 0.6),
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                <Plus size={24} color={Colors.$iconNeutral} />
                <Text style={{ fontSize: 13, color: Colors.$textNeutral }}>New post</Text>
              </TouchableOpacity>
            ) : null}
            {posts.map((p) => (
              <PostTile
                key={p.id}
                post={p}
                size={tile}
                onPress={() => router.push(`/post/${p.id}` as never)}
              />
            ))}
          </>
        ) : null}
      </View>
      {hasNextPage ? (
        <TouchableOpacity
          onPress={() => fetchNextPage()}
          disabled={isFetchingNextPage}
          style={{ alignSelf: 'center', padding: 10 }}
        >
          {isFetchingNextPage ? (
            <ActivityIndicator color={Colors.$iconNeutral} />
          ) : (
            <Text style={{ color: Colors.$textPrimary, fontFamily: 'Montserrat_600SemiBold' }}>
              Show more
            </Text>
          )}
        </TouchableOpacity>
      ) : null}
    </View>
  )
}

function PostTile({ post, size, onPress }: { post: Post; size: number; onPress: () => void }) {
  const cover = post.images[0]
  const label = post.caption || post.card?.name || 'Post'
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{
        width: size,
        height: size,
        borderRadius: 6,
        overflow: 'hidden',
        backgroundColor: Colors.$backgroundElevated,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {cover ? (
        <Image
          source={{ uri: postImageUrl(cover.path) }}
          style={{ width: size, height: size }}
          contentFit="cover"
          transition={150}
          recyclingKey={post.id}
        />
      ) : post.card ? (
        <CardArt cardId={post.card.card_id} height={size * 0.82} />
      ) : null}
      {post.images.length > 1 || post.card?.for_sale ? (
        <View style={{ position: 'absolute', top: 6, right: 6, flexDirection: 'row', gap: 4 }}>
          {post.card?.for_sale ? <TileBadge icon={Tag} /> : null}
          {post.images.length > 1 ? <TileBadge icon={Copy} /> : null}
        </View>
      ) : null}
    </TouchableOpacity>
  )
}

function TileBadge({ icon: Icon }: { icon: typeof Copy }) {
  return (
    <View
      style={{
        width: 22,
        height: 22,
        borderRadius: 11,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: Colors.rgba(Colors.$backgroundDefault, 0.75),
      }}
    >
      <Icon size={12} color={Colors.$iconDefault} />
    </View>
  )
}
