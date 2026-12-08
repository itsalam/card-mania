// ITS-111: the ShadowBX card placeholder ("A"), drawn in code instead of fetched.
//
// A card front in the brand colour: a darker art window tiled with the logo's isometric boxes,
// the logo in the window, name bands below, and a light frame round the edge. Shown wherever a
// card has no image; CardShimmer is the loading state that comes before it.
//
// The frame is a border on the slot itself, not part of the drawing, so it follows whatever
// corner radii the slot's container clips to and its inner edge stays concentric with them.
//
// These are brand colours, so they don't come from `Colors` and stay the same in light and dark
// mode (decided with the founder, 2026-12-08). All of them derive from BRAND.placeholderColor in
// constants/brand.ts (or EXPO_PUBLIC_PLACEHOLDER_COLOR). Source logo:
// assets/brand/shadowbx-logo.svg.

import { useEffect } from 'react'
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Defs, G, Path, Pattern, Polygon, Rect } from 'react-native-svg'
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

// One isometric box (edge `s`) per pattern cell position, in the logo's three face shades.
const BOX = 26
const BOX_W = BOX * Math.sqrt(3)
const BOX_FACES = { top: PALETTE.logoTop, left: PALETTE.logoLeft, right: PALETTE.logoRight }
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

/** The frame's width as a share of the card's width. */
const FRAME_RATIO = 0.03

/** Corner radii for the slot: `borderRadius` and/or any per-corner radius. */
export type SlotCorners = Pick<
  ViewStyle,
  | 'borderRadius'
  | 'borderTopLeftRadius'
  | 'borderTopRightRadius'
  | 'borderBottomLeftRadius'
  | 'borderBottomRightRadius'
>

/** The frame round the slot, on top of whatever is inside it. */
function SlotFrame({ width, corners }: { width: number; corners?: StyleProp<SlotCorners> }) {
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        corners,
        { borderWidth: Math.max(1, width * FRAME_RATIO), borderColor: PALETTE.frame },
      ]}
    />
  )
}

/**
 * The placeholder art, filling its parent. `width` is the slot's width (it sets the frame's
 * thickness); `corners` are the radii of the container that clips the slot, so the frame lies
 * exactly on its edge.
 */
export function ShadowBxCardArt({
  width,
  corners,
}: {
  width: number
  corners?: StyleProp<SlotCorners>
}) {
  return (
    <View
      style={[StyleSheet.absoluteFill, corners, { overflow: 'hidden' }]}
      accessibilityLabel="No card image"
    >
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${VW} ${VH}`}
        preserveAspectRatio="xMidYMid slice"
      >
        <Defs>
          <Pattern id="sbx-boxes" width={BOX_W} height={3 * BOX} patternUnits="userSpaceOnUse">
            {PATTERN_BOXES}
          </Pattern>
        </Defs>
        <Rect width={VW} height={VH} fill={PALETTE.field} />
        <Rect x={44} y={44} width={VW - 88} height={460} rx={18} fill={PALETTE.window} />
        <Rect
          x={44}
          y={44}
          width={VW - 88}
          height={460}
          rx={18}
          fill="url(#sbx-boxes)"
          opacity={0.35}
        />
        <G transform={`translate(${LOGO_X} ${LOGO_Y}) scale(${LOGO_SCALE})`}>
          {LOGO_PATHS.map((p, i) => (
            <Path key={i} d={p.d} fill={p.fill} />
          ))}
        </G>
        <Rect x={44} y={530} width={VW - 88} height={44} rx={12} fill={PALETTE.band} />
        <Rect
          x={44}
          y={590}
          width={(VW - 88) * 0.6}
          height={26}
          rx={10}
          fill={PALETTE.bandSecondary}
        />
      </Svg>
      <SlotFrame width={width} corners={corners} />
    </View>
  )
}

const SHIMMER_MS = 1200

/** The loading state: the card colour and frame, with a light sweep across it. */
export function CardShimmer({
  width,
  corners,
}: {
  width: number
  corners?: StyleProp<SlotCorners>
}) {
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
      style={[
        StyleSheet.absoluteFill,
        corners,
        { backgroundColor: PALETTE.field, overflow: 'hidden' },
      ]}
      accessibilityLabel="Loading card image"
    >
      <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, width: band }, sweep]}>
        <LinearGradient
          colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.22)', 'rgba(255,255,255,0)']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <SlotFrame width={width} corners={corners} />
    </View>
  )
}
