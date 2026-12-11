// A small line chart for a headline card: no axes, no press state, one series, with the
// range's high and low, the value a week ago and the current value marked and labelled.
// Built on the same chart engine (victory-native on Skia), fonts and value formatting as
// PriceGraph, for places where the full interactive graph doesn't fit (ITS-232 follow-up: the
// Home summary's Total Value card).

import { LinearGradient, Circle, Text as SkText, vec } from '@shopify/react-native-skia'
import React, { useMemo } from 'react'
import { View } from 'react-native'
import { Colors } from 'react-native-ui-lib'
import { Area, CartesianChart, Line } from 'victory-native'
import { DAY_MS } from './constants'
import { formatCompactPrice } from '@/components/utils'
import { useGraphFonts } from './hooks/useGraphFonts'

export type SparkPoint = { x: number; y: number }

type MarkerKind = 'high' | 'low' | 'weekAgo' | 'now'
const MARKER_LABEL: Record<MarkerKind, string> = {
  high: 'High',
  low: 'Low',
  weekAgo: '1W ago',
  now: 'Now',
}

// Room above and below the line for the marker labels.
const LABEL_ROOM = 22
const DOT_R = 3.5
// Inset of the first and last points, so their dots sit inside the card.
const EDGE = 6

/** Index of the point a week before the last one: the last point on or before that day. */
function weekAgoIndex(points: SparkPoint[]) {
  const target = points[points.length - 1].x - 7 * DAY_MS
  let idx = -1
  for (let i = 0; i < points.length; i++) {
    if (points[i].x <= target) idx = i
    else break
  }
  return idx
}

/** Markers grouped by point, so two that land on the same point share one label. */
function markersFor(points: SparkPoint[]) {
  const byIndex = new Map<number, MarkerKind[]>()
  const add = (i: number, kind: MarkerKind) => {
    if (i < 0) return
    byIndex.set(i, [...(byIndex.get(i) ?? []), kind])
  }
  let hi = 0
  let lo = 0
  points.forEach((p, i) => {
    if (p.y > points[hi].y) hi = i
    if (p.y < points[lo].y) lo = i
  })
  const flat = points[hi].y === points[lo].y
  add(points.length - 1, 'now')
  add(weekAgoIndex(points), 'weekAgo')
  if (!flat) {
    add(hi, 'high')
    add(lo, 'low')
  }
  return { byIndex, hi, lo, flat }
}

export function ValueSparkline({
  data,
  height,
  color,
  labelColor,
}: {
  /** Oldest first; `x` in ms, `y` in cents. */
  data: SparkPoint[]
  height: number
  /** Line, dots and fill. */
  color: string
  /** Marker labels. */
  labelColor: string
}) {
  const { label: labelFont, price: valueFont } = useGraphFonts()
  const markers = useMemo(() => (data.length >= 2 ? markersFor(data) : null), [data])

  const yDomain = useMemo<[number, number]>(() => {
    if (!data.length) return [0, 1]
    const ys = data.map((p) => p.y)
    const min = Math.min(...ys)
    const max = Math.max(...ys)
    // A flat line sits in the middle rather than on the floor.
    return min === max ? [min - Math.max(1, min * 0.1), max + Math.max(1, max * 0.1)] : [min, max]
  }, [data])

  if (!markers || !labelFont || !valueFont) return <View style={{ height }} />

  return (
    <View
      style={{ height }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <CartesianChart
        data={data}
        xKey="x"
        yKeys={['y']}
        domain={{ y: yDomain }}
        domainPadding={{ top: LABEL_ROOM + 4, bottom: LABEL_ROOM + 4, left: EDGE, right: EDGE }}
        // No axes: victory-native draws y grid lines unless they're told to be invisible.
        yAxis={[{ lineColor: 'transparent', tickCount: 0 }]}
      >
        {({ points, chartBounds }) => {
          const pts = points.y
          return (
            <>
              <Area points={pts} y0={chartBounds.bottom} curveType="monotoneX">
                <LinearGradient
                  start={vec(0, chartBounds.top)}
                  end={vec(0, chartBounds.bottom)}
                  colors={[withAlpha(color, 0.28), withAlpha(color, 0)]}
                />
              </Area>
              <Line points={pts} color={color} strokeWidth={2} curveType="monotoneX" />
              {[...markers.byIndex.entries()].map(([i, kinds]) => {
                const p = pts[i]
                if (p?.y == null) return null
                const name = kinds.map((k) => MARKER_LABEL[k]).join(' · ')
                const value = formatCompactPrice(data[i].y)
                const nameW = labelFont.measureText(name).width
                const valueW = valueFont.measureText(value).width
                const gap = 4
                const w = nameW + gap + valueW
                // Below the line for the low point (unless it's also the high), above otherwise.
                const below = kinds.includes('low') && !kinds.includes('high')
                const baseline = below ? p.y + DOT_R + 14 : p.y - DOT_R - 6
                // Centred on the dot, kept inside the card.
                const left = Math.min(
                  Math.max(p.x - w / 2, chartBounds.left),
                  chartBounds.right - w
                )
                const hollow = kinds.includes('weekAgo') && kinds.length === 1
                return (
                  <React.Fragment key={i}>
                    <Circle cx={p.x} cy={p.y} r={DOT_R + 1.5} color={withAlpha(color, 0.3)} />
                    <Circle
                      cx={p.x}
                      cy={p.y}
                      r={DOT_R}
                      color={color}
                      style={hollow ? 'stroke' : 'fill'}
                      strokeWidth={1.5}
                    />
                    <SkText
                      x={left}
                      y={baseline}
                      text={name}
                      font={labelFont}
                      color={withAlpha(labelColor, 0.75)}
                    />
                    <SkText
                      x={left + nameW + gap}
                      y={baseline}
                      text={value}
                      font={valueFont}
                      color={labelColor}
                    />
                  </React.Fragment>
                )
              })}
            </>
          )
        }}
      </CartesianChart>
    </View>
  )
}

const withAlpha = (color: string, alpha: number) => Colors.rgba(color, alpha) ?? color
