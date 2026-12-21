// shadowbx.io landing page. Plain modules, no build step: Expo copies public/ into the web build as is.
import { DECK, YEAR, back, fonts, front, money } from './cards.js'

const $ = (id) => document.getElementById(id)
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const mix = (a, b, t) => a + (b - a) * t
const clamp = (t) => Math.max(0, Math.min(1, t))
const ease = (t) => ((t = clamp(t)), t * t * (3 - 2 * t))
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
      button.textContent = 'Join the waitlist'
    }
  })
}

// ── The collection table ────────────────────────────────────────────────────
const HISTORY = {
  box: YEAR.map(([, v]) => v),
  base: [58, 57, 61, 70, 74, 77, 75, 72, 70, 73, 66, 64],
  puck: [128, 131, 126, 118, 104, 98, 97, 101, 112, 124, 131, 135],
  hoop: [96, 94, 92, 99, 103, 95, 86, 80, 79, 83, 87, 88],
  foot: [66, 63, 55, 50, 47, 46, 48, 57, 65, 63, 58, 52],
}
const rows = DECK.map((card) => {
  const v = HISTORY[card.id]
  const lo = Math.min(...v)
  const hi = Math.max(...v)
  const month = v[11] - v[10]
  const line = v.map((n, i) => `${(i * 150) / 11} ${38 - ((n - lo) / (hi - lo)) * 36}`).join('L')
  const tr = document.createElement('tr')
  tr.innerHTML = `<th scope="row"><span>${card.name}</span></th>
    <td class="${v[11] < v[0] ? 'down' : 'up'}"><svg viewBox="0 0 150 40" aria-hidden="true"><path d="M${line}"/></svg></td>
    <td class="${month < 0 ? 'down' : 'up'}">${month < 0 ? '−' : '+'}$${Math.abs(month)}</td><td>${money(card.value)}</td>`
  return tr
})
document.querySelector('#cards tbody').append(...rows)

// ── The price line the slab rides ───────────────────────────────────────────
const caps = [...$('caps').children]
const stops = caps.map((li) => +li.dataset.at)
let pts = []
let floor = 0
function drawChart() {
  const { width: w, height: h } = $('plot').getBoundingClientRect()
  const small = innerWidth < 821
  const [left, right] = small ? [44, w - 14] : [w * 0.09, w * 0.94]
  const top = still ? 20 : h * (small ? 0.42 : 0.4)
  floor = still ? h - 40 : h * (small ? 0.69 : 0.71)
  const y = (v) => mix(floor, top, (v - 100) / 150)
  pts = YEAR.map(([, v], i) => [mix(left, right, i / 11), y(v)])
  $('plot').innerHTML =
    [100, 150, 200, 250]
      .map(
        (v) =>
          `<path class="grid" d="M${left} ${y(v)}H${w}"/><text x="0" y="${y(v) + 5}">$${v}</text>`
      )
      .join('') +
    YEAR.map(([m], i) =>
      small && i % 2
        ? ''
        : `<text x="${pts[i][0]}" y="${floor + 30}" text-anchor="middle">${m}</text>`
    ).join('') +
    '<path class="area"/><path class="line"/>' +
    stops.map((i) => `<circle class="dot" cx="${pts[i][0]}" cy="${pts[i][1]}" r="7"/>`).join('')
}
function ride() {
  const box = $('ride').getBoundingClientRect()
  // The last stretch of scroll holds on December so the ending can be read.
  const t = still ? 11 : clamp((-box.top / (box.height - innerHeight)) * 1.12) * 11
  const i = Math.min(10, Math.floor(t))
  const x = mix(pts[i][0], pts[i + 1][0], t - i)
  const y = mix(pts[i][1], pts[i + 1][1], t - i)
  const line = [...pts.slice(0, i + 1), [x, y]].map((p) => p.join(' ')).join('L')
  const plot = $('plot')
  plot.querySelector('.line').setAttribute('d', `M${line}`)
  plot.querySelector('.area').setAttribute('d', `M${line}L${x} ${floor}L${pts[0][0]} ${floor}Z`)
  plot.querySelectorAll('.dot').forEach((d, k) => (d.style.opacity = t >= stops[k] - 0.05 ? 1 : 0))
  let on = 0
  stops.forEach((s, k) => t >= s - 0.3 && (on = k))
  caps.forEach((li, k) => li.classList.toggle('on', k === on))

  const rider = $('rider')
  const ox = plot.getBoundingClientRect().left - rider.parentElement.getBoundingClientRect().left
  const oy = plot.getBoundingClientRect().top - rider.parentElement.getBoundingClientRect().top
  const rx =
    ox +
    Math.min(
      pts[11][0] - rider.offsetWidth * 0.62,
      Math.max(pts[0][0] + 4, x - rider.offsetWidth / 2)
    )
  rider.style.transform = `translate(${rx}px, ${oy + y - rider.offsetHeight - 22}px)`
  rider.dataset.rz = ((pts[i][1] - pts[i + 1][1]) / 480).toFixed(3)
  rider.dataset.ry = -0.4 + (t / 11) * 0.7
}
drawChart()
ride()

