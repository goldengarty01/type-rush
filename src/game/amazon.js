// Amazon River: a wide muddy river through steaming rainforest. Misty hills,
// a wall of jungle with kapok giants and palms hung with vines, giant water
// lilies, a huge anaconda swimming past, schools of jumping piranhas, macaws
// overhead and blue morpho butterflies.
import { post, sprite, drawSprite } from './scenery.js'
import { buoyLines, rings, riverSurface, ripples, waterGantries } from './water.js'
import { P, groundBand, mod, pxPerM, rand, sy, visX, wallRect } from './world.js'

const BANK_Z = 46
const WATER = {
  far: '#8a7a55', mid: '#7a6a45', near: '#5e5034',
  ripple: 'rgba(235,225,190,0.16)', dark: 'rgba(50,38,20,0.16)', glitter: '255,245,215', sun: 0.82,
}
const SNAKE_GAP = 230
const FISH_GAP = 42

// ---------------------------------------------------------------- canopy
/** Height of a lumpy rainforest canopy at world x (round crowns). */
function canopyHeight(x, base, amp, seed, crown = 7) {
  const k0 = Math.floor(x / crown)
  let h = 0
  for (let k = k0 - 1; k <= k0 + 1; k++) {
    const xc = k * crown + rand(k, seed) * crown * 0.6
    const r = crown * (0.55 + rand(k, seed + 1) * 0.35)
    const top = base + rand(k, seed + 2) * amp
    const d = x - xc
    if (Math.abs(d) < r) h = Math.max(h, top - r * 0.5 + Math.sqrt(r * r - d * d) * 0.5)
  }
  return Math.max(h, base * 0.6)
}

function canopy(ctx, cam, z, base, amp, seed, fill, crown, mirror = false) {
  ctx.beginPath()
  const y0 = sy(cam, 0, z)
  ctx.moveTo(0, y0)
  for (let px = 0; px <= cam.W + 4; px += 4) {
    const x = cam.x + ((px - cam.cx) * z) / cam.f
    const h = canopyHeight(x, base, amp, seed, crown)
    ctx.lineTo(px, sy(cam, mirror ? -h * 0.8 : h, z))
  }
  ctx.lineTo(cam.W + 4, y0)
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
}

// ---------------------------------------------------------------- trees
function kapokSprite(seed) {
  const w = 18
  const h = 30
  return sprite(`kapok${seed}`, w, h, 7, (g) => {
    const cx = w / 2 + (rand(seed, 1) - 0.5) * 2
    // buttress roots and the tall pale trunk
    g.fillStyle = '#8b8577'
    g.beginPath()
    g.moveTo(cx - 3.2, h)
    g.quadraticCurveTo(cx - 0.9, h - 1.2, cx - 0.6, h - 6)
    g.lineTo(cx - 0.45, 9)
    g.lineTo(cx + 0.45, 9)
    g.lineTo(cx + 0.6, h - 6)
    g.quadraticCurveTo(cx + 0.9, h - 1.2, cx + 3.4, h)
    g.closePath()
    g.fill()
    g.fillStyle = 'rgba(40,35,25,0.3)'
    g.fillRect(cx + 0.1, 9, 0.35, h - 15)
    // branches
    g.strokeStyle = '#6f695c'
    g.lineWidth = 0.35
    g.beginPath()
    g.moveTo(cx, 11)
    g.quadraticCurveTo(cx - 3, 9, cx - 6, 7.5)
    g.moveTo(cx, 10.5)
    g.quadraticCurveTo(cx + 3, 8.5, cx + 6.5, 7.8)
    g.stroke()
    // umbrella crown: many shaded clumps
    for (let k = 0; k < 40; k++) {
      const a = rand(seed * 50 + k, 2)
      const x = cx + (a - 0.5) * 15
      const y = 4.5 + rand(seed * 50 + k, 3) * 4 + Math.abs(a - 0.5) * 4
      const r = 1.6 + rand(seed * 50 + k, 4) * 1.4
      const gr = g.createRadialGradient(x - r * 0.4, y - r * 0.5, r * 0.1, x, y, r)
      gr.addColorStop(0, '#6fae4a')
      gr.addColorStop(0.6, '#3f7d33')
      gr.addColorStop(1, '#244f22')
      g.fillStyle = gr
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fill()
    }
    // hanging lianas
    g.strokeStyle = 'rgba(40,70,30,0.85)'
    g.lineWidth = 0.09
    for (let k = 0; k < 9; k++) {
      const x = cx + (rand(seed * 9 + k, 5) - 0.5) * 13
      const len = 6 + rand(seed * 9 + k, 6) * 12
      g.beginPath()
      g.moveTo(x, 8)
      g.quadraticCurveTo(x + 0.6, 8 + len / 2, x - 0.2, 8 + len)
      g.stroke()
      g.fillStyle = '#3f7d33'
      for (let y = 9; y < 8 + len; y += 1.4) {
        g.beginPath()
        g.ellipse(x + 0.25, y, 0.25, 0.12, 0.6, 0, Math.PI * 2)
        g.fill()
      }
    }
  })
}

