import {
  carrierLabel,
  normalizeTracking,
  shipmentError,
  timelineSteps,
} from '@/client/transactions/tracking'

describe('tracking input', () => {
  it('normalises like the server', () => {
    expect(normalizeTracking(' 1234 5678-9012 3456 ')).toBe('1234567890123456')
    expect(normalizeTracking('1z999aa1')).toBe('1Z999AA1')
  })

  it('tracking is optional', () => {
    expect(shipmentError(null, '')).toBeNull()
    expect(shipmentError('other', '  ')).toBeNull()
  })

  it('needs a carrier for a tracking number', () => {
    expect(shipmentError(null, '1234567890')).toBe('Choose a carrier for the tracking number')
  })

  it('rejects malformed numbers', () => {
    expect(shipmentError('ups', '12#4')).toBe("That tracking number doesn't look right")
    expect(shipmentError('ups', '12345')).toBe("That tracking number doesn't look right")
    expect(shipmentError('ups', '1Z999AA10123456784')).toBeNull()
  })

  it('labels carriers', () => {
    expect(carrierLabel('canada_post')).toBe('Canada Post')
    expect(carrierLabel(null)).toBeNull()
    expect(carrierLabel('pigeon')).toBeNull()
  })
})

describe('timelineSteps', () => {
  const base = {
    created_at: '2026-12-01T10:00:00Z',
    shipped_at: null,
    delivered_at: null,
    completed_at: null,
  }
  const states = (tx: Parameters<typeof timelineSteps>[0]) => timelineSteps(tx).map((s) => s.state)

  it('pending: accepted, waiting on shipping', () => {
    expect(states({ ...base, status: 'pending' })).toEqual([
      'done',
      'current',
      'upcoming',
      'upcoming',
    ])
  })

  it('shipped: waiting on delivery', () => {
    expect(states({ ...base, status: 'shipped', shipped_at: '2026-12-02T10:00:00Z' })).toEqual([
      'done',
      'done',
      'current',
      'upcoming',
    ])
  })

  it('delivered: waiting on completion', () => {
    expect(states({ ...base, status: 'delivered' })).toEqual(['done', 'done', 'done', 'current'])
  })

  it('completed without a delivered date: all done, Delivered has no date', () => {
    const steps = timelineSteps({
      ...base,
      status: 'completed',
      shipped_at: '2026-12-02T10:00:00Z',
      completed_at: '2026-12-05T10:00:00Z',
    })
    expect(steps.map((s) => s.state)).toEqual(['done', 'done', 'done', 'done'])
    expect(steps[2].at).toBeNull()
    expect(steps[3].at).toBe('2026-12-05T10:00:00Z')
  })
})
