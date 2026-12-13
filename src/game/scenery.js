// Side-view scenery: sky, far layers, ground, trackside objects and gantries.
import {
  FINISH_X, LANE_Z, PIT, ROAD_FAR, ROAD_NEAR, STANDS, START_X, P, groundBand, groundQuad, inRanges, makeCanvas, mod,
  pxPerM, quad, rand, shade, sx, sy, visX, wallRect,
} from './world.js'

const SPONSORS = [
  ['#e10600', '#ffffff', 'TYPE RUSH'], ['#0f172a', '#facc15', 'WPM'], ['#f8fafc', '#111111', 'SPEED'],
  ['#1d4ed8', '#ffffff', 'KEYS'], ['#16a34a', '#ffffff', 'QWERTY'],
]
const TEAM = ['#e10600', '#1e40af', '#f97316', '#0f766e', '#a21caf', '#facc15', '#334155', '#16a34a']
const SHOPS = ['CAFE', 'BAKERY', 'BOOKS', 'MARKET', 'PIZZA', 'FLOWERS', 'DELI', 'BARBER', 'GYM', 'HOTEL', 'DINER', 'MUSIC']

// ---------------------------------------------------------------- sprite cache
const sprites = new Map()
export function sprite(key, w, h, R, draw) {
  let c = sprites.get(key)
  if (!c) {
    c = makeCanvas(w * R, h * R)
    const g = c.getContext('2d')
    g.scale(R, R)
    draw(g)
    sprites.set(key, c)
    if (sprites.size > 140) sprites.delete(sprites.keys().next().value)
  }
  return c
}
export const drawSprite = (ctx, cam, img, x0, w, h, z) => {
  const [x, y, ww, hh] = wallRect(cam, x0, x0 + w, 0, h, z)
  if (x + ww < -5 || x > cam.W + 5) return
  ctx.drawImage(img, x, y, ww, hh)
}

// ---------------------------------------------------------------- sky & far layers
const clouds = new Map()
function cloudSprite(seed, dusk) {
  const key = seed + (dusk ? 'd' : 'f')
  if (clouds.has(key)) return clouds.get(key)
  const c = makeCanvas(360, 140)
  const g = c.getContext('2d')
  for (let k = 0; k < 16; k++) {
    const x = 50 + rand(seed + k, 1) * 260
    const y = 80 - rand(seed + k, 2) * 40 - Math.sin((x / 360) * Math.PI) * 25
    const r = 22 + rand(seed + k, 3) * 30
    const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.4, 2, x, y, r)
    if (dusk) {
      gr.addColorStop(0, 'rgba(255,190,150,0.95)')
      gr.addColorStop(0.6, 'rgba(200,110,140,0.7)')
      gr.addColorStop(1, 'rgba(120,80,140,0)')
    } else {
      gr.addColorStop(0, 'rgba(255,255,255,1)')
      gr.addColorStop(0.6, 'rgba(232,240,248,0.85)')
      gr.addColorStop(1, 'rgba(200,215,232,0)')
    }
    g.fillStyle = gr
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }
  clouds.set(key, c)
  return c
}

export function drawSky(ctx, cam, look) {
  const g = ctx.createLinearGradient(0, 0, 0, cam.hor + 4)
  look.sky.forEach((c, k) => g.addColorStop(k / (look.sky.length - 1), c))
  ctx.fillStyle = g
  ctx.fillRect(0, 0, cam.W, cam.hor + 4)
  const sunX = look.sun.x * cam.W
  const sunY = look.sun.y * cam.H
  const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, cam.H * (look.glow ?? (look.dusk ? 0.9 : 0.6)))
  glow.addColorStop(0, `rgba(${look.sun.color},0.95)`)
  glow.addColorStop(0.08, `rgba(${look.sun.color},0.55)`)
  glow.addColorStop(1, `rgba(${look.sun.color},0)`)
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, cam.W, cam.hor + 4)
  if (look.clouds === false) return
  // clouds far away barely move
  const z = 2600
  const [a, b] = visX(cam, z)
  for (let k = Math.floor(a / 700) - 1; k <= Math.floor(b / 700) + 1; k++) {
    if (rand(k, 9) < 0.3) continue
    const x = k * 700 + rand(k, 10) * 300
    const y = 260 + rand(k, 11) * 520
    const w = 380 + rand(k, 12) * 260
    const [px, py, pw, ph] = wallRect(cam, x, x + w, y, y + w * 0.39, z)
    ctx.globalAlpha = look.dusk ? 0.85 : 0.9
    ctx.drawImage(cloudSprite(k, look.dusk), px, py, pw, ph)
    ctx.globalAlpha = 1
  }
}

export function ridge(ctx, cam, z, base, amp, freq, seed, fill) {
  ctx.beginPath()
  ctx.moveTo(0, cam.hor + 2)
  for (let px = 0; px <= cam.W + 8; px += 8) {
    const x = cam.x + ((px - cam.cx) * z) / cam.f
    const h = base + amp * (0.5 + 0.35 * Math.sin(x * freq + seed) + 0.15 * Math.sin(x * freq * 3.7 + seed * 2))
    ctx.lineTo(px, sy(cam, h, z))
  }
  ctx.lineTo(cam.W, cam.hor + 2)
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
}

