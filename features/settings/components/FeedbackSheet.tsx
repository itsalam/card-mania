// ITS-179: Send Feedback sheet (Settings → Help & Onboarding → Send Feedback).
//
// Design refs (Mobbin): a kind picked from chips, a description, an optional screenshot and a
// note on what's sent with it, then Submit, Muse "Report an issue"
// https://mobbin.com/screens/d0fc81f8-939b-47f1-a5d8-6c54d9f0a226; "Information about your
// device… will be automatically included", Meta Quest "Report a problem"
// https://mobbin.com/screens/26669085-bee0-4288-a2fb-7dd2f9f1e6b1; an optional photo slot
// with remove, Bevel "Report issue"
// https://mobbin.com/screens/d93983f1-268e-4656-ba9e-23a0885ced2e.

import {
  FEEDBACK_KINDS,
  FEEDBACK_MESSAGE_MAX,
  feedbackErrorMessage,
  useFeedbackSheet,
  useSubmitFeedback,
} from '@/client/feedback'
import { useToast } from '@/components/Toast'
import { Chip } from '@/components/ui/chip'
import { HeaderTitle } from '@/components/ui/header-title'
import { Modal } from '@/components/ui/modal'
import { SheetButton } from '@/components/ui/sheet-button'
import { Text } from '@/components/ui/text/base-text'
import * as ImagePicker from 'expo-image-picker'
import { ImagePlus, X } from 'lucide-react-native'
import React, { useEffect, useState } from 'react'
import { Image, TextInput, View } from 'react-native'
// ui-lib's TouchableOpacity: the sheet's drag gesture swallows Pressable taps
// (components/ui/sheet-button.tsx).
import { Colors, TouchableOpacity } from 'react-native-ui-lib'

export function FeedbackSheet() {
  const { visible, kind: initialKind, close } = useFeedbackSheet()
  const { showToast } = useToast()
  const submit = useSubmitFeedback()
  const [kind, setKind] = useState(initialKind)
  const [message, setMessage] = useState('')
  const [screenshot, setScreenshot] = useState<ImagePicker.ImagePickerAsset | null>(null)

  useEffect(() => {
    if (visible) {
      setKind(initialKind)
      submit.reset()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, initialKind])

  const busy = submit.isPending
  const canSend = message.trim().length > 0 && !busy
  const placeholder = FEEDBACK_KINDS.find((k) => k.kind === kind)?.placeholder

  const pickScreenshot = async () => {
    if (busy) return
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 })
    const asset = result.canceled ? null : result.assets[0]
    if (asset) setScreenshot(asset)
  }

  const onSend = () => {
    if (!canSend) return
    submit.mutate(
      { kind, message, screenshot },
      {
        onSuccess: () => {
          showToast({ title: 'Thanks for the feedback', message: 'The team will take a look.' })
          setMessage('')
          setScreenshot(null)
          close()
        },
        onError: (err) => showToast({ title: 'Error', message: feedbackErrorMessage(err) }),
      }
    )
  }

  return (
    <Modal visible={visible} onDismiss={close}>
      {/* Modal title: centred, caption above (CLAUDE.md → Screen headers). */}
      <HeaderTitle
        caption="Help us improve"
        title="Send Feedback"
        style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 14 }}
      />
      <View style={{ paddingHorizontal: 20, gap: 14, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {FEEDBACK_KINDS.map((k) => (
            <Chip
              key={k.kind}
              label={k.label}
              active={kind === k.kind}
              onPress={() => setKind(k.kind)}
              disabled={busy}
              inSheet
            />
          ))}
        </View>

        <View style={{ gap: 6 }}>
          <TextInput
            value={message}
            onChangeText={setMessage}
            multiline
            maxLength={FEEDBACK_MESSAGE_MAX}
            editable={!busy}
            placeholder={placeholder}
            placeholderTextColor={Colors.$textNeutralLight}
            accessibilityLabel="Feedback message"
            testID="feedback-message"
            style={{
              minHeight: 120,
              padding: 12,
              fontSize: 15,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
              backgroundColor: Colors.$backgroundElevated,
              color: Colors.$textDefault,
              textAlignVertical: 'top',
            }}
          />
          <Text style={{ fontSize: 12, color: Colors.$textNeutralLight, alignSelf: 'flex-end' }}>
            {message.length}/{FEEDBACK_MESSAGE_MAX}
          </Text>
        </View>

        {screenshot ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Image
              source={{ uri: screenshot.uri }}
              style={{
                width: 56,
                height: 96,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: Colors.rgba(Colors.$outlineNeutral, 0.4),
              }}
            />
            <Text style={{ flex: 1, fontSize: 14, color: Colors.$textNeutral }}>
              Screenshot attached
            </Text>
            <TouchableOpacity
              onPress={() => setScreenshot(null)}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Remove screenshot"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={20} color={Colors.$iconNeutral} />
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            onPress={pickScreenshot}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="Attach a screenshot"
            testID="feedback-attach"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              paddingVertical: 12,
              paddingHorizontal: 14,
              borderRadius: 14,
              borderWidth: 1,
              borderStyle: 'dashed',
              borderColor: Colors.rgba(Colors.$outlineNeutral, 0.6),
            }}
          >
            <ImagePlus size={18} color={Colors.$iconDefault} />
            <Text style={{ fontSize: 15 }}>Attach a screenshot (optional)</Text>
          </TouchableOpacity>
        )}

        <Text style={{ fontSize: 13, color: Colors.$textNeutral }}>
          Your device model, OS and app version are sent with this so we can reproduce it. Only the
          team can see your screenshot.
        </Text>

        <SheetButton
          label={busy ? 'Sending…' : 'Send Feedback'}
          variant="primary"
          disabled={!canSend}
          onPress={onSend}
        />
      </View>
    </Modal>
  )
}
