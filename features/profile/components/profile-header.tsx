import { useToast } from '@/components/Toast'
import { Badge } from '@/components/ui/badge'
import { StatCard } from '@/components/ui/stat-card'
import { ExpandableText, Text } from '@/components/ui/text'
import { useFollowCounts, useToggleSellerFollow } from '@/features/users/client/follow'
import { UserContact } from '@/features/users/components/UserAvatars'
import { useUserStore } from '@/lib/store/useUserStore'
import { Check, LucideIcon, MapPin, Pencil, Share2, Star, TrendingUp } from 'lucide-react-native'
import React, { ReactNode, useMemo, useState } from 'react'
import { FlatList, Platform, Share as RNShare, TouchableOpacity, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'
import { useRouter } from 'expo-router'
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

  const isOwnProfile = !!authUser?.id && authUser.id === user?.user_id

  // Follow sits beside the name on other people's profiles (ITS-155, ITS-230).
  const { data: counts } = useFollowCounts(user?.user_id)
  const toggleFollow = useToggleSellerFollow()
  const isFollowing = counts?.isFollowing ?? false
  const canFollow = !!authUser?.id && !!user?.user_id && !isOwnProfile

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
  const { user: authUser } = useUserStore()
  const isOwnProfile = !!authUser?.id && authUser.id === user?.user_id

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
      {isOwnProfile ? <OwnProfileActions username={user?.username} /> : null}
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

/**
 * Edit profile (filled) and Share (outlined) under your own stats, as in the adjusted Master File
 * mockup (ITS-169/170). Share sends your storefront link; it was the only item in the old … menu.
 */
function OwnProfileActions({ username }: { username?: string | null }) {
  const router = useRouter()
  const { showToast } = useToast()
  const storefrontUrl = username ? `${WEB_ORIGIN}/storefront/${username}` : null

  const share = async () => {
    if (!storefrontUrl) return
    if (Platform.OS === 'web') {
      await navigator.clipboard.writeText(storefrontUrl)
      showToast({ message: 'Link copied to clipboard!' })
    } else {
      await RNShare.share({ url: storefrontUrl, message: storefrontUrl })
    }
  }

  return (
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, width: '100%' }}>
      <ProfileActionButton
        filled
        icon={Pencil}
        label="Edit profile"
        onPress={() => router.push('/(tabs)/profile/edit')}
      />
      {storefrontUrl ? <ProfileActionButton icon={Share2} label="Share" onPress={share} /> : null}
    </View>
  )
}

function ProfileActionButton({
  icon: Icon,
  label,
  filled,
  onPress,
}: {
  icon: LucideIcon
  label: string
  filled?: boolean
  onPress: () => void
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{
        flex: 1,
        height: FOLLOW_BUTTON_HEIGHT,
        borderRadius: 999,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        borderWidth: filled ? 0 : 1,
        borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
        backgroundColor: filled
          ? Colors.$backgroundPrimaryHeavy
          : Colors.rgba(Colors.$backgroundDefault, 0.92),
      }}
    >
      <Icon size={16} color={filled ? Colors.$iconOnFill : Colors.$iconDefault} />
      <Text
        style={{
          fontFamily: 'Montserrat_600SemiBold',
          fontSize: 14,
          lineHeight: 18,
          includeFontPadding: false,
          color: filled ? Colors.$textOnFill : Colors.$textDefault,
        }}
      >
        {label}
      </Text>
    </TouchableOpacity>
  )
}