function skyline(ctx, cam, z, width, minH, maxH, color, windows, seed) {
  const [a, b] = visX(cam, z)
  for (let k = Math.floor(a / width) - 1; k <= Math.floor(b / width) + 1; k++) {
    const r = rand(k, seed)
    const h = minH + Math.pow(rand(k, seed + 1), 2) * (maxH - minH)
    const x0 = k * width + rand(k, seed + 2) * width * 0.2
    const w = width * (0.6 + r * 0.38)
    const [x, y, ww, hh] = wallRect(cam, x0, x0 + w, 0, h, z)
    ctx.fillStyle = color
    ctx.fillRect(x, y, ww, hh + 1)
    if (r > 0.7) ctx.fillRect(x + ww * 0.45, y - hh * 0.08, Math.max(1, ww * 0.06), hh * 0.08) // antenna
    if (windows) {
      ctx.fillStyle = 'rgba(255,205,120,0.8)'
      const s = pxPerM(cam, z)
      for (let fy = 4; fy < h - 2; fy += 3.5) {
        for (let fx = 2; fx < w - 2; fx += 3) {
          if (rand(k * 997 + fy * 13 + fx, seed + 3) < 0.22) ctx.fillRect(sx(cam, x0 + fx, z), sy(cam, fy, z), Math.max(1, s * 1.2), Math.max(1, s * 1.4))
        }
      }
    }
  }
}

export function drawFar(ctx, cam, theme, look) {
  if (theme === 'city') {
    skyline(ctx, cam, 1400, 60, 60, 320, '#5b4876', false, 20)
    skyline(ctx, cam, 520, 34, 30, 170, '#3a2f55', true, 30)
  } else {
    ridge(ctx, cam, 2400, 40, 160, 0.004, 1.3, '#8fb2b8')
    ridge(ctx, cam, 900, 10, 50, 0.012, 4.1, '#6f9a86')
    ridge(ctx, cam, 200, 6, 6, 0.09, 2.2, '#3d6b3a')
  }
  const haze = ctx.createLinearGradient(0, cam.hor - cam.H * 0.18, 0, cam.hor + 6)
  haze.addColorStop(0, `rgba(${look.haze},0)`)
  haze.addColorStop(1, `rgba(${look.haze},0.55)`)
  ctx.fillStyle = haze
  ctx.fillRect(0, cam.hor - cam.H * 0.18, cam.W, cam.H * 0.18 + 6)
}

// ---------------------------------------------------------------- ground
export function stripes(ctx, cam, z0, z1, len, period, color, offset = 0) {
  const z = (z0 + z1) / 2
  const [a, b] = visX(cam, z)
  ctx.fillStyle = color
  for (let x = Math.floor((a - offset) / period) * period + offset; x < b + period; x += period) {
    groundQuad(ctx, cam, x, x + len, z0, z1)
    ctx.fill()
  }
}

function kerb(ctx, cam, z0, z1) {
  const [a, b] = visX(cam, (z0 + z1) / 2)
  for (let x = Math.floor(a) - 1; x < b + 1; x++) {
    ctx.fillStyle = mod(x, 2) ? '#f2f2f2' : '#d61f1f'
    groundQuad(ctx, cam, x, x + 1.02, z0, z1)
    ctx.fill()
  }
  ctx.fillStyle = 'rgba(0,0,0,0.18)'
  ctx.fillRect(0, sy(cam, 0, z1) - 1, cam.W, 1.5)
}

function startFinish(ctx, cam) {
  ctx.fillStyle = 'rgba(255,255,255,0.92)'
  groundQuad(ctx, cam, START_X, START_X + 0.45, ROAD_NEAR, ROAD_FAR)
  ctx.fill()
  for (const z of LANE_Z) {
    for (const dz of [-1.25, 1.25]) {
      groundQuad(ctx, cam, START_X - 1.4, START_X - 0.2, z + dz - 0.07, z + dz + 0.07)
      ctx.fill()
    }
    groundQuad(ctx, cam, START_X - 0.32, START_X - 0.2, z - 1.25, z + 1.25)
    ctx.fill()
  }
  const cell = 0.5
  for (let c = 0; c < 4; c++) {
    for (let r = 0, z = ROAD_NEAR; z < ROAD_FAR; r++, z += 0.7) {
      ctx.fillStyle = (r + c) % 2 ? '#111' : '#f4f4f4'
      groundQuad(ctx, cam, FINISH_X + c * cell, FINISH_X + (c + 1) * cell, z, Math.min(ROAD_FAR, z + 0.7))
      ctx.fill()
    }
  }
}

