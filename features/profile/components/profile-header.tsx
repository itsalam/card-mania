import { useToast } from '@/components/Toast'
import { Badge } from '@/components/ui/badge'
import { StatCard } from '@/components/ui/stat-card'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ExpandableText, Text } from '@/components/ui/text'
import { useFollowCounts, useToggleSellerFollow } from '@/features/users/client/follow'
import { UserContact } from '@/features/users/components/UserAvatars'
import { useUserStore } from '@/lib/store/useUserStore'
import { Check, Ellipsis, LucideIcon, MapPin, Share2, Star, TrendingUp } from 'lucide-react-native'
import React, { ReactNode, useMemo, useState } from 'react'
import { FlatList, Platform, Share as RNShare, TouchableOpacity, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'
import { useUserProfilePage } from '../providers'
import { WEB_ORIGIN } from '@/lib/web-origin'
import { formatRating, reviewCountLabel, useUserReviewSummary } from '@/client/transactions/reviews'
import { ReviewsSheet } from './reviews-sheet'

// Matches the round … button beside it.
const FOLLOW_BUTTON_HEIGHT = 44

type Tag = {
  icon: LucideIcon
  label: string
  color?: string
  disabled?: boolean
  element?: ReactNode
}

export function ProfileHeader() {
  const user = useUserProfilePage((s) => s.user)
  const { user: authUser } = useUserStore()
  const { showToast } = useToast()

  const isOwnProfile = !!authUser?.id && authUser.id === user?.user_id
  const storefrontUrl = user?.username ? `${WEB_ORIGIN}/storefront/${user.username}` : null

  // Follow sits beside the name on other people's profiles (ITS-155, ITS-230).
  const { data: counts } = useFollowCounts(user?.user_id)
  const toggleFollow = useToggleSellerFollow()
  const isFollowing = counts?.isFollowing ?? false
  const canFollow = !!authUser?.id && !!user?.user_id && !isOwnProfile

  const handleShareStorefront = async () => {
    if (!storefrontUrl) return
    if (Platform.OS === 'web') {
      await navigator.clipboard.writeText(storefrontUrl)
      showToast({ message: 'Link copied to clipboard!' })
    } else {
      await RNShare.share({ url: storefrontUrl, message: storefrontUrl })
    }
  }

  return (
    <View
      style={{
        justifyContent: 'flex-start',
        alignItems: 'flex-start',
        paddingHorizontal: 20,
        paddingTop: 0,
        paddingBottom: 12,
        gap: 12,
      }}
    >
      <View
        style={{
          width: '100%',
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            width: '100%',
          }}
        >
          <View style={{ flex: 1, flexShrink: 1, minWidth: 0 }}>
            <UserContact size="xl" user={user} fallbackId={user?.user_id} />
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginLeft: 12 }}>
            {canFollow ? (
              <FollowButton
                following={isFollowing}
                username={user?.username}
                onPress={() => toggleFollow.mutate(user!.user_id!)}
              />
            ) : null}
            {/* Its only item is your own storefront, so other profiles get no empty menu. */}
            {isOwnProfile && storefrontUrl ? (
              <Popover>
                {/* The Button is the trigger itself: wrapped in another touchable, its own
                  TouchableOpacity took the tap and the menu never opened. */}
                <PopoverTrigger asChild>
                  <Button size={'icon'} accessibilityLabel="Profile options">
                    <Ellipsis size={22} color={Colors.$iconDefault} />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-64 p-2">
                  {/* Moved here from the page body (ITS-230). */}
                  <TouchableOpacity
                    onPress={handleShareStorefront}
                    accessibilityRole="button"
                    accessibilityLabel="Share your storefront"
                    style={{ padding: 8, flexDirection: 'row', alignItems: 'center', gap: 10 }}
                  >
                    <Share2 size={18} color={Colors.$iconDefault} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text>Share your storefront</Text>
                      <Text
                        variant="small"
                        numberOfLines={1}
                        ellipsizeMode="middle"
                        style={{ color: Colors.$textNeutral }}
                      >
                        {storefrontUrl.replace(/^https?:\/\//, '')}
                      </Text>
                    </View>
                  </TouchableOpacity>
                </PopoverContent>
              </Popover>
            ) : null}
          </View>
        </View>
      </View>
    </View>
  )
}

/**
 * A compact pill the height of the round … button, no shadow. Follow is a solid primary fill;
 * Following takes the app's tinted-pill look (the toggle/tab convention in CLAUDE.md) with a
 * check, like Depop's and Grailed's quieter "Following" state
 * (https://mobbin.com/screens/e55e259b-2727-45fb-b195-235e2f21890b,
 * https://mobbin.com/screens/a248174c-a130-491c-9a1d-f48d7aa384c5).
 */
function FollowButton({
  following,
  username,
  onPress,
}: {
  following: boolean
  username?: string | null
  onPress: () => void
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={{ selected: following }}
      accessibilityLabel={following ? `Following ${username ?? ''}. Tap to unfollow` : 'Follow'}
      style={{
        height: FOLLOW_BUTTON_HEIGHT,
        paddingHorizontal: 16,
        borderRadius: 999,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        borderWidth: 1,
        borderColor: following
          ? Colors.rgba(Colors.$outlineNeutral, 0.4)
          : Colors.$backgroundPrimaryHeavy,
        backgroundColor: following
          ? Colors.rgba(Colors.$backgroundPrimaryHeavy, 0.15)
          : Colors.$backgroundPrimaryHeavy,
      }}
    >
      {following ? <Check size={16} color={Colors.$iconDefault} /> : null}
      {/* An explicit line height keeps Montserrat's glyphs centred. */}
      <Text
        style={{
          fontFamily: 'Montserrat_600SemiBold',
          fontSize: 14,
          lineHeight: 18,
          includeFontPadding: false,
          color: following ? Colors.$textDefault : Colors.$textOnFill,
        }}
      >
        {following ? 'Following' : 'Follow'}
      </Text>
    </TouchableOpacity>
  )
}

export function SubHeader() {
  const user = useUserProfilePage((s) => s.user)

  const tags = useMemo(() => {
    const tags: Tag[] = [
      { label: 'Hobbyist', icon: Star, disabled: !user?.is_hobbyiest },
      { label: 'Trader', icon: TrendingUp, disabled: !user?.is_seller },
    ]
    return tags
  }, [user])

  // Counts and the Follow toggle (ITS-155). Design refs (Mobbin): counts beside one Follow
  // button in a bordered row, Vestiaire Collective
  // https://mobbin.com/screens/3c8a7e36-fcdc-4013-a6bc-02c195ce1e84; a followed seller's
  // button turns into an outlined "Following", Depop
  // https://mobbin.com/screens/e55e259b-2727-45fb-b195-235e2f21890b and Grailed
  // https://mobbin.com/screens/a248174c-a130-491c-9a1d-f48d7aa384c5.
  const { data: counts } = useFollowCounts(user?.user_id)

  // Rating from revealed reviews (ITS-153); tapping it opens the reviews sheet.
  const { data: reviewSummary } = useUserReviewSummary(user?.user_id ?? undefined)
  const [reviewsOpen, setReviewsOpen] = useState(false)
  const rating = formatRating(reviewSummary?.average)

  const stats: { label: string; value?: number | string; onPress?: () => void }[] = [
    { label: 'Followers', value: counts?.followers },
    { label: 'Following', value: counts?.following },
    {
      label: 'Rating',
      value: reviewSummary ? (rating ? `★ ${rating}` : 'New') : undefined,
      onPress: user?.user_id ? () => setReviewsOpen(true) : undefined,
    },
  ]

  return (
    <View
      style={{
        justifyContent: 'center',
        alignItems: 'flex-start',
        paddingHorizontal: 20,
        paddingBottom: 12,
      }}
    >
      {/* Same tiles as the home page's portfolio summary (ITS-230). */}
      <View style={{ width: '100%', flexDirection: 'row', gap: 8 }}>
        {stats.map(({ label, value, onPress }) => (
          <StatCard
            key={label}
            label={label}
            value={value ?? '–'}
            onPress={onPress}
            style={{ flex: 1 }}
            accessibilityLabel={
              onPress
                ? `${label} ${value ?? ''}, ${reviewCountLabel(reviewSummary?.count ?? 0)}. Show reviews`
                : undefined
            }
            testID={onPress ? 'profile-rating' : undefined}
          />
        ))}
      </View>
      <FlatList
        contentContainerStyle={{
          justifyContent: 'center',
          alignItems: 'stretch',
          gap: 8,
          paddingVertical: 12,
          marginLeft: 0,
        }}
        horizontal
        data={tags}
        renderItem={({ item }) => {
          const { label, element, icon, disabled } = item
          if (disabled) {
            return null
          }
          return (
            <Badge
              variant="square"
              label={label}
              icon={icon}
              leftElement={element}
              backgroundColor={Colors.$backgroundElevatedLight}
              containerStyle={{
                borderColor: Colors.$textNeutralLight,
                borderWidth: 1.5,
                opacity: 0.7,
                alignSelf: 'center',
              }}
            />
          )
        }}
      />
      {/* City-level only, and only when the user chose to show it (ITS-156). */}
      {user?.location ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
          <MapPin size={14} color={Colors.$iconNeutral} />
          <Text variant="small" style={{ color: Colors.$textNeutral, lineHeight: 18 }}>
            {user.location}
          </Text>
        </View>
      ) : null}
      {user?.bio ? (
        <ExpandableText
          minNumLines={2}
          style={{
            color: Colors.$textNeutralHeavy,
          }}
        >
          {user.bio}
        </ExpandableText>
      ) : null}

      {user?.user_id ? (
        <ReviewsSheet
          visible={reviewsOpen}
          onDismiss={() => setReviewsOpen(false)}
          userId={user.user_id}
          username={user.username}
        />
      ) : null}
    </View>
  )
}
