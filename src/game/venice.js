// Venice: a wide canal on a golden afternoon. Palazzi in ochre, terracotta
// and rose rise straight out of the water with pointed Gothic windows, green
// shutters, balconies of geraniums, laundry lines and funnel chimneys; striped
// mooring poles, moored and passing gondolas; domes and bell towers beyond.
import { drawCar } from './cars.js'
import { drawSprite, sprite, stripes } from './scenery.js'
import { BOATS } from '../../shared/game.js'
import { buoyLines, pole, reflectSprite, riverSurface, ripples, waterGantries } from './water.js'
import { P, groundBand, mod, pxPerM, rand, shade, sy, visX, wallRect } from './world.js'

const BANK_Z = 44 // the facades across the canal
const BACK_Z = 78 // buildings seen down the side canals
const LOT = 14
const WALLS = ['#d9a066', '#c8644a', '#e6c79c', '#b5523b', '#e8b4a0', '#d4b483', '#c97b5a', '#ead8b8', '#cf8f6a', '#b86e4f']
const POLE_COLORS = [['#1d4ed8', '#f8fafc'], ['#c1121f', '#f8fafc'], ['#0f766e', '#facc15'], ['#7c2d12', '#f8fafc']]
const WATER = {
  far: '#5f8f8a', mid: '#3f7a78', near: '#2c5f62',
  ripple: 'rgba(225,240,230,0.33)', dark: 'rgba(15,45,50,0.3)', glitter: '255,236,190', sun: 0.8,
}
const GONDOLA = BOATS.find((b) => b.id === 'gondola')

// ---------------------------------------------------------------- palazzi
function gothicWindow(g, x, y, w, h, frame, glass) {
  // a pointed (ogee-ish) arch typical of Venetian Gothic
  const arch = w * 0.75
  g.fillStyle = frame
  g.beginPath()
  g.moveTo(x - 0.12, y + h + 0.1)
  g.lineTo(x - 0.12, y + arch)
  g.quadraticCurveTo(x - 0.12, y - 0.2, x + w / 2, y - 0.35)
  g.quadraticCurveTo(x + w + 0.12, y - 0.2, x + w + 0.12, y + arch)
  g.lineTo(x + w + 0.12, y + h + 0.1)
  g.closePath()
  g.fill()
  g.fillStyle = glass
  g.beginPath()
  g.moveTo(x, y + h)
  g.lineTo(x, y + arch)
  g.quadraticCurveTo(x, y, x + w / 2, y - 0.15)
  g.quadraticCurveTo(x + w, y, x + w, y + arch)
  g.lineTo(x + w, y + h)
  g.closePath()
  g.fill()
}

