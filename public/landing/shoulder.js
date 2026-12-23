// The app's shoulder cut-out (components/Background.tsx, features/home/TickerTape.tsx), for a page
// container: a rounded box with notches cut into its corners or edges, each holding a pill. The
// notch's inner corner is rounded to the pill's radius, and the box turns into the notch on a
// rounded corner, so box and pill read as one shape with a gap between them.

/**
 * A rounded orthogonal polygon as an SVG path. `pts` are [x, y, r] in clockwise order (y down);
 * each corner is rounded with its own radius, convex or concave by the turn direction.
 */
function rounded(pts) {
  const n = pts.length
  let d = ''
  for (let i = 0; i < n; i++) {
    const [px, py] = pts[(i - 1 + n) % n]
    const [x, y, r0] = pts[i]
    const [nx, ny] = pts[(i + 1) % n]
    const l1 = Math.hypot(x - px, y - py)
    const l2 = Math.hypot(nx - x, ny - y)
    const r = Math.min(r0, l1 / 2, l2 / 2)
    const ax = x + ((px - x) / l1) * r
    const ay = y + ((py - y) / l1) * r
    const bx = x + ((nx - x) / l2) * r
    const by = y + ((ny - y) / l2) * r
    const cross = (x - px) * (ny - y) - (y - py) * (nx - x)
    d += `${i ? 'L' : 'M'}${ax.toFixed(1)} ${ay.toFixed(1)}A${r} ${r} 0 0 ${cross > 0 ? 1 : 0} ${bx.toFixed(1)} ${by.toFixed(1)}`
  }
  return d + 'Z'
}

/**
 * The box's outline, W × H with corner radius R. `notches` cut into it:
 *   { at: 'tl' | 'tr' | 'br' | 'bl', w, h }  a corner notch
 *   { at: 'top' | 'bottom', x, w, h }        an edge notch, x from the left
 * `r` rounds the notch corners (the app's pill radius).
 */
export function shoulderPath(W, H, { R = 28, r = 14, notches = [] } = {}) {
  const by = (k) => notches.filter((n) => n.at === k)
  const pts = []
  const tl = by('tl')[0]
  const tr = by('tr')[0]
  const br = by('br')[0]
  const bl = by('bl')[0]
  if (tl) pts.push([0, tl.h, R], [tl.w, tl.h, r], [tl.w, 0, r])
  else pts.push([0, 0, R])
  for (const n of by('top').sort((a, b) => a.x - b.x))
    pts.push([n.x, 0, r], [n.x, n.h, r], [n.x + n.w, n.h, r], [n.x + n.w, 0, r])
  if (tr) pts.push([W - tr.w, 0, r], [W - tr.w, tr.h, r], [W, tr.h, R])
  else pts.push([W, 0, R])
  if (br) pts.push([W, H - br.h, R], [W - br.w, H - br.h, r], [W - br.w, H, r])
  else pts.push([W, H, R])
  for (const n of by('bottom').sort((a, b) => b.x - a.x))
    pts.push([n.x + n.w, H, r], [n.x + n.w, H - n.h, r], [n.x, H - n.h, r], [n.x, H, r])
  if (bl) pts.push([bl.w, H, r], [bl.w, H - bl.h, r], [0, H - bl.h, R])
  else pts.push([0, H, R])
  return rounded(pts)
}

/**
 * Clip `box` to its shoulder shape, with notches sized to the pills in `shell` marked
 * [data-notch="tl|tr|br|bl|top|bottom"]. Each pill gets `gap` of clearance. Re-runs on resize.
 */
export function shoulder(shell, box, { R = 28, r = 14, gap = 10 } = {}) {
  const fit = () => {
    const s = shell.getBoundingClientRect()
    const notches = [...shell.querySelectorAll('[data-notch]')].map((el) => {
      const b = el.getBoundingClientRect()
      const at = el.dataset.notch
      return {
        at,
        x: b.left - s.left - gap,
        w:
          (at.length === 2 ? (at[1] === 'l' ? b.right - s.left : s.right - b.left) : b.width) +
          gap * (at.length === 2 ? 1 : 2),
        h: (at[0] === 't' ? b.bottom - s.top : s.bottom - b.top) + gap,
      }
    })
    const d = shoulderPath(s.width, s.height, { R, r, notches })
    box.style.clipPath = `path('${d}')`
    return notches
  }
  new ResizeObserver(fit).observe(shell)
  return fit
}