function palmSprite(seed) {
  const w = 8
  const h = 17
  return sprite(`acai${seed}`, w, h, 8, (g) => {
    const lean = (rand(seed, 1) - 0.5) * 2.2
    const tx = w / 2 + lean
    g.strokeStyle = '#7a6a52'
    g.lineWidth = 0.28
    g.beginPath()
    g.moveTo(w / 2, h)
    g.quadraticCurveTo(w / 2 + lean * 0.2, h / 2, tx, 3.2)
    g.stroke()
    g.strokeStyle = 'rgba(60,50,35,0.5)'
    g.lineWidth = 0.05
    for (let y = 4; y < h; y += 0.6) {
      const x = w / 2 + (tx - w / 2) * (1 - (y - 3.2) / (h - 3.2))
      g.beginPath()
      g.moveTo(x - 0.14, y)
      g.lineTo(x + 0.14, y)
      g.stroke()
    }
    // drooping feathery fronds
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k / 9 - 0.5) * 3.4
      const len = 2.8 + rand(seed * 10 + k, 2) * 0.8
      const ex = tx + Math.cos(a) * len
      const ey = 3.2 + Math.sin(a) * len * 0.55 + len * 0.45
      g.strokeStyle = '#2f6a2a'
      g.lineWidth = 0.08
      g.beginPath()
      g.moveTo(tx, 3.2)
      g.quadraticCurveTo(tx + Math.cos(a) * len * 0.6, 3.2 + Math.sin(a) * len * 0.6, ex, ey)
      g.stroke()
      g.strokeStyle = 'rgba(70,130,55,0.9)'
      g.lineWidth = 0.04
      for (let u = 0.2; u < 1; u += 0.08) {
        const px = tx + (ex - tx) * u
        const py = 3.2 + (ey - 3.2) * u - Math.sin(u * Math.PI) * 0.5
        g.beginPath()
        g.moveTo(px, py)
        g.lineTo(px + 0.1, py + 0.55)
        g.stroke()
      }
    }
    g.fillStyle = '#4b1f4f' // a cluster of açaí berries
    for (let k = 0; k < 12; k++) {
      g.beginPath()
      g.arc(tx + 0.25 + rand(seed + k, 3) * 0.5, 3.6 + rand(seed + k, 4) * 0.8, 0.09, 0, Math.PI * 2)
      g.fill()
    }
  })
}

