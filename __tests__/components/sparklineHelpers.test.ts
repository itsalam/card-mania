import { fmtShortValue, significantPoints } from '@/components/graphs/helpers'

const DAY = 86_400_000

describe('fmtShortValue', () => {
  it('abbreviates as far as it can', () => {
    expect(fmtShortValue(7_100)).toBe('$71')
    expect(fmtShortValue(94_049)).toBe('$940')
    expect(fmtShortValue(130_650)).toBe('$1.3k')
    expect(fmtShortValue(1_306_500)).toBe('$13k')
    expect(fmtShortValue(130_650_000)).toBe('$1.3M')
    expect(fmtShortValue(450)).toBe('$4.5')
    expect(fmtShortValue(-130_650)).toBe('-$1.3k')
  })
})

describe('significantPoints', () => {
  const series = (ys: number[]) => ys.map((y, i) => ({ x: i * DAY, y }))

  it('marks the high and low only when they are far from the latest value', () => {
    // Low 7,100 is far below 130,650; the high is the latest point itself.
    expect(significantPoints(series([7_100, 7_100, 130_650, 130_650]))).toEqual([0])
  })
  it('skips points within the threshold of the latest value', () => {
    expect(significantPoints(series([100, 110, 95, 105]))).toEqual([])
  })
  it('marks the value a week ago when it moved enough since', () => {
    const ys = Array.from({ length: 10 }, (_, i) => (i < 2 ? 200 : 100))
    // Index 2 is the week-ago point (day 9 − 7); it's equal to now, so only the high (0) shows.
    expect(significantPoints(series(ys))).toEqual([0])
  })
  it('needs two points', () => {
    expect(significantPoints(series([100]))).toEqual([])
  })
})