export function drawGround(ctx, cam, theme, skids) {
  if (theme === 'city') {
    groundBand(ctx, cam, 40, 31, 'concrete', 'rgba(20,15,30,0.45)')
    groundBand(ctx, cam, 31, 25, 'pavement')
    groundBand(ctx, cam, 25, ROAD_FAR, 'concrete')
    groundBand(ctx, cam, ROAD_FAR, ROAD_NEAR, 'cityRoad')
    groundBand(ctx, cam, ROAD_NEAR, 9.6, 'concrete')
    groundBand(ctx, cam, 9.6, 5, 'pavement')
    // curb faces
    ctx.fillStyle = 'rgba(0,0,0,0.35)'
    ctx.fillRect(0, sy(cam, 0, ROAD_FAR) - 1, cam.W, 2)
    ctx.fillStyle = '#c9ccd0'
    ctx.fillRect(0, sy(cam, 0.15, ROAD_NEAR), cam.W, sy(cam, 0, ROAD_NEAR) - sy(cam, 0.15, ROAD_NEAR))
    // markings
    stripes(ctx, cam, 10.3, 10.42, 1e6, 1e6, 'rgba(240,240,235,0.85)')
    stripes(ctx, cam, 24.1, 24.22, 1e6, 1e6, 'rgba(240,240,235,0.85)')
    for (const z of [13.75, 20.75]) stripes(ctx, cam, z - 0.07, z + 0.07, 3, 9, 'rgba(240,240,235,0.85)')
    stripes(ctx, cam, 17.05, 17.18, 1e6, 1e6, 'rgba(250,204,21,0.92)')
    stripes(ctx, cam, 17.32, 17.45, 1e6, 1e6, 'rgba(250,204,21,0.92)')
    // crosswalks, manholes
    const [a, b] = visX(cam, 17)
    for (let k = Math.floor(a / 230); k <= Math.floor(b / 230) + 1; k++) {
      const x = k * 230 + 120
      if (Math.abs(x - START_X) < 30 || Math.abs(x - FINISH_X) < 30) continue
      ctx.fillStyle = 'rgba(240,240,235,0.85)'
      for (let z = 10.7; z < 24; z += 0.9) {
        groundQuad(ctx, cam, x, x + 3.5, z, z + 0.45)
        ctx.fill()
      }
    }
    const [m0, m1] = visX(cam, 12)
    for (let k = Math.floor(m0 / 37); k <= Math.floor(m1 / 37) + 1; k++) {
      const z = LANE_Z[Math.floor(rand(k, 5) * 4)] + (rand(k, 6) - 0.5) * 1.5
      const x = k * 37 + rand(k, 7) * 20
      ctx.fillStyle = '#1e2023'
      ctx.beginPath()
      ctx.ellipse(sx(cam, x, z), sy(cam, 0, z), (0.4 * cam.f) / z, (0.4 * cam.y * cam.f) / (z * z), 0, 0, Math.PI * 2)
      ctx.fill()
    }
  } else {
    groundBand(ctx, cam, 300, 34, 'grass', 'rgba(207,227,243,0.12)')
    groundBand(ctx, cam, 34, 28.6, 'grass')
    groundBand(ctx, cam, 28.2, 25.2, 'runoff')
    groundBand(ctx, cam, ROAD_FAR, ROAD_NEAR, 'asphalt')
    groundBand(ctx, cam, 9.3, 5, 'grass')
    const pit = PIT[0]
    ctx.fillStyle = '#45484d'
    groundQuad(ctx, cam, pit[0], pit[1], 33.6, 28.6)
    ctx.fill()
    ctx.fillStyle = '#7d8086'
    groundQuad(ctx, cam, pit[0], pit[1], 34.2, 33.6)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.8)'
    groundQuad(ctx, cam, pit[0], pit[1], 29.1, 28.95)
    ctx.fill()
    kerb(ctx, cam, ROAD_FAR, 25.2)
    kerb(ctx, cam, 9.3, ROAD_NEAR)
    // racing line rubber + track limits
    for (const z of LANE_Z) {
      ctx.fillStyle = 'rgba(0,0,0,0.12)'
      ctx.fillRect(0, sy(cam, 0, z + 0.9), cam.W, sy(cam, 0, z - 0.9) - sy(cam, 0, z + 0.9))
    }
    stripes(ctx, cam, 10.0, 10.18, 1e6, 1e6, '#f3f4f6')
    stripes(ctx, cam, 24.32, 24.5, 1e6, 1e6, '#f3f4f6')
    for (const z of [13.75, 17.25, 20.75]) stripes(ctx, cam, z - 0.05, z + 0.05, 4, 12, 'rgba(255,255,255,0.12)')
  }
  groundFinish(ctx, cam, skids)
}

/** Skid marks plus the start grid and the chequered finish line. */
export function groundFinish(ctx, cam, skids, skidColor = 'rgba(15,15,15,0.42)') {
  ctx.fillStyle = skidColor
  for (const s of skids) {
    groundQuad(ctx, cam, s.x0, s.x1, s.z - 0.12, s.z + 0.12)
    ctx.fill()
  }
  startFinish(ctx, cam)
}

// ---------------------------------------------------------------- F1 structures
function standSprite(seg) {
  return sprite('stand' + seg, 25, 21, 16, (g) => {
    const H = 21
    const Y = (y) => H - y
    g.fillStyle = '#59616d'
    g.fillRect(0, Y(17.5), 25, 17.5)
    const shirts = ['#f43f5e', '#f8fafc', '#fbbf24', '#38bdf8', '#a3e635', '#fb923c', '#e879f9', '#ef4444', '#1e293b', '#e10600', '#2563eb']
    for (let k = 0; k < 11; k++) {
      const yb = 1.3 + k * 1.4
      g.fillStyle = '#c3c7cc'
      g.fillRect(0, Y(yb + 0.22), 25, 0.22)
      g.fillStyle = k % 2 ? '#24407a' : '#2a4a8a'
      g.fillRect(0, Y(yb + 1.4), 25, 1.18)
      for (let x = 0.3; x < 25; x += 0.52) {
        const r = rand(seg * 1000 + k * 60 + x * 7, 3)
        if (r < 0.12) continue
        const bob = rand(seg + k + x, 4) * 0.08
        g.fillStyle = shirts[Math.floor(rand(seg * 77 + k * 13 + x * 3, 5) * shirts.length)]
        g.beginPath()
        g.roundRect(x - 0.2, Y(yb + 0.95 + bob), 0.4, 0.62, 0.12)
        g.fill()
        g.fillStyle = ['#8d5524', '#c68642', '#f1c27d', '#ffdbac', '#5c3a1e'][Math.floor(r * 5)]
        g.beginPath()
        g.arc(x, Y(yb + 1.12 + bob), 0.15, 0, Math.PI * 2)
        g.fill()
        if (r > 0.94) {
          g.strokeStyle = g.fillStyle
          g.lineWidth = 0.08
          g.beginPath()
          g.moveTo(x + 0.15, Y(yb + 0.85))
          g.lineTo(x + 0.3, Y(yb + 1.5))
          g.stroke()
          g.fillStyle = SPONSORS[Math.floor(r * 50) % SPONSORS.length][0]
          g.fillRect(x + 0.3, Y(yb + 1.75), 0.45, 0.3)
        }
      }
    }
    // shade under the roof
    const sh = g.createLinearGradient(0, Y(17.5), 0, Y(11))
    sh.addColorStop(0, 'rgba(0,0,0,0.45)')
    sh.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = sh
    g.fillRect(0, Y(17.5), 25, 6.5)
    // front wall sponsor boards
    g.font = 'bold 0.7px system-ui, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    for (let k = 0; k < 4; k++) {
      const [bg, fg, t] = SPONSORS[mod(seg + k, SPONSORS.length)]
      g.fillStyle = bg
      g.fillRect(k * 6.25 + 0.05, Y(1.3), 6.15, 1.3)
      g.fillStyle = fg
      g.fillText(t, k * 6.25 + 3.12, Y(0.65))
    }
    // roof and columns
    g.fillStyle = '#9aa0a8'
    for (const x of [0.2, 12.6]) g.fillRect(x, Y(17.5), 0.35, 16.2)
    const roof = g.createLinearGradient(0, Y(19), 0, Y(17.4))
    roof.addColorStop(0, '#f5f6f7')
    roof.addColorStop(1, '#b9bec5')
    g.fillStyle = roof
    g.fillRect(0, Y(19), 25, 1.6)
    g.fillStyle = 'rgba(0,0,0,0.25)'
    for (let x = 1; x < 25; x += 2.5) g.fillRect(x, Y(19), 0.1, 1.6)
  })
}

