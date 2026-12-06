import ProfilePageLayout from '@/features/profile'
import { tabsRecords, TabType } from '@/features/profile/providers'
import { useLocalSearchParams } from 'expo-router'

export default function UserProfilePage() {
  // `tab` and `collection` let search open a profile on a given collection (ITS-160).
  const { userId, tab, collection } = useLocalSearchParams<{
    userId: string
    tab?: string
    collection?: string
  }>()
  const initialTab = tab && tab in tabsRecords ? (tab as TabType) : undefined
  return (
    <ProfilePageLayout
      userId={userId}
      presentedAsModal
      initialTab={initialTab}
      focusCollectionId={collection}
    />
  )
}
