// ITS-103: warm each tab's first screen of data once someone is signed in, so the first visit
// to a tab paints from cache instead of a skeleton.
//
// Every entry reuses the exact query options the tab's own hook uses (same key, same fetch), so
// TanStack Query shares one cache entry and dedupes a request that's still in flight when the
// person opens the tab. The tabs' hooks stay the source of truth: they refetch as usual when
// their data is stale, and a failed prefetch is simply ignored.

import { userCollectionsQueryFn, userCollectionsQueryKey } from '@/client/collections/query'
import {
  marketplaceSectionsQueryOptions,
  publicStorefrontsQueryOptions,
} from '@/client/marketplace'
import { notificationsQueryOptions } from '@/client/notifications'
import { myOffersQueryOptions } from '@/client/offers'
import { myTransactionsQueryOptions } from '@/client/transactions'
import type { QueryClient } from '@tanstack/react-query'

/** The first-layer queries, one per tab. Exported for tests. */
export function tabPrefetches(qc: QueryClient): (() => Promise<unknown>)[] {
  return [
    // Collection: the overview page it opens on.
    () =>
      qc.prefetchQuery({
        queryKey: userCollectionsQueryKey(false),
        queryFn: userCollectionsQueryFn(false),
      }),
    // Marketplace: the landing sections and storefront row.
    () => qc.prefetchQuery(marketplaceSectionsQueryOptions()),
    () => qc.prefetchQuery(publicStorefrontsQueryOptions()),
    // Offers: inbox (as seller) and sent (as buyer).
    () => qc.prefetchQuery(myOffersQueryOptions('seller')),
    () => qc.prefetchQuery(myOffersQueryOptions('buyer')),
    // Trades / transactions.
    () => qc.prefetchQuery(myTransactionsQueryOptions('buyer')),
    () => qc.prefetchQuery(myTransactionsQueryOptions('seller')),
    // Notifications: the unread list it opens on.
    () => qc.prefetchQuery(notificationsQueryOptions({ unread: true })),
  ]
}

/** Runs every tab prefetch in the background. Never throws. */
export async function prefetchTabData(qc: QueryClient): Promise<void> {
  // prefetchQuery already swallows fetch errors; the catch covers anything thrown synchronously.
  await Promise.allSettled(
    tabPrefetches(qc).map((run) => {
      try {
        return run()
      } catch (e) {
        return Promise.reject(e)
      }
    })
  )
}