// ── 3D ──────────────────────────────────────────────────────────────────────
const tour = [...document.querySelectorAll('[data-tour]')].map((el) => ({
  el,
  box: el.closest('section'),
}))

/** Without WebGL, show the card flat in the same places. */
function flat() {
  for (const el of document.querySelectorAll('.spot'))
    el.append((el.dataset.ry > 1.6 ? back : front)(DECK[0]))
}

async function start() {
  await fonts()
  rows.forEach((tr, i) => tr.firstElementChild.prepend(front(DECK[i])))
  let kit, stage
  try {
    kit = await import('./slab.js')
    stage = kit.setup($('gl'))
  } catch {
    flat()
    addEventListener('resize', () => (drawChart(), ride()))
    addEventListener('scroll', ride, { passive: true })
    return
  }
  const { THREE, slab } = kit
  const { scene, cam, r } = stage
  scene.add(new THREE.AmbientLight('#fff', 1.1))
  const key = new THREE.DirectionalLight('#fff', 1.2)
  scene.add(key)
  const main = slab(DECK[0])
  const second = slab(DECK[0])
  scene.add(main, second)

  const pose = ({ dataset: d }, b) => [
    b.left + b.width / 2 - innerWidth / 2,
    innerHeight / 2 - b.top - b.height / 2,
    b.height / 5.44,
    +d.rx || 0,
    +d.ry || 0,
    +d.rz || 0,
  ]
  let mx = 0
  let my = 0
  let lx = 0
  let ly = 0
  let queued = false
  const put = (m, p, lift = 0) => {
    m.position.set(p[0], p[1], lift)
    m.scale.setScalar(p[2])
    m.rotation.set(p[3] + ly * 0.07, p[4] + lx * 0.18, p[5])
  }
  function frame() {
    queued = false
    const v = innerHeight
    ride()
    // Between two sections the slab travels from one resting place to the next.
    for (const s of tour) {
      const q = s.box.getBoundingClientRect()
      const mid = q.top + q.height / 2
      const tall = q.height > v * 1.6
      s.from = tall ? q.top : mid - v * 0.6
      s.to = tall ? q.bottom - v : mid - v * 0.4
      s.pose = pose(s.el, s.el.getBoundingClientRect())
    }
    let k = 0
    tour.forEach((s, i) => s.from <= 0 && (k = i))
    const a = tour[k]
    const b = tour[k + 1]
    const t = b ? ease(-a.to / (b.from - a.to || 1)) : 0
    main.visible = tour.at(-1).el.getBoundingClientRect().bottom > -v * 0.2
    put(main, b ? a.pose.map((n, i) => mix(n, b.pose[i], t)) : a.pose, Math.sin(t * Math.PI) * 60)

    const shop = $('shopspot').getBoundingClientRect()
    second.visible = shop.bottom > -150 && shop.top < v + 150
    const p = pose($('shopspot'), shop)
    if (!still) p[4] += ((shop.top + shop.height / 2 - v / 2) / v) * -0.9
    put(second, p)

    key.position.set(-0.5 + lx, 0.8 - ly, 1.2)
    r.render(scene, cam)
    const dx = mx - lx
    const dy = my - ly
    if (Math.abs(dx) + Math.abs(dy) > 0.004) {
      lx += dx * 0.1
      ly += dy * 0.1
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
    drawChart()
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
start()