function garageSprite(seg) {
  return sprite('garage' + seg, 25, 13, 16, (g) => {
    const Y = (y) => 13 - y
    g.fillStyle = '#e4e6ea'
    g.fillRect(0, Y(12), 25, 12)
    for (let k = 0; k < 4; k++) {
      const x = k * 6.25
      const team = TEAM[mod(seg * 4 + k, TEAM.length)]
      const inside = g.createLinearGradient(0, Y(4.6), 0, Y(0))
      inside.addColorStop(0, '#f8fafc')
      inside.addColorStop(0.08, '#4b5563')
      inside.addColorStop(1, '#14161a')
      g.fillStyle = inside
      g.fillRect(x + 0.4, Y(4.6), 5.45, 4.6)
      // a car on stands inside the garage
      g.fillStyle = '#0d0e10'
      g.beginPath()
      g.moveTo(x + 1, Y(0.5))
      g.lineTo(x + 1.2, Y(1.1))
      g.lineTo(x + 2.6, Y(1.2))
      g.lineTo(x + 3.1, Y(1.6))
      g.lineTo(x + 3.6, Y(1.2))
      g.lineTo(x + 5.3, Y(0.8))
      g.lineTo(x + 5.3, Y(0.5))
      g.fill()
      g.fillStyle = team
      g.fillRect(x + 3.6, Y(1.05), 1.7, 0.2)
      g.fillStyle = team
      g.fillRect(x + 0.4, Y(5.4), 5.45, 0.65)
      g.fillStyle = '#c9ccd1'
      g.fillRect(x, Y(5.6), 0.4, 5.6)
    }
    // paddock club glazing with guests
    const glass = g.createLinearGradient(0, Y(10.6), 0, Y(6.2))
    glass.addColorStop(0, '#a9c9e2')
    glass.addColorStop(1, '#3b5670')
    g.fillStyle = glass
    g.fillRect(0, Y(10.6), 25, 4.4)
    g.fillStyle = 'rgba(20,25,35,0.55)'
    for (let x = 0.5; x < 25; x += 0.9) {
      if (rand(seg * 300 + x, 8) < 0.55) continue
      g.beginPath()
      g.arc(x, Y(7.9), 0.17, 0, Math.PI * 2)
      g.fill()
      g.fillRect(x - 0.22, Y(7.7), 0.44, 1.5)
    }
    g.fillStyle = 'rgba(255,255,255,0.35)'
    for (let x = 0; x < 25; x += 3.125) g.fillRect(x, Y(10.6), 0.12, 4.4)
    g.fillStyle = '#f7f8f9'
    g.fillRect(0, Y(12), 25, 1.4)
  })
}

function treeSprite(seed, dusk) {
  return sprite('tree' + seed + (dusk ? 'd' : ''), 8, 10, 14, (g) => {
    const Y = (y) => 10 - y
    g.fillStyle = '#4a3423'
    g.fillRect(3.75, Y(4), 0.5, 4)
    const hue = 95 + rand(seed, 1) * 30
    for (let k = 0; k < 12; k++) {
      const x = 4 + (rand(seed + k, 2) - 0.5) * 5
      const y = 5.5 + rand(seed + k, 3) * 3.5
      const r = 1.2 + rand(seed + k, 4) * 1.3
      const gr = g.createRadialGradient(x - r * 0.4, Y(y + r * 0.4), 0.2, x, Y(y), r)
      gr.addColorStop(0, dusk ? `hsl(${hue - 40},45%,42%)` : `hsl(${hue},50%,45%)`)
      gr.addColorStop(1, `hsl(${hue},50%,${dusk ? 12 : 18}%)`)
      g.fillStyle = gr
      g.beginPath()
      g.arc(x, Y(y), r, 0, Math.PI * 2)
      g.fill()
    }
  })
}

