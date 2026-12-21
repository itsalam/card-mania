// Vintage-print card art, drawn on 2D canvas. No three.js here, so the page can use it without the 3D code.
// Every card name, value and event is an invented sample.
export const YEAR = [
  ['Jan', 124],
  ['Feb', 122],
  ['Mar', 146],
  ['Apr', 168],
  ['May', 162],
  ['Jun', 151],
  ['Jul', 143],
  ['Aug', 158],
  ['Sep', 194],
  ['Oct', 248],
  ['Nov', 221],
  ['Dec', 219],
]
export const DECK = [
  {
    id: 'box',
    name: 'The Shadow Box',
    no: 1,
    value: 219,
    bg: '#662d91',
    bg2: '#7b41a8',
    ink: '#2a1540',
    pop: '#f0532d',
    band: '#f4c534',
  },
  {
    id: 'base',
    name: 'Extra Innings',
    no: 2,
    value: 64,
    bg: '#e8482b',
    bg2: '#f2653f',
    ink: '#4a1010',
    pop: '#1d6fa5',
    band: '#f4e9cf',
  },
  {
    id: 'puck',
    name: 'Slapshot',
    no: 3,
    value: 135,
    bg: '#1d6fa5',
    bg2: '#3487bd',
    ink: '#0c2a45',
    pop: '#f4c534',
    band: '#e8482b',
  },
  {
    id: 'hoop',
    name: 'Full Court',
    no: 4,
    value: 88,
    bg: '#f0a91f',
    bg2: '#f7bd45',
    ink: '#5a2406',
    pop: '#662d91',
    band: '#662d91',
  },
  {
    id: 'foot',
    name: 'Fourth Down',
    no: 5,
    value: 52,
    bg: '#17735c',
    bg2: '#278a71',
    ink: '#06302a',
    pop: '#f4c534',
    band: '#f0532d',
  },
]
export const money = (n) => '$' + n.toLocaleString('en-CA')
const W = 750,
  H = 1050,
  STOCK = '#ece5d6'
const cv = (w, h) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')]
}
let seed = 7
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
function dots(c, x0, y0, x1, y1, step, size, fill) {
  c.fillStyle = fill
  let r = 0
  for (let y = y0; y < y1; y += step * 0.5, r++)
    for (let x = x0 + (r % 2) * step * 0.5; x < x1; x += step) {
      const s = size(x, y)
      if (s > 0.4) {
        c.beginPath()
        c.arc(x, y, Math.min(s, step * 0.52), 0, 7)
        c.fill()
      }
    }
}
const hex = new Path2D('M50 4 90 27v46L50 96 10 73V27Z'),
  top_ = new Path2D('M50 50 10 27 50 4l40 23Z'),
  right_ = new Path2D('M50 50 90 27v46L50 96Z'),
  line_ = new Path2D('M50 4 90 27v46L50 96 10 73V27ZM50 34 90 57M10 43 50 66')
