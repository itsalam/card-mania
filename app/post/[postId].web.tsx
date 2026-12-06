import WebPostPage from '@/features/web/WebPostPage'
import { useLocalSearchParams } from 'expo-router'

export default function PostWebRoute() {
  const { postId } = useLocalSearchParams<{ postId: string }>()
  return <WebPostPage postId={postId ?? ''} />
}