export function palazzoSprite(seed) {
  const w = LOT - 1 - (seed % 3) * 0.8
  const h = 9.5 + rand(seed, 2) * 5.5
  const H = h + 2
  return {
    w,
    h: H,
    img: sprite(`ven${seed}`, w, H, 8, (g) => {
      const top = H - h
      const wall = WALLS[seed % WALLS.length]
      g.fillStyle = wall
      g.fillRect(0, top, w, h)
      // weathered plaster
      for (let k = 0; k < 70; k++) {
        const r = 0.3 + rand(seed * 100 + k, 3) * 1.4
        g.fillStyle = rand(seed * 100 + k, 4) < 0.6 ? 'rgba(90,50,30,0.07)' : 'rgba(255,240,220,0.08)'
        g.beginPath()
        g.arc(rand(seed * 100 + k, 5) * w, top + rand(seed * 100 + k, 6) * h, r, 0, Math.PI * 2)
        g.fill()
      }
      // patches of bare brick where the plaster has fallen off
      for (let k = 0; k < 3; k++) {
        if (rand(seed + k, 7) < 0.5) continue
        const bx = rand(seed + k, 8) * (w - 2)
        const by = top + 2 + rand(seed + k, 9) * (h - 5)
        g.fillStyle = '#9b4a32'
        g.fillRect(bx, by, 1.2, 0.7)
        g.fillStyle = 'rgba(255,220,200,0.25)'
        for (let yy = by + 0.15; yy < by + 0.7; yy += 0.18) g.fillRect(bx, yy, 1.2, 0.03)
      }
      // cornice and roof tiles
      g.fillStyle = '#efe6d6'
      g.fillRect(-0.1, top - 0.1, w + 0.2, 0.35)
      g.fillStyle = '#a5472c'
      g.fillRect(0, top - 0.45, w, 0.36)
      // funnel chimneys
      for (let k = 0; k < 2 + (seed % 2); k++) {
        const cx = 1 + rand(seed + k, 10) * (w - 2)
        g.fillStyle = shade(wall, -0.2)
        g.fillRect(cx - 0.15, top - 1.5, 0.3, 1.1)
        g.fillStyle = '#8f3d26'
        g.beginPath()
        g.moveTo(cx - 0.45, top - 1.95)
        g.lineTo(cx + 0.45, top - 1.95)
        g.lineTo(cx + 0.18, top - 1.45)
        g.lineTo(cx - 0.18, top - 1.45)
        g.closePath()
        g.fill()
      }
      // upper floors
      const shutters = rand(seed, 11) < 0.55
      const floors = Math.max(1, Math.floor((h - 4) / 3))
      const cols = Math.max(2, Math.floor((w - 1) / 2.1))
      const step = (w - 1) / cols
      for (let f = 0; f < floors; f++) {
        const wy = top + 1.0 + f * 3
        const noble = f === floors - 1 && w > 11 // piano nobile: a row of arches with a balcony
        for (let c = 0; c < cols; c++) {
          const wx = 0.5 + c * step + (step - 0.9) / 2
          const lit = rand(seed * 31 + f * 7 + c, 12) < 0.15
          if (noble && c > 0 && c < cols - 1) {
            gothicWindow(g, wx - 0.1, wy, 1.1, 1.9, '#f2ece0', lit ? '#f6c56a' : '#2a2f36')
            continue
          }
          gothicWindow(g, wx, wy, 0.9, 1.7, '#f2ece0', lit ? '#f6c56a' : '#2a2f36')
          if (shutters) {
            g.fillStyle = '#3f6b4a'
            g.fillRect(wx - 0.5, wy + 0.1, 0.38, 1.6)
            g.fillRect(wx + 1.02, wy + 0.1, 0.38, 1.6)
          }
          // flower boxes
          if (rand(seed * 17 + f * 3 + c, 13) < 0.45) {
            g.fillStyle = '#6b3b22'
            g.fillRect(wx - 0.1, wy + 1.75, 1.1, 0.22)
            for (let k = 0; k < 6; k++) {
              g.fillStyle = k % 3 ? '#d62839' : '#2f7a3e'
              g.beginPath()
              g.arc(wx + 0.02 + k * 0.17, wy + 1.7 - (k % 2) * 0.08, 0.1, 0, Math.PI * 2)
              g.fill()
            }
          }
        }
        if (noble) {
          g.fillStyle = '#f2ece0'
          g.fillRect(step, wy + 1.95, w - step * 2, 0.15)
          for (let x = step; x < w - step; x += 0.25) g.fillRect(x, wy + 2.1, 0.08, 0.45)
          g.fillRect(step, wy + 2.5, w - step * 2, 0.1)
        }
      }
      // laundry hanging between two windows
      if (rand(seed, 14) < 0.55) {
        const ly = top + 1.0 + Math.floor(rand(seed, 15) * floors) * 3 + 2.15
        const x0 = 0.8
        const x1 = w - 0.8
        g.strokeStyle = 'rgba(40,40,40,0.8)'
        g.lineWidth = 0.03
        g.beginPath()
        g.moveTo(x0, ly)
        g.quadraticCurveTo(w / 2, ly + 0.5, x1, ly)
        g.stroke()
        const clothes = ['#f8fafc', '#60a5fa', '#f472b6', '#facc15', '#ef4444', '#a3e635', '#f8fafc']
        for (let k = 0; k < 7; k++) {
          const u = 0.08 + k * 0.13
          const cx = x0 + (x1 - x0) * u
          const cy = ly + 0.5 * 4 * u * (1 - u) * 0.5
          g.fillStyle = clothes[(k + seed) % clothes.length]
          if (k % 3 === 1) {
            g.fillRect(cx - 0.25, cy, 0.5, 0.45) // shirt
            g.fillRect(cx - 0.4, cy, 0.8, 0.15)
          } else g.fillRect(cx - 0.2, cy, 0.4, 0.65 + (k % 2) * 0.2)
        }
      }
      // ground floor: a water door and barred windows, stone base, algae
      const door = w / 2 - 0.9
      g.fillStyle = '#efe6d6'
      g.beginPath()
      g.moveTo(door - 0.2, H)
      g.lineTo(door - 0.2, H - 2.4)
      g.arc(door + 0.9, H - 2.4, 1.1, Math.PI, 0)
      g.lineTo(door + 2.0, H)
      g.fill()
      g.fillStyle = '#244a35'
      g.beginPath()
      g.moveTo(door, H)
      g.lineTo(door, H - 2.4)
      g.arc(door + 0.9, H - 2.4, 0.9, Math.PI, 0)
      g.lineTo(door + 1.8, H)
      g.fill()
      g.strokeStyle = 'rgba(0,0,0,0.3)'
      g.lineWidth = 0.04
      for (let x = door + 0.3; x < door + 1.8; x += 0.3) {
        g.beginPath()
        g.moveTo(x, H)
        g.lineTo(x, H - 2.9)
        g.stroke()
      }
      for (const wx of [0.8, w - 1.6]) {
        g.fillStyle = '#2a2f36'
        g.fillRect(wx, H - 2.6, 0.8, 1.0)
        g.fillStyle = '#5c5c5c'
        for (let x = wx + 0.15; x < wx + 0.8; x += 0.2) g.fillRect(x, H - 2.6, 0.04, 1.0)
      }
      g.fillStyle = '#e9e2d2'
      g.fillRect(0, H - 1.3, w, 0.22)
      const stain = g.createLinearGradient(0, H - 1.1, 0, H)
      stain.addColorStop(0, 'rgba(60,70,50,0)')
      stain.addColorStop(0.6, 'rgba(60,80,55,0.45)')
      stain.addColorStop(1, 'rgba(40,70,45,0.85)')
      g.fillStyle = stain
      g.fillRect(0, H - 1.1, w, 1.1)
      // light from the left, shadow on the right edge
      const sh = g.createLinearGradient(0, 0, w, 0)
      sh.addColorStop(0, 'rgba(255,235,200,0.12)')
      sh.addColorStop(0.85, 'rgba(0,0,0,0)')
      sh.addColorStop(1, 'rgba(40,20,10,0.25)')
      g.fillStyle = sh
      g.fillRect(0, top - 0.5, w, h + 0.5)
    }),
  }
}

