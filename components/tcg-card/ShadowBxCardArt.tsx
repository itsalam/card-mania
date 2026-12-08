// ITS-111: the ShadowBX card placeholder ("A1"), drawn in code instead of fetched.
//
// A white card with a 30% ShadowBX-purple frame and name band, a 10% art window tiled with the
// logo's isometric boxes, and the full-colour logo in the window. Shown wherever a card has no
// image; CardShimmer is the loading state that comes before it.
//
// These are brand colours, so they don't come from `Colors` and stay the same in light and dark
// mode (decided with the founder, 2026-12-08). The purple is configurable: BRAND.placeholderColor
// in constants/brand.ts (or EXPO_PUBLIC_PLACEHOLDER_COLOR). Source logo:
// assets/brand/shadowbx-logo.svg.

import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import Svg, { ClipPath, Defs, G, Path, Pattern, Polygon, Rect } from 'react-native-svg'
import { LinearGradient } from 'expo-linear-gradient'
import { placeholderPalette } from '@/constants/brand'

/** The placeholder's colours, logo included, from the configured brand colour (constants/brand.ts). */
const PALETTE = placeholderPalette()
const LOGO = {
  top: PALETTE.logoTop,
  left: PALETTE.logoLeft,
  right: PALETTE.logoRight,
  sliver: PALETTE.logoSliver,
  line: PALETTE.logoLine,
}
const WHITE = '#ffffff'

// The art is drawn on a 500×700 (5:7) canvas and scaled to the slot.
const VW = 500
const VH = 700

// The logo's paths, from its 4167×4167 artboard.
const LOGO_PATHS: { d: string; fill: string }[] = [
  {
    fill: LOGO.top,
    d: 'M2083.345,2083.325l-1485.268,-857.509l1485.268,-857.509l1485.245,857.509l-0.568,-0.318l-1484.677,857.191l0,0.636Z',
  },
  {
    fill: LOGO.right,
    d: 'M2083.345,3798.343l0,-1715.018l1485.245,-857.509l0,1715.018l-1485.245,857.509Z',
  },
  {
    fill: LOGO.left,
    d: 'M2092.045,3798.343l0,-1715.018l-1485.245,-857.509l0,1715.018l1485.245,857.509Z',
  },
  {
    fill: LOGO.sliver,
    d: 'M2083.345,2083.325l0,-0.636l1484.677,-857.191l0.568,0.318l-1485.245,857.509Z',
  },
  {
    fill: LOGO.line,
    d: 'M2083.345,3678.129l-1381.16,-797.425l0,-831.431l1329.095,767.349c16.401,9.472 34.301,13.97 51.974,13.97c35.96,0 70.965,-18.672 90.251,-52.065c28.759,-49.793 11.699,-113.49 -38.117,-142.225l-1433.203,-827.479l0,-522.902l1381.16,-797.379l1381.115,797.379l0,831.431l-1329.072,-767.327c-49.817,-28.758 -113.467,-11.698 -142.226,38.095c-28.758,49.817 -11.676,113.49 38.118,142.226l1433.18,827.456l0,522.902l-1381.115,797.425Zm1537.288,-2542.474l-1485.245,-857.509c-32.211,-18.604 -71.897,-18.604 -104.108,0l-1485.268,857.509c-32.211,18.582 -52.043,52.951 -52.043,90.16l0,1715.018c0,37.187 19.831,71.556 52.043,90.161l1485.268,857.532c16.105,9.291 34.074,13.948 52.065,13.948c17.969,0 35.937,-4.656 52.043,-13.948l1485.245,-857.532c32.211,-18.604 52.065,-52.974 52.065,-90.161l0,-1715.018c0,-37.209 -19.854,-71.578 -52.065,-90.16Z',
  },
]

// One isometric box (edge `s`) per pattern cell position, in the soft tints.
const BOX = 26
const BOX_W = BOX * Math.sqrt(3)
const BOX_FACES = { top: PALETTE.boxTop, left: PALETTE.boxLeft, right: PALETTE.boxRight }
const pts = (p: [number, number][]) =>
  p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
