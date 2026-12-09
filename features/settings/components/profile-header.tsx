import { Text } from '@/components/ui/text/base-text'
import { UserAvatar } from '@/features/users/components/UserAvatars'
import { useUserStore } from '@/lib/store/useUserStore'
import { useRouter } from 'expo-router'
import { ChevronRight } from 'lucide-react-native'
import { Alert, TouchableOpacity } from 'react-native'
import { Colors } from 'react-native-ui-lib'
import { View } from 'react-native'

/**
 * ITS-229: who's signed in, as one compact card that opens Edit Profile (Apple's Settings account
 * row; Believe's profile row over its settings list,
 * https://mobbin.com/screens/6c541d8e-d6a7-48ff-8609-78df2223e82b). Follower counts live on the
 * profile itself.
 */
export function AccountCard() {
  const { user, profile } = useUserStore()
  const router = useRouter()
  const displayName = profile?.display_name ?? profile?.username ?? 'CardMania User'
  const handle = profile?.username ?? user?.email?.split('@')[0] ?? 'username'

  return (
    <TouchableOpacity
      onPress={() => router.push('/(tabs)/profile/edit')}
      activeOpacity={0.6}
      accessibilityRole="button"
      accessibilityLabel={`${displayName}, edit profile`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 14,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
        backgroundColor: Colors.$backgroundElevated,
      }}
    >
      <UserAvatar size="lg" user={profile} fallbackId={user?.id} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          numberOfLines={1}
          style={{ fontFamily: 'Montserrat_600SemiBold', fontSize: 17, lineHeight: 22 }}
        >
          {displayName}
        </Text>
        <Text numberOfLines={1} style={{ fontSize: 14, color: Colors.$textNeutral }}>
          @{handle} · Edit profile
        </Text>
      </View>
      <ChevronRight size={18} color={Colors.$iconNeutral} />
    </TouchableOpacity>
  )
}

/** Asks before signing out, then leaves any open sheets. */
export function useConfirmSignOut() {
  const { signOut } = useUserStore()
  const router = useRouter()
  return () =>
    Alert.alert(
      'Sign out',
      'Are you sure you want to sign out?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign out',
          style: 'destructive',
          onPress: () => {
            signOut()
            if (router.canDismiss()) router.dismissAll()
          },
        },
      ],
      { cancelable: true }
    )
}
