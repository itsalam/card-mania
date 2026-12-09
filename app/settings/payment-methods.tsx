// Native: /settings/payment-methods (e.g. a shared web link) opens the screen in the profile tab.
import { Redirect } from 'expo-router'

export default function PaymentMethodsRoute() {
  return <Redirect href="/(tabs)/profile/payment-methods" />
}
