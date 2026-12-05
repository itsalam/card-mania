// New post (ITS-157): photos, a caption, and optionally a card from your collection.
//
// Design refs (Mobbin):
// - Nextdoor composer: ✕ on the left, a filled Post pill on the right, the attached item as a
//   bordered card under the text, photo / attach buttons along the bottom:
//   https://mobbin.com/screens/465bcf0a-4a4f-4111-a4c2-d1ad20c47167
// - Bluesky composer: picked photos shown as rounded thumbnails, each with its own ✕:
//   https://mobbin.com/screens/4169c149-1194-415f-89d3-a2c9e3ac04ff
// - YouTube Create post: the author's avatar and name above a "What's on your mind?" field:
//   https://mobbin.com/screens/8cce4282-af7d-401e-97ef-71c21b426645
//
// Posting is a one-time commit (CLAUDE.md): the Post pill flips to "Posting…" and the screen
// locks the moment it's tapped, but it only closes once the server has the post.
import {
  MAX_CAPTION_LENGTH,
  MAX_POST_PHOTOS,
  PostableItem,
  useCreatePost,
  usePostableItem,
} from '@/client/posts'
import { useToast } from '@/components/Toast'
import { HeaderTitle } from '@/components/ui/header-title'
import { Text } from '@/components/ui/text/base-text'
import { useUserStore } from '@/lib/store/useUserStore'
import { Image } from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { ImagePlus, Layers, Plus, X } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { KeyboardAvoidingView } from 'react-native-keyboard-controller'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Colors } from 'react-native-ui-lib'
import { CardAttachment } from './components/CardAttachment'
import { CardPickerSheet } from './components/CardPickerSheet'
import { PostAvatar } from './components/PostAvatar'

const THUMB = 88

