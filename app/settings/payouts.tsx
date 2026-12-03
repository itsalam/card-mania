// Native: Stripe's return/refresh URLs (https://cardmania.info/settings/payouts?status=…) open
// here via links; hand off to the Payouts screen in the profile tab, keeping the status param.
import { Redirect, useLocalSearchParams } from 'expo-router'

export default function PayoutsRoute() {
  const { status } = useLocalSearchParams<{ status?: string }>()
  return (
    <Redirect href={{ pathname: '/(tabs)/profile/payouts', params: status ? { status } : {} }} />
  )
}
