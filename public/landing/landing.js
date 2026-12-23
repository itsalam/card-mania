// shadowbx.io landing page. Plain modules, no build step: Expo copies public/ into the web build as is.
// Every card, price and event on the page is an invented sample.
import { fonts, front } from './art.js'

const $ = (s, root = document) => root.querySelector(s)
const $$ = (s, root = document) => [...root.querySelectorAll(s)]
const dark = matchMedia('(prefers-color-scheme: dark)')
document.documentElement.classList.add('js')

// ── Waitlist ────────────────────────────────────────────────────────────────
for (const form of document.querySelectorAll('form.wl')) {
  const input = form.elements.email
  const button = form.querySelector('button')
  const out = form.querySelector('output')
  const say = (text, bad) => {
    out.textContent = text
    out.className = bad ? 'down' : ''
    input.setAttribute('aria-invalid', String(!!bad))
  }
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    if (button.disabled) return
    const email = input.value.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      say('Enter an email address, like name@example.com.', true)
      input.focus()
      return
    }
    button.disabled = true
    button.textContent = 'Joining…'
    say('')
    try {
      const res = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, website: form.elements.website.value }),
      })
      if (!res.ok) throw new Error(String(res.status))
      form.reset()
      say("You're on the list. We'll email you when ShadowBx launches.")
      button.textContent = 'Joined'
    } catch {
      say("That didn't go through. Please try again in a few minutes.", true)
      button.disabled = false
      button.textContent = 'Join'
    }
  })
}

// ── The sample collection's value, by range ────────────────────────────────
const RANGES = {
  W: [552, 549, 556, 551, 560, 557, 558],
  M: [531, 536, 529, 541, 538, 547, 552, 544, 549, 556, 551, 558],
  '3M': [498, 505, 517, 512, 526, 533, 529, 541, 552, 547, 556, 558],
  Y: [463, 471, 489, 512, 506, 497, 488, 501, 529, 566, 561, 558],
  All: [402, 418, 431, 445, 440, 463, 489, 512, 488, 529, 566, 558],
}
const SPAN = {
  W: 'Past week',
  M: 'Past month',
  '3M': 'Past 3 months',
  Y: 'Past year',
  All: 'All time',
}
/** The card drawn flat in the hero when there's no WebGL. */
const CARD = {
  color: '#662d91',
  name: 'The Shadow Box',
  values: [124, 122, 146, 168, 162, 151, 143, 158, 194, 248, 221, 219],
}

let gradients = 0
for (const card of $$('.val')) {
  const svg = $('[data-chart]', card)
  const chg = $('[data-chg]', card)
  const id = `fill${gradients++}`
  const draw = (k) => {
    const v = RANGES[k]
    const w = svg.clientWidth || 300
    const h = svg.clientHeight || 150
    const lo = Math.min(...v) - 8
    const hi = Math.max(...v) + 8
    const d = v
      .map((n, i) => {
        const x = (i / (v.length - 1)) * w
        const y = h - ((n - lo) / (hi - lo)) * h
        return `${x.toFixed(1)} ${y.toFixed(1)}`
      })
      .join('L')
    svg.innerHTML =
      `<defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1">` +
      '<stop offset="0" stop-color="var(--fill)" stop-opacity=".28"/>' +
      '<stop offset="1" stop-color="var(--fill)" stop-opacity="0"/></linearGradient></defs>' +
      `<path d="M${d}L${w} ${h}L0 ${h}Z" fill="url(#${id})"/>` +
      `<path d="M${d}" fill="none" stroke="var(--fill)" stroke-width="3" stroke-linejoin="round"/>`
    const gain = v.at(-1) - v[0]
    chg.textContent = `${gain < 0 ? '−' : '+'}$${Math.abs(gain)} · ${SPAN[k]}`
    svg.setAttribute(
      'aria-label',
      `Sample collection value, ${SPAN[k].toLowerCase()}: from $${v[0]} to $${v.at(-1)}`
    )
  }
  const buttons = $$('.seg button', card)
  const current = () => buttons.find((b) => b.getAttribute('aria-pressed') === 'true').textContent
  for (const b of buttons)
    b.addEventListener('click', () => {
      buttons.forEach((x) => x.setAttribute('aria-pressed', String(x === b)))
      draw(b.textContent)
    })
  new ResizeObserver(() => draw(current())).observe(svg)
}

// ── Halftone: round dots on background gradients only, never on a card's container ────────
// Ben-Day style: a coarse 13px screen at 15°. A dot's area follows the tone, so light tones are
// pinpricks and full tone is dots touching. Light mode prints purple dots; dark mode prints ink
// dots, darker than the glow, so the silver slabs stay the lightest thing on screen.

