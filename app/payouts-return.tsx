// Native: if a link to the website's /payouts-return page opens the app directly, go to the
// Payouts screen, keeping the status param (ITS-149; the web page is payouts-return.web.tsx).
import { Redirect, useLocalSearchParams } from 'expo-router'

export default function PayoutsReturnRoute() {
  const { status } = useLocalSearchParams<{ status?: string }>()
  return (
    <Redirect href={{ pathname: '/(tabs)/profile/payouts', params: status ? { status } : {} }} />
  )
}
