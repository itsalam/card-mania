import { act, renderHook } from '@testing-library/react-native'

const mockRpc = jest.fn(() => Promise.resolve({ error: null }))
jest.mock('@/lib/store/client', () => ({ getSupabase: () => ({ rpc: mockRpc }) }))
let mockUuid = 0
jest.mock('expo-crypto', () => ({ randomUUID: () => `run-${++mockUuid}` }))

import { errorSummary, useWorkflowRun } from '@/lib/analytics/workflow'

/** The events sent, as "run:event:step". */
const sent = () =>
  mockRpc.mock.calls.map(
    ([, args]: any) => `${args.p_run_id}:${args.p_event}:${args.p_step ?? '-'}`
  )

beforeEach(() => {
  mockRpc.mockClear()
  mockUuid = 0
})

describe('useWorkflowRun', () => {
  it('starts when active and abandons at the last step when closed without completing', async () => {
    const { result, rerender } = await renderHook(
      ({ active }: { active: boolean }) => useWorkflowRun('make_offer', active),
      { initialProps: { active: false } }
    )
    expect(sent()).toEqual([])

    await rerender({ active: true })
    await act(async () => {
      result.current.step('amount')
      result.current.step('amount') // same step twice in a row is sent once
    })
    await rerender({ active: false })

    expect(sent()).toEqual(['run-1:started:-', 'run-1:step:amount', 'run-1:abandoned:amount'])
    expect(mockRpc.mock.calls[0][0]).toBe('track_workflow_event')
  })

  it('a failed submit keeps the run open; completing stops the abandon', async () => {
    const { result, unmount } = await renderHook(() => useWorkflowRun('list_for_sale', true))
    await act(async () => {
      result.current.fail(new Error('Item is no longer listed'))
      result.current.complete({ quantity: 2 })
      result.current.step('after') // ignored once done
    })
    await unmount()

    expect(sent()).toEqual(['run-1:started:-', 'run-1:failed:submit', 'run-1:completed:submit'])
    const failed: any = mockRpc.mock.calls[1][1]
    expect(failed.p_meta).toEqual({ error: 'Item is no longer listed' })
    const completed: any = mockRpc.mock.calls[2][1]
    expect(completed.p_meta).toMatchObject({ quantity: 2 })
    expect(typeof completed.p_meta.ms).toBe('number')
  })

  it('each opening is a new run', async () => {
    const { rerender } = await renderHook(
      ({ active }: { active: boolean }) => useWorkflowRun('ship', active),
      { initialProps: { active: true } }
    )
    await rerender({ active: false })
    await rerender({ active: true })
    expect(sent()).toEqual(['run-1:started:-', 'run-1:abandoned:-', 'run-2:started:-'])
  })

  it('isComplete decides the ending for flows without a submit', async () => {
    let changed = false
    const { unmount } = await renderHook(() =>
      useWorkflowRun('add_item', true, { isComplete: () => changed })
    )
    changed = true
    await unmount()
    expect(sent()).toEqual(['run-1:started:-', 'run-1:completed:-'])
  })

  it('never throws when tracking fails', async () => {
    mockRpc.mockImplementationOnce(() => {
      throw new Error('offline')
    })
    await expect(renderHook(() => useWorkflowRun('checkout', true))).resolves.toBeDefined()
  })
})

describe('errorSummary', () => {
  it('keeps the message, trimmed to 200 characters', async () => {
    expect(errorSummary(new Error('boom'))).toBe('boom')
    expect(errorSummary({ message: 'x'.repeat(300) })).toHaveLength(200)
    expect(errorSummary('plain')).toBe('plain')
    expect(errorSummary(null)).toBe('Unknown error')
  })
})
