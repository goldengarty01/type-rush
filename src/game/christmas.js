// Christmas track: a snowy road on a moonlit Christmas night. Stars and an
// aurora, snowy mountains, a village with lit windows, decorated Christmas
// trees whose bells change colour, sparkling ice crystals, snowmen, candy
// canes strung with fairy lights, presents and falling snow.
import { mountains, pineRidge, pineSprite } from './nature.js'
import { beam, drawSprite, finishSign, groundFinish, lightDot, sprite, stripes } from './scenery.js'
import {
  FINISH_X, LANE_Z, ROAD_FAR, ROAD_NEAR, START_X, P, groundBand, mod, pxPerM, rand, sx, sy, visX, wallRect,
} from './world.js'

const TREE_GAP = 80
const TREE_Z = 33
const TS = 0.9 // tree scale: keeps the star inside the view
const BULBS = ['#ff3b3b', '#3bff6e', '#ffd23b', '#3bb4ff', '#ff5ad1']
// bells fade smoothly through these colours
const BELL_COLORS = [[255, 46, 46], [255, 205, 60], [60, 170, 255], [60, 255, 140], [255, 90, 210], [235, 240, 255]]

function bellColor(v) {
  const n = BELL_COLORS.length
  const i = Math.floor(mod(v, n))
  const f = mod(v, 1)
  const e = f * f * (3 - 2 * f)
  const a = BELL_COLORS[i]
  const b = BELL_COLORS[(i + 1) % n]
  return a.map((c, k) => Math.round(c + (b[k] - c) * e))
}

function glow(ctx, x, y, r, rgb, a) {
  if (r <= 0 || a <= 0) return
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, `rgba(${rgb},${a})`)
  g.addColorStop(1, `rgba(${rgb},0)`)
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}

const hexRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16)
  return `${n >> 16},${(n >> 8) & 255},${n & 255}`
}

// ---------------------------------------------------------------- sky & far layers
function stars(ctx, cam, t) {
  for (let i = 0; i < 160; i++) {
    const x = mod(rand(i, 1) * cam.W * 1.5 - cam.x * 0.15, cam.W)
    const y = rand(i, 2) * cam.hor * 0.95
    const tw = 0.45 + 0.55 * Math.abs(Math.sin(t * (0.8 + rand(i, 3) * 2) + i))
    const r = rand(i, 4) < 0.9 ? 0.7 : 1.3
    ctx.fillStyle = `rgba(235,240,255,${(0.35 + rand(i, 5) * 0.6) * tw})`
    ctx.fillRect(x, y, r, r)
  }
}

