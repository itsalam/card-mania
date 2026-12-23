// The hero's slab conveyor: cards ride a curve that keeps clear of the page's text, one step every
// few seconds. With a focus track the card at the focus point is close and square-on, and the rest
// fall back and turn away; a screen pass adds a lens vignette around the focus and a glass flare
// where cards enter and leave. Every card is a sample.
import { THREE, slab, setup } from './slab.js'
import { fonts } from './art.js'

export const CARDS = [
  {
    color: '#662d91',
    name: 'The Shadow Box',
    values: [124, 122, 146, 168, 162, 151, 143, 158, 194, 248, 221, 219],
  },
  {
    color: '#3d5a9e',
    name: 'Slapshot',
    values: [128, 131, 126, 118, 104, 98, 97, 101, 112, 124, 131, 135],
  },
  {
    color: '#a0472d',
    name: 'Full Court',
    values: [96, 94, 92, 99, 103, 95, 86, 80, 79, 83, 87, 88],
  },
  {
    color: '#2f7a5f',
    name: 'Extra Innings',
    values: [58, 57, 61, 70, 74, 77, 75, 72, 70, 73, 66, 64],
  },
  {
    color: '#b07a1f',
    name: 'Golden Glove',
    values: [40, 42, 45, 44, 48, 51, 55, 53, 58, 61, 60, 63],
  },
  {
    color: '#2a7a86',
    name: 'Power Play',
    values: [72, 70, 69, 74, 78, 80, 77, 79, 84, 90, 88, 91],
  },
  {
    color: '#9e2d45',
    name: 'Hail Mary',
    values: [150, 148, 141, 139, 144, 152, 160, 158, 163, 171, 168, 174],
  },
  { color: '#4a5a6e', name: 'Box Score', values: [33, 35, 34, 36, 39, 38, 41, 44, 43, 46, 47, 49] },
  {
    color: '#7a3d8f',
    name: 'Grand Slam',
    values: [210, 205, 214, 220, 231, 228, 236, 241, 238, 249, 255, 262],
  },
]

/** Catmull-Rom through `pts` ([x, y]), reparametrised by arc length: f(t) → { x, y, a } (a = tangent angle). */
export function curve(pts) {
  const P = [pts[0], ...pts, pts.at(-1)]
  const at = (s) => {
    const n = pts.length - 1
    const i = Math.min(n - 1, Math.floor(s * n))
    const u = s * n - i
    const [p0, p1, p2, p3] = [P[i], P[i + 1], P[i + 2], P[i + 3]]
    const k = (a, b, c, d) =>
      0.5 *
      (2 * b +
        (-a + c) * u +
        (2 * a - 5 * b + 4 * c - d) * u * u +
        (-a + 3 * b - 3 * c + d) * u * u * u)
    return [k(p0[0], p1[0], p2[0], p3[0]), k(p0[1], p1[1], p2[1], p3[1])]
  }
  const N = 400
  const table = [0]
  let prev = at(0)
  for (let i = 1; i <= N; i++) {
    const p = at(i / N)
    table.push(table[i - 1] + Math.hypot(p[0] - prev[0], p[1] - prev[1]))
    prev = p
  }
  const L = table[N]
  return (t) => {
    const want = Math.min(1, Math.max(0, t)) * L
    let lo = 0
    let hi = N
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1
      if (table[m] < want) lo = m
      else hi = m
    }
    const s = (lo + (want - table[lo]) / (table[hi] - table[lo] || 1)) / N
    const [x, y] = at(s)
    const [x2, y2] = at(Math.min(1, s + 0.002))
    const [x1, y1] = at(Math.max(0, s - 0.002))
    return { x, y, a: Math.atan2(y2 - y1, x2 - x1) }
  }
}

const POST = {
  vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position,1.);}',
  fragmentShader: `
    uniform sampler2D t; uniform vec2 res, E, ED, S, SD, F; uniform float ER, SR, k, VR, VR2, vk, px;
    varying vec2 v;
    float near(vec2 p, vec2 c, float r){ return 1. - smoothstep(0., r, distance(p, c)); }
    void main(){
      vec2 p = v * res;
      // Exit and entry flares.
      float me = near(p, E, ER) * k, ms = near(p, S, SR) * k * .55;
      float m = max(me, ms);
      vec2 dir = me >= ms ? ED : SD;
      // Lens vignette: sharp on the focus card, softer and dimmer toward the frame.
      float vg = smoothstep(VR, VR2, distance(p, F)) * vk;
      vec2 rd = normalize(p - F + .001);
      vec2 off = (dir * m * 46. + rd * vg * 16.) * px / res;
      vec4 base = texture2D(t, v);
      vec4 acc = vec4(0.);
      for (int i = 0; i < 12; i++) {
        float a = float(i) * 2.39996;
        vec2 disc = vec2(cos(a), sin(a)) * sqrt(float(i) / 11.) * vg * 10. * px / res;
        acc += texture2D(t, v + off * (float(i) / 11.) + disc);
      }
      acc /= 12.;
      vec4 o = mix(base, acc, clamp(max(m * 1.3, vg * 1.4), 0., 1.));
      float split = m + vg * .35;
      o.r = mix(o.r, texture2D(t, v + off * 1.1).r, split);
      o.b = mix(o.b, texture2D(t, v - off * .7).b, split);
      o.rgb += m * .22 * vec3(.55, .35, 1.) * o.a;
      o *= 1. - vg * .55;
      gl_FragColor = o;
    }`,
}

