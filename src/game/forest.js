// Forest track: a mountain road through a pine forest on an early morning.
// Snow-capped peaks, layered forested hills, wildlife (deer, bears, tigers)
// wandering between the trees, a log cabin, sunbeams and drifting pollen.
import { mountains, pineRidge, pineSprite } from './nature.js'
import { beam, drawSprite, finishSign, groundFinish, lightDot, post, sprite, stripes } from './scenery.js'
import {
  FINISH_X, ROAD_FAR, ROAD_NEAR, START_X, P, groundBand, mod, pxPerM, rand, sy, visX, wallRect,
} from './world.js'

const ANIMAL_GAP = 30 // metres between wildlife spots
const ANIMAL_SCALE = 1.35 // a little larger than life so they read at a distance

// ---------------------------------------------------------------- far layers
function birds(ctx, cam, t) {
  ctx.strokeStyle = 'rgba(30,40,50,0.55)'
  ctx.lineWidth = 1.2
  ctx.lineCap = 'round'
  for (let i = 0; i < 6; i++) {
    const span = cam.W + 160
    const x = mod(t * (14 + i) + i * 34 + rand(i, 1) * 60, span) - 80
    const y = cam.H * (0.08 + rand(i, 2) * 0.1) + Math.sin(t * 0.6 + i) * 4
    const flap = Math.sin(t * 7 + i * 1.3) * 3
    const w = 4 + rand(i, 3) * 2
    ctx.beginPath()
    ctx.moveTo(x - w, y - flap)
    ctx.quadraticCurveTo(x - w * 0.4, y - 1.5, x, y)
    ctx.quadraticCurveTo(x + w * 0.4, y - 1.5, x + w, y - flap)
    ctx.stroke()
  }
}

function far(ctx, cam, look, t) {
  mountains(ctx, cam, 3200, {
    period: 1100, minH: 280, maxH: 650, seed: 11, snowLine: 0.6,
    rock: '#8d9db3', rockShade: '#5d6c84', snow: '#f5f8fc', snowShade: '#b8c6da',
  })
  // morning mist pooled in the valleys
  const mist = ctx.createLinearGradient(0, cam.hor - cam.H * 0.1, 0, cam.hor)
  mist.addColorStop(0, 'rgba(225,235,238,0)')
  mist.addColorStop(1, 'rgba(225,235,238,0.75)')
  ctx.fillStyle = mist
  ctx.fillRect(0, cam.hor - cam.H * 0.1, cam.W, cam.H * 0.1)
  pineRidge(ctx, cam, 1100, 20, 90, 0.003, 2.1, '#58807c', 24, 6)
  pineRidge(ctx, cam, 420, 6, 34, 0.008, 5.3, '#3c6650', 14, 6)
  pineRidge(ctx, cam, 170, 2, 8, 0.03, 0.7, '#2a4c35', 11, 5)
  birds(ctx, cam, t)
  const haze = ctx.createLinearGradient(0, cam.hor - cam.H * 0.14, 0, cam.hor + 6)
  haze.addColorStop(0, `rgba(${look.haze},0)`)
  haze.addColorStop(1, `rgba(${look.haze},0.5)`)
  ctx.fillStyle = haze
  ctx.fillRect(0, cam.hor - cam.H * 0.14, cam.W, cam.H * 0.14 + 6)
}