/** Dots of `color` over `canvas` for field(x, y) → 0..1 (x, y in 0..1 of the canvas). */
function halftone(canvas, field, color, { cell = 13, angle = 15, clear = true } = {}) {
  const dpr = Math.min(devicePixelRatio, 2)
  const w = canvas.clientWidth
  const h = canvas.clientHeight
  if (!w || !h) return
  if (clear) {
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
  }
  const c = canvas.getContext('2d')
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.fillStyle = color
  const a = (angle * Math.PI) / 180
  const cos = Math.cos(a)
  const sin = Math.sin(a)
  const R = Math.hypot(w, h) / 2 + cell
  for (let u = -R; u <= R; u += cell)
    for (let v = -R; v <= R; v += cell) {
      const x = w / 2 + u * cos - v * sin
      const y = h / 2 + u * sin + v * cos
      if (x < -cell || y < -cell || x > w + cell || y > h + cell) continue
      const t = Math.min(1, field(x / w, y / h))
      if (t <= 0.03) continue
      c.beginPath()
      c.arc(x, y, Math.sqrt(t) * cell * 0.6, 0, Math.PI * 2)
      c.fill()
    }
}
const ink = () => (dark.matches ? 'rgba(8, 6, 14, 0.55)' : 'rgba(102, 45, 145, 0.3)')
const clamp = (v) => Math.min(1, Math.max(0, v))

function surfaces() {
  const page = getComputedStyle(document.body).backgroundColor
  // The hero: densest away from the text. A clear lane along the slabs' path keeps every dot
  // out from behind a card (the slabs are clear plastic, so dots would show through).
  const hero = $('.shell canvas.ht')
  if (hero) {
    const w = hero.clientWidth
    const h = hero.clientHeight
    const base =
      w < 760
        ? (x, y) => Math.max(0, 1 - y / 0.5) * 0.85
        : (x, y) => clamp((x - 0.44) * 1.5 + (y - 0.3) * 0.8)
    const belt = $('.shell canvas.stage')?.track
    let field = base
    if (belt) {
      const pts = Array.from({ length: 80 }, (_, i) => belt.path(i / 79))
      field = (x, y) => {
        let d = Infinity
        for (const p of pts) d = Math.min(d, Math.hypot(p.x - x * w, p.y - y * h))
        const k = clamp((d - belt.size * 0.45) / (belt.size * 0.9))
        return base(x, y) * k * k
      }
    }
    halftone(hero, field, ink())
  }
  // The closing band: dots rise toward the lower right, and its top edge dissolves into the page.
  for (const band of $$('.join canvas.ht')) {
    halftone(band, (x, y) => clamp(x * 0.7 + y * 0.6 - 0.15), ink())
    halftone(band, (x, y) => Math.max(0, 1 - (y * band.clientHeight) / 110), page, { clear: false })
  }
}

// ── The card art in the listings ───────────────────────────────────────────
async function art() {
  await fonts()
  for (const c of $$('canvas[data-art]')) {
    const k = front(c.dataset.art, 400)
    c.width = k.width
    c.height = k.height
    c.getContext('2d').drawImage(k, 0, 0)
  }
}

// ── The hero: a shoulder-cut container and the slab conveyor ───────────────
async function hero() {
  const shell = $('.shell')
  const tx = $('.tx', shell)
  // Where the text sits in the shell; its top is the headline's, not the block's padding.
  const rel = () => {
    const s = shell.getBoundingClientRect()
    const b = tx.getBoundingClientRect()
    const t = tx.firstElementChild.getBoundingClientRect()
    return {
      left: b.left - s.left,
      right: b.right - s.left,
      top: t.top - s.top,
      bottom: b.bottom - s.top,
    }
  }
  const { shoulder } = await import('./shoulder.js')
  const fit = shoulder(shell, $('.box', shell), { R: 28, r: 30, gap: 10 })
  addEventListener('resize', fit)
  // Drawn flat in the free space until WebGL takes over, or if it can't.
  await fonts()
  $('.flatcard', shell).append(front(CARD.color, 500))
  const { carousel, curve, CARDS, focusTrack, nearest } = await import('./carousel.js')
  const stage = $('canvas.stage', shell)
  stage.addEventListener('track', surfaces)
  await carousel(stage, {
    cards: CARDS.slice(0, 6),
    button: $('[data-pause]', shell),
    track: (W, H) => {
      const T = rel()
      if (W < 760) {
        // Phones: the cards ride the band above the text, right to left, focused mid-band.
        const s = Math.min(T.top * 0.46, W * 0.44)
        const path = curve([
          [W + s * 0.5, T.top - s * 0.62],
          [W * 0.68, T.top - s * 0.78],
          [W * 0.32, s * 0.78],
          [-s * 0.5, s * 0.25],
        ])
        return focusTrack(path, s, nearest(path, { x: W / 2, y: T.top / 2 }))
      }
      // Wide: up from the lower right, through a focus point in the middle of the free space
      // beside the text, and out over the top of the text.
      const s = Math.min(H * 0.3, W * 0.17)
      const F = { x: (T.right + W) / 2, y: H / 2 }
      const path = curve([
        [W + s * 0.3, H + s * 0.6],
        [(F.x + W) / 2 + s * 0.15, (F.y + H) / 2 + s * 0.1],
        [F.x, F.y],
        [F.x - s * 0.55, F.y - s * 0.95],
        [T.right * 0.55, -s * 0.6],
      ])
      return focusTrack(path, s, nearest(path, F))
    },
  })
}

art().then(() => {
  surfaces()
  addEventListener('resize', surfaces)
  dark.addEventListener('change', surfaces)
})
hero()
