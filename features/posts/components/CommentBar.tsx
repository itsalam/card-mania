// "Add a comment…" bar pinned under a post (ITS-158).
//
// Design refs (Mobbin): Instagram comments, the viewer's avatar beside a rounded input:
// https://mobbin.com/screens/f5db6252-33d7-478a-a442-6e0f9f3987d1; Weverse, the same bar
// pinned under a post: https://mobbin.com/screens/4df14ebb-8742-4a90-928f-5e8a7d023d9f
//
// Sending is a one-time commit (CLAUDE.md): the text stays, greyed with a spinner, until the
// server has the comment; only then does it clear.
import { useAddPostComment } from '@/client/posts'
import { useToast } from '@/components/Toast'
import { Text } from '@/components/ui/text/base-text'
import { useUserStore } from '@/lib/store/useUserStore'
import { forwardRef, useState } from 'react'
import { ActivityIndicator, TextInput, TouchableOpacity, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'
import { PostAvatar } from './PostAvatar'

const MAX = 1000

export const CommentBar = forwardRef<
  TextInput,
  {
    postId: string
    /** After the server has the comment (e.g. scroll to it). */ onSent?: () => void
  }
>(function CommentBar({ postId, onSent }, ref) {
  const profile = useUserStore((s) => s.profile)
  const add = useAddPostComment(postId)
  const { showToast } = useToast()
  const [body, setBody] = useState('')
  const trimmed = body.trim()
  const canSend = trimmed.length > 0 && body.length <= MAX && !add.isPending

  const send = () => {
    if (!canSend) return
    add.mutate(trimmed, {
      onSuccess: () => {
        setBody('')
        onSent?.()
      },
      onError: () => showToast({ title: "Couldn't post comment", message: 'Please try again.' }),
    })
  }

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: 10,
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderTopWidth: 1,
        borderColor: Colors.rgba(Colors.$outlineNeutral, 0.3),
        backgroundColor: Colors.$backgroundDefault,
      }}
    >
      <PostAvatar
        size={32}
        url={profile?.avatar_url}
        name={profile?.display_name || profile?.username}
      />
      <View
        style={{
          flex: 1,
          flexDirection: 'row',
          alignItems: 'flex-end',
          minHeight: 38,
          paddingLeft: 14,
          paddingRight: 6,
          borderRadius: 19,
          borderWidth: 1,
          borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
          backgroundColor: Colors.$backgroundElevated,
        }}
      >
        <TextInput
          ref={ref}
          value={body}
          onChangeText={setBody}
          editable={!add.isPending}
          placeholder="Add a comment…"
          placeholderTextColor={Colors.$textNeutralLight}
          multiline
          maxLength={MAX + 50}
          accessibilityLabel="Add a comment"
          testID="comment-input"
          style={{
            flex: 1,
            fontSize: 15,
            lineHeight: 20,
            paddingTop: 9,
            paddingBottom: 9,
            maxHeight: 110,
            color: add.isPending ? Colors.$textNeutral : Colors.$textDefault,
          }}
        />
        <TouchableOpacity
          onPress={send}
          disabled={!canSend}
          accessibilityRole="button"
          accessibilityLabel="Post comment"
          testID="comment-send"
          accessibilityState={{ disabled: !canSend, busy: add.isPending }}
          style={{ height: 36, paddingHorizontal: 8, justifyContent: 'center' }}
        >
          {add.isPending ? (
            <ActivityIndicator size="small" color={Colors.$iconNeutral} />
          ) : (
            <Text
              style={{
                fontFamily: 'Montserrat_600SemiBold',
                fontSize: 15,
                color: canSend ? Colors.$textPrimary : Colors.$textDisabled,
              }}
            >
              Post
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  )
})
