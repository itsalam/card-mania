import { Redirect } from 'expo-router'

// Transactions moved into the Trading page as Trades (ITS-234); old links land on that segment.
// `/transactions/<id>` detail pages are their own route and unchanged.
export default function TransactionsRedirect() {
  return <Redirect href="/trading?tab=trades" />
}
