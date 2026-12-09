import { CheckoutScreen } from '@/features/checkout'
import { useLocalSearchParams } from 'expo-router'

/** Pay for an order (ITS-148): Buy Now, or an accepted offer. Native and web. */
export default function CheckoutRoute() {
  const { offerId } = useLocalSearchParams<{ offerId: string }>()
  return <CheckoutScreen offerId={offerId} />
}