const isGap = (k) => rand(k, 1) < 0.13 // a side canal between buildings

function palazzi(ctx, cam, z, reflect) {
  const [a, b] = visX(cam, z)
  for (let k = Math.floor(a / LOT) - 1; k <= Math.floor(b / LOT) + 1; k++) {
    if (z === BANK_Z && isGap(k)) continue
    const p = palazzoSprite(mod(k * 7 + (z === BACK_Z ? 3 : 0), 40))
    const x0 = k * LOT + (LOT - p.w) / 2
    if (reflect) reflectSprite(ctx, cam, p.img, x0, p.w, p.h, z, 0.34)
    else drawSprite(ctx, cam, p.img, x0, p.w, p.h, z)
  }
}

// a little stone footbridge spanning a side canal
function footbridge(ctx, cam, xc, z) {
  const s = pxPerM(cam, z)
  const [px, py] = P(cam, xc, 0, z)
  ctx.save()
  ctx.translate(px, py)
  ctx.scale(s, s)
  ctx.fillStyle = '#e7dfcf'
  ctx.beginPath()
  ctx.moveTo(-6, -1.2)
  ctx.quadraticCurveTo(0, -3.4, 6, -1.2)
  ctx.lineTo(6, 0)
  ctx.lineTo(3.6, 0)
  ctx.quadraticCurveTo(0, -2.6, -3.6, 0)
  ctx.lineTo(-6, 0)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = '#7a6f5f'
  ctx.lineWidth = 0.08
  ctx.beginPath()
  ctx.moveTo(-6, -2.0)
  ctx.quadraticCurveTo(0, -4.2, 6, -2.0)
  ctx.stroke()
  for (let x = -5.5; x <= 5.5; x += 0.7) {
    const y = -1.2 - 2.2 * (1 - (x / 6) ** 2) * 0.95
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x, y - 0.75)
    ctx.stroke()
  }
  ctx.restore()
}

