// Native: /settings/addresses (e.g. a shared web link) opens the screen in the profile tab.
import { Redirect } from 'expo-router'

export default function AddressesRoute() {
  return <Redirect href="/(tabs)/profile/addresses" />
}
