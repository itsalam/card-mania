// ShadowBX brand settings (ITS-111).
//
// The card placeholder's colours all come from `placeholderColor`: the card and logo use the
// colour itself, and everything else (art window, name bands, frame, box pattern) is a lighter
// or darker shade of it, matching the logo's own faces. Change it here, or per build with
// EXPO_PUBLIC_PLACEHOLDER_COLOR (a #rrggbb hex) in .env.local or the EAS profile's env.

const DEFAULT_PLACEHOLDER_COLOR = '#662d91' // the logo's main purple

export const BRAND = {
  placeholderColor: process.env.EXPO_PUBLIC_PLACEHOLDER_COLOR || DEFAULT_PLACEHOLDER_COLOR,
} as const

const HEX = /^#?([0-9a-f]{6})$/i
type RGB = [number, number, number]
const WHITE: RGB = [255, 255, 255]
const BLACK: RGB = [0, 0, 0]

/** Parses #rrggbb; anything else falls back to the default colour. */
function rgb(hex: string): RGB {
  const m = HEX.exec(hex.trim()) ?? HEX.exec(DEFAULT_PLACEHOLDER_COLOR)!
  return m[1].match(/../g)!.map((c) => parseInt(c, 16)) as RGB
}

const toHex = (c: RGB) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')

/** `from` moved `amount` (0–1) of the way to `to`. */
function mix(from: RGB, to: RGB, amount: number): RGB {
  const a = Math.min(Math.max(amount, 0), 1)
  return from.map((c, i) => c + (to[i] - c) * a) as RGB
}

/**
 * The placeholder's resolved colours. The shades are the logo's own: with the default purple
 * they reproduce assets/brand/shadowbx-logo.svg (top #8557a7, left #662d91, right #57267b,
 * outline #c8b5d6).
 */
export function placeholderPalette(color: string = BRAND.placeholderColor) {
  const base = rgb(color)
  const light = mix(base, WHITE, 0.2) // the logo's top face
  const dark = mix(base, BLACK, 0.15) // the logo's right face
  const sliver = mix(base, light, 0.4)
  const line = mix(base, WHITE, 0.64) // the logo's outline
  return {
    logoTop: toHex(light),
    logoLeft: toHex(base),
    logoRight: toHex(dark),
    logoSliver: toHex(sliver),
    logoLine: toHex(line),
    /** The card. */
    field: toHex(base),
    /** The art window, under its box pattern. */
    window: toHex(dark),
    /** Name band, and the second, shorter band. */
    band: toHex(light),
    bandSecondary: toHex(sliver),
    /** The border round the card, drawn on the slot so it follows the container's corners. */
    frame: toHex(line),
  }
}
