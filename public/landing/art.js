// The app's card placeholder (components/tcg-card/ShadowBxCardArt.tsx), drawn on a canvas:
// a brand-colour card with an art window tiled in isometric boxes, the box mark, two name bands
// and a light frame. Colours derive from one base colour the way constants/brand.ts does it.
// Every card, price and event on this page is an invented sample.

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const mix = (a, b, t) =>
  '#' +
  rgb(a)
    .map((v, i) =>
      Math.round(v + (rgb(b)[i] - v) * t)
        .toString(16)
        .padStart(2, '0')
    )
    .join('')

/** The placeholder's colours, from placeholderPalette() in constants/brand.ts. */
export function palette(base) {
  const light = mix(base, '#ffffff', 0.2)
  return {
    base,
    light,
    dark: mix(base, '#000000', 0.15),
    sliver: mix(base, light, 0.4),
    line: mix(base, '#ffffff', 0.64),
  }
}

// The box mark's faces, from its 4167×4167 artboard (assets/brand/shadowbx-logo.svg).
const MARK = [
  'M2083.345,2083.325l-1485.268,-857.509l1485.268,-857.509l1485.245,857.509l-0.568,-0.318l-1484.677,857.191l0,0.636Z',
  'M2083.345,3798.343l0,-1715.018l1485.245,-857.509l0,1715.018l-1485.245,857.509Z',
  'M2092.045,3798.343l0,-1715.018l-1485.245,-857.509l0,1715.018l1485.245,857.509Z',
  'M2083.345,2083.325l0,-0.636l1484.677,-857.191l0.568,0.318l-1485.245,857.509Z',
  'M2083.345,3678.129l-1381.16,-797.425l0,-831.431l1329.095,767.349c16.401,9.472 34.301,13.97 51.974,13.97c35.96,0 70.965,-18.672 90.251,-52.065c28.759,-49.793 11.699,-113.49 -38.117,-142.225l-1433.203,-827.479l0,-522.902l1381.16,-797.379l1381.115,797.379l0,831.431l-1329.072,-767.327c-49.817,-28.758 -113.467,-11.698 -142.226,38.095c-28.758,49.817 -11.676,113.49 38.118,142.226l1433.18,827.456l0,522.902l-1381.115,797.425Zm1537.288,-2542.474l-1485.245,-857.509c-32.211,-18.604 -71.897,-18.604 -104.108,0l-1485.268,857.509c-32.211,18.582 -52.043,52.951 -52.043,90.16l0,1715.018c0,37.187 19.831,71.556 52.043,90.161l1485.268,857.532c16.105,9.291 34.074,13.948 52.065,13.948c17.969,0 35.937,-4.656 52.043,-13.948l1485.245,-857.532c32.211,-18.604 52.065,-52.974 52.065,-90.161l0,-1715.018c0,-37.209 -19.854,-71.578 -52.065,-90.16Z',
]
let paths
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h })

/** A card front, `width` pixels wide (5:7), in the placeholder style. */
export function front(base, width = 500) {
  const p = palette(base)
  paths ??= MARK.map((d) => new Path2D(d))
  const k = canvas(width, width * 1.4)
  const c = k.getContext('2d')
  c.scale(width / 500, width / 500)
  c.fillStyle = base
  c.fillRect(0, 0, 500, 700)
  // The art window, tiled with boxes in the mark's three face shades.
  c.save()
  c.beginPath()
  c.roundRect(44, 44, 412, 460, 18)
  c.clip()
  c.fillStyle = p.dark
  c.fill()
  c.globalAlpha = 0.35
  const B = 26
  const W = B * Math.sqrt(3)
  const face = (x, y, pts, fill) => {
    c.fillStyle = fill
    c.beginPath()
    for (const [a, b] of pts) c.lineTo(x + a, y + b)
    c.fill()
  }
  for (let y = 0; y < 560; y += 1.5 * B)
    for (let x = ((y / (1.5 * B)) % 2) * (W / 2); x < 520; x += W) {
      const w = W / 2
      face(
        x,
        y,
        [
          [0, -B],
          [w, -B / 2],
          [0, 0],
          [-w, -B / 2],
        ],
        p.light
      )
      face(
        x,
        y,
        [
          [-w, -B / 2],
          [0, 0],
          [0, B],
          [-w, B / 2],
        ],
        base
      )
      face(
        x,
        y,
        [
          [0, 0],
          [w, -B / 2],
          [w, B / 2],
          [0, B],
        ],
        p.dark
      )
    }
  c.restore()
  // The mark, 230 units across, centred in the window.
  c.save()
  const s = 230 / 3600
  c.translate(250 - 2083 * s, 274 - 2083 * s)
  c.scale(s, s)
  ;[p.light, p.dark, base, p.sliver, p.line].forEach((fill, i) => {
    c.fillStyle = fill
    c.fill(paths[i])
  })
  c.restore()
  c.fillStyle = p.light
  c.beginPath()
  c.roundRect(44, 530, 412, 44, 12)
  c.fill()
  c.fillStyle = p.sliver
  c.beginPath()
  c.roundRect(44, 590, 247, 26, 10)
  c.fill()
  c.strokeStyle = p.line
  c.lineWidth = 15
  c.beginPath()
  c.roundRect(7.5, 7.5, 485, 685, 22)
  c.stroke()
  return k
}

