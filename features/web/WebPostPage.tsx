// Public web page for a post (ITS-158): where shared links land. Anyone can view it; liking
// and commenting ask signed-out visitors to sign in. Layout follows the app's post screen
// (features/posts/components/PostView.tsx), in a centred column under the web nav.
import { usePost } from '@/client/posts'
import { GradientBackground } from '@/components/Background'
import { Text } from '@/components/ui/text/base-text'
import { CommentBar } from '@/features/posts/components/CommentBar'
import { PostView } from '@/features/posts/components/PostView'
import { useRef, useState } from 'react'
import {
  ActivityIndicator,
  ScrollView,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native'
import { Colors } from 'react-native-ui-lib'
import { AuthModal } from './AuthModal'
import { useWebUser } from './hooks/useWebUser'
import { NAV_CLEARANCE, NAV_TOP } from './layout-constants'
import { WebNav } from './WebNav'

const COLUMN = 600

export default function WebPostPage({ postId }: { postId: string }) {
  const { data: post, isPending } = usePost(postId)
  const currentUser = useWebUser()
  const [showAuthModal, setShowAuthModal] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const { width } = useWindowDimensions()
  const column = Math.min(COLUMN, width - 32)
  const commentInput = useRef<TextInput>(null)
  const viewerId = currentUser?.user_id ?? null

  return (
    <GradientBackground style={{ flex: 1 }}>
      <WebNav
        currentUser={currentUser}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSignInPress={() => setShowAuthModal(true)}
      />
      {showAuthModal && <AuthModal onClose={() => setShowAuthModal(false)} />}

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingTop: NAV_CLEARANCE + NAV_TOP + 16,
          paddingBottom: 64,
          alignItems: 'center',
        }}
      >
        <View
          style={{
            width: column,
            paddingTop: 16,
            borderRadius: 20,
            overflow: 'hidden',
            borderWidth: 1,
            borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
            backgroundColor: Colors.$backgroundDefault,
          }}
        >
          {isPending ? (
            <ActivityIndicator color={Colors.$iconNeutral} style={{ margin: 48 }} />
          ) : !post ? (
            <Text style={{ textAlign: 'center', margin: 48, color: Colors.$textNeutral }}>
              {"This post isn't available anymore."}
            </Text>
          ) : (
            <>
              <PostView
                post={post}
                width={column - 2}
                viewerId={viewerId}
                onCommentPress={() => commentInput.current?.focus()}
                onSignInRequired={() => setShowAuthModal(true)}
              />
              <View style={{ marginTop: 16 }}>
                {viewerId ? (
                  <CommentBar ref={commentInput} postId={post.id} />
                ) : (
                  <TouchableOpacity
                    onPress={() => setShowAuthModal(true)}
                    accessibilityRole="button"
                    style={{
                      margin: 16,
                      height: 44,
                      borderRadius: 999,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: Colors.$backgroundPrimaryHeavy,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: 'Montserrat_600SemiBold',
                        fontSize: 15,
                        color: Colors.$textOnFill,
                      }}
                    >
                      Sign in to like or comment
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </>
          )}
        </View>
      </ScrollView>
    </GradientBackground>
  )
}