// ---------------------------------------------------------------- far
function skyline(ctx, cam, look) {
  const z = 900
  const [a, b] = visX(cam, z)
  ctx.fillStyle = 'rgba(176,160,150,0.85)'
  for (let k = Math.floor(a / 110) - 1; k <= Math.floor(b / 110) + 1; k++) {
    const kind = rand(k, 51)
    const x = k * 110 + rand(k, 52) * 40
    ctx.beginPath()
    if (kind < 0.35) {
      // bell tower with a pyramid spire
      const [x0, y0] = P(cam, x, 0, z)
      const s = pxPerM(cam, z)
      ctx.rect(x0, y0 - 70 * s, 9 * s, 70 * s)
      ctx.moveTo(x0 - 1 * s, y0 - 70 * s)
      ctx.lineTo(x0 + 4.5 * s, y0 - 92 * s)
      ctx.lineTo(x0 + 10 * s, y0 - 70 * s)
    } else if (kind < 0.7) {
      // church with a dome and lantern
      const [x0, y0] = P(cam, x, 0, z)
      const s = pxPerM(cam, z)
      ctx.rect(x0, y0 - 26 * s, 44 * s, 26 * s)
      ctx.moveTo(x0 + 8 * s, y0 - 26 * s)
      ctx.arc(x0 + 22 * s, y0 - 30 * s, 14 * s, Math.PI, 0)
      ctx.rect(x0 + 20 * s, y0 - 52 * s, 4 * s, 9 * s)
    }
    ctx.fill()
  }
  // a low line of rooftops in between
  ctx.beginPath()
  ctx.moveTo(0, cam.hor + 2)
  for (let px = 0; px <= cam.W + 6; px += 6) {
    const x = cam.x + ((px - cam.cx) * z) / cam.f
    const h = 14 + 6 * Math.floor(rand(Math.floor(x / 18), 53) * 3)
    ctx.lineTo(px, sy(cam, h, z))
  }
  ctx.lineTo(cam.W, cam.hor + 2)
  ctx.fill()
  const haze = ctx.createLinearGradient(0, cam.hor - cam.H * 0.15, 0, cam.hor + 4)
  haze.addColorStop(0, `rgba(${look.haze},0)`)
  haze.addColorStop(1, `rgba(${look.haze},0.55)`)
  ctx.fillStyle = haze
  ctx.fillRect(0, cam.hor - cam.H * 0.15, cam.W, cam.H * 0.15 + 4)
}

function far(ctx, cam, look) {
  skyline(ctx, cam, look)
}

// ---------------------------------------------------------------- water
function ground(ctx, cam, skids, t) {
  riverSurface(ctx, cam, BACK_Z, WATER)
  palazzi(ctx, cam, BANK_Z, true)
  ripples(ctx, cam, BANK_Z, 9.2, t, WATER)
  buoyLines(ctx, cam, 10.2, 25, t)
}

// ---------------------------------------------------------------- boats & poles
function gondolaAt(ctx, cam, x, z, t, k, empty) {
  const s = pxPerM(cam, z)
  const [gx, gy] = P(cam, x, 0, z)
  if (gx < -8 * s || gx > cam.W + 8 * s) return
  const bob = Math.sin(t * 1.8 + k) * 0.05
  const o = { px: s, spin: t * 3 + k, empty }
  ctx.save()
  ctx.globalAlpha = 0.25
  ctx.translate(gx, gy)
  ctx.scale(s, s * 0.85)
  drawCar(ctx, GONDOLA, o)
  ctx.restore()
  ctx.save()
  ctx.translate(gx, gy - bob * s)
  ctx.scale(s, -s)
  drawCar(ctx, GONDOLA, o)
  ctx.restore()
}

function farProps(ctx, cam, look, t) {
  palazzi(ctx, cam, BACK_Z, false)
  const [a, b] = visX(cam, BANK_Z)
  for (let k = Math.floor(a / LOT) - 1; k <= Math.floor(b / LOT) + 1; k++) if (isGap(k)) footbridge(ctx, cam, k * LOT + LOT / 2, 60)
  palazzi(ctx, cam, BANK_Z, false)
  // mooring poles and moored gondolas in front of the palazzi
  const z = 40
  const [pa, pb] = visX(cam, z)
  for (let k = Math.floor(pa / 28) - 1; k <= Math.floor(pb / 28) + 1; k++) {
    if (rand(k, 61) < 0.25) continue
    const x = k * 28 + rand(k, 62) * 8
    const colors = POLE_COLORS[mod(k, POLE_COLORS.length)]
    gondolaAt(ctx, cam, x + 4.2, z + 0.6, t, k, true)
    for (let i = 0; i < 3; i++) pole(ctx, cam, x + i * 1.1, z, 3.6 + (i % 2) * 0.3, colors, t)
  }
  // gondoliers rowing slowly along the far side of the canal
  const gz = 32
  const [ga, gb] = visX(cam, gz)
  const speed = 1.6
  for (let k = Math.floor((ga - t * speed) / 150) - 1; k <= Math.floor((gb - t * speed) / 150) + 1; k++) {
    gondolaAt(ctx, cam, k * 150 + 70 + t * speed, gz, t, k, false)
  }
}

