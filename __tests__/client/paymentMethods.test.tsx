const mockInvoke = jest.fn()
jest.mock('@/lib/store/client', () => ({
  getSupabase: () => ({ functions: { invoke: mockInvoke } }),
}))
jest.mock('@/lib/store/useUserStore', () => ({
  useUserStore: (pick: (s: unknown) => unknown) => pick({ user: { id: 'u1' } }),
}))

import {
  cardBrandLabel,
  cardExpiry,
  paymentMethodKeys,
  SavedCard,
  useRemoveCard,
} from '@/client/payments/methods'
import { act, renderHook, waitFor } from '@testing-library/react-native'
import { createWrapper } from '../test-utils'

describe('cardBrandLabel', () => {
  it.each([
    ['visa', 'Visa'],
    ['amex', 'American Express'],
    ['mastercard', 'Mastercard'],
    ['some_new_brand', 'Some New Brand'],
  ])('%s → %s', (brand, label) => expect(cardBrandLabel(brand)).toBe(label))
})

describe('cardExpiry', () => {
  it('pads the month and shortens the year', () => {
    expect(cardExpiry({ exp_month: 3, exp_year: 2030 })).toBe('03/30')
    expect(cardExpiry({ exp_month: 12, exp_year: 2105 })).toBe('12/05')
  })
})

describe('useRemoveCard', () => {
  const card = (id: string): SavedCard => ({
    id,
    brand: 'visa',
    last4: '4242',
    exp_month: 12,
    exp_year: 2030,
    expired: false,
  })
  const key = paymentMethodKeys.list('u1')

  async function setup() {
    const { client: qc, wrapper } = createWrapper()
    qc.setQueryData(key, [card('pm_a'), card('pm_b')])
    return { qc, ...(await renderHook(() => useRemoveCard(), { wrapper })) }
  }

  beforeEach(() => mockInvoke.mockReset())

  it('drops the card from the list before the server answers', async () => {
    let resolve!: (v: unknown) => void
    mockInvoke.mockReturnValue(new Promise((r) => (resolve = r)))
    const { qc, result } = await setup()
    await act(async () => result.current.mutate('pm_a'))
    await waitFor(() =>
      expect(qc.getQueryData<SavedCard[]>(key)?.map((c) => c.id)).toEqual(['pm_b'])
    )
    expect(mockInvoke).toHaveBeenCalledWith('payment-methods', {
      body: { action: 'remove', payment_method_id: 'pm_a' },
    })
    resolve({ data: { removed: 'pm_a' }, error: null })
  })

  it('puts the card back if removing fails', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: new Error('nope') })
    const { qc, result } = await setup()
    // The refetch after settling would call mockInvoke('list'); keep it from changing the data.
    qc.setQueryDefaults(key, { enabled: false })
    await act(async () => result.current.mutate('pm_a'))
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(qc.getQueryData<SavedCard[]>(key)?.map((c) => c.id)).toEqual(['pm_a', 'pm_b'])
  })
})
