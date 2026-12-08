import { renderHook } from '@testing-library/react-native'

import { useViewCollectionForUser } from '@/client/collections/query'
import { useMarketplaceSections, usePublicStorefronts } from '@/client/marketplace'
import { useNotifications } from '@/client/notifications'
import { useMyOffers } from '@/client/offers'
import { useMyTransactions } from '@/client/transactions'
import { getSupabase } from '@/lib/store/client'
import { prefetchTabData } from '@/lib/prefetch/tabs'
import { createWrapper } from '../test-utils'

jest.mock('@/lib/store/functions/helpers', () => ({
  ...jest.requireActual('@/lib/store/functions/helpers'),
  requireUser: jest.fn(async () => ({ id: 'user-1' })),
}))

const mockClient = getSupabase() as any

/** A PostgREST-style builder: every filter returns itself, awaiting it gives `result`. */
function builder(result: { data: unknown; error: unknown }) {
  const b: any = {}
  for (const m of ['select', 'eq', 'is', 'not', 'order', 'single']) b[m] = jest.fn(() => b)
  b.then = (ok: any, err: any) => Promise.resolve(result).then(ok, err)
  return b
}

beforeEach(() => {
  jest.clearAllMocks()
  mockClient.from.mockImplementation((table: string) =>
    builder({ data: [{ id: `${table}-1` }], error: null })
  )
  mockClient.rpc.mockImplementation(async (fn: string) => ({
    data: [{ id: `${fn}-1` }],
    error: null,
  }))
})

// Each tab's own hook, as the tab calls it.
const tabHooks: [string, () => { data: unknown; isFetching: boolean }][] = [
  ['collection', () => useViewCollectionForUser(false)],
  ['marketplace sections', () => useMarketplaceSections()],
  ['marketplace storefronts', () => usePublicStorefronts()],
  ['offers inbox', () => useMyOffers('seller')],
  ['offers sent', () => useMyOffers('buyer')],
  ['transactions (buyer)', () => useMyTransactions('buyer')],
  ['transactions (seller)', () => useMyTransactions('seller')],
  ['notifications', () => useNotifications({ unread: true })],
]

describe('prefetchTabData', () => {
  it('fills the exact cache entries each tab reads', async () => {
    const { client, wrapper } = createWrapper()
    await prefetchTabData(client)

    for (const [name, hook] of tabHooks) {
      const { result } = await renderHook(hook, { wrapper })
      // Painted from cache on mount: data is already there.
      expect([name, result.current.data]).toEqual([name, [expect.objectContaining({})]])
    }
  })

  it('a tab with fresh prefetched data does not fetch again', async () => {
    const { client, wrapper } = createWrapper()
    await prefetchTabData(client)
    const calls = mockClient.rpc.mock.calls.length
    // Marketplace queries have a 60s staleTime, so the tab reuses the prefetch outright.
    await renderHook(() => useMarketplaceSections(), { wrapper })
    await renderHook(() => usePublicStorefronts(), { wrapper })
    expect(mockClient.rpc.mock.calls.length).toBe(calls)
  })

  it('a tab opened while the prefetch is in flight shares the same request', async () => {
    const { client, wrapper } = createWrapper()
    const pending = prefetchTabData(client)
    await renderHook(() => useMyOffers('seller'), { wrapper })
    await pending
    const offerFetches = mockClient.from.mock.calls.filter(([t]: [string]) => t === 'offers')
    // One for seller, one for buyer; the tab's mount didn't add a third.
    expect(offerFetches).toHaveLength(2)
  })

  it('fails silently and leaves failed tabs empty for their own hooks to retry', async () => {
    mockClient.rpc.mockRejectedValue(new Error('offline'))
    mockClient.from.mockImplementation(() => builder({ data: null, error: new Error('500') }))
    const { client } = createWrapper()
    await expect(prefetchTabData(client)).resolves.toBeUndefined()
    expect(client.getQueryData(['offers', 'seller'])).toBeUndefined()
  })
})