const PATTERN_BOXES = (
  [
    [0, 0],
    [BOX_W, 0],
    [BOX_W / 2, 1.5 * BOX],
    [0, 3 * BOX],
    [BOX_W, 3 * BOX],
  ] as [number, number][]
).flatMap(([cx, cy], i) => {
  const w = BOX_W / 2
  return [
    <Polygon
      key={`t${i}`}
      fill={BOX_FACES.top}
      points={pts([
        [cx, cy - BOX],
        [cx + w, cy - BOX / 2],
        [cx, cy],
        [cx - w, cy - BOX / 2],
      ])}
    />,
    <Polygon
      key={`l${i}`}
      fill={BOX_FACES.left}
      points={pts([
        [cx - w, cy - BOX / 2],
        [cx, cy],
        [cx, cy + BOX],
        [cx - w, cy + BOX / 2],
      ])}
    />,
    <Polygon
      key={`r${i}`}
      fill={BOX_FACES.right}
      points={pts([
        [cx, cy],
        [cx + w, cy - BOX / 2],
        [cx + w, cy + BOX / 2],
        [cx, cy + BOX],
      ])}
    />,
  ]
})

// The logo, centred in the art window at 230 units across.
const LOGO_SIZE = 230
const LOGO_SCALE = LOGO_SIZE / 3600
const LOGO_X = VW / 2 - 2083 * LOGO_SCALE
const LOGO_Y = 274 - 2083 * LOGO_SCALE

/**
 * The placeholder art at `width`×`height`. `radius` is the slot's corner radius, so the frame
 * follows the same curve as the container that clips it. `fill` sizes it to its parent instead
 * (for slots that resize, e.g. the detail hero); `width` still sets the corner scale.
 */
export function ShadowBxCardArt({
  width,
  height,
  radius,
  fill,
}: {
  width: number
  height: number
  radius: number
  fill?: boolean
}) {
  // Corner radius in canvas units (the canvas is scaled to fit the width).
  const r = (radius * VW) / Math.max(width, 1)
  return (
    <Svg
      width={fill ? '100%' : width}
      height={fill ? '100%' : height}
      viewBox={`0 0 ${VW} ${VH}`}
      preserveAspectRatio="xMidYMid slice"
      accessibilityLabel="No card image"
    >
      <Defs>
        <ClipPath id="sbx-card">
          <Rect width={VW} height={VH} rx={r} />
        </ClipPath>
        <Pattern id="sbx-boxes" width={BOX_W} height={3 * BOX} patternUnits="userSpaceOnUse">
          {PATTERN_BOXES}
        </Pattern>
      </Defs>
      <G clipPath="url(#sbx-card)">
        <Rect width={VW} height={VH} fill={WHITE} />
        <Rect x={44} y={44} width={VW - 88} height={460} rx={18} fill={PALETTE.soft} />
        <Rect
          x={44}
          y={44}
          width={VW - 88}
          height={460}
          rx={18}
          fill="url(#sbx-boxes)"
          opacity={0.6}
        />
        <G transform={`translate(${LOGO_X} ${LOGO_Y}) scale(${LOGO_SCALE})`}>
          {LOGO_PATHS.map((p, i) => (
            <Path key={i} d={p.d} fill={p.fill} />
          ))}
        </G>
        <Rect x={44} y={530} width={VW - 88} height={44} rx={12} fill={PALETTE.strong} />
        <Rect x={44} y={590} width={(VW - 88) * 0.6} height={26} rx={10} fill={PALETTE.soft} />
        <Rect
          x={10}
          y={10}
          width={VW - 20}
          height={VH - 20}
          rx={Math.max(r - 10, 0)}
          fill="none"
          stroke={PALETTE.strong}
          strokeWidth={20}
        />
      </G>
    </Svg>
  )
}

const SHIMMER_MS = 1200

/** The loading state: the placeholder's soft tint with a soft white sweep across it. */
export function CardShimmer({ width }: { width: number }) {
  const progress = useSharedValue(0)
  useEffect(() => {
    progress.value = withRepeat(
      withTiming(1, { duration: SHIMMER_MS, easing: Easing.inOut(Easing.quad) }),
      -1
    )
  }, [progress])
  const band = Math.max(width * 0.8, 24)
  const sweep = useAnimatedStyle(() => ({
    transform: [{ translateX: -band + progress.value * (width + band * 2) }],
  }))
  return (
    <View
      style={[StyleSheet.absoluteFill, { backgroundColor: PALETTE.soft }]}
      accessibilityLabel="Loading card image"
    >
      <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, width: band }, sweep]}>
        <LinearGradient
          colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.75)', 'rgba(255,255,255,0)']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  )
}