/**
 * Run the carousel in `canvas` (sized to its parent). `track(w, h)` returns the curve for the
 * canvas's size plus { size } (card height in px) and optionally z(t, size), depth in px (+ toward the viewer), turn(t) → extra [rx, ry, rz],
 * and flare (how far the exit pulls toward the lens, as a share of the camera distance). Pass `entry` / `exit` regions in canvas px.
 */
export async function carousel(
  canvas,
  { track, cards = CARDS, hold = 2.6, attack = 0.75, button } = {}
) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  await fonts()
  let s
  try {
    s = setup(canvas)
  } catch {
    canvas.closest('[data-fallback]')?.classList.add('flat')
    return
  }
  const { r, scene, cam } = s
  scene.add(new THREE.AmbientLight('#fff', 1.1))
  const key = new THREE.DirectionalLight('#fff', 1.2)
  key.position.set(-0.5, 0.8, 1.2)
  scene.add(key)
  const slabs = cards.map((c) => {
    const m = slab(c)
    scene.add(m)
    return m
  })
  const rt = new THREE.WebGLRenderTarget(2, 2, { samples: 4 })
  const post = new THREE.ShaderMaterial({
    ...POST,
    transparent: true,
    uniforms: {
      t: { value: rt.texture },
      res: { value: new THREE.Vector2() },
      E: { value: new THREE.Vector2() },
      ED: { value: new THREE.Vector2() },
      S: { value: new THREE.Vector2() },
      SD: { value: new THREE.Vector2() },
      ER: { value: 1 },
      F: { value: new THREE.Vector2() },
      VR: { value: 1 },
      VR2: { value: 2 },
      vk: { value: 0 },
      px: { value: 1 },
      SR: { value: 1 },
      k: { value: still ? 0 : 1 },
    },
  })
  const quad = new THREE.Scene()
  quad.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post))
  const qcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

  let W = 1
  let H = 1
  let path
  let size = 300
  let depth = () => 0
  let turn = () => [0, 0, 0]
  let flare = 0.45
  let offset = 0
  let square = () => 0
  let holdS = hold
  let attackS = attack
  const n = cards.length
  function fit() {
    const b = canvas.parentElement.getBoundingClientRect()
    W = b.width
    H = b.height
    const dpr = Math.min(devicePixelRatio, 2)
    r.setPixelRatio(dpr)
    r.setSize(W, H, false)
    rt.setSize(W * dpr, H * dpr)
    cam.aspect = W / H
    cam.position.z = H / 2 / Math.tan((cam.fov * Math.PI) / 360)
    cam.near = cam.position.z / 20
    cam.far = cam.position.z * 3
    cam.updateProjectionMatrix()
    const tk = track(W, H)
    path = tk.path
    size = tk.size
    depth = tk.z || (() => 0)
    turn = tk.turn || (() => [0, 0, 0])
    square = tk.square || (() => 0)
    flare = tk.flare ?? 0.45
    // The page's background clears a lane along the belt (landing.js), so it needs the path.
    canvas.track = { path, size, W, H }
    canvas.dispatchEvent(new CustomEvent('track', { detail: { path, size, W, H } }))
    // Shift the slots so that, at rest, one card sits exactly on the focus point.
    offset = tk.focus == null ? 0 : tk.focus - Math.round(tk.focus * n) / n
    // Flare regions: the ends of the visible run, in GL pixel space (y up).
    const e = path(0.93)
    const a = path(0.07)
    const u = post.uniforms
    u.res.value.set(W * dpr, H * dpr)
    u.E.value.set(e.x * dpr, (H - e.y) * dpr)
    u.ED.value.set(-Math.cos(e.a), Math.sin(e.a))
    u.ER.value = size * 1.1 * dpr
    u.S.value.set(a.x * dpr, (H - a.y) * dpr)
    u.SD.value.set(Math.cos(a.a), -Math.sin(a.a))
    u.SR.value = size * 0.8 * dpr
    u.px.value = dpr
    // The vignette centres on the focus point (or the middle of the run without one).
    const f = path(tk.focus ?? 0.5)
    u.F.value.set(f.x * dpr, (H - f.y) * dpr)
    u.VR.value = size * 0.95 * dpr
    u.VR2.value = size * 2.7 * dpr
    u.vk.value = tk.vignette || 0
    holdS = tk.hold ?? hold
    attackS = tk.attack ?? attack
  }

  let playing = !still
  let clock = 0
  let last = performance.now()
  let visible = true
  // Ease in and out, so the glide between rests is slow at both ends.
  const ease = (x) => {
    x = Math.min(1, Math.max(0, x))
    return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
  }
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (playing) clock += dt
    const steps = Math.floor(clock / holdS)
    const phase = steps + ease((clock - steps * holdS - (holdS - attackS)) / attackS)
    slabs.forEach((m, i) => {
      const t = ((((i + phase) / n + offset) % 1) + 1) % 1
      const p = path(t)
      // 0 through the readable run; ramps to 1 in the last 18% (exit) and first 10% (entry).
      const ex = Math.max(0, (t - 0.82) / 0.18)
      const en = Math.max(0, (0.1 - t) / 0.1)
      const lift = ex * ex
      const [tx, ty, tz] = turn(t, i)
      const z = depth(t, size) + lift * cam.position.z * flare + en * -size * 0.6
      // Scale x and y by depth so the card projects onto its point on the track at any z.
      const k = (cam.position.z - z) / cam.position.z
      m.position.set((p.x - W / 2) * k, (H / 2 - p.y) * k, z)
      m.scale.setScalar((size / 5.44) * (1 + lift * flare))
      // At the focus point the card is square to the viewer; elsewhere it keeps the belt's lean.
      const lean = 1 - square(t)
      m.rotation.set(
        0.05 * lean - lift * 0.5 + tx,
        -0.3 * lean + lift * 1.3 - en * 0.6 + ty,
        -p.a * 0.12 * lean + lift * 0.4 + tz
      )
      m.visible = t > 0.005 && t < 0.995
    })
    r.setRenderTarget(rt)
    r.clear()
    r.render(scene, cam)
    r.setRenderTarget(null)
    r.clear()
    r.render(quad, qcam)
    if (visible && (playing || !frame.done)) requestAnimationFrame(frame)
    frame.done = !playing
  }
  fit()
  addEventListener('resize', fit)
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting
    if (visible) {
      last = performance.now()
      frame.done = false
      requestAnimationFrame(frame)
    }
  }).observe(canvas)
  if (button) {
    const label = () => {
      button.textContent = playing ? 'Pause' : 'Play'
      button.setAttribute(
        'aria-label',
        playing ? 'Pause the sample cards' : 'Play the sample cards'
      )
    }
    label()
    button.addEventListener('click', () => {
      playing = !playing
      label()
      last = performance.now()
      frame.done = false
      requestAnimationFrame(frame)
    })
  }
  document.documentElement.classList.add('has3d')
}