// ---------------------------------------------------------------- far
function macaws(ctx, cam, t) {
  const cols = [['#d62828', '#1d4ed8', '#facc15'], ['#1d4ed8', '#facc15', '#16a34a'], ['#d62828', '#16a34a', '#1d4ed8']]
  for (let i = 0; i < 4; i++) {
    const span = cam.W + 200
    const x = span - mod(t * (22 + i * 4) + i * 260, span) - 100
    const y = cam.H * (0.07 + rand(i, 2) * 0.12) + Math.sin(t * 0.9 + i) * 5
    const flap = Math.sin(t * 8 + i * 1.3)
    const [body, wing, tip] = cols[i % 3]
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(-1, 1)
    ctx.fillStyle = body
    ctx.beginPath()
    ctx.ellipse(0, 0, 6, 2.2, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(-5, 0)
    ctx.lineTo(-15, 2)
    ctx.lineTo(-14, 0.2)
    ctx.closePath()
    ctx.fill() // long tail
    ctx.fillStyle = wing
    ctx.beginPath()
    ctx.moveTo(-2, 0)
    ctx.quadraticCurveTo(0, -9 * flap, 3, -11 * flap)
    ctx.lineTo(4, 0)
    ctx.fill()
    ctx.fillStyle = tip
    ctx.beginPath()
    ctx.arc(6, -0.5, 1.4, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
}

function far(ctx, cam, look, t) {
  canopy(ctx, cam, 2600, 90, 110, 3, '#9db3a8', 160)
  canopy(ctx, cam, 900, 30, 30, 7, '#6f9478', 40)
  const mist = ctx.createLinearGradient(0, cam.hor - cam.H * 0.12, 0, cam.hor + 4)
  mist.addColorStop(0, `rgba(${look.haze},0)`)
  mist.addColorStop(1, `rgba(${look.haze},0.6)`)
  ctx.fillStyle = mist
  ctx.fillRect(0, cam.hor - cam.H * 0.12, cam.W, cam.H * 0.12 + 4)
  canopy(ctx, cam, 320, 18, 14, 11, '#4b7a4f', 14)
  macaws(ctx, cam, t)
}

// ---------------------------------------------------------------- water life
function lilyPad(ctx, cam, x, z, r, seed, t) {
  const s = pxPerM(cam, z)
  const [px, py] = P(cam, x, 0, z)
  if (px < -r * s * 2 || px > cam.W + r * s * 2) return
  const rx = r * s
  const ry = Math.max(1.5, rx * (cam.y / z) * 0.9)
  const lift = 0.09 * s
  ctx.fillStyle = '#8c2f39' // the upturned red rim
  ctx.beginPath()
  ctx.ellipse(px, py - lift * 0.5, rx, ry + lift * 0.5, 0, 0, Math.PI * 2)
  ctx.fill()
  const g = ctx.createRadialGradient(px - rx * 0.3, py - lift - ry * 0.3, rx * 0.1, px, py - lift, rx)
  g.addColorStop(0, '#6fae4a')
  g.addColorStop(1, '#2f6b2a')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.ellipse(px, py - lift, rx * 0.93, ry * 0.9, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(30,70,25,0.6)'
  ctx.lineWidth = Math.max(0.5, s * 0.02)
  ctx.beginPath()
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2
    ctx.moveTo(px, py - lift)
    ctx.lineTo(px + Math.cos(a) * rx * 0.9, py - lift + Math.sin(a) * ry * 0.85)
  }
  ctx.stroke()
  if (rand(seed, 5) < 0.4) {
    // a white-and-pink bloom
    const bx = px + rx * 0.3
    const by = py - lift - 0.2 * s
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + t * 0.1
      ctx.fillStyle = k % 2 ? '#fde2ec' : '#f9a8c8'
      ctx.beginPath()
      ctx.ellipse(bx + Math.cos(a) * 0.15 * s, by + Math.sin(a) * 0.05 * s - 0.05 * s, 0.14 * s, 0.07 * s, a, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = '#facc15'
    ctx.beginPath()
    ctx.arc(bx, by - 0.08 * s, 0.06 * s, 0, Math.PI * 2)
    ctx.fill()
  }
}

function lilies(ctx, cam, z0, z1, t, seed) {
  const z = (z0 + z1) / 2
  const [a, b] = visX(cam, z)
  for (let k = Math.floor(a / 7) - 1; k <= Math.floor(b / 7) + 1; k++) {
    if (rand(k, seed) < 0.45) continue
    const zz = z0 + rand(k, seed + 1) * (z1 - z0)
    lilyPad(ctx, cam, k * 7 + rand(k, seed + 2) * 4, zz, 0.9 + rand(k, seed + 3) * 0.7, k, t)
  }
}

/** A huge anaconda swimming along the surface, head toward +x. */
function anaconda(ctx, cam, xHead, z, t, scale = 1) {
  const s = pxPerM(cam, z)
  const len = 9 * scale
  const [hx] = P(cam, xHead, 0, z)
  if (hx < -12 * s || hx - len * s > cam.W + 12 * s) return
  const wl = sy(cam, 0, z)
  ctx.save()
  // V-shaped ripples from the head
  ctx.strokeStyle = 'rgba(255,250,235,0.35)'
  ctx.lineWidth = Math.max(0.7, s * 0.03)
  for (let k = 1; k < 5; k++) {
    const [ax, ay] = P(cam, xHead - k * 1.4, 0, z - k * 0.35)
    const [bx, by] = P(cam, xHead - k * 1.4, 0, z + k * 0.35)
    const [cx, cy] = P(cam, xHead + 0.3, 0, z)
    ctx.beginPath()
    ctx.moveTo(ax, ay)
    ctx.lineTo(cx, cy)
    ctx.lineTo(bx, by)
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.rect(0, 0, cam.W, wl + 0.5) // only what is above the water shows
  ctx.clip()
  const bodyY = (u) => 0.3 * scale * Math.sin(u * 1.05 - t * 2.6) + 0.02 * scale
  const thick = (u) => 0.44 * scale * Math.min(1, u / 1.2 + 0.55) * Math.min(1, (len - u) / 3 + 0.2)
  for (let u = len; u >= 0.4; u -= 0.1) {
    const [x, y] = P(cam, xHead - u, bodyY(u), z)
    const r = (thick(u) / 2) * s
    const g = ctx.createLinearGradient(0, y - r, 0, y + r)
    g.addColorStop(0, '#7c8a3c')
    g.addColorStop(0.6, '#5b6a2a')
    g.addColorStop(1, '#c9b45a')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
    if (Math.abs(mod(u, 0.55) - 0.25) < 0.05) {
      ctx.fillStyle = '#1b1d12'
      ctx.beginPath()
      ctx.ellipse(x, y - r * 0.35, r * 0.55, r * 0.35, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#c9a23a'
      ctx.beginPath()
      ctx.arc(x, y - r * 0.35, r * 0.15, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()
  // head held just above the water, tongue flicking
  const lift = 0.42 * scale + Math.sin(t * 2) * 0.05
  const [x, y] = P(cam, xHead, lift, z)
  const L = 0.62 * scale * s
  const H = 0.24 * scale * s
  const g = ctx.createLinearGradient(0, y - H, 0, y + H)
  g.addColorStop(0, '#7c8a3c')
  g.addColorStop(1, '#4e5b22')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.moveTo(x - L * 0.4, y + H * 0.6)
  ctx.quadraticCurveTo(x - L * 0.2, y - H * 0.9, x + L * 0.35, y - H * 0.55)
  ctx.quadraticCurveTo(x + L * 0.65, y - H * 0.3, x + L * 0.62, y + H * 0.1)
  ctx.quadraticCurveTo(x + L * 0.3, y + H * 0.6, x - L * 0.4, y + H * 0.6)
  ctx.fill()
  ctx.fillStyle = '#f2c94c'
  ctx.beginPath()
  ctx.arc(x + L * 0.25, y - H * 0.35, H * 0.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#111'
  ctx.fillRect(x + L * 0.235, y - H * 0.52, Math.max(1, H * 0.07), H * 0.34)
  ctx.fillStyle = '#1b1d12'
  ctx.beginPath()
  ctx.arc(x + L * 0.55, y - H * 0.2, H * 0.06, 0, Math.PI * 2)
  ctx.fill()
  if (mod(t, 1.4) < 0.3) {
    const tl = Math.sin((mod(t, 1.4) / 0.3) * Math.PI) * 0.32 * scale * s
    ctx.strokeStyle = '#d62839'
    ctx.lineWidth = Math.max(1, s * 0.025)
    ctx.beginPath()
    ctx.moveTo(x + L * 0.6, y + H * 0.05)
    ctx.lineTo(x + L * 0.6 + tl, y + H * 0.05)
    ctx.lineTo(x + L * 0.6 + tl * 1.25, y - H * 0.15)
    ctx.moveTo(x + L * 0.6 + tl, y + H * 0.05)
    ctx.lineTo(x + L * 0.6 + tl * 1.25, y + H * 0.25)
    ctx.stroke()
  }
}

function piranha(ctx, x, y, s, ang) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(-ang)
  ctx.scale(s, s)
  // tail
  ctx.fillStyle = '#5d6b70'
  ctx.beginPath()
  ctx.moveTo(-0.2, 0)
  ctx.lineTo(-0.36, -0.14)
  ctx.lineTo(-0.32, 0)
  ctx.lineTo(-0.36, 0.14)
  ctx.closePath()
  ctx.fill()
  // deep body: silver back, red belly
  const g = ctx.createLinearGradient(0, -0.15, 0, 0.15)
  g.addColorStop(0, '#8a979b')
  g.addColorStop(0.45, '#b9c4c6')
  g.addColorStop(0.6, '#e4572e')
  g.addColorStop(1, '#b8321a')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.moveTo(0.24, 0.02)
  ctx.quadraticCurveTo(0.12, -0.2, -0.08, -0.15)
  ctx.quadraticCurveTo(-0.22, -0.06, -0.21, 0)
  ctx.quadraticCurveTo(-0.2, 0.12, 0.02, 0.16)
  ctx.quadraticCurveTo(0.2, 0.15, 0.24, 0.02)
  ctx.fill()
  // speckles, eye, jutting jaw with teeth
  ctx.fillStyle = 'rgba(255,255,255,0.5)'
  for (const [a, b] of [[-0.05, -0.08], [0.02, -0.1], [-0.12, -0.04], [0.06, -0.05]]) ctx.fillRect(a, b, 0.015, 0.015)
  ctx.fillStyle = '#ff9a3c'
  ctx.beginPath()
  ctx.arc(0.15, -0.045, 0.035, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#111'
  ctx.beginPath()
  ctx.arc(0.155, -0.045, 0.018, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#fff'
  for (let k = 0; k < 4; k++) {
    ctx.beginPath()
    ctx.moveTo(0.12 + k * 0.03, 0.06)
    ctx.lineTo(0.135 + k * 0.03, 0.02)
    ctx.lineTo(0.15 + k * 0.03, 0.06)
    ctx.fill()
  }
  ctx.restore()
}

/** A school of piranhas leaping out of the water in arcs. */
function piranhas(ctx, cam, x0, z, t, k, scale = 1.4) {
  const s = pxPerM(cam, z) * scale
  const [px] = P(cam, x0, 0, z)
  if (px < -4 * s || px > cam.W + 6 * s) return
  const period = 2.6 + rand(k, 91) * 1.8
  for (let i = 0; i < 3; i++) {
    const local = mod(t + rand(k, 92) * period + i * 0.28, period)
    const xs = x0 + i * 0.7
    if (local < 0.9) {
      const u = local / 0.9
      const x = xs + u * 1.8
      const y = 1.3 * 4 * u * (1 - u)
      const ang = Math.atan2(1.3 * 4 * (1 - 2 * u), 1.8)
      const [fx, fy] = P(cam, x, y, z)
      piranha(ctx, fx, fy, s, ang)
      if (u < 0.25) {
        ctx.fillStyle = 'rgba(255,255,255,0.75)'
        for (let d = 0; d < 5; d++) {
          const [dx, dy] = P(cam, xs + rand(d, i + k) * 0.4 - 0.2, u * 2 + rand(d, i) * 0.3, z)
          ctx.fillRect(dx, dy, Math.max(1, s * 0.03), Math.max(1, s * 0.03))
        }
      }
    }
    rings(ctx, cam, xs, z, local, 0.7)
    rings(ctx, cam, xs + 1.8, z, local - 0.9, 0.7)
  }
}

// ---------------------------------------------------------------- layers
function ground(ctx, cam, skids, t) {
  riverSurface(ctx, cam, BANK_Z, WATER)
  canopy(ctx, cam, 52, 13, 8, 21, 'rgba(30,60,25,0.45)', 7, true) // jungle reflected in the river
  ripples(ctx, cam, BANK_Z, 8.5, t, WATER)
  buoyLines(ctx, cam, 10.2, 25, t)
}

function farProps(ctx, cam, look, t) {
  canopy(ctx, cam, 52, 13, 8, 21, '#2e5a2a', 7)
  // giant trees and palms on the far bank
  for (const [z, gap, kind] of [[49, 19, 'kapok'], [47.5, 7, 'palm']]) {
    const [a, b] = visX(cam, z)
    for (let k = Math.floor(a / gap) - 1; k <= Math.floor(b / gap) + 1; k++) {
      if (rand(k, z) < (kind === 'kapok' ? 0.3 : 0.4)) continue
      const x = k * gap + rand(k, z + 1) * gap * 0.6
      if (kind === 'kapok') drawSprite(ctx, cam, kapokSprite(mod(k, 6)), x - 9, 18, 30, z)
      else drawSprite(ctx, cam, palmSprite(mod(k, 8)), x - 4, 8, 17, z)
    }
  }
  // muddy bank with undergrowth
  const z = BANK_Z
  const [a, b] = visX(cam, z)
  ctx.fillStyle = '#6b5434'
  const [, by0] = P(cam, 0, 0.7, z)
  ctx.fillRect(0, by0, cam.W, sy(cam, 0, z) - by0 + 1)
  for (let k = Math.floor(a / 2.5) - 1; k <= Math.floor(b / 2.5) + 1; k++) {
    const [bx, byy] = P(cam, k * 2.5 + rand(k, 31) * 2, 0.8, z)
    const r = (0.9 + rand(k, 32) * 1.1) * pxPerM(cam, z)
    ctx.fillStyle = rand(k, 33) < 0.5 ? '#2f5d27' : '#3d6f2d'
    ctx.beginPath()
    ctx.arc(bx, byy - r * 0.4, r, Math.PI, 0)
    ctx.fill()
  }
  lilies(ctx, cam, 28, 36, t, 41)
  // the anaconda and piranhas on the far side of the river
  const sz = 30.5
  const [sa, sb] = visX(cam, sz)
  for (let k = Math.floor((sa - t * 0.9) / SNAKE_GAP) - 1; k <= Math.floor((sb - t * 0.9) / SNAKE_GAP) + 1; k++) {
    anaconda(ctx, cam, k * SNAKE_GAP + 95 + t * 0.9, sz, t + k, 1.2)
  }
  const fz = 24.4
  const [fa, fb] = visX(cam, fz)
  for (let k = Math.floor(fa / FISH_GAP) - 1; k <= Math.floor(fb / FISH_GAP) + 1; k++) {
    if (rand(k, 93) < 0.3) continue
    piranhas(ctx, cam, k * FISH_GAP + rand(k, 94) * 20, fz, t, k, 1.9)
  }
}

function bigLeaf(ctx, cam, x, z, h, ang, seed) {
  const s = pxPerM(cam, z)
  const [px, py] = P(cam, x, 0, z)
  ctx.save()
  ctx.translate(px, py)
  ctx.rotate(ang)
  ctx.scale(s, s)
  const g = ctx.createLinearGradient(-0.8, -h, 0.8, 0)
  g.addColorStop(0, '#4c8f3a')
  g.addColorStop(1, '#1f4d1d')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.quadraticCurveTo(-1.1, -h * 0.55, 0, -h)
  ctx.quadraticCurveTo(1.1, -h * 0.55, 0, 0)
  ctx.fill()
  ctx.strokeStyle = 'rgba(190,230,150,0.45)'
  ctx.lineWidth = 0.04
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(0, -h)
  for (let k = 1; k < 7; k++) {
    const y = -h * (k / 7)
    ctx.moveTo(0, y)
    ctx.lineTo((rand(seed, k) < 0.5 ? -1 : 1) * 0.7 * Math.sin((k / 7) * Math.PI), y + 0.3)
  }
  ctx.stroke()
  ctx.restore()
}

function nearProps(ctx, cam, look, t) {
  lilies(ctx, cam, 9.4, 10.2, t, 51)
  // the big anaconda passing right in front of the camera now and then
  const zz = 9.9
  const [sa, sb] = visX(cam, zz)
  for (let k = Math.floor((sa - t * 1.1) / 330) - 1; k <= Math.floor((sb - t * 1.1) / 330) + 1; k++) {
    anaconda(ctx, cam, k * 330 + 210 + t * 1.1, zz, t * 1.1 + k, 1.35)
  }
  const fz = 10.6
  const [fa, fb] = visX(cam, fz)
  for (let k = Math.floor(fa / 38) - 1; k <= Math.floor(fb / 38) + 1; k++) {
    if (rand(k, 97) < 0.3) continue
    piranhas(ctx, cam, k * 38 + rand(k, 98) * 18, fz, t, k + 500, 1.4)
  }
  // muddy near bank with reeds and huge leaves
  groundBand(ctx, cam, 9.0, 4, 'dirt', 'rgba(60,40,15,0.25)')
  const z = 8.4
  const [a, b] = visX(cam, z)
  ctx.strokeStyle = '#56702c'
  ctx.lineWidth = 1.4
  for (let k = Math.floor(a / 0.7); k <= Math.floor(b / 0.7) + 1; k++) {
    const [rx, ry] = P(cam, k * 0.7 + rand(k, 61) * 0.5, 0, z + rand(k, 62))
    const h = (0.6 + rand(k, 63) * 1.1) * pxPerM(cam, z)
    ctx.beginPath()
    ctx.moveTo(rx, ry)
    ctx.quadraticCurveTo(rx + h * 0.1, ry - h * 0.6, rx + h * (0.15 + Math.sin(t + k) * 0.05), ry - h)
    ctx.stroke()
  }
  // big leaves low in the foreground, kept short so they never hide the boats
  const lz = 6.2
  const [la, lb] = visX(cam, lz)
  for (let k = Math.floor(la / 9) - 1; k <= Math.floor(lb / 9) + 1; k++) {
    if (rand(k, 71) < 0.5) continue
    const x = k * 9 + rand(k, 72) * 4
    for (let i = 0; i < 3; i++) bigLeaf(ctx, cam, x + i * 0.35, lz, 0.8 + rand(k, 73 + i) * 0.5, -1.0 + i * 0.75 + Math.sin(t * 0.8 + k + i) * 0.04, k + i)
  }
}

function overlay(ctx, cam, look, t) {
  const ox = look.sun.x * cam.W
  const oy = look.sun.y * cam.H
  ctx.save()
  ctx.globalCompositeOperation = 'screen'
  for (let i = 0; i < 5; i++) {
    const ang = 1.9 + i * 0.13 + Math.sin(t * 0.2 + i) * 0.01
    const width = 0.025 + rand(i, 3) * 0.03
    const len = cam.H * 1.8
    const a = Math.max(0, 0.07 + 0.04 * Math.sin(t * 0.5 + i * 1.7))
    const g = ctx.createLinearGradient(ox, oy, ox + Math.cos(ang) * len, oy + Math.sin(ang) * len)
    g.addColorStop(0, `rgba(255,248,215,${a})`)
    g.addColorStop(1, 'rgba(255,248,215,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(ox, oy)
    ctx.lineTo(ox + Math.cos(ang - width) * len, oy + Math.sin(ang - width) * len)
    ctx.lineTo(ox + Math.cos(ang + width) * len, oy + Math.sin(ang + width) * len)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
  // blue morpho butterflies
  for (let i = 0; i < 5; i++) {
    const x = mod(rand(i, 11) * cam.W * 1.4 + t * (18 + i * 5) + Math.sin(t * 0.9 + i) * 30, cam.W + 40) - 20
    const y = cam.H * (0.3 + rand(i, 12) * 0.4) + Math.sin(t * 1.7 + i * 2) * 18
    const flap = Math.abs(Math.sin(t * 13 + i * 1.9))
    const r = 5 + rand(i, 13) * 3
    for (const side of [-1, 1]) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, '#7dd3fc')
      g.addColorStop(0.6, '#1d6fe0')
      g.addColorStop(1, '#0b1a3a')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.ellipse(x + side * r * 0.5 * flap, y - r * 0.2, r * 0.55 * Math.max(0.15, flap), r * 0.75, side * 0.3, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = '#111'
    ctx.fillRect(x - 0.6, y - r * 0.5, 1.2, r * 0.9)
  }
  // humid haze
  ctx.fillStyle = 'rgba(225,240,220,0.08)'
  ctx.fillRect(0, 0, cam.W, cam.H)
}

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
  // a liana wrapped around the post
  ctx.strokeStyle = '#3f7d33'
  ctx.lineWidth = Math.max(1, pw * 0.12)
  ctx.beginPath()
  for (let y = py; y < py + ph; y += pw * 0.8) {
    ctx.moveTo(px, y)
    ctx.lineTo(px + pw, y + pw * 0.4)
  }
  ctx.stroke()
}

const gantries = waterGantries({
  farPost: (ctx, cam, x, z) => logPost(ctx, cam, x, 0.7, 7.0, z),
  nearPost: (ctx, cam, x, z) => logPost(ctx, cam, x, 0.4, 7.0, z),
  beamFill: '#5b3a20',
  trim: '#3f7d33',
  housing: '#17110b',
})

export const amazonScene = { far, ground, farProps, nearProps, gantries, overlay }

