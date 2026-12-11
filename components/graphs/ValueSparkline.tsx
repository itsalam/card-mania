// A condensed line chart for a headline card: no axes, no press state, one series. It marks
// the range's high, low and the value a week ago, but only where they differ meaningfully from
// the latest value, labelled with just a short price. Built on the same chart engine
// (victory-native on Skia), fonts and value formatting as PriceGraph, for places where the full
// interactive graph doesn't fit (the Home summary's Total Value card).

import { Circle, LinearGradient, Text as SkText, vec } from '@shopify/react-native-skia'
import React, { useMemo } from 'react'
import { View } from 'react-native'
import { Colors } from 'react-native-ui-lib'
import { Area, CartesianChart, Line } from 'victory-native'
import { fmtShortValue, SparkPoint, significantPoints } from './helpers'
import { useGraphFonts } from './hooks/useGraphFonts'

// Room above and below the line for the value labels.
const LABEL_ROOM = 16
const DOT_R = 3
// Inset of the first and last points, so their dots sit inside the chart.
const EDGE = 4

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
  /** Value labels. */
  labelColor: string
}) {
  const { label: labelFont } = useGraphFonts()
  const marked = useMemo(() => significantPoints(data), [data])

  const yDomain = useMemo<[number, number]>(() => {
    if (!data.length) return [0, 1]
    const ys = data.map((p) => p.y)
    const min = Math.min(...ys)
    const max = Math.max(...ys)
    // A flat line sits in the middle rather than on the floor.
    return min === max ? [min - Math.max(1, min * 0.1), max + Math.max(1, max * 0.1)] : [min, max]
  }, [data])

  if (data.length < 2 || !labelFont) return <View style={{ height }} />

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
        domainPadding={{
          top: marked.length ? LABEL_ROOM : DOT_R + 2,
          bottom: marked.length ? LABEL_ROOM : DOT_R + 2,
          left: EDGE,
          right: EDGE,
        }}
        // No axes: victory-native draws y grid lines unless they're told to be invisible.
        yAxis={[{ lineColor: 'transparent', tickCount: 0 }]}
      >
        {({ points, chartBounds }) => {
          const pts = points.y
          const mid = (chartBounds.top + chartBounds.bottom) / 2
          const last = pts[pts.length - 1]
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
              {marked.map((i) => {
                const p = pts[i]
                if (p?.y == null) return null
                const text = fmtShortValue(data[i].y)
                const w = labelFont.measureText(text).width
                // Below points in the lower half of the chart, above the rest.
                const below = p.y > mid
                const baseline = below ? p.y + DOT_R + 10 : p.y - DOT_R - 3
                const left = Math.min(
                  Math.max(p.x - w / 2, chartBounds.left),
                  chartBounds.right - w
                )
                return (
                  <React.Fragment key={i}>
                    <Circle cx={p.x} cy={p.y} r={DOT_R} color={color} />
                    <SkText x={left} y={baseline} text={text} font={labelFont} color={labelColor} />
                  </React.Fragment>
                )
              })}
              {last?.y != null ? (
                <>
                  <Circle cx={last.x} cy={last.y} r={DOT_R + 2} color={withAlpha(color, 0.3)} />
                  <Circle cx={last.x} cy={last.y} r={DOT_R} color={color} />
                </>
              ) : null}
            </>
          )
        }}
      </CartesianChart>
    </View>
  )
}

const withAlpha = (color: string, alpha: number) => Colors.rgba(color, alpha) ?? color