// ---------------------------------------------------------------- ground
function ground(ctx, cam, skids) {
  groundBand(ctx, cam, 300, 34, 'forestFloor', 'rgba(214,228,222,0.16)')
  groundBand(ctx, cam, 34, 26.2, 'forestFloor')
  groundBand(ctx, cam, 26.2, ROAD_FAR, 'dirt')
  groundBand(ctx, cam, ROAD_FAR, ROAD_NEAR, 'asphalt', 'rgba(30,45,35,0.1)')
  groundBand(ctx, cam, ROAD_NEAR, 9.2, 'dirt')
  groundBand(ctx, cam, 9.2, 5, 'forestFloor')
  // long morning shadows of the trees falling across the road
  const [a, b] = visX(cam, 17)
  ctx.fillStyle = 'rgba(10,25,15,0.16)'
  for (let k = Math.floor(a / 13) - 2; k <= Math.floor(b / 13) + 2; k++) {
    if (rand(k, 41) < 0.35) continue
    const x = k * 13 + rand(k, 42) * 6
    const w = 1.5 + rand(k, 43) * 3.5
    ctx.beginPath()
    const p = [P(cam, x, 0, 27), P(cam, x + w, 0, 27), P(cam, x + w + 9, 0, 9.5), P(cam, x + 9, 0, 9.5)]
    ctx.moveTo(...p[0])
    for (const q of p.slice(1)) ctx.lineTo(...q)
    ctx.fill()
  }
  stripes(ctx, cam, 10.25, 10.37, 1e6, 1e6, 'rgba(245,245,240,0.85)')
  stripes(ctx, cam, 24.13, 24.25, 1e6, 1e6, 'rgba(245,245,240,0.85)')
  for (const z of [13.75, 20.75]) stripes(ctx, cam, z - 0.07, z + 0.07, 3, 9, 'rgba(245,245,240,0.8)')
  stripes(ctx, cam, 17.05, 17.18, 1e6, 1e6, 'rgba(250,204,21,0.9)')
  stripes(ctx, cam, 17.32, 17.45, 1e6, 1e6, 'rgba(250,204,21,0.9)')
  groundFinish(ctx, cam, skids)
}

// ---------------------------------------------------------------- sprites
function cabinSprite() {
  return sprite('cabin', 11, 9, 14, (g) => {
    const Y = (y) => 9 - y
    // log walls
    for (let y = 0, k = 0; y < 4.2; y += 0.42, k++) {
      const gr = g.createLinearGradient(0, Y(y + 0.42), 0, Y(y))
      gr.addColorStop(0, '#9a6a3f')
      gr.addColorStop(0.5, k % 2 ? '#7d522e' : '#87592f')
      gr.addColorStop(1, '#4e321b')
      g.fillStyle = gr
      g.beginPath()
      g.roundRect(0.6, Y(y + 0.42), 9.8, 0.42, 0.2)
      g.fill()
      g.fillStyle = '#b98a5a'
      for (const x of [0.6, 10.2]) {
        g.beginPath()
        g.arc(x + 0.1, Y(y + 0.21), 0.2, 0, Math.PI * 2)
        g.fill()
      }
    }
    // windows with warm light inside, and a door
    for (const x of [1.8, 7.0]) {
      g.fillStyle = '#3a2412'
      g.fillRect(x - 0.12, Y(3.22), 1.84, 1.54)
      const gl = g.createLinearGradient(0, Y(3.1), 0, Y(1.8))
      gl.addColorStop(0, '#ffe7a8')
      gl.addColorStop(1, '#f0a24a')
      g.fillStyle = gl
      g.fillRect(x, Y(3.1), 1.6, 1.3)
      g.fillStyle = '#3a2412'
      g.fillRect(x + 0.76, Y(3.1), 0.08, 1.3)
      g.fillRect(x, Y(2.5), 1.6, 0.08)
    }
    g.fillStyle = '#4a2c16'
    g.fillRect(4.6, Y(2.9), 1.4, 2.9)
    g.fillStyle = '#d6a64a'
    g.beginPath()
    g.arc(5.8, Y(1.45), 0.07, 0, Math.PI * 2)
    g.fill()
    // stone chimney
    g.fillStyle = '#77736c'
    g.fillRect(8.3, Y(7.6), 1.1, 3.2)
    g.fillStyle = 'rgba(0,0,0,0.2)'
    for (let y = 4.6; y < 7.6; y += 0.4) g.fillRect(8.3, Y(y), 1.1, 0.05)
    // roof
    g.fillStyle = '#3b2a22'
    g.beginPath()
    g.moveTo(-0.2, Y(4.1))
    g.lineTo(5.5, Y(7.0))
    g.lineTo(11.2, Y(4.1))
    g.lineTo(10.6, Y(3.9))
    g.lineTo(5.5, Y(6.6))
    g.lineTo(0.4, Y(3.9))
    g.closePath()
    g.fill()
    g.fillStyle = '#5a4033'
    g.beginPath()
    g.moveTo(0.4, Y(3.95))
    g.lineTo(5.5, Y(6.6))
    g.lineTo(10.6, Y(3.95))
    g.lineTo(10.6, Y(4.2))
    g.lineTo(0.4, Y(4.2))
    g.fill()
    g.fillStyle = 'rgba(0,0,0,0.25)'
    g.fillRect(0.6, Y(4.2), 9.8, 0.3)
    // porch and firewood
    g.fillStyle = '#6b4626'
    g.fillRect(0.3, Y(0.3), 10.4, 0.3)
    for (let k = 0; k < 9; k++) {
      g.fillStyle = k % 2 ? '#a0703f' : '#8a5c31'
      g.beginPath()
      g.arc(1.0 + (k % 3) * 0.32, Y(0.5 + Math.floor(k / 3) * 0.3), 0.16, 0, Math.PI * 2)
      g.fill()
    }
  })
}

