// shadowbx.io landing page. Plain modules, no build step: Expo copies public/ into the web build as is.
// Every card, price and event on the page is an invented sample.
import { fonts, front } from './art.js'

const $ = (s, root = document) => root.querySelector(s)
const $$ = (s, root = document) => [...root.querySelectorAll(s)]
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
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
/** The slabbed card, with its own year of value for its back. */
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

// ── Ordered dithering: grain over the gradients, and dithered edges ────────
// prettier-ignore
const BAYER = [
  0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26,
  12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25,
  15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21,
].map((n) => (n + 0.5) / 64)

/** Two-colour ordered dither of field(x, y) in 0..1 onto `canvas`, `px` CSS pixels a dot. `off` null is transparent. */
function dither(canvas, field, on, off, px) {
  const w = Math.ceil(canvas.clientWidth / px)
  const h = Math.ceil(canvas.clientHeight / px)
  if (!w || !h) return
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d')
  const img = c.createImageData(w, h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const col = field(x / w, y / h) > BAYER[(y & 7) * 8 + (x & 7)] ? on : off
      if (col) img.data.set([...col, 255], (y * w + x) * 4)
    }
  c.putImageData(img, 0, 0)
}
const noise = (x, y) => {
  const v = Math.sin(x * 1298.98 + y * 7823.3) * 43758.5453
  return v - Math.floor(v)
}
const up = (x, y) => 1.05 * (1 - y)
const down = (x, y) => 1.05 * y
function surfaces() {
  const page = getComputedStyle(document.body).backgroundColor.match(/\d+/g).slice(0, 3).map(Number)
  for (const c of $$('canvas.grain')) dither(c, noise, [255, 255, 255], [0, 0, 0], 2)
  for (const c of $$('canvas.fade')) dither(c, c.dataset.dir === 'up' ? up : down, page, null, 2)
}

// ── The card art in the listings and the offers ────────────────────────────
async function art() {
  await fonts()
  for (const c of $$('canvas[data-art]')) {
    const k = front(c.dataset.art, c.closest('.offer') ? 120 : 400)
    c.width = k.width
    c.height = k.height
    c.getContext('2d').drawImage(k, 0, 0)
  }
  surfaces()
  addEventListener('resize', surfaces)
  dark.addEventListener('change', surfaces)
}

// ── The slab: one fixed WebGL canvas, with the card placed over #spot ──────
async function slab3d() {
  const spot = $('#spot')
  spot.append(front(CARD.color, 500)) // drawn flat until WebGL takes over, or if it can't
  let kit, stage
  try {
    kit = await import('./slab.js')
    stage = kit.setup($('#gl'))
  } catch {
    return
  }
  const { THREE, slab } = kit
  const { scene, cam, r } = stage
  scene.add(new THREE.AmbientLight('#fff', 1.1))
  const key = new THREE.DirectionalLight('#fff', 1.2)
  scene.add(key)
  const card = slab(CARD)
  scene.add(card)
  let mx = 0
  let my = 0
  let lx = 0
  let ly = 0
  let queued = false
  function frame() {
    queued = false
    const b = spot.getBoundingClientRect()
    card.visible = b.bottom > -200 && b.top < innerHeight + 200
    // It turns over to its back, the card's year of value, as the hero scrolls away.
    const t = still ? 0 : Math.min(1, Math.max(0, -b.top / (b.height * 1.4)))
    card.position.set(
      b.left + b.width / 2 - innerWidth / 2,
      innerHeight / 2 - b.top - b.height / 2,
      0
    )
    card.scale.setScalar(b.height / 5.44)
    card.rotation.set(0.06 + ly * 0.07, -0.32 + lx * 0.22 + t * Math.PI, -0.04)
    key.position.set(-0.5 + lx, 0.8 - ly, 1.2)
    r.render(scene, cam)
    if (Math.abs(mx - lx) + Math.abs(my - ly) > 0.004) {
      lx += (mx - lx) * 0.1
      ly += (my - ly) * 0.1
      ask()
    }
  }
  // Draw only when something moved, so an idle page costs nothing.
  function ask() {
    if (queued) return
    queued = true
    requestAnimationFrame(frame)
  }
  function size() {
    stage.size()
    cam.position.z = innerHeight / 2 / Math.tan((cam.fov * Math.PI) / 360)
    cam.near = cam.position.z / 20
    cam.far = cam.position.z * 3
    cam.updateProjectionMatrix()
    ask()
  }
  addEventListener('resize', size)
  addEventListener('scroll', ask, { passive: true })
  if (!still && matchMedia('(hover: hover)').matches)
    addEventListener(
      'pointermove',
      (e) => {
        mx = (e.clientX / innerWidth) * 2 - 1
        my = (e.clientY / innerHeight) * 2 - 1
        ask()
      },
      { passive: true }
    )
  size()
  document.documentElement.classList.add('has3d')
}

art().then(slab3d)
