import { inflateMeasurement } from '@/features/onboarding/spotlight'

const m = { x: 24, y: 300, width: 340, height: 200 }

describe('inflateMeasurement', () => {
  it('leaves the target alone without padding', () => {
    expect(inflateMeasurement(m, undefined, 402)).toBe(m)
  })
  it('pads every side with a number', () => {
    expect(inflateMeasurement(m, 10, 402)).toEqual({ x: 14, y: 290, width: 360, height: 220 })
  })
  it('pads each side on its own, and spans the screen with x: full', () => {
    expect(inflateMeasurement(m, { x: 'full', top: 6, bottom: 22 }, 402)).toEqual({
      x: 0,
      y: 294,
      width: 402,
      height: 228,
    })
    expect(inflateMeasurement(m, { x: 4, bottom: 10 }, 402)).toEqual({
      x: 20,
      y: 300,
      width: 348,
      height: 210,
    })
  })
})
