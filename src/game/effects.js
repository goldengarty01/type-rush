// Smoke, sparks and screen-space post-processing for the side view.
import { P, makeCanvas, pxPerM } from './world.js'

const puffs = {}
function puff(kind) {
  if (puffs[kind]) return puffs[kind]
  const c = makeCanvas(64, 64)
  const g = c.getContext('2d')
  const [lit, mid, dark] = kind === 'tyre' ? ['252,252,252', '218,218,222', '160,160,166']
    : kind === 'spray' ? ['255,255,255', '226,240,248', '170,205,222']
      : ['196,200,208', '140,146,156', '90,95,104']
  const body = g.createRadialGradient(26, 24, 2, 32, 34, 32)
  body.addColorStop(0, `rgba(${lit},0.95)`)
  body.addColorStop(0.5, `rgba(${mid},0.6)`)
  body.addColorStop(1, `rgba(${dark},0)`)
  g.fillStyle = body
  g.fillRect(0, 0, 64, 64)
  return (puffs[kind] = c)
}

export class Smoke {
  constructor() {
    this.list = []
  }

  emit(x, y, z, lane, o = {}) {
    if (this.list.length > 700) return
    const { vx = -2, vy = 0.6, vz = 0, size = 0.4, grow = 1.4, life = 1.2, alpha = 0.35, kind = 'exhaust', spread = 0.15, g = 0 } = o
    this.list.push({
      x: x + (Math.random() - 0.5) * spread,
      y: y + Math.random() * spread * 0.5,
      z: z + (Math.random() - 0.5) * spread,
      vx: vx + (Math.random() - 0.5) * 1.2,
      vy: vy * (0.6 + Math.random() * 0.8),
      vz: vz + (Math.random() - 0.5) * 0.8,
      size, grow, life, alpha, kind, lane, g, age: 0,
    })
  }

  update(dt) {
    for (const p of this.list) {
      p.age += dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vy -= p.g * dt
      p.z += p.vz * dt
      p.vx *= 1 - 1.3 * dt
      p.size += p.grow * dt
    }
    this.list = this.list.filter((p) => p.age < p.life)
  }

  draw(ctx, cam, lane) {
    for (const p of this.list) {
      if (p.lane !== lane) continue
      const [x, y] = P(cam, p.x, p.y, p.z)
      const s = p.size * pxPerM(cam, p.z)
      ctx.globalAlpha = p.alpha * (1 - p.age / p.life) * Math.min(1, p.age * 12)
      ctx.drawImage(puff(p.kind), x - s / 2, y - s / 2, s, s)
    }
    ctx.globalAlpha = 1
  }
}

export class Sparks {
  constructor() {
    this.list = []
  }

  emit(x, z, lane, n = 6) {
    for (let k = 0; k < n && this.list.length < 220; k++) {
      this.list.push({ x, y: 0.05, z, lane, px: x, py: 0.05, vx: -6 - Math.random() * 10, vy: 1 + Math.random() * 2.5, age: 0, life: 0.25 + Math.random() * 0.3 })
    }
  }

  update(dt) {
    for (const p of this.list) {
      p.px = p.x
      p.py = p.y
      p.age += dt
      p.x += p.vx * dt
      p.vy -= 18 * dt
      p.y += p.vy * dt
      if (p.y < 0) {
        p.y = 0
        p.vy *= -0.35
      }
    }
    this.list = this.list.filter((p) => p.age < p.life)
  }

  draw(ctx, cam, lane) {
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.lineCap = 'round'
    for (const p of this.list) {
      if (p.lane !== lane) continue
      const a = 1 - p.age / p.life
      ctx.strokeStyle = `rgba(255,${170 + Math.floor(70 * a)},90,${a})`
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(...P(cam, p.px, p.py, p.z))
      ctx.lineTo(...P(cam, p.x, p.y, p.z))
      ctx.stroke()
    }
    ctx.restore()
  }
}

/** Headlight pool on the road ahead of a car (dusk). */
export function headlightPool(ctx, cam, x, z) {
  const [hx, hy] = P(cam, x + 6, 0, z)
  const rx = 7 * pxPerM(cam, z)
  const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, rx)
  g.addColorStop(0, 'rgba(255,240,205,0.32)')
  g.addColorStop(1, 'rgba(255,240,205,0)')
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.ellipse(hx, hy, rx, rx * 0.18, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

let vignette = null
export function postProcess(ctx, look, w, h, dpr, speed) {
  ctx.save()
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.globalCompositeOperation = 'soft-light'
  ctx.fillStyle = look.grade
  ctx.fillRect(0, 0, w, h)
  // lens flare from the sun
  ctx.globalCompositeOperation = 'screen'
  if (look.flare !== false) flare(ctx, look, w, h)
  ctx.globalCompositeOperation = 'source-over'
  vignetteAndSpeed(ctx, w, h, speed)
  ctx.restore()
}

function flare(ctx, look, w, h) {
  const sx0 = look.sun.x * w
  const sy0 = look.sun.y * h
  const dx = w / 2 - sx0
  const dy = h / 2 - sy0
  for (const [f, r, a] of [[0.35, 0.04, 0.12], [0.6, 0.02, 0.18], [0.9, 0.07, 0.08], [1.25, 0.03, 0.12]]) {
    const x = sx0 + dx * f
    const y = sy0 + dy * f
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * w)
    g.addColorStop(0, `rgba(${look.sun.color},${a})`)
    g.addColorStop(1, `rgba(${look.sun.color},0)`)
    ctx.fillStyle = g
    ctx.fillRect(x - r * w, y - r * w, r * w * 2, r * w * 2)
  }
}

function vignetteAndSpeed(ctx, w, h, speed) {
  if (!vignette || vignette.w !== w || vignette.h !== h) {
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.max(w, h) * 0.72)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(1, 'rgba(0,0,0,0.42)')
    vignette = { w, h, g }
  }
  ctx.fillStyle = vignette.g
  ctx.fillRect(0, 0, w, h)
  if (speed > 0.05) {
    // speed: darken the edges a little more
    const g = ctx.createLinearGradient(0, 0, w, 0)
    g.addColorStop(0, `rgba(0,0,0,${0.25 * speed})`)
    g.addColorStop(0.15, 'rgba(0,0,0,0)')
    g.addColorStop(0.85, 'rgba(0,0,0,0)')
    g.addColorStop(1, `rgba(0,0,0,${0.25 * speed})`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
  }
}