// ---------------------------------------------------------------- near quay
function lamp(ctx, cam, x, z, dusk) {
  const [px, py, pw, ph] = wallRect(cam, x - 0.07, x + 0.07, 0, 3.4, z)
  ctx.fillStyle = '#1c1f24'
  ctx.fillRect(px, py, pw, ph)
  const s = pxPerM(cam, z)
  const [lx, ly] = P(cam, x, 3.6, z)
  ctx.fillStyle = '#1c1f24'
  ctx.beginPath()
  ctx.moveTo(lx - 0.25 * s, ly - 0.2 * s)
  ctx.lineTo(lx + 0.25 * s, ly - 0.2 * s)
  ctx.lineTo(lx + 0.18 * s, ly + 0.35 * s)
  ctx.lineTo(lx - 0.18 * s, ly + 0.35 * s)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = dusk ? '#ffd98a' : 'rgba(255,240,200,0.7)'
  ctx.fillRect(lx - 0.15 * s, ly - 0.12 * s, 0.3 * s, 0.4 * s)
}

function planter(ctx, cam, x, z, seed) {
  const [px, py, pw, ph] = wallRect(cam, x - 0.5, x + 0.5, 0, 0.55, z)
  ctx.fillStyle = '#8a5a3c'
  ctx.fillRect(px, py, pw, ph)
  const s = pxPerM(cam, z)
  for (let k = 0; k < 9; k++) {
    ctx.fillStyle = k % 3 === 0 ? '#2f7a3e' : ['#d62839', '#f472b6', '#facc15'][seed % 3]
    ctx.beginPath()
    ctx.arc(px + (0.08 + rand(seed * 9 + k, 71) * 0.84) * pw, py - rand(seed * 9 + k, 72) * 0.3 * s, 0.12 * s, 0, Math.PI * 2)
    ctx.fill()
  }
}

function nearProps(ctx, cam, look) {
  // the fondamenta: a stone quay along the near side
  groundBand(ctx, cam, 9.2, 4, 'pavement', 'rgba(150,110,70,0.18)')
  stripes(ctx, cam, 9.0, 9.35, 1e6, 1e6, '#ece6d8')
  stripes(ctx, cam, 8.95, 9.0, 1e6, 1e6, 'rgba(0,0,0,0.25)')
  const z = 8.2
  const [a, b] = visX(cam, z)
  for (let k = Math.floor(a / 6) - 1; k <= Math.floor(b / 6) + 1; k++) {
    const x = k * 6
    if (mod(k, 4) === 0) lamp(ctx, cam, x, z, look.dusk)
    else if (mod(k, 4) === 2) planter(ctx, cam, x, z, mod(k, 9))
    else {
      // bollard
      const [px, py, pw, ph] = wallRect(cam, x - 0.15, x + 0.15, 0, 0.6, z + 0.6)
      ctx.fillStyle = '#3a3f46'
      ctx.fillRect(px, py, pw, ph)
    }
  }
}

// ---------------------------------------------------------------- overlay
function overlay(ctx, cam, look, t) {
  // pigeons wheeling over the canal
  ctx.strokeStyle = 'rgba(70,70,80,0.6)'
  ctx.lineWidth = 1.3
  ctx.lineCap = 'round'
  for (let i = 0; i < 7; i++) {
    const x = mod(t * (18 + i * 2) + i * 140 + rand(i, 81) * 90, cam.W + 120) - 60
    const y = cam.H * (0.06 + rand(i, 82) * 0.12) + Math.sin(t * 0.8 + i) * 6
    const flap = Math.sin(t * 9 + i * 1.7) * 3
    ctx.beginPath()
    ctx.moveTo(x - 5, y - flap)
    ctx.quadraticCurveTo(x - 2, y - 1, x, y)
    ctx.quadraticCurveTo(x + 2, y - 1, x + 5, y - flap)
    ctx.stroke()
  }
  // warm late-afternoon light
  const g = ctx.createLinearGradient(cam.W, 0, 0, cam.H)
  g.addColorStop(0, 'rgba(255,200,120,0.14)')
  g.addColorStop(1, 'rgba(255,200,120,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, cam.W, cam.H)
}

const gantries = waterGantries({
  farPost: (ctx, cam, x, z, t) => pole(ctx, cam, x, z, 7.0, ['#c1121f', '#f8fafc'], t, '#d4af37', true, 0.6),
  nearPost: (ctx, cam, x, z, t) => pole(ctx, cam, x, z, 7.0, ['#c1121f', '#f8fafc'], t, '#d4af37', false, 0.36),
  beamFill: '#7a1c22',
  trim: '#d4af37',
})

export const veniceScene = { far, ground, farProps, nearProps, gantries, overlay }
