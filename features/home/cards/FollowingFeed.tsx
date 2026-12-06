// Home → Feed → Following (ITS-159): posts from the people you follow, and your own, newest
// first, each with Like · Comment · Share and, when its card is for sale, Buy Now · Make Offer ·
// Trade. Sits under Wishlist Hits (home_feed_section_meta).
//
// Design refs (Mobbin):
// - Instagram home feed: full posts stacked, a short caption and "View all N comments":
//   https://mobbin.com/screens/daf08d43-f000-4927-a9ef-4846151d4443
// - LinkedIn feed post: the call-to-action strip under the photo:
//   https://mobbin.com/screens/65290bca-f933-4e6b-9795-00f54b81d98e
import { HomeFeedSectionConfig } from '@/client/home/sections'
import { useFollowingFeed } from '@/client/posts'
import { SectionFrameBottom, SectionFrameTop } from '@/components/content-card/SectionFrame'
import { SectionHeader } from '@/components/ui/section-header'
import { Text } from '@/components/ui/text/base-text'
import { PostView } from '@/features/posts/components/PostView'
import { useUserStore } from '@/lib/store/useUserStore'
import { useRouter } from 'expo-router'
import { Users } from 'lucide-react-native'
import { ActivityIndicator, TouchableOpacity, useWindowDimensions, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'
import { HOME_FEED_SECTION_ICONS } from '../sectionIcons'

const CARD_MARGIN = 12

export function useFollowingSection(config?: HomeFeedSectionConfig) {
  const viewerId = useUserStore((s) => s.user?.id)
  const feed = useFollowingFeed(viewerId, config?.result_limit ?? 10)
  const router = useRouter()
  const { width } = useWindowDimensions()
  const posts = feed.data?.pages.flat() ?? []
  const openPost = (id: string) => router.push(`/post/${id}` as never)

  const header = (
    <SectionFrameTop>
      <SectionHeader
        icon={(config && HOME_FEED_SECTION_ICONS[config.icon]) ?? Users}
        title={config?.title ?? 'Following'}
        isOpen={false}
        onToggle={() => {}}
        expandable={false}
      />
    </SectionFrameTop>
  )

  const body = (
    <SectionFrameBottom>
      {feed.isPending ? (
        <ActivityIndicator color={Colors.$iconNeutral} style={{ marginVertical: 32 }} />
      ) : !posts.length ? (
        <View style={{ alignItems: 'center', gap: 6, paddingVertical: 28, paddingHorizontal: 32 }}>
          <Text style={{ fontFamily: 'Montserrat_600SemiBold', fontSize: 16 }}>
            Nothing here yet
          </Text>
          <Text style={{ fontSize: 14, color: Colors.$textNeutral, textAlign: 'center' }}>
            Follow collectors to see their pulls, grails and listings here.
          </Text>
        </View>
      ) : (
        <View style={{ gap: 12, paddingTop: 12 }}>
          {posts.map((post) => (
            <View
              key={post.id}
              testID="feed-post"
              style={{
                marginHorizontal: CARD_MARGIN,
                paddingTop: 14,
                paddingBottom: 14,
                borderRadius: 20,
                overflow: 'hidden',
                borderWidth: 1,
                borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
                backgroundColor: Colors.rgba(Colors.$backgroundDefault, 0.92),
              }}
            >
              <PostView
                post={post}
                width={width - CARD_MARGIN * 2 - 2}
                viewerId={viewerId}
                compact
                onOpen={() => openPost(post.id)}
                onCommentPress={() => openPost(post.id)}
              />
            </View>
          ))}
          {feed.hasNextPage ? (
            <TouchableOpacity
              onPress={() => feed.fetchNextPage()}
              disabled={feed.isFetchingNextPage}
              accessibilityRole="button"
              style={{
                alignSelf: 'center',
                height: 40,
                paddingHorizontal: 20,
                borderRadius: 999,
                justifyContent: 'center',
                borderWidth: 1,
                borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
                backgroundColor: Colors.rgba(Colors.$backgroundDefault, 0.92),
              }}
            >
              {feed.isFetchingNextPage ? (
                <ActivityIndicator size="small" color={Colors.$iconNeutral} />
              ) : (
                <Text style={{ fontFamily: 'Montserrat_600SemiBold', fontSize: 14 }}>
                  Show more posts
                </Text>
              )}
            </TouchableOpacity>
          ) : null}
        </View>
      )}
    </SectionFrameBottom>
  )

  // Signed out there's no feed to show.
  return viewerId ? { header, body } : { header: null, body: null }
}
