// ITS-179: in-app feedback and bug reports.
//
// Reports go to public.feedback through submit_feedback and are triaged in the admin console
// (docs/admin-console.md → Feedback). A screenshot, if attached, is uploaded first to the
// private `feedback` bucket under the sender's folder: feedback/{user_id}/{uuid}.jpg.

import { requireUser } from '@/lib/store/functions/helpers'
import { getSupabase } from '@/lib/store/client'
import { useMutation } from '@tanstack/react-query'
import { decode as decodeBase64 } from 'base64-arraybuffer'
import Constants from 'expo-constants'
import * as crypto from 'expo-crypto'
import * as Device from 'expo-device'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import type { ImagePickerAsset } from 'expo-image-picker'
import { Platform } from 'react-native'
import { create } from 'zustand'

export type FeedbackKind = 'bug' | 'idea' | 'other'

export const FEEDBACK_KINDS: { kind: FeedbackKind; label: string; placeholder: string }[] = [
  {
    kind: 'bug',
    label: 'Bug',
    placeholder: 'What happened, and what did you expect? Steps to repeat it help.',
  },
  { kind: 'idea', label: 'Idea', placeholder: 'What would make the app better for you?' },
  { kind: 'other', label: 'Other', placeholder: "Tell us what's on your mind." },
]

export const FEEDBACK_MESSAGE_MAX = 2000
const FEEDBACK_BUCKET = 'feedback'
const SCREENSHOT_MAX_SIDE = 1600

/** Opens the feedback sheet from anywhere (settings actions are plain functions). */
export const useFeedbackSheet = create<{
  visible: boolean
  kind: FeedbackKind
  open: (kind?: FeedbackKind) => void
  close: () => void
}>((set) => ({
  visible: false,
  kind: 'bug',
  open: (kind = 'bug') => set({ visible: true, kind }),
  close: () => set({ visible: false }),
}))

/** Device and app details sent with every report. No account details: the user id is on the
 *  row already. */
export function feedbackContext(): Record<string, string | number | null> {
  return {
    os: Platform.OS,
    os_version: Device.osVersion ?? String(Platform.Version ?? ''),
    device: Device.modelName ?? null,
    app_version: Constants.expoConfig?.version ?? null,
    build:
      (Platform.OS === 'ios'
        ? Constants.expoConfig?.ios?.buildNumber
        : Constants.expoConfig?.android?.versionCode?.toString()) ?? null,
  }
}

/** What a send error means for the person, from the RPC's own wording. */
export function feedbackErrorMessage(err: unknown): string {
  const msg = (err as { message?: string } | null)?.message ?? ''
  if (/Pick bug|Tell us what happened|2000 characters|a lot of feedback/i.test(msg)) return msg
  return 'Could not send your feedback. Please try again.'
}

/** Scales a screenshot down to SCREENSHOT_MAX_SIDE on its long side and saves it as JPEG. */
async function prepareScreenshot(asset: ImagePickerAsset) {
  let context = ImageManipulator.manipulate(asset.uri)
  const long = Math.max(asset.width, asset.height)
  if (long > SCREENSHOT_MAX_SIDE) {
    context = context.resize(
      asset.width >= asset.height ? { width: SCREENSHOT_MAX_SIDE } : { height: SCREENSHOT_MAX_SIDE }
    )
  }
  const rendered = await context.renderAsync()
  // base64 rather than fetch(uri).blob(), which uploads empty files on native (see photos.ts).
  return rendered.saveAsync({ compress: 0.8, format: SaveFormat.JPEG, base64: true })
}

async function uploadScreenshot(userId: string, asset: ImagePickerAsset) {
  const image = await prepareScreenshot(asset)
  if (!image.base64) throw new Error('Could not read the screenshot')
  const path = `${userId}/${crypto.randomUUID()}.jpg`
  const { error } = await getSupabase()
    .storage.from(FEEDBACK_BUCKET)
    .upload(path, decodeBase64(image.base64), { contentType: 'image/jpeg' })
  if (error) throw error
  return path
}

/**
 * Sends a report. A one-time commit: the sheet shows a pending state and closes only when the
 * server confirms (CLAUDE.md → Interaction patterns).
 */
export function useSubmitFeedback() {
  return useMutation({
    mutationFn: async (input: {
      kind: FeedbackKind
      message: string
      screenshot: ImagePickerAsset | null
    }) => {
      const user = await requireUser()
      const screenshotPath = input.screenshot
        ? await uploadScreenshot(user.id, input.screenshot)
        : null
      // Not in the generated types until CI regenerates them after deploy.
      const { data, error } = await (getSupabase() as any).rpc('submit_feedback', {
        p_kind: input.kind,
        p_message: input.message.trim(),
        p_screenshot_path: screenshotPath,
        p_context: feedbackContext(),
      })
      if (error) throw error
      return data as string
    },
  })
}
