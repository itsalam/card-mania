// The slabbed card in 3D, and the renderer it's drawn with.
import * as THREE from './vendor/three.module.js'
import { back, front, label } from './art.js'
export { THREE }
const tex = (k) => {
  const t = new THREE.CanvasTexture(k)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
const rr = (w, h, r) => {
  const s = new THREE.Shape(),
    x = -w / 2,
    y = -h / 2
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y)
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0)
  s.lineTo(x + w, y + h - r)
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2)
  s.lineTo(x + r, y + h)
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI)
  s.lineTo(x, y + r)
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5)
  return s
}
const face = (w, h, r, m) => {
  const g = new THREE.ShapeGeometry(rr(w, h, r), 8),
    p = g.attributes.position,
    u = g.attributes.uv
  for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5)
  return new THREE.Mesh(g, m)
}
let G
const geo = () => {
  if (G) return G
  const ring = rr(3.3, 5.3, 0.2)
  ring.holes.push(
    new THREE.Path(
      rr(2.62, 3.66, 0.06)
        .getPoints(6)
        .map((p) => new THREE.Vector2(p.x, p.y - 0.52))
        .reverse()
    )
  )
  ring.holes.push(
    new THREE.Path(
      rr(2.7, 0.72, 0.05)
        .getPoints(6)
        .map((p) => new THREE.Vector2(p.x, p.y + 1.98))
        .reverse()
    )
  )
  return (G = {
    shell: new THREE.ExtrudeGeometry(rr(3.3, 5.3, 0.2), {
      depth: 0.2,
      bevelEnabled: true,
      bevelSize: 0.07,
      bevelThickness: 0.07,
      bevelSegments: 4,
      curveSegments: 10,
    }).translate(0, 0, -0.1),
    ring: new THREE.ExtrudeGeometry(ring, {
      depth: 0.16,
      bevelEnabled: false,
      curveSegments: 8,
    }).translate(0, 0, -0.08),
  })
}
/** A slabbed card, `d` = { color, name, values }. 3.44 wide, 5.44 tall, centred on the origin. */
export function slab(d) {
  const g = new THREE.Group(),
    q = geo(),
    M = THREE.MeshStandardMaterial
  const f = face(2.5, 3.5, 0.07, new M({ map: tex(front(d.color, 750)), roughness: 0.62 }))
  f.position.set(0, -0.52, 0.03)
  const b = face(2.5, 3.5, 0.07, new M({ map: tex(back(d.color, d.values, 750)), roughness: 0.75 }))
  b.rotation.y = Math.PI
  b.position.set(0, -0.52, -0.03)
  const lt = tex(label(d.name, d.values.at(-1))),
    l = face(2.66, 0.62, 0.04, new M({ map: lt, roughness: 0.6 }))
  l.position.set(0, 1.98, 0.04)
  const l2 = face(2.66, 0.62, 0.04, new M({ map: lt, roughness: 0.6 }))
  l2.rotation.y = Math.PI
  l2.position.set(0, 1.98, -0.04)
  const ring = new THREE.Mesh(
    q.ring,
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.5,
      roughness: 0.45,
      depthWrite: false,
    })
  )
  const shell = new THREE.Mesh(
    q.shell,
    new THREE.MeshPhysicalMaterial({
      color: '#000000',
      transparent: true,
      opacity: 1,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      roughness: 0.05,
      metalness: 0,
      specularIntensity: 0.5,
      clearcoat: 0.45,
      clearcoatRoughness: 0.03,
      envMapIntensity: 0.85,
      depthWrite: false,
    })
  )
  shell.renderOrder = 3
  const tint = new THREE.Mesh(
    q.shell,
    new THREE.MeshBasicMaterial({
      color: '#a48dbb',
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    })
  )
  tint.renderOrder = 1
  g.add(tint)
  ring.renderOrder = 2
  g.add(f, b, l, l2, ring, shell)
  g.userData.d = d
  return g
}
/** Renderer + camera. The page places the camera so one world unit is one CSS pixel at z=0. */
export function setup(canvas, { fov = 26 } = {}) {
  const r = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
  r.setPixelRatio(Math.min(devicePixelRatio, 2))
  const scene = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(fov, 1, 0.1, 300)
  const e = new THREE.Scene()
  e.background = new THREE.Color('#1c1724')
  for (const [x, y, z, w, h, i] of [
    [-7, 5, 6, 3, 10, 7],
    [-3, 4, 9, 0.7, 10, 6],
    [6, 3, 7, 1.6, 10, 9],
    [9, 2, 3, 0.6, 10, 9],
    [0, 9, 0, 10, 3, 6],
  ]) {
    const p = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(i, i, i), side: 2 })
    )
    p.position.set(x, y, z)
    p.lookAt(0, 0, 0)
    e.add(p)
  }
  const pm = new THREE.PMREMGenerator(r)
  scene.environment = pm.fromScene(e, 0.03).texture
  scene.environmentIntensity = 0.55
  const s = { r, scene, cam }
  s.size = () => {
    const w = innerWidth,
      h = innerHeight
    r.setSize(w, h, false)
    cam.aspect = w / h
    cam.updateProjectionMatrix()
  }
  return s
}
