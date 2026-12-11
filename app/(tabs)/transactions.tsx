import { Redirect } from 'expo-router'

// The Trades tab merged into Trading (ITS-232). Kept as a hidden route so old links still land.
export default function TransactionsRedirect() {
  return <Redirect href="/(tabs)/offers?view=trades" />
}
