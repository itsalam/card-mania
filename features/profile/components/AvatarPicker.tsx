// Profile photo picker (ITS-156), used by Edit Profile and the onboarding wizard.
//
// Design refs (Mobbin):
// - Airbnb Edit Profile: a large centred photo with a camera "Edit" badge:
//   https://mobbin.com/screens/fbf48374-237b-41b6-b40a-31308d44c8ab
// - Partiful Edit Profile: the camera badge on the photo's lower right:
//   https://mobbin.com/screens/367b7fae-c7e8-47a0-8ee0-c6efe8883c3a
// - Cal AI Edit Profile: a "Change Photo" text action under the photo:
//   https://mobbin.com/screens/da7dc6de-3737-498d-b38a-f30ee9e437c3
//
// Uploading is a one-time commit, not a toggle: the picked photo shows straight away under a
// spinner, and only becomes the avatar once the upload succeeds.
import { useRemoveAvatar, useSetAvatar } from '@/client/profile/avatar'
import { useToast } from '@/components/Toast'
import { Text } from '@/components/ui/text/base-text'
import { useUserStore } from '@/lib/store/useUserStore'
import * as ImagePicker from 'expo-image-picker'
import { Camera } from 'lucide-react-native'
import { useState } from 'react'
import { ActivityIndicator, Image, StyleSheet, TouchableOpacity, View } from 'react-native'
import { Colors } from 'react-native-ui-lib'

const SIZE = 112

export function AvatarPicker({ fallbackName }: { fallbackName?: string }) {
  const profile = useUserStore((s) => s.profile)
  const setAvatar = useSetAvatar()
  const removeAvatar = useRemoveAvatar()
  const { showToast } = useToast()
  const [preview, setPreview] = useState<string | null>(null)

  const busy = setAvatar.isPending || removeAvatar.isPending
  const uri = preview ?? (removeAvatar.isPending ? null : profile?.avatar_url) ?? null
  const initial = (fallbackName || profile?.display_name || profile?.username || '?')
    .trim()
    .charAt(0)
    .toUpperCase()

  const pick = async () => {
    if (busy) return
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1,
    })
    const asset = result.canceled ? null : result.assets[0]
    if (!asset) return
    setPreview(asset.uri)
    setAvatar.mutate(asset, {
      onError: () => showToast({ title: "Couldn't update photo", message: 'Please try again.' }),
      onSettled: () => setPreview(null),
    })
  }

  const remove = () => {
    if (busy) return
    removeAvatar.mutate(undefined, {
      onError: () => showToast({ title: "Couldn't remove photo", message: 'Please try again.' }),
    })
  }

  return (
    <View style={styles.container}>
      <TouchableOpacity
        onPress={pick}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={uri ? 'Change profile photo' : 'Add profile photo'}
        accessibilityState={{ busy }}
      >
        <View style={styles.circle}>
          {uri ? (
            <Image source={{ uri }} style={styles.image} />
          ) : (
            <Text style={styles.initial}>{initial}</Text>
          )}
          {busy ? (
            <View style={[StyleSheet.absoluteFill, styles.busy]}>
              <ActivityIndicator color={Colors.$iconDefault} />
            </View>
          ) : null}
        </View>
        <View style={styles.badge}>
          <Camera size={16} color={Colors.$iconOnFill} />
        </View>
      </TouchableOpacity>

      <View style={styles.actions}>
        <TouchableOpacity onPress={pick} disabled={busy} hitSlop={8}>
          <Text style={[styles.action, busy && styles.disabled]}>
            {setAvatar.isPending ? 'Uploading…' : uri ? 'Change photo' : 'Add photo'}
          </Text>
        </TouchableOpacity>
        {profile?.avatar_url && !setAvatar.isPending ? (
          <TouchableOpacity
            onPress={remove}
            disabled={busy}
            hitSlop={8}
            accessibilityLabel="Remove profile photo"
          >
            <Text style={[styles.remove, busy && styles.disabled]}>
              {removeAvatar.isPending ? 'Removing…' : 'Remove'}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', gap: 12 },
  circle: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.$backgroundElevated,
    borderWidth: 1,
    borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
  },
  image: { width: SIZE, height: SIZE },
  initial: { fontFamily: 'Montserrat_600SemiBold', fontSize: 44, lineHeight: 52 },
  busy: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.rgba(Colors.$backgroundDefault, 0.5),
  },
  badge: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.$backgroundPrimaryHeavy,
    borderWidth: 2,
    borderColor: Colors.$backgroundDefault,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  action: { fontFamily: 'Montserrat_600SemiBold', fontSize: 15, color: Colors.$textPrimary },
  remove: { fontFamily: 'Montserrat_600SemiBold', fontSize: 15, color: Colors.$textDanger },
  disabled: { opacity: 0.5 },
})
