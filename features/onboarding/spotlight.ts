import { SpotlightPadding, TargetMeasurement } from './types'

/** Expands a measured target by the step's spotlight padding, for the spotlight highlight only:
 *  the target's own layout is never touched. A number pads every side; an object pads each
 *  side on its own, and `x: 'full'` stretches the spotlight across the whole screen width. */
export function inflateMeasurement(
  m: TargetMeasurement,
  padding: SpotlightPadding | undefined,
  screenWidth: number
): TargetMeasurement {
  if (!padding) return m
  if (typeof padding === 'number') {
    return {
      x: m.x - padding,
      y: m.y - padding,
      width: m.width + padding * 2,
      height: m.height + padding * 2,
    }
  }
  const top = padding.top ?? 0
  const bottom = padding.bottom ?? 0
  const y = m.y - top
  const height = m.height + top + bottom
  if (padding.x === 'full') return { x: 0, y, width: screenWidth, height }
  const x = padding.x ?? 0
  return { x: m.x - x, y, width: m.width + x * 2, height }
}