function wallAndFence(ctx, cam, z, y0, h, fenceTop, seed) {
  const [a, b] = visX(cam, z)
  const top = sy(cam, y0 + h, z)
  const bot = sy(cam, y0, z)
  ctx.fillStyle = '#c6c9ce'
  ctx.fillRect(0, top, cam.W, bot - top)
  ctx.font = `bold ${Math.max(6, 0.6 * pxPerM(cam, z))}px system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (let x = Math.floor(a / 8) * 8; x < b + 8; x += 8) {
    const [bg, fg, t] = SPONSORS[mod(x / 8 + seed, SPONSORS.length)]
    const [px, py, pw, ph] = wallRect(cam, x + 0.1, x + 7.9, y0 + 0.15, y0 + h - 0.1, z)
    ctx.fillStyle = bg
    ctx.fillRect(px, py, pw, ph)
    ctx.fillStyle = fg
    ctx.fillText(t, px + pw / 2, py + ph / 2)
  }
  if (!fenceTop) return
  const ft = sy(cam, fenceTop, z)
  ctx.fillStyle = 'rgba(200,208,216,0.14)'
  ctx.fillRect(0, ft, cam.W, top - ft)
  ctx.strokeStyle = 'rgba(60,66,74,0.85)'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let x = Math.floor(a / 4) * 4; x < b + 4; x += 4) {
    const px = sx(cam, x, z)
    ctx.moveTo(px, top)
    ctx.lineTo(px, ft)
  }
  for (const f of [0, 0.5, 1]) {
    const y = ft + (top - ft) * f
    ctx.moveTo(0, y)
    ctx.lineTo(cam.W, y)
  }
  ctx.stroke()
}

// ---------------------------------------------------------------- city structures
let lots = null
function cityLots() {
  if (lots) return lots
  lots = []
  let x = -340
  let k = 0
  while (x < FINISH_X + 560) {
    const w = 12 + rand(k, 1) * 15
    const r = rand(k, 3)
    const style = r < 0.18 ? 'glass' : r < 0.55 ? 'brick' : r < 0.85 ? 'stone' : 'pastel'
    const h = style === 'glass' ? 32 + rand(k, 4) * 18 : style === 'stone' ? 16 + rand(k, 4) * 14 : style === 'brick' ? 11 + rand(k, 4) * 10 : 8 + rand(k, 4) * 4
    lots.push({ x0: x, w, h, style, seed: k })
    x += w + 1.2 + rand(k, 2) * 2.4
    k++
  }
  return lots
}

function buildingSprite(lot) {
  const { w, h, style, seed } = lot
  return sprite('b' + seed, w, h + 6, 14, (g) => {
    const HT = h + 6
    const Y = (y) => HT - y
    const walls = {
      brick: ['#8e4532', '#7a3a2b', '#9c5a40', '#6b3f31'],
      stone: ['#c8bfae', '#b3aa98', '#d6cfc0', '#a8a39a'],
      glass: ['#4a6a8a', '#3d5c7c', '#55789a'],
      pastel: ['#e5c7a0', '#c9d6b8', '#e3b8b0', '#b9cde0'],
    }[style]
    const wall = walls[Math.floor(rand(seed, 5) * walls.length)]
    g.fillStyle = wall
    g.fillRect(0, Y(h), w, h)
    if (style === 'brick') {
      g.fillStyle = 'rgba(0,0,0,0.12)'
      for (let y = 4.4; y < h; y += 0.32) g.fillRect(0, Y(y), w, 0.04)
    }
    // upper floors
    for (let fy = 4.6, f = 0; fy + 2.4 < h - 0.6; fy += 3.2, f++) {
      if (style === 'glass') {
        const gl = g.createLinearGradient(0, Y(fy + 3), 0, Y(fy))
        gl.addColorStop(0, '#f6b28a')
        gl.addColorStop(1, '#3c3f62')
        g.fillStyle = gl
        g.fillRect(0.2, Y(fy + 2.9), w - 0.4, 2.7)
        for (let x = 0.2; x < w; x += 1.6) {
          if (rand(seed * 91 + f * 17 + x, 6) < 0.25) {
            g.fillStyle = 'rgba(255,214,140,0.85)'
            g.fillRect(x + 0.1, Y(fy + 2.8), 1.4, 2.5)
          }
          g.fillStyle = 'rgba(20,24,34,0.7)'
          g.fillRect(x, Y(fy + 2.9), 0.1, 2.7)
        }
        continue
      }
      for (let x = 1.1; x + 1.2 < w - 0.6; x += 2.5) {
        const lit = rand(seed * 91 + f * 17 + x, 6) < 0.38
        if (lit) {
          g.fillStyle = ['#ffd27a', '#ffe0a3', '#ffc061'][Math.floor(rand(seed + f + x, 7) * 3)]
        } else {
          const gl = g.createLinearGradient(0, Y(fy + 2.1), 0, Y(fy + 0.4))
          gl.addColorStop(0, '#e79a6a')
          gl.addColorStop(1, '#2a3146')
          g.fillStyle = gl
        }
        g.fillRect(x, Y(fy + 2.1), 1.2, 1.7)
        g.fillStyle = 'rgba(0,0,0,0.35)'
        g.fillRect(x + 0.58, Y(fy + 2.1), 0.05, 1.7)
        g.fillStyle = shade(wall, 0.25)
        g.fillRect(x - 0.12, Y(fy + 0.4), 1.44, 0.14)
      }
    }
    // shopfront
    const shopLit = rand(seed, 8) < 0.8
    g.fillStyle = '#1c1f25'
    g.fillRect(0, Y(4.4), w, 4.4)
    const win = g.createLinearGradient(0, Y(3.2), 0, Y(0.3))
    win.addColorStop(0, shopLit ? '#ffe3a8' : '#3a4050')
    win.addColorStop(1, shopLit ? '#ffb45e' : '#1e222b')
    g.fillStyle = win
    g.fillRect(0.5, Y(3.2), w - 3, 2.9)
    g.fillStyle = 'rgba(0,0,0,0.5)'
    for (let x = 0.5; x < w - 2.5; x += 2.2) g.fillRect(x, Y(3.2), 0.08, 2.9)
    for (let k = 0; k < 6; k++) {
      g.fillStyle = `hsl(${rand(seed + k, 9) * 360},55%,45%)`
      g.fillRect(0.8 + rand(seed + k, 10) * (w - 4), Y(1.0), 0.5, 0.6)
    }
    g.fillStyle = '#3b2a20'
    g.fillRect(w - 2.2, Y(2.6), 1.2, 2.6)
    const awn = TEAM[Math.floor(rand(seed, 11) * TEAM.length)]
    for (let x = 0.3, k = 0; x < w - 0.3; x += 0.6, k++) {
      g.fillStyle = k % 2 ? awn : '#f3efe6'
      g.beginPath()
      g.moveTo(x, Y(4.05))
      g.lineTo(x + 0.6, Y(4.05))
      g.lineTo(x + 0.6, Y(3.35))
      g.lineTo(x, Y(3.35))
      g.fill()
    }
    g.fillStyle = '#121418'
    g.fillRect(w * 0.15, Y(4.35), w * 0.5, 0.3)
    g.fillStyle = shopLit ? '#ffe9b0' : '#cbd5e1'
    g.font = 'bold 0.26px system-ui, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(SHOPS[seed % SHOPS.length], w * 0.4, Y(4.2))
    // fire escape
    if (style === 'brick' && rand(seed, 12) < 0.6) {
      g.strokeStyle = '#15171a'
      g.lineWidth = 0.08
      const fx = w * (0.55 + rand(seed, 13) * 0.2)
      g.beginPath()
      for (let fy = 4.6; fy < h - 3; fy += 3.2) {
        g.moveTo(fx - 1.6, Y(fy))
        g.lineTo(fx + 1.6, Y(fy))
        g.moveTo(fx - 1.4, Y(fy))
        g.lineTo(fx + 1.2, Y(fy + 3.2))
        g.moveTo(fx - 1.6, Y(fy + 0.9))
        g.lineTo(fx + 1.6, Y(fy + 0.9))
      }
      g.stroke()
    }
    // cornice, roof extras
    g.fillStyle = shade(wall, 0.18)
    g.fillRect(-0.1, Y(h), w + 0.2, 0.5)
    if (style !== 'glass' && rand(seed, 14) < 0.45) {
      const tx = 1.5 + rand(seed, 15) * (w - 5)
      g.strokeStyle = '#2a1e17'
      g.lineWidth = 0.12
      g.beginPath()
      g.moveTo(tx + 0.3, Y(h))
      g.lineTo(tx + 0.6, Y(h + 2))
      g.moveTo(tx + 2.4, Y(h))
      g.lineTo(tx + 2.1, Y(h + 2))
      g.stroke()
      g.fillStyle = '#6b4a35'
      g.beginPath()
      g.roundRect(tx, Y(h + 4.6), 3, 2.6, [1.2, 1.2, 0.1, 0.1])
      g.fill()
    }
    if (rand(seed, 16) < 0.5) {
      g.fillStyle = '#7c8189'
      g.fillRect(w * 0.7, Y(h + 1), 1.4, 1)
    }
    // sunset light across the upper facade, shadow toward the street
    const lightG = g.createLinearGradient(0, Y(h), 0, Y(0))
    lightG.addColorStop(0, 'rgba(255,160,90,0.28)')
    lightG.addColorStop(0.5, 'rgba(255,160,90,0)')
    lightG.addColorStop(1, 'rgba(20,10,40,0.25)')
    g.fillStyle = lightG
    g.fillRect(0, Y(h), w, h)
  })
}

function drawLampPost(ctx, cam, x, z, h, toward, dusk) {
  const [bx, by] = P(cam, x, 0, z)
  const [tx, ty] = P(cam, x, h, z)
  const [hx, hy] = P(cam, x + 0.1, h - 0.1, z - toward)
  const w = Math.max(1.5, 0.16 * pxPerM(cam, z))
  ctx.strokeStyle = '#272b31'
  ctx.lineWidth = w
  ctx.beginPath()
  ctx.moveTo(bx, by)
  ctx.lineTo(tx, ty)
  ctx.lineTo(hx, hy)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(255,255,255,0.15)'
  ctx.lineWidth = w * 0.3
  ctx.beginPath()
  ctx.moveTo(bx - w * 0.25, by)
  ctx.lineTo(tx - w * 0.25, ty)
  ctx.stroke()
  ctx.save()
  ctx.fillStyle = dusk ? '#fff0c2' : '#d8dde3'
  if (dusk) {
    ctx.shadowColor = '#ffc46a'
    ctx.shadowBlur = 24
  }
  ctx.beginPath()
  ctx.ellipse(hx, hy + w * 0.6, w * 1.6, w * 0.7, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  if (dusk) {
    const r = 4 * pxPerM(cam, z)
    const gr = ctx.createRadialGradient(hx, by, 0, hx, by, r)
    gr.addColorStop(0, 'rgba(255,190,110,0.32)')
    gr.addColorStop(1, 'rgba(255,190,110,0)')
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.fillStyle = gr
    ctx.beginPath()
    ctx.ellipse(hx, by, r, r * 0.25, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
}

function drawPerson(ctx, cam, x, z, t, seed, speed) {
  const s = pxPerM(cam, z)
  const dir = rand(seed, 1) < 0.5 ? 1 : -1
  const range = 30
  const raw = (t * speed + rand(seed, 2) * range * 2) % (range * 2)
  const u = raw < range ? raw : range * 2 - raw
  const facing = raw < range ? dir : -dir
  const px = x + (dir > 0 ? u : range - u)
  const [fx, fy] = P(cam, px, 0, z)
  const step = Math.sin(t * speed * 4.5 + seed)
  const shirt = `hsl(${Math.floor(rand(seed, 3) * 360)},50%,${35 + rand(seed, 4) * 25}%)`
  const pants = ['#1f2937', '#374151', '#1e3a8a', '#3f3f46', '#78350f'][Math.floor(rand(seed, 5) * 5)]
  ctx.save()
  ctx.translate(fx, fy)
  ctx.scale(s * facing, s)
  ctx.fillStyle = 'rgba(0,0,0,0.25)'
  ctx.beginPath()
  ctx.ellipse(0, 0, 0.35, 0.06, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = pants
  ctx.lineWidth = 0.15
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(0, -0.9)
  ctx.lineTo(step * 0.22, -0.02)
  ctx.moveTo(0, -0.9)
  ctx.lineTo(-step * 0.22, -0.02)
  ctx.stroke()
  ctx.fillStyle = shirt
  ctx.beginPath()
  ctx.roundRect(-0.17, -1.5, 0.34, 0.66, 0.1)
  ctx.fill()
  ctx.strokeStyle = shirt
  ctx.lineWidth = 0.1
  ctx.beginPath()
  ctx.moveTo(0, -1.42)
  ctx.lineTo(-step * 0.18, -0.95)
  ctx.stroke()
  ctx.fillStyle = ['#8d5524', '#c68642', '#f1c27d', '#ffdbac', '#5c3a1e'][Math.floor(rand(seed, 6) * 5)]
  ctx.beginPath()
  ctx.arc(0.02, -1.64, 0.12, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = ['#1c1917', '#57351f', '#d6b26b', '#3f3f46'][Math.floor(rand(seed, 7) * 4)]
  ctx.beginPath()
  ctx.arc(0, -1.69, 0.12, Math.PI, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

// ---------------------------------------------------------------- props
/** Everything standing beyond the far side of the road, painted back to front. */
export function drawFarProps(ctx, cam, theme, look, t) {
  if (theme === 'city') {
    const [a, b] = visX(cam, 31)
    for (const lot of cityLots()) {
      if (lot.x0 + lot.w < a - 2 || lot.x0 > b + 2) continue
      drawSprite(ctx, cam, buildingSprite(lot), lot.x0, lot.w, lot.h + 6, 31)
    }
    const [ta, tb] = visX(cam, 28)
    for (let k = Math.floor(ta / 60) - 1; k <= Math.floor(tb / 60) + 1; k++) {
      for (let p = 0; p < 5; p++) drawPerson(ctx, cam, k * 60 + p * 11, 28.4 + rand(k * 5 + p, 8) * 2.4, t, k * 5 + p, 1.1 + rand(k * 5 + p, 9) * 0.6)
    }
    for (let k = Math.floor(ta / 24) - 1; k <= Math.floor(tb / 24) + 1; k++) {
      drawSprite(ctx, cam, treeSprite(mod(k, 7), true), k * 24 + 12 - 4, 8, 10, 27.4)
    }
    for (let k = Math.floor(ta / 32) - 1; k <= Math.floor(tb / 32) + 1; k++) {
      drawLampPost(ctx, cam, k * 32, 25.9, 7.2, 1.6, true)
      if (rand(k, 31) < 0.4) {
        const [hx, hy, hw, hh] = wallRect(cam, k * 32 + 6, k * 32 + 6.35, 0, 0.75, 25.7)
        ctx.fillStyle = '#c81e1e'
        ctx.fillRect(hx, hy, hw, hh)
      }
    }
    return
  }
  const [a, b] = visX(cam, 60)
  for (let k = Math.floor(a / 9) - 1; k <= Math.floor(b / 9) + 1; k++) {
    const x = k * 9
    if (inRanges(STANDS, x)) continue
    drawSprite(ctx, cam, treeSprite(mod(k, 9), false), x - 4, 8 + rand(k, 3) * 3, 10 + rand(k, 3) * 4, 60)
  }
  const [sa, sb] = visX(cam, 42)
  for (let k = Math.floor(sa / 25) - 1; k <= Math.floor(sb / 25) + 1; k++) {
    if (inRanges(STANDS, k * 25 + 12)) drawSprite(ctx, cam, standSprite(k), k * 25, 25.05, 21, 42)
  }
  const [ga, gb] = visX(cam, 34.2)
  for (let k = Math.floor(ga / 25) - 1; k <= Math.floor(gb / 25) + 1; k++) {
    if (inRanges(PIT, k * 25 + 12)) drawSprite(ctx, cam, garageSprite(k), k * 25, 25.05, 13, 34.2)
  }
  wallAndFence(ctx, cam, 28.4, 0, 1.1, 4.6, 0)
}

/** Foreground objects between the camera and the nearest lane. */
export function drawNearProps(ctx, cam, theme, look) {
  if (theme === 'city') {
    const [a, b] = visX(cam, 8.6)
    for (let k = Math.floor(a / 17) - 1; k <= Math.floor(b / 17) + 1; k++) {
      const x = k * 17 + rand(k, 1) * 6
      const kind = Math.floor(rand(k, 2) * 3)
      const [px, py, pw, ph] = wallRect(cam, x, x + (kind === 0 ? 0.4 : 0.55), 0, kind === 0 ? 0.8 : kind === 1 ? 1.2 : 0.95, 8.6)
      ctx.fillStyle = kind === 0 ? '#c81e1e' : kind === 1 ? '#3b4048' : '#2f5d3a'
      ctx.beginPath()
      ctx.roundRect(px, py, pw, ph, Math.min(pw, ph) * 0.2)
      ctx.fill()
      ctx.fillStyle = 'rgba(255,255,255,0.18)'
      ctx.fillRect(px + pw * 0.15, py, pw * 0.12, ph)
    }
    const [la, lb] = visX(cam, 8.3)
    for (let k = Math.floor(la / 70) - 1; k <= Math.floor(lb / 70) + 1; k++) drawLampPost(ctx, cam, k * 70 + 30, 8.3, 7.5, -1.4, look.dusk)
    return
  }
  // tyre barrier with a red/white conveyor-belt cover
  const z = 7.9
  const top = sy(cam, 0.95, z)
  const bot = sy(cam, 0, z)
  const g = ctx.createLinearGradient(0, top, 0, bot)
  g.addColorStop(0, '#2a2a2a')
  g.addColorStop(1, '#0c0c0c')
  ctx.fillStyle = g
  ctx.fillRect(0, top, cam.W, bot - top)
  const [a, b] = visX(cam, z)
  for (let x = Math.floor(a); x < b + 1; x++) {
    ctx.fillStyle = mod(x, 2) ? '#f3f4f6' : '#e10600'
    const [px, py, pw, ph] = wallRect(cam, x, x + 1, 0.5, 0.9, z)
    ctx.fillRect(px, py, pw + 0.5, ph)
  }
  for (let k = Math.floor(a / 140); k <= Math.floor(b / 140) + 1; k++) {
    const x = k * 140 + 60
    const [px, py, pw, ph] = wallRect(cam, x, x + 1.2, 0, 1.9, 7.4)
    ctx.fillStyle = '#f97316'
    ctx.fillRect(px, py, pw, ph)
    ctx.fillStyle = '#facc15'
    ctx.fillRect(px + pw * 0.9, py - ph * 0.5, pw * 0.7, ph * 0.3)
  }
}

// ---------------------------------------------------------------- gantries
export function beam(ctx, cam, x, y0, y1, z0, z1, fill) {
  quad(ctx, P(cam, x, y1, z0), P(cam, x, y1, z1), P(cam, x, y0, z1), P(cam, x, y0, z0))
  ctx.fillStyle = fill
  ctx.fill()
}

export function post(ctx, cam, x, w, h, z, color) {
  const [px, py, pw, ph] = wallRect(cam, x - w / 2, x + w / 2, 0, h, z)
  const g = ctx.createLinearGradient(px, 0, px + pw, 0)
  g.addColorStop(0, shade(color, 0.2))
  g.addColorStop(1, shade(color, -0.35))
  ctx.fillStyle = g
  ctx.fillRect(px, py, pw, ph)
}

export function lightDot(ctx, cam, x, y, z, color, on, r = 0.16) {
  const [px, py] = P(cam, x, y, z)
  ctx.save()
  ctx.fillStyle = on ? color : '#1d1e21'
  if (on) {
    ctx.shadowColor = color
    ctx.shadowBlur = 20
  }
  ctx.beginPath()
  ctx.arc(px, py, Math.max(1.5, r * pxPerM(cam, z)), 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

export function finishSign(ctx, cam, x, z) {
  const [px, py, pw, ph] = wallRect(cam, x - 1.6, x + 1.6, 3.2, 4.4, z)
  ctx.fillStyle = '#e10600'
  ctx.fillRect(px, py, pw, ph)
  ctx.fillStyle = '#fff'
  ctx.font = `italic 900 ${ph * 0.62}px system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('FINISH', px + pw / 2, py + ph / 2 + 1)
}