function chimneySmoke(ctx, cam, x, y, z, t) {
  const s = pxPerM(cam, z)
  for (let i = 0; i < 9; i++) {
    const age = mod(t * 0.18 + i / 9, 1)
    const [px, py] = P(cam, x + age * 5 + Math.sin(age * 6 + i) * 0.4, y + age * 9, z)
    const r = (0.5 + age * 2.4) * s
    const g = ctx.createRadialGradient(px, py, 0, px, py, r)
    g.addColorStop(0, `rgba(235,238,240,${0.35 * (1 - age)})`)
    g.addColorStop(1, 'rgba(235,238,240,0)')
    ctx.fillStyle = g
    ctx.fillRect(px - r, py - r, r * 2, r * 2)
  }
}

function fernSprite(seed) {
  return sprite('fern' + seed, 3, 1.6, 20, (g) => {
    const Y = (y) => 1.6 - y
    for (let k = 0; k < 14; k++) {
      const a = -Math.PI * 0.95 + (k / 13) * Math.PI * 0.9 + (rand(seed + k, 1) - 0.5) * 0.2
      const len = 0.8 + rand(seed + k, 2) * 0.6
      g.strokeStyle = `hsl(${95 + rand(seed + k, 3) * 30},45%,${24 + rand(seed + k, 4) * 14}%)`
      g.lineWidth = 0.05
      g.beginPath()
      const ex = 1.5 + Math.cos(a) * len
      const ey = Math.abs(Math.sin(a)) * len * 0.9
      g.moveTo(1.5, Y(0))
      g.quadraticCurveTo(1.5 + Math.cos(a) * len * 0.4, Y(ey * 1.25), ex, Y(ey * 0.6))
      g.stroke()
      // leaflets along the frond
      g.lineWidth = 0.035
      for (let f = 0.25; f < 1; f += 0.12) {
        const px = 1.5 + (ex - 1.5) * f
        const py = ey * (1.25 * 2 * f * (1 - f) + 0.6 * f * f)
        g.beginPath()
        g.moveTo(px, Y(py))
        g.lineTo(px - 0.08, Y(py + 0.12 * (1 - f)))
        g.moveTo(px, Y(py))
        g.lineTo(px + 0.08, Y(py + 0.12 * (1 - f)))
        g.stroke()
      }
    }
  })
}

function rockSprite(seed) {
  return sprite('rock' + seed, 2.4, 1.4, 20, (g) => {
    const Y = (y) => 1.4 - y
    const gr = g.createLinearGradient(0, 0, 2.4, 0)
    gr.addColorStop(0, '#a3a39a')
    gr.addColorStop(1, '#55574f')
    g.fillStyle = gr
    g.beginPath()
    g.moveTo(0.1, Y(0))
    g.quadraticCurveTo(0.0, Y(0.9 + rand(seed, 1) * 0.3), 0.9, Y(1.2))
    g.quadraticCurveTo(1.9, Y(1.3), 2.3, Y(0.3))
    g.lineTo(2.3, Y(0))
    g.closePath()
    g.fill()
    // moss on top
    g.fillStyle = 'rgba(92,130,52,0.85)'
    g.beginPath()
    g.ellipse(1.0, Y(1.12), 0.7, 0.14, -0.1, 0, Math.PI * 2)
    g.fill()
  })
}

