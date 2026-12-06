// The app's post screen (ITS-157/158): header with back and (for the author) delete, the post
// body, and the comment bar pinned under it. Design refs are in components/PostView.tsx.
import { useDeletePost, usePost } from '@/client/posts'
import { useToast } from '@/components/Toast'
import { HeaderTitle } from '@/components/ui/header-title'
import { Text } from '@/components/ui/text/base-text'
import { useUserStore } from '@/lib/store/useUserStore'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { ChevronLeft, Trash2 } from 'lucide-react-native'
import { useRef } from 'react'
import {
  ActivityIndicator,
  ScrollView,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native'
import { KeyboardAvoidingView } from 'react-native-keyboard-controller'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Colors } from 'react-native-ui-lib'
import { CommentBar } from './components/CommentBar'
import { PostView } from './components/PostView'
import { confirmDestructive } from './lib/actions'

export function PostDetail() {
  const router = useRouter()
  const { postId } = useLocalSearchParams<{ postId: string }>()
  const { data: post, isPending } = usePost(postId)
  const viewerId = useUserStore((s) => s.user?.id)
  const isOwn = Boolean(post && viewerId === post.user_id)
  const deletePost = useDeletePost()
  const { showToast } = useToast()
  const { width } = useWindowDimensions()
  const commentInput = useRef<TextInput>(null)
  const scroll = useRef<ScrollView>(null)

  const confirmDelete = async () => {
    if (!post || deletePost.isPending) return
    const ok = await confirmDestructive(
      'Delete this post?',
      "It'll be removed from your profile, with its likes and comments. This can't be undone."
    )
    if (!ok) return
    deletePost.mutate(post, {
      onSuccess: () => router.back(),
      onError: () => showToast({ title: "Couldn't delete", message: 'Please try again.' }),
    })
  }

  const handle = post?.author.username ? `@${post.author.username}` : 'Post'

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={{ flex: 1, backgroundColor: Colors.$backgroundDefault }}
    >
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
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <ScrollView
            ref={scroll}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: 24 }}
          >
            <PostView
              post={post}
              width={width}
              viewerId={viewerId}
              onCommentPress={() => commentInput.current?.focus()}
            />
          </ScrollView>
          {viewerId ? (
            <CommentBar
              ref={commentInput}
              postId={post.id}
              // The list refetches after a send; give it a beat before scrolling to the end.
              onSent={() => setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 400)}
            />
          ) : null}
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  )
}