/** part: 'far' (behind the cars) or 'near' (in front of them). */
export function drawGantries(ctx, cam, theme, now, startAt, part) {
  const r = startAt - now
  const sxS = START_X + 2.5
  const sxF = FINISH_X + 2
  if (theme === 'city') {
    const state = r <= 0 ? 'green' : r <= 1000 ? 'amber' : 'red'
    const head = (x, z, y) => {
      const [px, py, pw, ph] = wallRect(cam, x - 0.22, x + 0.22, y - 1.1, y, z)
      ctx.fillStyle = '#16181c'
      ctx.beginPath()
      ctx.roundRect(px, py, pw, ph, pw * 0.25)
      ctx.fill()
      lightDot(ctx, cam, x, y - 0.2, z - 0.01, '#ff2a1a', state === 'red', 0.12)
      lightDot(ctx, cam, x, y - 0.55, z - 0.01, '#ffb020', state === 'amber', 0.12)
      lightDot(ctx, cam, x, y - 0.9, z - 0.01, '#2bff6a', state === 'green', 0.12)
    }
    if (part === 'far') {
      post(ctx, cam, sxS, 0.3, 6.4, 25.6, '#3b4048')
      beam(ctx, cam, sxS, 6.0, 6.25, 14, 25.6, '#3b4048')
      head(sxS, 22, 5.95)
      head(sxS, 16, 5.95)
      post(ctx, cam, sxF, 0.3, 6.6, 25.6, '#d1d5db')
      for (let k = 0, z = 9.0; z < 25.5; k++, z += 1.1) {
        beam(ctx, cam, sxF, 5.4, 6.4, z, Math.min(25.6, z + 1.1), k % 2 ? '#111' : '#f4f4f4')
      }
    } else {
      post(ctx, cam, sxS, 0.3, 4.2, 8.8, '#3b4048')
      head(sxS, 8.8, 4.1)
      post(ctx, cam, sxF, 0.3, 6.6, 8.8, '#d1d5db')
      finishSign(ctx, cam, sxF, 8.75)
    }
    return
  }
  let on = 0
  if (r > 0 && r <= 3000) on = Math.min(5, Math.floor((3000 - r) / 600) + 1)
  if (part === 'far') {
    for (const x of [sxS, sxF]) {
      post(ctx, cam, x, 0.6, 7.0, 26.2, '#2b3038')
      beam(ctx, cam, x, 6.3, 7.0, 8.8, 26.2, '#22262d')
      beam(ctx, cam, x, 6.25, 6.32, 8.8, 26.2, '#e10600')
    }
    for (let k = 0; k < 5; k++) {
      const z = 12 + k * 2.6
      const [ax, ay] = P(cam, sxS - 0.3, 6.25, z)
      const by = P(cam, sxS - 0.3, 5.3, z)[1]
      ctx.fillStyle = '#0b0c0e'
      ctx.fillRect(ax - 0.32 * pxPerM(cam, z), ay, 0.64 * pxPerM(cam, z), by - ay)
      lightDot(ctx, cam, sxS - 0.32, 6.0, z, '#ff2a1a', k < on, 0.2)
      lightDot(ctx, cam, sxS - 0.32, 5.55, z, '#ff2a1a', k < on, 0.2)
    }
    for (let k = 0, z = 9.0; z < 26; k++, z += 1.1) beam(ctx, cam, sxF, 5.3, 6.25, z, Math.min(26.2, z + 1.1), k % 2 ? '#111' : '#f4f4f4')
  } else {
    for (const x of [sxS, sxF]) post(ctx, cam, x, 0.32, 7.0, 8.8, '#2b3038')
    finishSign(ctx, cam, sxF, 8.7)
  }
}