function stumpSprite() {
  return sprite('stump', 1.2, 0.9, 24, (g) => {
    const Y = (y) => 0.9 - y
    const gr = g.createLinearGradient(0.1, 0, 1.1, 0)
    gr.addColorStop(0, '#7a5534')
    gr.addColorStop(1, '#3d2816')
    g.fillStyle = gr
    g.fillRect(0.15, Y(0.75), 0.9, 0.75)
    g.fillStyle = '#c59a64'
    g.beginPath()
    g.ellipse(0.6, Y(0.75), 0.45, 0.1, 0, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = 'rgba(90,60,30,0.6)'
    g.lineWidth = 0.02
    for (const r of [0.12, 0.24, 0.36]) {
      g.beginPath()
      g.ellipse(0.6, Y(0.75), r, r * 0.22, 0, 0, Math.PI * 2)
      g.stroke()
    }
  })
}

// ---------------------------------------------------------------- wildlife
function leg(ctx, x, y, len, swing, width, color, hoof) {
  const kx = x + Math.sin(swing) * len * 0.5
  const ky = y + Math.cos(swing) * len * 0.5
  const fx = kx + Math.sin(swing * 0.4) * len * 0.5
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(kx, ky)
  ctx.lineTo(fx, 0)
  ctx.stroke()
  if (hoof) {
    ctx.fillStyle = hoof
    ctx.fillRect(fx - width * 0.6, -0.06, width * 1.2, 0.06)
  }
}

function drawDeer(ctx, phase, grazing, buck) {
  const sw = grazing ? 0 : Math.sin(phase) * 0.42
  ctx.lineCap = 'round'
  leg(ctx, 0.52, -0.95, 0.95, -sw, 0.075, '#5e3b1f', '#1d140c')
  leg(ctx, -0.5, -0.98, 0.98, sw, 0.085, '#5e3b1f', '#1d140c')
  // body
  const g = ctx.createLinearGradient(0, -1.35, 0, -0.75)
  g.addColorStop(0, '#9a6337')
  g.addColorStop(0.7, '#b07a48')
  g.addColorStop(1, '#e2c9a6')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.ellipse(0, -1.05, 0.74, 0.3, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#f3ebe0'
  ctx.beginPath()
  ctx.ellipse(-0.68, -1.1, 0.12, 0.17, 0, 0, Math.PI * 2)
  ctx.fill()
  // neck and head
  const hx = grazing ? 0.98 : 0.86
  const hy = grazing ? -0.32 : -1.78
  ctx.fillStyle = '#a56c3d'
  ctx.beginPath()
  ctx.moveTo(0.38, -1.25)
  ctx.lineTo(0.62, -0.9)
  ctx.lineTo(hx + 0.08, hy + 0.08)
  ctx.lineTo(hx - 0.12, hy - 0.02)
  ctx.closePath()
  ctx.fill()
  ctx.save()
  ctx.translate(hx, hy)
  ctx.rotate(grazing ? 1.2 : 0.35)
  ctx.fillStyle = '#a56c3d'
  ctx.beginPath()
  ctx.ellipse(0.1, 0, 0.22, 0.1, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#1a120b'
  ctx.beginPath()
  ctx.arc(0.3, 0.01, 0.035, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(0.03, -0.03, 0.022, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#8a5530'
  ctx.beginPath()
  ctx.ellipse(-0.08, -0.12, 0.05, 0.11, -0.6, 0, Math.PI * 2)
  ctx.fill()
  if (buck) {
    ctx.strokeStyle = '#d9c7a3'
    ctx.lineWidth = 0.03
    ctx.beginPath()
    for (const d of [0, 0.06]) {
      ctx.moveTo(-0.02 + d, -0.08)
      ctx.lineTo(-0.15 + d, -0.45)
      ctx.lineTo(-0.05 + d, -0.62)
      ctx.moveTo(-0.1 + d, -0.32)
      ctx.lineTo(0.08 + d, -0.42)
      ctx.moveTo(-0.13 + d, -0.46)
      ctx.lineTo(-0.3 + d, -0.58)
    }
    ctx.stroke()
  }
  ctx.restore()
  leg(ctx, 0.6, -0.92, 0.92, sw, 0.08, '#8a5530', '#1d140c')
  leg(ctx, -0.42, -0.98, 0.98, -sw, 0.095, '#8a5530', '#1d140c')
}

function drawBear(ctx, phase) {
  const sw = Math.sin(phase) * 0.32
  const bob = Math.abs(Math.sin(phase)) * 0.03
  ctx.lineCap = 'round'
  leg(ctx, 0.55, -0.6, 0.6, -sw, 0.24, '#24170e')
  leg(ctx, -0.55, -0.62, 0.62, sw, 0.26, '#24170e')
  const g = ctx.createLinearGradient(0, -1.4, 0, -0.4)
  g.addColorStop(0, '#5a3b25')
  g.addColorStop(1, '#2c1c11')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.ellipse(0, -0.85 - bob, 0.98, 0.45, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(0.38, -1.12 - bob, 0.36, 0, Math.PI * 2) // shoulder hump
  ctx.fill()
  // head, snout and ears
  ctx.fillStyle = '#4a3020'
  ctx.beginPath()
  ctx.arc(1.02, -0.92 - bob, 0.27, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(0.92, -1.17 - bob, 0.08, 0, Math.PI * 2)
  ctx.arc(1.1, -1.18 - bob, 0.08, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#8a6a4c'
  ctx.beginPath()
  ctx.ellipse(1.3, -0.85 - bob, 0.16, 0.1, 0.15, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#0d0907'
  ctx.beginPath()
  ctx.arc(1.44, -0.87 - bob, 0.05, 0, Math.PI * 2)
  ctx.arc(1.1, -0.98 - bob, 0.03, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'
  ctx.lineWidth = 0.05
  ctx.beginPath()
  ctx.arc(0.2, -0.95 - bob, 0.7, Math.PI * 1.1, Math.PI * 1.6)
  ctx.stroke()
  leg(ctx, 0.62, -0.58, 0.58, sw, 0.25, '#3a2617')
  leg(ctx, -0.45, -0.62, 0.62, -sw, 0.27, '#3a2617')
}

function drawTiger(ctx, phase) {
  const sw = Math.sin(phase) * 0.4
  ctx.lineCap = 'round'
  leg(ctx, 0.62, -0.55, 0.55, -sw, 0.11, '#b85f1f')
  leg(ctx, -0.62, -0.58, 0.58, sw, 0.12, '#b85f1f')
  // tail: a long S-curve with a black tip
  const wag = Math.sin(phase * 0.5) * 0.12
  ctx.strokeStyle = '#d9772a'
  ctx.lineWidth = 0.08
  ctx.beginPath()
  ctx.moveTo(-0.9, -0.78)
  ctx.bezierCurveTo(-1.3, -0.7, -1.4, -0.3 + wag, -1.75, -0.45 + wag)
  ctx.stroke()
  ctx.strokeStyle = '#140d08'
  ctx.beginPath()
  ctx.moveTo(-1.62, -0.42 + wag)
  ctx.lineTo(-1.78, -0.46 + wag)
  ctx.stroke()
  // body with stripes
  ctx.save()
  ctx.beginPath()
  ctx.ellipse(0, -0.75, 0.98, 0.3, 0, 0, Math.PI * 2)
  const g = ctx.createLinearGradient(0, -1.05, 0, -0.45)
  g.addColorStop(0, '#d0661d')
  g.addColorStop(0.55, '#ef8f3a')
  g.addColorStop(0.8, '#f4c08a')
  g.addColorStop(1, '#f7efe0')
  ctx.fillStyle = g
  ctx.fill()
  ctx.clip()
  ctx.strokeStyle = '#1a110b'
  ctx.lineWidth = 0.07
  for (let x = -0.85; x < 0.85; x += 0.17) {
    ctx.beginPath()
    ctx.moveTo(x, -1.06)
    ctx.quadraticCurveTo(x + 0.08, -0.85, x - 0.02, -0.62)
    ctx.stroke()
  }
  ctx.restore()
  // head
  ctx.fillStyle = '#e07c2c'
  ctx.beginPath()
  ctx.arc(1.0, -0.86, 0.24, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(0.92, -1.08, 0.07, 0, Math.PI * 2)
  ctx.arc(1.1, -1.08, 0.07, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#f7efe0'
  ctx.beginPath()
  ctx.ellipse(1.18, -0.78, 0.13, 0.09, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#140d08'
  ctx.beginPath()
  ctx.arc(1.29, -0.82, 0.035, 0, Math.PI * 2)
  ctx.arc(1.08, -0.92, 0.028, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#140d08'
  ctx.lineWidth = 0.035
  ctx.beginPath()
  ctx.moveTo(0.88, -1.0)
  ctx.lineTo(0.95, -0.9)
  ctx.moveTo(0.82, -0.88)
  ctx.lineTo(0.92, -0.84)
  ctx.stroke()
  leg(ctx, 0.7, -0.53, 0.53, sw, 0.12, '#e8893a')
  leg(ctx, -0.52, -0.58, 0.58, -sw, 0.13, '#e8893a')
}

const ANIMALS = {
  deer: { speed: 1.0, stride: 1.2, range: 14, graze: true },
  bear: { speed: 0.65, stride: 1.1, range: 10, graze: false },
  tiger: { speed: 1.3, stride: 1.5, range: 18, graze: false },
}

function animalAt(k) {
  if (rand(k, 51) < 0.15) return null
  const r = rand(k, 52)
  const kind = r < 0.45 ? 'deer' : r < 0.72 ? 'bear' : 'tiger'
  return { kind, x: k * ANIMAL_GAP + 4 + rand(k, 53) * 10, z: 28.2 + rand(k, 54) * 2.2, seed: k }
}

function drawAnimal(ctx, cam, a, t) {
  const spec = ANIMALS[a.kind]
  // deer alternate walking and grazing; others keep walking
  const cycle = 9
  const local = t + rand(a.seed, 55) * cycle
  const walkT = spec.graze ? Math.floor(local / cycle) * 5 + Math.min(mod(local, cycle), 5) : local
  const grazing = spec.graze && mod(local, cycle) > 5
  const dist = walkT * spec.speed + rand(a.seed, 56) * spec.range * 2
  const raw = mod(dist, spec.range * 2)
  const out = raw < spec.range
  const u = out ? raw : spec.range * 2 - raw
  const dir = rand(a.seed, 57) < 0.5 ? 1 : -1
  const facing = out ? dir : -dir
  const x = a.x + (dir > 0 ? u : spec.range - u)
  const s = pxPerM(cam, a.z) * ANIMAL_SCALE
  const [gx, gy] = P(cam, x, 0, a.z)
  if (gx < -3 * s || gx > cam.W + 3 * s) return
  ctx.save()
  ctx.translate(gx, gy)
  ctx.fillStyle = 'rgba(15,25,10,0.35)'
  ctx.beginPath()
  ctx.ellipse(0.4 * s, 0, 1.2 * s, 0.12 * s, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.scale(s * facing, s)
  const phase = (dist / spec.stride) * Math.PI * 2
  if (a.kind === 'deer') drawDeer(ctx, phase, grazing, rand(a.seed, 58) < 0.5)
  else if (a.kind === 'bear') drawBear(ctx, phase)
  else drawTiger(ctx, phase)
  ctx.restore()
}

// ---------------------------------------------------------------- roadside
function guardRail(ctx, cam, z) {
  const [a, b] = visX(cam, z)
  for (let x = Math.floor(a / 2.5) * 2.5; x < b + 2.5; x += 2.5) {
    const [px, py, pw, ph] = wallRect(cam, x, x + 0.16, 0, 0.75, z)
    ctx.fillStyle = '#5a3d24'
    ctx.fillRect(px, py, pw, ph)
  }
  const top = sy(cam, 0.72, z)
  const bot = sy(cam, 0.42, z)
  const g = ctx.createLinearGradient(0, top, 0, bot)
  g.addColorStop(0, '#e7ebef')
  g.addColorStop(0.45, '#a9b0b8')
  g.addColorStop(1, '#6d747c')
  ctx.fillStyle = g
  ctx.fillRect(0, top, cam.W, bot - top)
}

function deerSign(ctx, cam, x, z) {
  const s = pxPerM(cam, z)
  const [bx, by] = P(cam, x, 0, z)
  ctx.fillStyle = '#6b7280'
  ctx.fillRect(bx - 0.04 * s, by - 2.2 * s, 0.08 * s, 2.2 * s)
  ctx.save()
  ctx.translate(bx, by - 2.55 * s)
  ctx.rotate(Math.PI / 4)
  ctx.fillStyle = '#111'
  ctx.fillRect(-0.42 * s, -0.42 * s, 0.84 * s, 0.84 * s)
  ctx.fillStyle = '#facc15'
  ctx.fillRect(-0.38 * s, -0.38 * s, 0.76 * s, 0.76 * s)
  ctx.restore()
  ctx.save()
  ctx.translate(bx - 0.25 * s, by - 2.3 * s)
  ctx.scale(s * 0.3, s * 0.3)
  ctx.fillStyle = '#111'
  ctx.beginPath()
  ctx.ellipse(0.8, -1.0, 0.6, 0.25, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillRect(0.3, -1.0, 0.12, 0.9)
  ctx.fillRect(1.1, -1.0, 0.12, 0.9)
  ctx.beginPath()
  ctx.moveTo(1.2, -1.1)
  ctx.lineTo(1.55, -1.75)
  ctx.lineTo(1.75, -1.65)
  ctx.lineTo(1.4, -1.0)
  ctx.fill()
  ctx.restore()
}

function farProps(ctx, cam, look, t) {
  // three rows of pines, far to near
  for (const [z, gap, minH, spread] of [[95, 4.2, 13, 7], [64, 5.5, 12, 6], [44, 7.5, 11, 5]]) {
    const [a, b] = visX(cam, z)
    for (let k = Math.floor(a / gap) - 2; k <= Math.floor(b / gap) + 2; k++) {
      const x = k * gap + rand(k, z) * gap * 0.8
      if (z === 44 && rand(Math.floor(x / 190), 61) < 0.6 && mod(x, 190) > 52 && mod(x, 190) < 78) continue // cabin clearing
      const h = minH + rand(k, z + 1) * spread
      drawSprite(ctx, cam, pineSprite(mod(k, 10)), x - h * 0.22, h * 0.43, h, z)
    }
    if (z === 64) {
      // a log cabin in a clearing now and then, with smoke from the chimney
      const [ca, cb] = visX(cam, 50)
      for (let k = Math.floor(ca / 190) - 1; k <= Math.floor(cb / 190) + 1; k++) {
        if (rand(k, 61) >= 0.6) continue
        const x = k * 190 + 61
        drawSprite(ctx, cam, cabinSprite(), x, 11, 9, 50)
        chimneySmoke(ctx, cam, x + 8.85, 7.7, 50, t)
      }
    }
  }
  // undergrowth at the forest edge
  const [ua, ub] = visX(cam, 35)
  for (let k = Math.floor(ua / 3.2) - 1; k <= Math.floor(ub / 3.2) + 1; k++) {
    if (rand(k, 71) < 0.3) continue
    drawSprite(ctx, cam, fernSprite(mod(k, 6)), k * 3.2 + rand(k, 72) * 2, 3, 1.6, 35)
  }
  // rocks and stumps at the forest edge
  const [ra, rb] = visX(cam, 31.8)
  for (let k = Math.floor(ra / 11) - 1; k <= Math.floor(rb / 11) + 1; k++) {
    const x = k * 11 + rand(k, 81) * 6
    if (rand(k, 82) < 0.5) drawSprite(ctx, cam, rockSprite(mod(k, 4)), x, 2.4 * (0.6 + rand(k, 83) * 0.6), 1.4 * (0.6 + rand(k, 83) * 0.6), 31.8)
    else if (rand(k, 82) < 0.75) drawSprite(ctx, cam, stumpSprite(), x, 1.2, 0.9, 31.8)
  }
  // wildlife, painted far to near
  const [wa, wb] = visX(cam, 30)
  const animals = []
  for (let k = Math.floor((wa - 20) / ANIMAL_GAP); k <= Math.floor((wb + 20) / ANIMAL_GAP) + 1; k++) {
    const a = animalAt(k)
    if (a) animals.push(a)
  }
  animals.sort((p, q) => q.z - p.z)
  for (const a of animals) drawAnimal(ctx, cam, a, t)
  const [sa, sb] = visX(cam, 25.9)
  for (let k = Math.floor(sa / 160) - 1; k <= Math.floor(sb / 160) + 1; k++) deerSign(ctx, cam, k * 160 + 95, 25.9)
  guardRail(ctx, cam, 25.3)
}

function nearProps(ctx, cam) {
  const z = 8.4
  const [a, b] = visX(cam, z)
  for (let k = Math.floor(a / 6) - 1; k <= Math.floor(b / 6) + 1; k++) {
    const x = k * 6 + rand(k, 91) * 3
    const r = rand(k, 92)
    if (r < 0.45) drawSprite(ctx, cam, fernSprite(mod(k, 6)), x, 2.2, 1.15, z)
    else if (r < 0.62) drawSprite(ctx, cam, rockSprite(mod(k, 4)), x, 1.1, 0.62, z)
    else if (r < 0.72) drawSprite(ctx, cam, stumpSprite(), x, 1.1, 0.8, z)
  }
}

// ---------------------------------------------------------------- effects on top
function overlay(ctx, cam, look, t) {
  const ox = look.sun.x * cam.W
  const oy = look.sun.y * cam.H
  ctx.save()
  ctx.globalCompositeOperation = 'screen'
  // sunbeams slanting through the trees
  for (let i = 0; i < 6; i++) {
    const ang = 0.45 + i * 0.12 + Math.sin(t * 0.2 + i) * 0.01
    const width = 0.025 + rand(i, 3) * 0.03
    const len = cam.H * 1.8
    const a = Math.max(0, 0.08 + 0.04 * Math.sin(t * 0.5 + i * 1.7))
    const g = ctx.createLinearGradient(ox, oy, ox + Math.cos(ang) * len, oy + Math.sin(ang) * len)
    g.addColorStop(0, `rgba(255,246,210,${a})`)
    g.addColorStop(1, 'rgba(255,246,210,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(ox, oy)
    ctx.lineTo(ox + Math.cos(ang - width) * len, oy + Math.sin(ang - width) * len)
    ctx.lineTo(ox + Math.cos(ang + width) * len, oy + Math.sin(ang + width) * len)
    ctx.closePath()
    ctx.fill()
  }
  // pollen and dust drifting in the light
  for (let i = 0; i < 40; i++) {
    const x = mod(rand(i, 4) * cam.W * 1.3 + t * (4 + rand(i, 5) * 6) + Math.sin(t * 0.7 + i) * 10 - cam.x * 2, cam.W)
    const y = cam.H * (0.15 + rand(i, 6) * 0.7) + Math.sin(t * 0.5 + i * 2) * 10
    const a = 0.25 + 0.35 * Math.max(0, Math.sin(t * 1.3 + i))
    ctx.fillStyle = `rgba(255,248,220,${a})`
    ctx.beginPath()
    ctx.arc(x, y, 0.8 + rand(i, 7) * 1.4, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

// ---------------------------------------------------------------- start & finish
function logPost(ctx, cam, x, w, h, z) {
  post(ctx, cam, x, w, h, z, '#6b4426')
  const [px, py, pw, ph] = wallRect(cam, x - w / 2, x + w / 2, 0, h, z)
  ctx.strokeStyle = 'rgba(30,18,8,0.45)'
  ctx.lineWidth = Math.max(0.5, pw * 0.06)
  ctx.beginPath()
  for (let k = 1; k < 4; k++) {
    ctx.moveTo(px + (pw * k) / 4, py)
    ctx.lineTo(px + (pw * k) / 4 + pw * 0.05, py + ph)
  }
  ctx.stroke()
}

function gantries(ctx, cam, now, startAt, part) {
  const r = startAt - now
  const sxS = START_X + 2.5
  const sxF = FINISH_X + 2
  let on = 0
  if (r > 0 && r <= 3000) on = Math.min(5, Math.floor((3000 - r) / 600) + 1)
  if (part === 'far') {
    for (const x of [sxS, sxF]) {
      logPost(ctx, cam, x, 0.7, 7.0, 26.2)
      beam(ctx, cam, x, 6.2, 7.0, 8.8, 26.2, '#5b3a20')
      beam(ctx, cam, x, 6.9, 7.0, 8.8, 26.2, '#8a6038')
    }
    for (let k = 0; k < 5; k++) {
      const z = 12 + k * 2.6
      const [ax, ay] = P(cam, sxS - 0.3, 6.2, z)
      const by = P(cam, sxS - 0.3, 5.3, z)[1]
      ctx.fillStyle = '#17110b'
      ctx.fillRect(ax - 0.32 * pxPerM(cam, z), ay, 0.64 * pxPerM(cam, z), by - ay)
      lightDot(ctx, cam, sxS - 0.32, 5.95, z, '#ff2a1a', k < on, 0.2)
      lightDot(ctx, cam, sxS - 0.32, 5.55, z, '#ff2a1a', k < on, 0.2)
    }
    for (let k = 0, z = 9.0; z < 26; k++, z += 1.1) beam(ctx, cam, sxF, 5.3, 6.2, z, Math.min(26.2, z + 1.1), k % 2 ? '#111' : '#f4f4f4')
  } else {
    for (const x of [sxS, sxF]) logPost(ctx, cam, x, 0.4, 7.0, 8.8)
    finishSign(ctx, cam, sxF, 8.7)
  }
}

export const forestScene = { far, ground, farProps, nearProps, gantries, overlay }
