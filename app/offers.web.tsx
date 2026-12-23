import { Redirect } from 'expo-router'

// Offers moved into the Trading page (ITS-234); old links land on its Offers segment.
export default function OffersRedirect() {
  return <Redirect href="/trading?tab=offers" />
}