export function PostComposer() {
  const router = useRouter()
  const { itemId } = useLocalSearchParams<{ itemId?: string }>()
  const profile = useUserStore((s) => s.profile)
  const { showToast } = useToast()
  const createPost = useCreatePost()

  const [caption, setCaption] = useState('')
  const [photos, setPhotos] = useState<ImagePicker.ImagePickerAsset[]>([])
  const [item, setItem] = useState<PostableItem | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)

  // Opened from a card's menu: start with that card attached.
  const { data: initialItem } = usePostableItem(itemId)
  useEffect(() => {
    if (initialItem) setItem(initialItem)
  }, [initialItem])

  const posting = createPost.isPending
  const overLimit = caption.length > MAX_CAPTION_LENGTH
  const canPost = !posting && !overLimit && (photos.length > 0 || Boolean(item))
  const dirty = caption.trim().length > 0 || photos.length > 0 || Boolean(item)

  const close = () => {
    if (posting) return
    if (!dirty) return router.back()
    Alert.alert('Discard this post?', "You'll lose the photos and caption.", [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => router.back() },
    ])
  }

  const addPhotos = async () => {
    if (posting) return
    const room = MAX_POST_PHOTOS - photos.length
    if (room <= 0) return
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: room,
      orderedSelection: true,
      quality: 1,
    })
    if (result.canceled) return
    setPhotos((prev) => [...prev, ...result.assets].slice(0, MAX_POST_PHOTOS))
  }

  const submit = () => {
    if (!canPost) return
    createPost.mutate(
      { caption: caption.trim(), photos, collectionItemId: item?.collection_item_id },
      {
        onSuccess: () => {
          showToast({ title: 'Posted', message: 'Your post is on your profile.' })
          router.back()
        },
        onError: (error) =>
          showToast({
            title: "Couldn't post",
            message: error instanceof Error && error.message ? error.message : 'Please try again.',
          }),
      }
    )
  }

  const name = profile?.display_name || (profile?.username ? `@${profile.username}` : 'You')

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Colors.$backgroundDefault }}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={close}
          disabled={posting}
          style={{ padding: 4, width: 76 }}
          accessibilityRole="button"
          accessibilityLabel="Close"
        >
          <X size={24} color={Colors.$iconDefault} />
        </TouchableOpacity>
        <HeaderTitle style={{ flex: 1 }} caption="Your profile" title="New post" />
        <TouchableOpacity
          onPress={submit}
          disabled={!canPost}
          accessibilityRole="button"
          accessibilityState={{ disabled: !canPost, busy: posting }}
          style={[
            styles.postButton,
            {
              backgroundColor: canPost
                ? Colors.$backgroundPrimaryHeavy
                : Colors.rgba(Colors.$backgroundPrimaryHeavy, posting ? 0.6 : 0.3),
            },
          ]}
        >
          {posting ? <ActivityIndicator size="small" color={Colors.$iconOnFill} /> : null}
          <Text style={[styles.postText, { color: Colors.$textOnFill }]}>
            {posting ? 'Posting' : 'Post'}
          </Text>
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, gap: 16 }}
          pointerEvents={posting ? 'none' : 'auto'}
          style={{ opacity: posting ? 0.6 : 1 }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <PostAvatar
              size={36}
              url={profile?.avatar_url}
              name={profile?.display_name || profile?.username}
            />
            <Text style={styles.author}>{name}</Text>
          </View>

          <TextInput
            value={caption}
            onChangeText={setCaption}
            placeholder={item ? 'Say something about this card…' : 'Write a caption…'}
            placeholderTextColor={Colors.$textNeutralLight}
            multiline
            autoFocus={!itemId}
            accessibilityLabel="Caption"
            style={[styles.caption, { color: Colors.$textDefault }]}
          />
          {caption.length > MAX_CAPTION_LENGTH - 200 ? (
            <Text
              style={{
                alignSelf: 'flex-end',
                fontSize: 12,
                color: overLimit ? Colors.$textDanger : Colors.$textNeutral,
              }}
            >
              {caption.length}/{MAX_CAPTION_LENGTH}
            </Text>
          ) : null}

          {photos.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {photos.map((p, i) => (
                  <View key={`${p.uri}-${i}`} style={styles.thumb}>
                    <Image
                      source={{ uri: p.uri }}
                      style={StyleSheet.absoluteFill}
                      contentFit="cover"
                    />
                    <TouchableOpacity
                      onPress={() => setPhotos((prev) => prev.filter((_, j) => j !== i))}
                      hitSlop={8}
                      accessibilityLabel={`Remove photo ${i + 1}`}
                      style={[
                        styles.thumbRemove,
                        { backgroundColor: Colors.rgba(Colors.$backgroundDefault, 0.85) },
                      ]}
                    >
                      <X size={14} color={Colors.$iconDefault} />
                    </TouchableOpacity>
                  </View>
                ))}
                {photos.length < MAX_POST_PHOTOS ? (
                  <TouchableOpacity
                    onPress={addPhotos}
                    accessibilityLabel="Add more photos"
                    style={[
                      styles.thumb,
                      styles.addTile,
                      { borderColor: Colors.rgba(Colors.$outlineNeutral, 0.6) },
                    ]}
                  >
                    <Plus size={22} color={Colors.$iconNeutral} />
                  </TouchableOpacity>
                ) : null}
              </View>
            </ScrollView>
          ) : null}

          {item ? <CardAttachment card={item} onRemove={() => setItem(null)} /> : null}
        </ScrollView>

        <View style={[styles.toolbar, { borderColor: Colors.rgba(Colors.$outlineNeutral, 0.3) }]}>
          <ToolbarButton
            icon={ImagePlus}
            label={photos.length ? `Photos ${photos.length}/${MAX_POST_PHOTOS}` : 'Photos'}
            onPress={addPhotos}
            disabled={posting || photos.length >= MAX_POST_PHOTOS}
          />
          <ToolbarButton
            icon={Layers}
            label={item ? 'Change card' : 'Attach a card'}
            onPress={() => setPickerOpen(true)}
            disabled={posting}
          />
        </View>
      </KeyboardAvoidingView>

      <CardPickerSheet
        visible={pickerOpen}
        onDismiss={() => setPickerOpen(false)}
        onPick={(picked) => {
          setItem(picked)
          setPickerOpen(false)
        }}
      />
    </SafeAreaView>
  )
}

function ToolbarButton({
  icon: Icon,
  label,
  onPress,
  disabled,
}: {
  icon: typeof ImagePlus
  label: string
  onPress: () => void
  disabled?: boolean
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={[
        styles.toolButton,
        {
          opacity: disabled ? 0.45 : 1,
          borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
          backgroundColor: Colors.$backgroundElevated,
        },
      ]}
    >
      <Icon size={18} color={Colors.$iconDefault} />
      <Text style={styles.toolText}>{label}</Text>
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  postButton: {
    width: 76,
    height: 34,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  postText: { fontFamily: 'Montserrat_600SemiBold', fontSize: 14, lineHeight: 18 },
  author: { fontFamily: 'Montserrat_600SemiBold', fontSize: 15 },
  caption: { fontSize: 17, lineHeight: 23, minHeight: 96, textAlignVertical: 'top' },
  thumb: { width: THUMB, height: THUMB, borderRadius: 12, overflow: 'hidden' },
  thumbRemove: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addTile: {
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolbar: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  toolButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 999,
    borderWidth: 1,
  },
  toolText: { fontFamily: 'Montserrat_600SemiBold', fontSize: 14 },
})
