import { Redirect, useLocalSearchParams } from 'expo-router'

// The website's Trading page (ITS-234) is `/trading?tab=…`; in the app it's the Trading tab.
export default function TradingRoute() {
  const { tab } = useLocalSearchParams<{ tab?: string }>()
  return <Redirect href={tab === 'trades' ? '/(tabs)/offers?view=trades' : '/(tabs)/offers'} />
}
