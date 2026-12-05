// A single post (ITS-157): author, photos (swipe between them), the attached card, the caption.
//
// Design refs (Mobbin):
// - Instagram post: author row on top, full-width photos with page dots, then the caption led
//   by the author's name: https://mobbin.com/screens/daf08d43-f000-4927-a9ef-4846151d4443
// - Nextdoor: the attached item as a bordered row card:
//   https://mobbin.com/screens/465bcf0a-4a4f-4111-a4c2-d1ad20c47167
import {
  Post,
  postAge,
  postAspectRatio,
  postImageUrl,
  useDeletePost,
  usePost,
} from '@/client/posts'
import { useToast } from '@/components/Toast'
import { HeaderTitle } from '@/components/ui/header-title'
import { Text } from '@/components/ui/text/base-text'
import { useUserStore } from '@/lib/store/useUserStore'
import { Image } from 'expo-image'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { ChevronLeft, Trash2 } from 'lucide-react-native'
import { useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  FlatList,
  ScrollView,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Colors } from 'react-native-ui-lib'
import { CardArt, CardAttachment } from './components/CardAttachment'
import { PostAvatar } from './components/PostAvatar'

export function PostDetail() {
  const router = useRouter()
  const { postId } = useLocalSearchParams<{ postId: string }>()
  const { data: post, isPending } = usePost(postId)
  const authUserId = useUserStore((s) => s.user?.id)
  const isOwn = Boolean(post && authUserId === post.user_id)
  const deletePost = useDeletePost()
  const { showToast } = useToast()

  const confirmDelete = () => {
    if (!post || deletePost.isPending) return
    Alert.alert('Delete this post?', "It'll be removed from your profile. This can't be undone.", [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          deletePost.mutate(post, {
            onSuccess: () => router.back(),
            onError: () => showToast({ title: "Couldn't delete", message: 'Please try again.' }),
          }),
      },
    ])
  }

  const handle = post?.author.username ? `@${post.author.username}` : 'Post'

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Colors.$backgroundDefault }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 16,
          paddingVertical: 12,
        }}
      >
        <TouchableOpacity
          onPress={() => router.back()}
          style={{ padding: 4, width: 32 }}
          accessibilityLabel="Back"
        >
          <ChevronLeft size={24} color={Colors.$iconDefault} />
        </TouchableOpacity>
        <HeaderTitle style={{ flex: 1 }} caption={handle} title="Post" />
        {isOwn ? (
          <TouchableOpacity
            onPress={confirmDelete}
            disabled={deletePost.isPending}
            style={{ padding: 4, width: 32, alignItems: 'flex-end' }}
            accessibilityLabel="Delete post"
          >
            {deletePost.isPending ? (
              <ActivityIndicator size="small" color={Colors.$iconNeutral} />
            ) : (
              <Trash2 size={20} color={Colors.$iconDefault} />
            )}
          </TouchableOpacity>
        ) : (
          <View style={{ width: 32 }} />
        )}
      </View>

      {isPending ? (
        <ActivityIndicator color={Colors.$iconNeutral} style={{ marginTop: 48 }} />
      ) : !post ? (
        <Text style={{ textAlign: 'center', marginTop: 48, color: Colors.$textNeutral }}>
          {"This post isn't available anymore."}
        </Text>
      ) : (
        <PostBody post={post} />
      )}
    </SafeAreaView>
  )
}

function PostBody({ post }: { post: Post }) {
  const router = useRouter()
  const name = post.author.display_name || post.author.username || 'Collector'

  const openCard = () => {
    if (!post.card) return
    router.push({ pathname: '/cards/[card]', params: { card: post.card.card_id } } as never)
  }

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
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
        <PhotoPager post={post} />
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

      <View style={{ padding: 16, gap: 14 }}>
        {post.card ? <CardAttachment card={post.card} onPress={openCard} /> : null}
        {post.caption ? (
          <Text style={{ fontSize: 15, lineHeight: 21 }}>
            <Text style={{ fontFamily: 'Montserrat_600SemiBold', fontSize: 15 }}>{name} </Text>
            {post.caption}
          </Text>
        ) : null}
        <Text style={{ fontSize: 12, color: Colors.$textNeutralLight }}>
          {new Date(post.created_at).toLocaleDateString(undefined, {
            month: 'long',
            day: 'numeric',
            year: 'numeric',
          })}
        </Text>
      </View>
    </ScrollView>
  )
}

function PhotoPager({ post }: { post: Post }) {
  const { width } = useWindowDimensions()
  const height = width / postAspectRatio(post.images[0])
  const [page, setPage] = useState(0)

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
          <Image
            source={{ uri: postImageUrl(item.path) }}
            style={{ width, height, backgroundColor: Colors.$backgroundElevated }}
            contentFit="cover"
            transition={150}
            accessibilityLabel={`Photo ${index + 1} of ${post.images.length}`}
          />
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
