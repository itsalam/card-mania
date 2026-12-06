// Small cross-platform helpers for the post screens: Alert.alert does nothing on web, and web
// has no share sheet everywhere.
import { postShareUrl } from '@/client/posts/format'
import { Alert, Platform, Share } from 'react-native'

/** Resolves true when the user confirms a destructive action. */
export function confirmDestructive(title: string, message: string, confirmLabel = 'Delete') {
  if (Platform.OS === 'web') {
    return Promise.resolve(window.confirm(`${title}\n\n${message}`))
  }
  return new Promise<boolean>((resolve) =>
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: confirmLabel, style: 'destructive', onPress: () => resolve(true) },
    ])
  )
}

/** Opens the share sheet for a post's public link. On web without a share sheet, copies it
 *  and resolves 'copied' so the caller can say so. */
export async function sharePost(postId: string): Promise<'shared' | 'copied' | 'dismissed'> {
  const url = postShareUrl(postId)
  if (Platform.OS === 'web') {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ url })
        return 'shared'
      } catch {
        return 'dismissed'
      }
    }
    await navigator.clipboard.writeText(url)
    return 'copied'
  }
  // iOS shares `url` (link preview); Android only reads `message`.
  const result = await Share.share(Platform.OS === 'ios' ? { url } : { message: url })
  return result.action === Share.dismissedAction ? 'dismissed' : 'shared'
}
