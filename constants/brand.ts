// ShadowBX brand settings (ITS-111).
//
// The card placeholder's colours all come from `placeholderColor`: its frame, name band, art
// window and loading shimmer are that colour tinted over white at the two strengths below, and
// the logo's faces are lighter/darker shades of it. Change it here, or per build with
// EXPO_PUBLIC_PLACEHOLDER_COLOR (a #rrggbb hex) in .env.local or the EAS profile's env.

const DEFAULT_PLACEHOLDER_COLOR = '#662d91' // the logo's main purple

export const BRAND = {
  placeholderColor: process.env.EXPO_PUBLIC_PLACEHOLDER_COLOR || DEFAULT_PLACEHOLDER_COLOR,
  /** Frame and name band: the colour at this strength over white. */
  placeholderStrongTint: 0.3,
  /** Art window, second band and shimmer: the colour at this strength over white. */
  placeholderSoftTint: 0.1,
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

/** `hex` at `amount` (0–1) over white, as a solid hex colour. */
export function tintOverWhite(hex: string, amount: number): string {
  return toHex(mix(WHITE, rgb(hex), amount))
}

/** The placeholder's resolved colours. */
export function placeholderPalette(color: string = BRAND.placeholderColor) {
  const soft = BRAND.placeholderSoftTint
  const base = rgb(color)
  const logoTop = mix(base, WHITE, 0.2)
  return {
    // The logo, as shades of the colour. With the default purple these reproduce the logo file
    // (assets/brand/shadowbx-logo.svg): top #8557a7, left #662d91, right #57267b, outline #c8b5d6.
    logoTop: toHex(logoTop),
    logoLeft: toHex(base),
    logoRight: toHex(mix(base, BLACK, 0.15)),
    logoSliver: toHex(mix(base, logoTop, 0.4)),
    logoLine: toHex(mix(base, WHITE, 0.64)),
    strong: tintOverWhite(color, BRAND.placeholderStrongTint),
    soft: tintOverWhite(color, soft),
    // The art window's box pattern: three faces just either side of the soft tint.
    boxTop: tintOverWhite(color, soft * 0.8),
    boxLeft: tintOverWhite(color, soft),
    boxRight: tintOverWhite(color, soft * 1.2),
  }
}