function aurora(ctx, cam, t) {
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  for (let band = 0; band < 2; band++) {
    const base = cam.H * (0.06 + band * 0.07)
    const height = cam.H * (0.14 - band * 0.03)
    const g = ctx.createLinearGradient(0, base - cam.H * 0.05, 0, base + height)
    g.addColorStop(0, 'rgba(80,255,170,0)')
    g.addColorStop(0.35, band ? 'rgba(90,170,255,0.16)' : 'rgba(80,255,170,0.2)')
    g.addColorStop(1, 'rgba(80,255,170,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    const wave = (px, k) => base + Math.sin(px * 0.006 + t * 0.25 + band * 2 + k) * cam.H * 0.035 + Math.sin(px * 0.017 - t * 0.4) * cam.H * 0.01
    ctx.moveTo(0, wave(0, 0))
    for (let px = 0; px <= cam.W + 10; px += 10) ctx.lineTo(px, wave(px, 0))
    for (let px = cam.W + 10; px >= 0; px -= 10) ctx.lineTo(px, wave(px, 0.6) + height)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

function moon(ctx, cam, look) {
  const x = look.sun.x * cam.W
  const y = look.sun.y * cam.H
  const r = cam.H * 0.045
  glow(ctx, x, y, r * 5, '200,215,255', 0.25)
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r)
  g.addColorStop(0, '#ffffff')
  g.addColorStop(1, '#cfd8ee')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(150,160,190,0.35)'
  for (const [dx, dy, rr] of [[-0.3, -0.2, 0.22], [0.25, 0.15, 0.16], [0.05, 0.45, 0.12], [0.35, -0.35, 0.1]]) {
    ctx.beginPath()
    ctx.arc(x + dx * r, y + dy * r, rr * r, 0, Math.PI * 2)
    ctx.fill()
  }
}

function village(ctx, cam, z) {
  const [a, b] = visX(cam, z)
  const slot = 24
  for (let k = Math.floor(a / slot) - 1; k <= Math.floor(b / slot) + 1; k++) {
    if (rand(k, 21) < 0.35) continue
    const x0 = k * slot + rand(k, 22) * 8
    const w = 9 + rand(k, 23) * 6
    const h = 5 + rand(k, 24) * 3
    const [x, y, ww, hh] = wallRect(cam, x0, x0 + w, 0, h, z)
    ctx.fillStyle = '#1e2747'
    ctx.fillRect(x, y, ww, hh + 1)
    ctx.fillStyle = '#c9d4ee'
    ctx.beginPath()
    ctx.moveTo(x - ww * 0.08, y)
    ctx.lineTo(x + ww / 2, y - hh * 0.6)
    ctx.lineTo(x + ww * 1.08, y)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,200,110,0.9)'
    const s = pxPerM(cam, z)
    for (let wx = 1.5; wx < w - 1.5; wx += 3) {
      if (rand(k * 7 + wx, 25) < 0.65) ctx.fillRect(sx(cam, x0 + wx, z), sy(cam, h * 0.62, z), Math.max(1, s * 1.2), Math.max(1, s * 1.3))
    }
  }
}

function far(ctx, cam, look, t) {
  stars(ctx, cam, t)
  aurora(ctx, cam, t)
  moon(ctx, cam, look)
  mountains(ctx, cam, 3200, {
    period: 1000, minH: 260, maxH: 620, seed: 37, snowLine: 0.3,
    rock: '#5d6c96', rockShade: '#3b4772', snow: '#dfe7fb', snowShade: '#8b9bc6',
  })
  pineRidge(ctx, cam, 1000, 18, 70, 0.0035, 1.2, '#2c3a64', 22, 6)
  pineRidge(ctx, cam, 420, 5, 26, 0.009, 3.7, '#a9b7d9', 0, 1000) // moonlit snowy hill
  village(ctx, cam, 400)
  pineRidge(ctx, cam, 180, 2, 6, 0.03, 0.4, '#1c2849', 10, 5)
  const haze = ctx.createLinearGradient(0, cam.hor - cam.H * 0.12, 0, cam.hor + 6)
  haze.addColorStop(0, `rgba(${look.haze},0)`)
  haze.addColorStop(1, `rgba(${look.haze},0.4)`)
  ctx.fillStyle = haze
  ctx.fillRect(0, cam.hor - cam.H * 0.12, cam.W, cam.H * 0.12 + 6)
}

// ---------------------------------------------------------------- ground
function ground(ctx, cam, skids) {
  groundBand(ctx, cam, 300, 34, 'snow', 'rgba(35,50,110,0.32)')
  groundBand(ctx, cam, 34, 25.3, 'snow', 'rgba(35,50,110,0.2)')
  groundBand(ctx, cam, 25.3, ROAD_FAR, 'snow', 'rgba(35,50,110,0.12)')
  groundBand(ctx, cam, ROAD_FAR, ROAD_NEAR, 'snowRoad', 'rgba(20,30,70,0.18)')
  groundBand(ctx, cam, ROAD_NEAR, 5, 'snow', 'rgba(35,50,110,0.14)')
  // packed tyre tracks along each lane, faint lane markings under the snow
  for (const z of LANE_Z) {
    for (const dz of [-0.8, 0.8]) stripes(ctx, cam, z + dz - 0.13, z + dz + 0.13, 1e6, 1e6, 'rgba(25,30,45,0.32)')
  }
  for (const z of [13.75, 17.25, 20.75]) stripes(ctx, cam, z - 0.06, z + 0.06, 3, 9, 'rgba(240,244,255,0.3)')
  // snowbank lips along both edges
  stripes(ctx, cam, 24.3, ROAD_FAR + 0.25, 1e6, 1e6, 'rgba(235,242,255,0.85)')
  stripes(ctx, cam, ROAD_NEAR - 0.25, 10.2, 1e6, 1e6, 'rgba(235,242,255,0.85)')
  groundFinish(ctx, cam, skids, 'rgba(20,24,35,0.5)')
}

// ---------------------------------------------------------------- Christmas tree
const TREE_H = 11.5

function treeBodySprite() {
  return sprite('xtree', 9, 13, 14, (g) => {
    const Y = (y) => 13 - y
    g.fillStyle = '#3b2616'
    g.fillRect(4.2, Y(1.4), 0.6, 1.4)
    // the pot / skirt
    g.fillStyle = '#8b1c1c'
    g.beginPath()
    g.moveTo(3.3, Y(0))
    g.lineTo(5.7, Y(0))
    g.lineTo(5.4, Y(0.9))
    g.lineTo(3.6, Y(0.9))
    g.fill()
    g.fillStyle = '#e8c15a'
    g.fillRect(3.5, Y(0.65), 2, 0.12)
    const tiers = 7
    for (let i = 0; i < tiers; i++) {
      const f = i / tiers
      const yb = 1.1 + f * 9.0
      const yt = yb + 2.6
      const half = 4.2 * (1 - f * 0.88)
      const gr = g.createLinearGradient(4.5 - half, 0, 4.5 + half, 0)
      gr.addColorStop(0, '#2f7a45')
      gr.addColorStop(0.5, '#1d5c33')
      gr.addColorStop(1, '#0e3520')
      g.fillStyle = gr
      g.beginPath()
      g.moveTo(4.5, Y(yt))
      g.quadraticCurveTo(4.5 - half * 0.45, Y(yb + 1), 4.5 - half, Y(yb - 0.3))
      for (let k = 1; k <= 10; k++) g.lineTo(4.5 - half + (k / 10) * half * 2, Y(yb - 0.15 + (k % 2 ? 0.2 : -0.05)))
      g.lineTo(4.5 + half, Y(yb - 0.3))
      g.quadraticCurveTo(4.5 + half * 0.45, Y(yb + 1), 4.5, Y(yt))
      g.fill()
      // snow on each tier
      g.fillStyle = 'rgba(225,235,255,0.92)'
      g.beginPath()
      g.moveTo(4.5, Y(yt - 0.05))
      g.quadraticCurveTo(4.5 - half * 0.42, Y(yb + 0.9), 4.5 - half * 0.9, Y(yb - 0.15))
      g.quadraticCurveTo(4.5 - half * 0.4, Y(yb + 0.55), 4.5, Y(yb + 0.7))
      g.quadraticCurveTo(4.5 + half * 0.4, Y(yb + 0.55), 4.5 + half * 0.9, Y(yb - 0.15))
      g.quadraticCurveTo(4.5 + half * 0.42, Y(yb + 0.9), 4.5, Y(yt - 0.05))
      g.fill()
    }
    // gold tinsel garland spiralling round the tree
    g.strokeStyle = 'rgba(255,214,90,0.9)'
    g.lineWidth = 0.09
    for (let k = 0; k < 5; k++) {
      const y0 = 2 + k * 1.75
      const w0 = 3.6 * (1 - (y0 - 1.1) / 10.4)
      const w1 = 3.6 * (1 - (y0 + 1.2 - 1.1) / 10.4)
      g.beginPath()
      g.moveTo(4.5 - w0, Y(y0))
      g.quadraticCurveTo(4.5, Y(y0 - 0.5), 4.5 + w1, Y(y0 + 1.2))
      g.stroke()
    }
  })
}

const treeDecor = new Map()
function decorFor(seed) {
  if (treeDecor.has(seed)) return treeDecor.get(seed)
  const halfAt = (y) => 3.6 * (1 - (y - 1.1) / 10.4)
  const bells = []
  for (let i = 0; i < 12; i++) {
    const y = 1.9 + (i / 12) * 7.4 + rand(seed + i, 1) * 0.4
    const hw = halfAt(y) * 0.8
    bells.push({ x: (rand(seed + i, 2) * 2 - 1) * hw, y, size: 0.8 + rand(seed + i, 3) * 0.2 })
  }
  const lights = []
  for (let i = 0; i < 46; i++) {
    const f = i / 46
    const y = 1.6 + f * 8.9
    const hw = halfAt(y) * 0.92
    lights.push({ x: Math.sin(f * Math.PI * 9) * hw, y: y + Math.cos(f * Math.PI * 9) * 0.15, c: BULBS[i % BULBS.length] })
  }
  const d = { bells, lights }
  treeDecor.set(seed, d)
  return d
}

function bellPath(ctx) {
  ctx.beginPath()
  ctx.moveTo(-0.06, 0.06)
  ctx.bezierCurveTo(-0.2, 0.08, -0.22, 0.3, -0.24, 0.38)
  ctx.quadraticCurveTo(-0.31, 0.45, -0.29, 0.48)
  ctx.lineTo(0.29, 0.48)
  ctx.quadraticCurveTo(0.31, 0.45, 0.24, 0.38)
  ctx.bezierCurveTo(0.22, 0.3, 0.2, 0.08, 0.06, 0.06)
  ctx.closePath()
}

function drawBell(ctx, px, py, s, rgb, swing) {
  ctx.save()
  ctx.translate(px, py)
  ctx.rotate(swing)
  ctx.scale(s, s)
  // ribbon bow on the hook
  ctx.fillStyle = '#c41e2a'
  ctx.beginPath()
  ctx.ellipse(-0.09, 0.02, 0.09, 0.05, 0.4, 0, Math.PI * 2)
  ctx.ellipse(0.09, 0.02, 0.09, 0.05, -0.4, 0, Math.PI * 2)
  ctx.fill()
  bellPath(ctx)
  const [r, g, b] = rgb
  const gr = ctx.createLinearGradient(-0.3, 0, 0.3, 0)
  gr.addColorStop(0, `rgb(${Math.min(255, r + 90)},${Math.min(255, g + 90)},${Math.min(255, b + 90)})`)
  gr.addColorStop(0.35, `rgb(${r},${g},${b})`)
  gr.addColorStop(1, `rgb(${Math.round(r * 0.35)},${Math.round(g * 0.35)},${Math.round(b * 0.35)})`)
  ctx.fillStyle = gr
  ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.75)'
  ctx.beginPath()
  ctx.ellipse(-0.1, 0.22, 0.035, 0.12, 0.15, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = `rgb(${Math.round(r * 0.5)},${Math.round(g * 0.5)},${Math.round(b * 0.5)})`
  ctx.beginPath()
  ctx.ellipse(0, 0.48, 0.29, 0.05, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#e8c15a'
  ctx.beginPath()
  ctx.arc(Math.sin(swing * 3) * 0.06, 0.53, 0.07, 0, Math.PI * 2) // clapper
  ctx.fill()
  ctx.restore()
}

function starShape(ctx, x, y, r, points = 5, inner = 0.45, rot = -Math.PI / 2) {
  ctx.beginPath()
  for (let k = 0; k < points * 2; k++) {
    const rr = k % 2 ? r * inner : r
    const a = rot + (k * Math.PI) / points
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
  }
  ctx.closePath()
}

function christmasTree(ctx, cam, x, z, t, seed) {
  const s = pxPerM(cam, z)
  const [bx] = P(cam, x, 0, z)
  if (bx < -7 * s || bx > cam.W + 7 * s) return
  // warm glow on the snow around the tree
  const [gx, gy] = P(cam, x, 0, z)
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.fillStyle = 'rgba(255,190,110,0.14)'
  ctx.beginPath()
  ctx.ellipse(gx, gy, 7 * s, 1.1 * s, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  drawSprite(ctx, cam, treeBodySprite(), x - 4.5 * TS, 9 * TS, 13 * TS, z)
  const { bells, lights } = decorFor(seed)
  // twinkling fairy lights
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  lights.forEach((l, i) => {
    const on = 0.35 + 0.65 * Math.max(0, Math.sin(t * 3.2 + i * 2.1))
    const [px, py] = P(cam, x + l.x * TS, l.y * TS, z)
    glow(ctx, px, py, 0.5 * s, hexRgb(l.c), 0.55 * on)
    ctx.fillStyle = l.c
    ctx.globalAlpha = 0.5 + on * 0.5
    ctx.beginPath()
    ctx.arc(px, py, Math.max(1, 0.07 * s), 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = 1
  })
  ctx.restore()
  // bells: each one glows and fades through the colours at its own pace
  bells.forEach((b, i) => {
    const rgb = bellColor(t * 0.55 + i * 0.45)
    const [px, py] = P(cam, x + b.x * TS, b.y * TS + b.size * 0.5, z)
    const pulse = 0.55 + 0.45 * Math.sin(t * 2.4 + i)
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    glow(ctx, px, py + 0.28 * b.size * s, 1.5 * b.size * s, rgb.join(','), 0.7 * pulse)
    ctx.restore()
    drawBell(ctx, px, py, b.size * s, rgb, Math.sin(t * 2.2 + i * 1.3) * 0.22)
  })
  // the star on top, with slowly turning rays
  const [tx, ty] = P(cam, x, (TREE_H + 0.25) * TS, z)
  const pulse = 0.75 + 0.25 * Math.sin(t * 2.5)
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  glow(ctx, tx, ty, 3.2 * s * pulse, '255,225,130', 0.6)
  ctx.strokeStyle = `rgba(255,236,170,${0.35 * pulse})`
  ctx.lineWidth = Math.max(1, 0.05 * s)
  ctx.beginPath()
  for (let k = 0; k < 8; k++) {
    const a = t * 0.4 + (k * Math.PI) / 4
    const len = (k % 2 ? 1.4 : 2.4) * s * pulse
    ctx.moveTo(tx, ty)
    ctx.lineTo(tx + Math.cos(a) * len, ty + Math.sin(a) * len)
  }
  ctx.stroke()
  ctx.restore()
  starShape(ctx, tx, ty, 0.62 * s)
  const sg = ctx.createRadialGradient(tx, ty, 0, tx, ty, 0.62 * s)
  sg.addColorStop(0, '#fffbe0')
  sg.addColorStop(1, '#f5b82e')
  ctx.fillStyle = sg
  ctx.fill()
  // presents under the tree
  for (let k = 0; k < 5; k++) present(ctx, cam, x - 4.4 + k * 1.75 + rand(seed + k, 9) * 0.4, z - 0.6, 0.6 + rand(seed + k, 10) * 0.4, seed + k)
}

function present(ctx, cam, x, z, size, seed) {
  const [px, py, pw, ph] = wallRect(cam, x, x + size * 1.2, 0, size, z)
  const colors = ['#d62839', '#2f9e44', '#1c7ed6', '#f2c94c', '#9c36b5']
  const c = colors[Math.floor(rand(seed, 11) * colors.length)]
  ctx.fillStyle = c
  ctx.fillRect(px, py, pw, ph)
  ctx.fillStyle = 'rgba(0,0,0,0.25)'
  ctx.fillRect(px + pw * 0.6, py, pw * 0.4, ph)
  ctx.fillStyle = c === '#f2c94c' ? '#d62839' : '#f8e7a0'
  ctx.fillRect(px + pw * 0.45, py, pw * 0.1, ph)
  ctx.fillRect(px, py + ph * 0.4, pw, ph * 0.12)
  ctx.beginPath()
  ctx.ellipse(px + pw * 0.4, py - ph * 0.08, pw * 0.14, ph * 0.1, 0.5, 0, Math.PI * 2)
  ctx.ellipse(px + pw * 0.6, py - ph * 0.08, pw * 0.14, ph * 0.1, -0.5, 0, Math.PI * 2)
  ctx.fill()
}

// ---------------------------------------------------------------- ice crystals
const tipsCache = new Map()
function crystalSpec(seed) {
  if (tipsCache.has(seed)) return tipsCache.get(seed)
  const prisms = []
  const n = 4 + Math.floor(rand(seed, 1) * 3)
  for (let i = 0; i < n; i++) {
    const h = 0.9 + rand(seed + i, 2) * 2.1
    prisms.push({ bx: 0.8 + rand(seed + i, 3) * 2.4, h, w: 0.28 + rand(seed + i, 4) * 0.3, tilt: (rand(seed + i, 5) - 0.5) * 0.8 })
  }
  prisms.sort((a, b) => b.h - a.h)
  const tips = prisms.map((p) => ({ x: p.bx + Math.sin(p.tilt) * p.h, y: Math.cos(p.tilt) * p.h }))
  const spec = { prisms, tips }
  tipsCache.set(seed, spec)
  return spec
}

function crystalSprite(seed) {
  return sprite('crystal' + seed, 4, 3.2, 24, (g) => {
    const Y = (y) => 3.2 - y
    for (const p of crystalSpec(seed).prisms) {
      g.save()
      g.translate(p.bx, Y(0))
      g.rotate(p.tilt)
      const w = p.w
      const h = p.h
      const top = -h
      const shoulder = -h + w * 0.7
      const lf = g.createLinearGradient(0, top, 0, 0)
      lf.addColorStop(0, 'rgba(235,250,255,0.95)')
      lf.addColorStop(1, 'rgba(120,190,245,0.6)')
      g.fillStyle = lf
      g.beginPath()
      g.moveTo(-w / 2, 0)
      g.lineTo(-w / 2, shoulder)
      g.lineTo(0, top)
      g.lineTo(0, 0)
      g.fill()
      const rf = g.createLinearGradient(0, top, 0, 0)
      rf.addColorStop(0, 'rgba(160,210,255,0.85)')
      rf.addColorStop(1, 'rgba(60,110,200,0.6)')
      g.fillStyle = rf
      g.beginPath()
      g.moveTo(0, 0)
      g.lineTo(0, top)
      g.lineTo(w / 2, shoulder)
      g.lineTo(w / 2, 0)
      g.fill()
      g.strokeStyle = 'rgba(255,255,255,0.8)'
      g.lineWidth = 0.025
      g.beginPath()
      g.moveTo(-w / 2, 0)
      g.lineTo(-w / 2, shoulder)
      g.lineTo(0, top)
      g.lineTo(w / 2, shoulder)
      g.lineTo(w / 2, 0)
      g.moveTo(0, top)
      g.lineTo(0, 0)
      g.stroke()
      g.strokeStyle = 'rgba(255,255,255,0.45)'
      g.beginPath()
      g.moveTo(-w * 0.3, shoulder * 0.3)
      g.lineTo(-w * 0.1, shoulder * 0.75)
      g.stroke()
      g.restore()
    }
    // snow drifted round the base
    g.fillStyle = '#e4ecfb'
    g.beginPath()
    g.ellipse(2, Y(0.05), 1.9, 0.22, 0, 0, Math.PI * 2)
    g.fill()
  })
}

function sparkle(ctx, x, y, r, a) {
  if (a <= 0.02) return
  ctx.fillStyle = `rgba(255,255,255,${a})`
  starShape(ctx, x, y, r, 4, 0.18, 0)
  ctx.fill()
  glow(ctx, x, y, r * 0.8, '190,230,255', a * 0.6)
}

function crystals(ctx, cam, x, z, t, seed, scale = 1) {
  const s = pxPerM(cam, z)
  drawSprite(ctx, cam, crystalSprite(seed), x, 4 * scale, 3.2 * scale, z)
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  const [bx, by] = P(cam, x + 2 * scale, 0.6 * scale, z)
  glow(ctx, bx, by, 2.4 * s * scale, '110,190,255', 0.16 + 0.06 * Math.sin(t * 1.5 + seed))
  crystalSpec(seed).tips.forEach((tip, i) => {
    const a = Math.pow(Math.max(0, Math.sin(t * 2.3 + i * 2.1 + seed)), 6)
    const [px, py] = P(cam, x + tip.x * scale, tip.y * scale, z)
    sparkle(ctx, px, py, 0.55 * s * scale * (0.6 + a), a)
  })
  ctx.restore()
}

// ---------------------------------------------------------------- village & roadside
function cottageSprite(seed) {
  return sprite('cottage' + seed, 10, 9, 14, (g) => {
    const Y = (y) => 9 - y
    const walls = ['#7a3b2e', '#e7dcc7', '#3f5d7a', '#6b4a2f']
    const wall = walls[seed % walls.length]
    g.fillStyle = wall
    g.fillRect(1, Y(4.2), 8, 4.2)
    g.fillStyle = 'rgba(0,0,0,0.15)'
    for (let y = 0.35; y < 4.2; y += 0.35) g.fillRect(1, Y(y), 8, 0.03)
    // glowing windows
    for (const wx of [1.8, 6.4]) {
      g.fillStyle = '#2a1a10'
      g.fillRect(wx - 0.1, Y(3.3), 1.6, 1.5)
      const gl = g.createLinearGradient(0, Y(3.2), 0, Y(1.9))
      gl.addColorStop(0, '#fff1b8')
      gl.addColorStop(1, '#ffab4a')
      g.fillStyle = gl
      g.fillRect(wx, Y(3.2), 1.4, 1.3)
      g.fillStyle = '#2a1a10'
      g.fillRect(wx + 0.66, Y(3.2), 0.08, 1.3)
      g.fillRect(wx, Y(2.58), 1.4, 0.08)
      g.fillStyle = '#f4f7ff'
      g.fillRect(wx - 0.15, Y(1.95), 1.7, 0.14)
    }
    // door with a wreath
    g.fillStyle = '#1f5130'
    g.fillRect(4.3, Y(2.7), 1.3, 2.7)
    g.strokeStyle = '#2f8a46'
    g.lineWidth = 0.14
    g.beginPath()
    g.arc(4.95, Y(1.95), 0.3, 0, Math.PI * 2)
    g.stroke()
    g.fillStyle = '#d62839'
    g.beginPath()
    g.arc(4.95, Y(1.66), 0.08, 0, Math.PI * 2)
    g.fill()
    // chimney and a thick snowy roof with icicles
    g.fillStyle = '#5a4a44'
    g.fillRect(6.9, Y(7.6), 0.9, 2.4)
    g.fillStyle = '#f2f6ff'
    g.fillRect(6.8, Y(7.85), 1.1, 0.3)
    g.fillStyle = '#4a2b22'
    g.beginPath()
    g.moveTo(0.2, Y(4.0))
    g.lineTo(5, Y(7.0))
    g.lineTo(9.8, Y(4.0))
    g.fill()
    g.fillStyle = '#eef3ff'
    g.beginPath()
    g.moveTo(0, Y(4.05))
    g.quadraticCurveTo(2.5, Y(5.9), 5, Y(7.35))
    g.quadraticCurveTo(7.5, Y(5.9), 10, Y(4.05))
    g.quadraticCurveTo(9.4, Y(3.8), 8.6, Y(4.15))
    g.quadraticCurveTo(5, Y(3.9), 1.4, Y(4.15))
    g.quadraticCurveTo(0.6, Y(3.8), 0, Y(4.05))
    g.fill()
    g.fillStyle = 'rgba(120,140,190,0.4)'
    g.beginPath()
    g.moveTo(5, Y(7.35))
    g.quadraticCurveTo(7.5, Y(5.9), 10, Y(4.05))
    g.lineTo(9, Y(4.1))
    g.quadraticCurveTo(7, Y(5.6), 5, Y(7.0))
    g.fill()
    g.fillStyle = 'rgba(220,235,255,0.9)'
    for (let x = 0.8; x < 9.4; x += 0.45) {
      const len = 0.15 + rand(seed * 31 + x * 5, 3) * 0.45
      g.beginPath()
      g.moveTo(x - 0.06, Y(3.95))
      g.lineTo(x + 0.06, Y(3.95))
      g.lineTo(x, Y(3.95 - len))
      g.fill()
    }
    // snow piled in front
    g.fillStyle = '#e8eefc'
    g.beginPath()
    g.ellipse(5, Y(0), 5.2, 0.45, 0, Math.PI, Math.PI * 2)
    g.fill()
  })
}

function chimneySmoke(ctx, cam, x, y, z, t) {
  const s = pxPerM(cam, z)
  for (let i = 0; i < 8; i++) {
    const age = mod(t * 0.16 + i / 8, 1)
    const [px, py] = P(cam, x + age * 4, y + age * 8, z)
    const r = (0.5 + age * 2.2) * s
    const g = ctx.createRadialGradient(px, py, 0, px, py, r)
    g.addColorStop(0, `rgba(190,200,225,${0.3 * (1 - age)})`)
    g.addColorStop(1, 'rgba(190,200,225,0)')
    ctx.fillStyle = g
    ctx.fillRect(px - r, py - r, r * 2, r * 2)
  }
}

function roofLights(ctx, cam, x, z, t) {
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  const s = pxPerM(cam, z)
  for (let i = 0; i < 20; i++) {
    const f = i / 19
    const lx = x + f * 10
    const ly = 4.05 + (f < 0.5 ? f * 2 : (1 - f) * 2) * 3.2 + 0.05
    const c = BULBS[i % BULBS.length]
    const on = 0.3 + 0.7 * Math.max(0, Math.sin(t * 2.6 + i * 1.9))
    const [px, py] = P(cam, lx, ly, z)
    glow(ctx, px, py, 0.5 * s, hexRgb(c), 0.6 * on)
  }
  ctx.restore()
}

function snowman(ctx, cam, x, z, seed) {
  const s = pxPerM(cam, z)
  const [bx, by] = P(cam, x, 0, z)
  if (bx < -3 * s || bx > cam.W + 3 * s) return
  ctx.save()
  ctx.translate(bx, by)
  ctx.scale(s, s)
  ctx.fillStyle = 'rgba(30,40,80,0.3)'
  ctx.beginPath()
  ctx.ellipse(0.2, 0, 0.9, 0.12, 0, 0, Math.PI * 2)
  ctx.fill()
  // twig arms
  ctx.strokeStyle = '#4a3020'
  ctx.lineWidth = 0.05
  ctx.beginPath()
  ctx.moveTo(-0.3, -1.3)
  ctx.lineTo(-0.95, -1.7)
  ctx.lineTo(-1.1, -1.65)
  ctx.moveTo(0.3, -1.3)
  ctx.lineTo(0.9, -1.75)
  ctx.lineTo(1.0, -1.9)
  ctx.stroke()
  for (const [cy, r] of [[-0.5, 0.55], [-1.27, 0.4], [-1.85, 0.28]]) {
    const g = ctx.createRadialGradient(-r * 0.35, cy - r * 0.35, r * 0.1, 0, cy, r)
    g.addColorStop(0, '#ffffff')
    g.addColorStop(1, '#a9b8de')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(0, cy, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = '#15171c'
  for (const y of [-1.4, -1.22, -1.04]) {
    ctx.beginPath()
    ctx.arc(0.05, y, 0.045, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.beginPath()
  ctx.arc(-0.08, -1.92, 0.04, 0, Math.PI * 2)
  ctx.arc(0.1, -1.92, 0.04, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#f08a24'
  ctx.beginPath()
  ctx.moveTo(0.02, -1.86)
  ctx.lineTo(0.45, -1.82)
  ctx.lineTo(0.02, -1.79)
  ctx.fill()
  ctx.fillStyle = ['#d62839', '#2f9e44', '#1c7ed6'][Math.floor(rand(seed, 1) * 3)]
  ctx.fillRect(-0.3, -1.66, 0.6, 0.12)
  ctx.fillRect(0.12, -1.6, 0.12, 0.4)
  ctx.fillStyle = '#121318'
  ctx.fillRect(-0.3, -2.1, 0.6, 0.06)
  ctx.fillRect(-0.2, -2.5, 0.4, 0.42)
  ctx.fillStyle = '#d62839'
  ctx.fillRect(-0.2, -2.18, 0.4, 0.07)
  ctx.restore()
}

function candyCane(ctx, cam, x, z, h) {
  const s = pxPerM(cam, z)
  const [bx, by] = P(cam, x, 0, z)
  ctx.save()
  ctx.translate(bx, by)
  ctx.scale(s, s)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(0, -h)
  ctx.arc(0.22, -h, 0.22, Math.PI, 0)
  ctx.lineTo(0.44, -h + 0.18)
  ctx.lineWidth = 0.13
  ctx.strokeStyle = '#fbfbff'
  ctx.stroke()
  ctx.setLineDash([0.1, 0.12])
  ctx.strokeStyle = '#d61f2c'
  ctx.stroke()
  ctx.setLineDash([])
  ctx.restore()
}

function stringLights(ctx, cam, x0, x1, y, z, t, seed) {
  const s = pxPerM(cam, z)
  const sag = 0.35
  const pt = (u) => P(cam, x0 + (x1 - x0) * u, y - sag * 4 * u * (1 - u), z)
  ctx.strokeStyle = 'rgba(20,30,25,0.9)'
  ctx.lineWidth = Math.max(0.6, 0.03 * s)
  ctx.beginPath()
  for (let u = 0; u <= 1.001; u += 0.1) ctx.lineTo(...pt(u))
  ctx.stroke()
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  const n = Math.max(2, Math.round(x1 - x0))
  for (let i = 1; i < n; i++) {
    const [px, py] = pt(i / n)
    const c = BULBS[(i + seed) % BULBS.length]
    const on = 0.3 + 0.7 * Math.max(0, Math.sin(t * 3 + (i + seed) * 2.3))
    glow(ctx, px, py + 0.08 * s, 0.4 * s, hexRgb(c), 0.7 * on)
    ctx.fillStyle = c
    ctx.beginPath()
    ctx.arc(px, py + 0.08 * s, Math.max(0.8, 0.06 * s), 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

function farProps(ctx, cam, look, t) {
  for (const [z, gap, minH, spread] of [[95, 5, 12, 6], [62, 7, 11, 5]]) {
    const [a, b] = visX(cam, z)
    for (let k = Math.floor(a / gap) - 2; k <= Math.floor(b / gap) + 2; k++) {
      const x = k * gap + rand(k, z) * gap * 0.8
      const h = minH + rand(k, z + 1) * spread
      drawSprite(ctx, cam, pineSprite(mod(k, 8), true, true), x - h * 0.22, h * 0.43, h, z)
    }
  }
  // cottages with lit windows, smoking chimneys and lights on the roof
  const [ca, cb] = visX(cam, 46)
  for (let k = Math.floor(ca / 34) - 1; k <= Math.floor(cb / 34) + 1; k++) {
    if (rand(k, 31) < 0.3) continue
    const x = k * 34 + rand(k, 32) * 10
    drawSprite(ctx, cam, cottageSprite(mod(k, 4)), x, 10, 9, 46)
    roofLights(ctx, cam, x, 45.9, t)
    chimneySmoke(ctx, cam, x + 7.35, 7.9, 46, t)
  }
  // Christmas trees
  const [ta, tb] = visX(cam, TREE_Z)
  for (let k = Math.floor((ta - 10) / TREE_GAP); k <= Math.floor((tb + 10) / TREE_GAP) + 1; k++) christmasTree(ctx, cam, k * TREE_GAP + 62, TREE_Z, t, k)
  // snowmen and ice crystals in the snowfield
  const [sa, sb] = visX(cam, 29)
  for (let k = Math.floor(sa / 26) - 1; k <= Math.floor(sb / 26) + 1; k++) {
    const x = k * 26 + rand(k, 33) * 8
    if (Math.abs(mod(x + 2 - 62, TREE_GAP) - TREE_GAP / 2) > TREE_GAP / 2 - 9) continue
    const r = rand(k, 34)
    if (r < 0.45) crystals(ctx, cam, x, 29.5, t, mod(k, 6), 0.8 + rand(k, 35) * 0.5)
    else if (r < 0.75) snowman(ctx, cam, x + 2, 28.6, k)
  }
  // candy-cane posts along the road with fairy lights between them
  const z = 25.7
  const [la, lb] = visX(cam, z)
  const gap = 12
  for (let k = Math.floor(la / gap) - 1; k <= Math.floor(lb / gap) + 1; k++) {
    stringLights(ctx, cam, k * gap + 0.1, (k + 1) * gap + 0.1, 1.55, z, t, k)
    candyCane(ctx, cam, k * gap, z, 1.55)
  }
}

function nearProps(ctx, cam, look, t) {
  // a snowbank in front of the road
  const z = 8.6
  const [a, b] = visX(cam, z)
  ctx.fillStyle = '#d7e1f6'
  ctx.beginPath()
  ctx.moveTo(-5, cam.H + 5)
  for (let x = Math.floor(a) - 1; x <= b + 1; x += 1) {
    const h = 0.25 + 0.18 * Math.sin(x * 0.7) + 0.12 * Math.sin(x * 1.9 + 1)
    ctx.lineTo(sx(cam, x, z), sy(cam, h, z))
  }
  ctx.lineTo(cam.W + 5, cam.H + 5)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = 'rgba(80,100,170,0.25)'
  ctx.fillRect(0, sy(cam, 0.1, z), cam.W, cam.H)
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 40; i++) {
    const gx = mod(rand(i, 61) * cam.W * 3 - cam.x * pxPerM(cam, 7), cam.W)
    const gy = sy(cam, 0, 5 + rand(i, 62) * 3.2)
    const tw = Math.pow(Math.max(0, Math.sin(t * 2 + i * 1.7)), 8)
    if (gy < cam.H) sparkle(ctx, gx, gy, 3 + tw * 4, tw * 0.9)
  }
  ctx.restore()
  for (let k = Math.floor(a / 9) - 1; k <= Math.floor(b / 9) + 1; k++) {
    const x = k * 9 + rand(k, 41) * 4
    const r = rand(k, 42)
    if (r < 0.35) crystals(ctx, cam, x, 8.4, t, mod(k + 3, 6), 0.45)
    else if (r < 0.6) candyCane(ctx, cam, x, 8.3, 0.9)
    else if (r < 0.75) present(ctx, cam, x, 8.3, 0.45, k)
  }
}

// ---------------------------------------------------------------- effects on top
const SNOW_LAYERS = [
  { n: 90, r: 1.0, fall: 22, drift: 10, par: 0.6, a: 0.55 },
  { n: 55, r: 1.8, fall: 38, drift: 16, par: 1.4, a: 0.75 },
  { n: 24, r: 3.0, fall: 62, drift: 24, par: 3.0, a: 0.85 },
]

function overlay(ctx, cam, look, t) {
  ctx.save()
  for (let L = 0; L < SNOW_LAYERS.length; L++) {
    const { n, r, fall, drift, par, a } = SNOW_LAYERS[L]
    ctx.fillStyle = `rgba(245,248,255,${a})`
    ctx.beginPath()
    for (let i = 0; i < n; i++) {
      const seed = i + L * 1000
      const x = mod(rand(seed, 1) * cam.W * 1.4 + Math.sin(t * (0.6 + rand(seed, 2)) + i) * drift - cam.x * par, cam.W + 20) - 10
      const y = mod(rand(seed, 3) * cam.H + t * fall * (0.8 + rand(seed, 4) * 0.4), cam.H + 20) - 10
      const rr = r * (0.7 + rand(seed, 5) * 0.6)
      ctx.moveTo(x + rr, y)
      ctx.arc(x, y, rr, 0, Math.PI * 2)
    }
    ctx.fill()
  }
  // frost creeping in at the corners
  const g = ctx.createRadialGradient(cam.W / 2, cam.H / 2, Math.min(cam.W, cam.H) * 0.45, cam.W / 2, cam.H / 2, Math.max(cam.W, cam.H) * 0.75)
  g.addColorStop(0, 'rgba(200,220,255,0)')
  g.addColorStop(1, 'rgba(200,220,255,0.18)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, cam.W, cam.H)
  ctx.restore()
}

// ---------------------------------------------------------------- start & finish
function candyPost(ctx, cam, x, w, h, z) {
  const [px, py, pw, ph] = wallRect(cam, x - w / 2, x + w / 2, 0, h, z)
  ctx.save()
  ctx.fillStyle = '#fbfbff'
  ctx.fillRect(px, py, pw, ph)
  ctx.beginPath()
  ctx.rect(px, py, pw, ph)
  ctx.clip()
  ctx.fillStyle = '#d61f2c'
  const step = 0.6 * pxPerM(cam, z)
  for (let y = py - pw * 2; y < py + ph + pw; y += step) {
    ctx.beginPath()
    ctx.moveTo(px, y)
    ctx.lineTo(px + pw, y - pw * 0.8)
    ctx.lineTo(px + pw, y - pw * 0.8 + step * 0.45)
    ctx.lineTo(px, y + step * 0.45)
    ctx.fill()
  }
  const g = ctx.createLinearGradient(px, 0, px + pw, 0)
  g.addColorStop(0, 'rgba(255,255,255,0.2)')
  g.addColorStop(1, 'rgba(10,20,60,0.45)')
  ctx.fillStyle = g
  ctx.fillRect(px, py, pw, ph)
  ctx.restore()
}

function gantries(ctx, cam, now, startAt, part, t) {
  const r = startAt - now
  const sxS = START_X + 2.5
  const sxF = FINISH_X + 2
  let on = 0
  if (r > 0 && r <= 3000) on = Math.min(5, Math.floor((3000 - r) / 600) + 1)
  if (part === 'far') {
    for (const x of [sxS, sxF]) {
      candyPost(ctx, cam, x, 0.6, 7.0, 26.2)
      beam(ctx, cam, x, 6.3, 7.0, 8.8, 26.2, '#1f5f33')
      beam(ctx, cam, x, 6.25, 6.35, 8.8, 26.2, '#e8c15a')
      // fairy lights along the garland
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (let k = 0, z = 9.2; z < 26; k++, z += 0.9) {
        const [px, py] = P(cam, x, 6.55, z)
        const c = BULBS[k % BULBS.length]
        glow(ctx, px, py, 0.35 * pxPerM(cam, z), hexRgb(c), 0.4 + 0.4 * Math.max(0, Math.sin(t * 3 + k * 1.7)))
      }
      ctx.restore()
    }
    for (let k = 0; k < 5; k++) {
      const z = 12 + k * 2.6
      const [ax, ay] = P(cam, sxS - 0.3, 6.25, z)
      const by = P(cam, sxS - 0.3, 5.3, z)[1]
      ctx.fillStyle = '#0b0c12'
      ctx.fillRect(ax - 0.32 * pxPerM(cam, z), ay, 0.64 * pxPerM(cam, z), by - ay)
      lightDot(ctx, cam, sxS - 0.32, 6.0, z, '#ff2a1a', k < on, 0.2)
      lightDot(ctx, cam, sxS - 0.32, 5.55, z, '#ff2a1a', k < on, 0.2)
    }
    for (let k = 0, z = 9.0; z < 26; k++, z += 1.1) beam(ctx, cam, sxF, 5.3, 6.25, z, Math.min(26.2, z + 1.1), k % 2 ? '#111' : '#f4f4f4')
  } else {
    for (const x of [sxS, sxF]) candyPost(ctx, cam, x, 0.36, 7.0, 8.8)
    finishSign(ctx, cam, sxF, 8.7)
  }
}

export const christmasScene = { far, ground, farProps, nearProps, gantries, overlay }