/** The t on `path` nearest the point F. */
export function nearest(path, F) {
  let best = 0
  let d = Infinity
  for (let i = 0; i <= 500; i++) {
    const p = path(i / 500)
    const e = Math.hypot(p.x - F.x, p.y - F.y)
    if (e < d) {
      d = e
      best = i / 500
    }
  }
  return best
}

/**
 * Depth focus: the card at `focus` is closest and square-on; away from it cards fall back steeply
 * and turn away (opposite ways on either side), so the ends stay quiet.
 */
export function focusTrack(
  path,
  size,
  focus,
  { width = 0.085, near = 3.1, far = 4.2, angle = 0.95 } = {}
) {
  const bell = (t) => Math.exp(-(((t - focus) / width) ** 2))
  // How far a card has turned away: stays near 0 for the focus card's neighbours, rises toward the ends.
  const away = (t) => (1 - bell(t)) ** 2.6
  // A fixed random lean per card, used only near the ends of the belt.
  const rand = (i, k) => {
    const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453
    return (v - Math.floor(v)) * 2 - 1
  }
  return {
    path,
    size,
    focus,
    flare: 0.06,
    vignette: 1,
    hold: 10,
    attack: 1.8,
    square: (t) => 1 - away(t),
    z: (t, s) => s * (near * bell(t) - far * (1 - bell(t))),
    turn: (t, i) => {
      const a = away(t)
      const end = Math.max(0, (1 - bell(t) - 0.8) / 0.2) ** 2
      const side = t < focus ? -1 : 1
      return [
        0.12 * a + rand(i, 1) * 0.45 * end,
        side * angle * a + rand(i, 2) * 0.7 * end,
        side * 0.08 * a + rand(i, 3) * 0.4 * end,
      ]
    },
  }
}