export function drawMark(c, x, y, s, rot, k = {}) {
  c.save()
  c.translate(x, y)
  c.rotate(rot || 0)
  c.scale(s / 100, s / 100)
  c.translate(-50, -50)
  c.fillStyle = k.left || '#8f5bb8'
  c.fill(hex)
  c.fillStyle = k.top || '#c9a5e4'
  c.fill(top_)
  c.fillStyle = k.right || '#4b1d6f'
  c.fill(right_)
  c.lineWidth = 7.5
  c.lineJoin = c.lineCap = 'round'
  c.strokeStyle = k.line || STOCK
  c.stroke(line_)
  c.restore()
}
const SUB = {
  box(c) {
    drawMark(c, 400, 420, 450, 0.2)
  },
  base(c) {
    c.fillStyle = STOCK
    c.beginPath()
    c.arc(430, 400, 205, 0, 7)
    c.fill()
    c.strokeStyle = '#c92f1c'
    c.lineWidth = 9
    for (const s of [-1, 1]) {
      const p = (a) => [430 + s * (250 - 205 * Math.cos(a) * 0.78), 400 + 205 * Math.sin(a) * 0.98]
      c.beginPath()
      for (let a = -0.95; a <= 0.96; a += 0.05) {
        const q = p(a)
        c.lineTo(...q)
      }
      c.stroke()
      for (let a = -0.85; a <= 0.86; a += 0.17) {
        const q = p(a)
        c.beginPath()
        c.moveTo(q[0] - 20, q[1] - 9)
        c.lineTo(q[0], q[1])
        c.lineTo(q[0] + 20, q[1] - 9)
        c.stroke()
      }
    }
  },
  puck(c) {
    c.save()
    c.translate(400, 450)
    c.rotate(-0.22)
    c.fillStyle = '#14202e'
    c.beginPath()
    c.ellipse(0, 56, 240, 92, 0, 0, 7)
    c.fill()
    c.fillRect(-240, -20, 480, 76)
    c.fillStyle = '#33475c'
    c.beginPath()
    c.ellipse(0, -20, 240, 92, 0, 0, 7)
    c.fill()
    c.strokeStyle = STOCK
    c.lineWidth = 10
    c.beginPath()
    c.ellipse(0, -20, 172, 62, 0, 0, 7)
    c.stroke()
    c.restore()
    drawMark(c, 395, 428, 96, -0.22)
  },
  hoop(c) {
    c.fillStyle = '#e8662b'
    c.beginPath()
    c.arc(410, 410, 212, 0, 7)
    c.fill()
    c.save()
    c.beginPath()
    c.arc(410, 410, 212, 0, 7)
    c.clip()
    c.translate(410, 410)
    c.rotate(0.5)
    c.strokeStyle = '#4a1a06'
    c.lineWidth = 12
    c.beginPath()
    c.moveTo(-220, 0)
    c.lineTo(220, 0)
    c.moveTo(0, -220)
    c.lineTo(0, 220)
    c.stroke()
    for (const s of [-1, 1]) {
      c.beginPath()
      c.arc(s * 270, 0, 190, 0, 7)
      c.stroke()
    }
    c.restore()
  },
  foot(c) {
    c.save()
    c.translate(405, 410)
    c.rotate(-0.6)
    c.fillStyle = '#8a3f1c'
    c.beginPath()
    c.moveTo(-275, 0)
    c.quadraticCurveTo(0, -265, 275, 0)
    c.quadraticCurveTo(0, 265, -275, 0)
    c.fill()
    c.save()
    c.clip()
    c.strokeStyle = STOCK
    c.lineWidth = 20
    for (const x of [-178, 178]) {
      c.beginPath()
      c.moveTo(x, -160)
      c.quadraticCurveTo(x * 0.86, 0, x, 160)
      c.stroke()
    }
    c.restore()
    c.strokeStyle = STOCK
    c.lineWidth = 11
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(-82, -22)
    c.lineTo(82, -22)
    for (let x = -66; x <= 66; x += 33) {
      c.moveTo(x, -46)
      c.lineTo(x, 4)
    }
    c.stroke()
    c.restore()
  },
}
function age(c) {
  for (let i = 0; i < 2600; i++) {
    c.fillStyle = `rgba(${rnd() > 0.5 ? '255,250,235' : '60,40,30'},${rnd() * 0.14})`
    c.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2.4, 1 + rnd() * 2.4)
  }
  const g = c.createRadialGradient(W / 2, H / 2, 420, W / 2, H / 2, 690)
  g.addColorStop(0, 'rgba(120,80,30,0)')
  g.addColorStop(1, 'rgba(120,80,30,.17)')
  c.fillStyle = g
  c.fillRect(0, 0, W, H)
}
export function front(d) {
  const [k, c] = cv(W, H)
  c.fillStyle = STOCK
  c.fillRect(0, 0, W, H)
  c.save()
  c.beginPath()
  c.roundRect(40, 40, W - 80, H - 80, 14)
  c.clip()
  c.fillStyle = d.bg
  c.fillRect(0, 0, W, H)
  c.fillStyle = d.bg2
  for (let i = 0; i < 26; i += 2) {
    const a = (i / 26) * Math.PI * 2 + 0.1,
      b = a + Math.PI / 13
    c.beginPath()
    c.moveTo(400, 420)
    c.lineTo(400 + 1200 * Math.cos(a), 420 + 1200 * Math.sin(a))
    c.lineTo(400 + 1200 * Math.cos(b), 420 + 1200 * Math.sin(b))
    c.fill()
  }
  dots(c, 40, 40, W - 40, H, 15, (x, y) => (y - 420 + (W - x) * 0.35) / 72, d.ink)
  c.save()
  c.translate(0, 830)
  c.rotate(-0.5)
  for (const [i, f] of [d.pop, STOCK, d.band].entries()) {
    c.fillStyle = f
    c.fillRect(-300, -205 + i * 44, 1500, 34)
  }
  c.restore()
  const [s, sc] = cv(W, H)
  SUB[d.id](sc)
  sc.globalCompositeOperation = 'source-atop'
  dots(sc, 40, 40, W - 40, 900, 13, (x, y) => ((x - 430) * 0.55 + (y - 400)) / 46, d.ink)
  const [t, tc] = cv(W, H)
  tc.drawImage(s, 0, 0)
  tc.globalCompositeOperation = 'source-in'
  tc.fillStyle = d.ink
  tc.fillRect(0, 0, W, H)
  c.drawImage(t, -26, 30)
  const [t2, tc2] = cv(W, H)
  tc2.drawImage(s, 0, 0)
  tc2.globalCompositeOperation = 'source-in'
  tc2.fillStyle = d.pop
  tc2.fillRect(0, 0, W, H)
  c.drawImage(t2, 9, -7)
  c.drawImage(s, 0, 0)
  c.fillStyle = d.ink
  c.beginPath()
  c.moveTo(40, 838)
  c.lineTo(W - 40, 778)
  c.lineTo(W - 40, H)
  c.lineTo(40, H)
  c.fill()
  c.fillStyle = d.band
  c.beginPath()
  c.moveTo(40, 826)
  c.lineTo(W - 40, 766)
  c.lineTo(W - 40, 792)
  c.lineTo(40, 852)
  c.fill()
  c.restore()
  c.fillStyle = STOCK
  c.textBaseline = 'alphabetic'
  let fs = 86
  do {
    c.font = `${fs--}px "Alfa Slab One",serif`
  } while (c.measureText(d.name).width > 590)
  c.save()
  c.translate(78, 944)
  c.rotate(-0.045)
  c.fillStyle = d.pop
  c.fillText(d.name, 5, 6)
  c.fillStyle = STOCK
  c.fillText(d.name, 0, 0)
  c.restore()
  c.fillStyle = d.band
  c.beginPath()
  c.arc(118, 122, 52, 0, 7)
  c.fill()
  c.lineWidth = 7
  c.strokeStyle = STOCK
  c.stroke()
  c.fillStyle = d.band === '#f4e9cf' || d.band === '#f4c534' ? d.ink : STOCK
  c.font = '50px "Alfa Slab One",serif'
  c.textAlign = 'center'
  c.fillText(d.no, 118, 141)
  c.textAlign = 'left'
  age(c)
  return k
}
export function back(d) {
  const [k, c] = cv(W, H),
    ink = '#4b1d6f',
    red = '#c63a1c'
  c.fillStyle = '#cdbfa6'
  c.fillRect(0, 0, W, H)
  c.fillStyle = '#e6dcc8'
  c.beginPath()
  c.roundRect(34, 34, W - 68, H - 68, 16)
  c.fill()
  c.fillStyle = ink
  c.beginPath()
  c.roundRect(34, 34, W - 68, 150, [16, 16, 0, 0])
  c.fill()
  c.fillStyle = '#e6dcc8'
  c.beginPath()
  c.arc(120, 109, 54, 0, 7)
  c.fill()
  c.fillStyle = ink
  c.font = '56px "Alfa Slab One",serif'
  c.textAlign = 'center'
  c.fillText(d.no, 120, 129)
  c.textAlign = 'left'
  c.fillStyle = '#e6dcc8'
  c.font = '52px "Alfa Slab One",serif'
  c.fillText(d.name, 200, 112)
  c.font = '26px "Space Mono",monospace'
  c.fillText('Complete market record', 200, 154)
  c.fillStyle = red
  c.font = 'bold 27px "Space Mono",monospace'
  c.fillText('MONTH', 70, 238)
  c.textAlign = 'right'
  c.fillText('VALUE', 430, 238)
  c.fillText('CHANGE', 680, 238)
  c.fillRect(58, 252, 634, 5)
  c.font = '33px "Space Mono",monospace'
  YEAR.forEach(([m, v], i) => {
    const y = 300 + i * 46,
      ch = i ? v - YEAR[i - 1][1] : 0
    if (i % 2) {
      c.fillStyle = 'rgba(75,29,111,.11)'
      c.fillRect(58, y - 34, 634, 46)
    }
    c.fillStyle = ink
    c.textAlign = 'left'
    c.fillText(m, 70, y)
    c.textAlign = 'right'
    c.fillText('$' + v, 430, y)
    c.fillStyle = ch < 0 ? red : ink
    c.fillText(i ? (ch < 0 ? '−' : '+') + Math.abs(ch) : '·', 680, y)
  })
  c.fillStyle = ink
  c.fillRect(58, 832, 634, 5)
  c.save()
  c.translate(70, 985)
  c.strokeStyle = red
  c.lineWidth = 9
  c.lineJoin = 'round'
  c.beginPath()
  YEAR.forEach(([, v], i) => c.lineTo(i * 55.4, -(v - 115) * 0.9))
  c.stroke()
  c.restore()
  age(c)
  return k
}
export function label(d) {
  const [k, c] = cv(900, 210)
  c.fillStyle = '#f5f0e6'
  c.fillRect(0, 0, 900, 210)
  c.fillStyle = '#4b1d6f'
  c.fillRect(0, 0, 900, 16)
  c.fillRect(0, 194, 900, 16)
  drawMark(c, 100, 105, 130, 0, {
    line: '#4b1d6f',
    left: '#b894d3',
    top: '#e6d5f2',
    right: '#7b41a8',
  })
  c.fillStyle = '#2a1540'
  c.font = '44px "Alfa Slab One",serif'
  c.fillText(d.name, 190, 96)
  c.font = '30px "Space Mono",monospace'
  c.fillText('Sample card No. ' + d.no, 190, 148)
  return k
}

/** The canvases draw with web fonts, so wait for them first. */
export async function fonts() {
  await Promise.all(
    ['50px "Alfa Slab One"', '30px "Space Mono"', 'bold 27px "Space Mono"'].map((f) =>
      document.fonts.load(f)
    )
  ).catch(() => {})
}