/** A card back: the card's value over a year, the way the app charts it. */
export function back(base, values, width = 500) {
  const p = palette(base)
  const k = canvas(width, width * 1.4)
  const c = k.getContext('2d')
  c.scale(width / 500, width / 500)
  c.fillStyle = '#ffffff'
  c.fillRect(0, 0, 500, 700)
  c.strokeStyle = p.line
  c.lineWidth = 15
  c.strokeRect(7.5, 7.5, 485, 685)
  const last = values.at(-1)
  const gain = last - values[0]
  c.fillStyle = '#6e7881'
  c.font = '22px "Space Mono"'
  c.fillText('VALUE · PAST YEAR', 52, 96)
  c.fillStyle = '#13191e'
  c.font = '700 84px Montserrat'
  c.fillText(`$${last}`, 48, 186)
  c.fillStyle = base
  c.font = '700 26px "Space Mono"'
  c.fillText(`+$${gain}  +${Math.round((gain / values[0]) * 100)}%`, 52, 232)
  const lo = Math.min(...values) - 14
  const hi = Math.max(...values) + 14
  const X = (i) => 52 + (i * 396) / (values.length - 1)
  const Y = (n) => 580 - ((n - lo) / (hi - lo)) * 290
  const g = c.createLinearGradient(0, 290, 0, 600)
  g.addColorStop(0, mix(base, '#ffffff', 0.55))
  g.addColorStop(1, '#ffffff')
  c.fillStyle = g
  c.beginPath()
  values.forEach((n, i) => c.lineTo(X(i), Y(n)))
  c.lineTo(X(values.length - 1), 600)
  c.lineTo(X(0), 600)
  c.fill()
  c.strokeStyle = base
  c.lineWidth = 7
  c.lineJoin = 'round'
  c.beginPath()
  values.forEach((n, i) => c.lineTo(X(i), Y(n)))
  c.stroke()
  c.fillStyle = '#6e7881'
  c.font = '20px "Space Mono"'
  ;['JAN', 'APR', 'JUL', 'OCT'].forEach((m, i) => c.fillText(m, 44 + i * 132, 640))
  return k
}

/** The slab's label: card name, a sample number, and its value. */
export function label(name, value) {
  const k = canvas(900, 210)
  const c = k.getContext('2d')
  c.fillStyle = '#ffffff'
  c.fillRect(0, 0, 900, 210)
  c.fillStyle = '#662d91'
  c.fillRect(0, 0, 900, 12)
  c.fillStyle = '#13191e'
  c.font = '700 54px Montserrat'
  c.fillText(name, 48, 98)
  c.fillStyle = '#6e7881'
  c.font = '32px "Space Mono"'
  c.fillText('SAMPLE · NO. 001', 48, 158)
  c.fillStyle = '#662d91'
  c.font = '700 64px "Space Mono"'
  c.textAlign = 'right'
  c.fillText(`$${value}`, 852, 128)
  return k
}

/** Load the faces the canvases draw with, so the first paint isn't in a fallback font. */
export const fonts = () =>
  Promise.all(
    ['700 54px Montserrat', '32px "Space Mono"', '700 26px "Space Mono"'].map((f) =>
      document.fonts.load(f)
    )
  ).catch(() => {})
