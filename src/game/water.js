// Water for the Boat Race tracks: the river surface with moving ripples and
// sun glitter, mirrored reflections, boat wakes and the start/finish buoys.
import { beam, finishSign, lightDot } from './scenery.js'
import { FINISH_X, START_X, P, pxPerM, rand, sx, sy, visX, wallRect } from './world.js'

/**
 * The river from depth zFar (the far bank) to the bottom of the screen.
 * w: { far, mid, near } colours, ripple / dark: rgba strings, sun: screen x 0..1
 */
export function riverSurface(ctx, cam, zFar, w) {
  const top = sy(cam, 0, zFar)
  const g = ctx.createLinearGradient(0, top, 0, cam.H)
  g.addColorStop(0, w.far)
  g.addColorStop(0.35, w.mid)
  g.addColorStop(1, w.near)
  ctx.fillStyle = g
  ctx.fillRect(0, top, cam.W, cam.H - top + 2)
}

/** Ripples and glitter, drawn after the reflections so they break them up. */
export function ripples(ctx, cam, zFar, zNear, t, w) {
  const rows = []
  for (let z = zNear; z < zFar; z *= 1.035) rows.push(z)
  const sunX = (w.sun ?? 0.8) * cam.W
  for (const [color, seedOff, lenK] of [[w.dark, 7, 1.6], [w.ripple, 0, 1]]) {
    ctx.fillStyle = color
    ctx.beginPath()
    rows.forEach((z, i) => {
      const s = pxPerM(cam, z)
      const y = sy(cam, 0, z)
      const gap = 2.2
      const drift = t * (0.35 + rand(i, 3) * 0.3)
      const [a, b] = visX(cam, z)
      const thick = Math.max(0.6, s * 0.035)
      for (let k = Math.floor((a - drift) / gap) - 1; k <= Math.floor((b - drift) / gap) + 1; k++) {
        if (rand(k, i + seedOff) < 0.35) continue
        const x = k * gap + rand(k, i + 11 + seedOff) * gap + drift
        const len = (0.5 + rand(k, i + 23) * 1.4) * lenK * (0.75 + 0.25 * Math.sin(t * 1.7 + k + i))
        ctx.rect(sx(cam, x, z), y + Math.sin(t * 2 + k * 1.3) * thick, len * s, thick)
      }
    })
    ctx.fill()
  }
  // glitter where the sun (or moon) reflects
  if (w.glitter) {
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 120; i++) {
      const z = zNear * Math.pow(zFar / zNear, rand(i, 41))
      const y = sy(cam, 0, z)
      const spread = cam.W * (0.05 + 0.25 * (1 - (z - zNear) / (zFar - zNear)))
      const x = sunX + (rand(i, 42) - 0.5) * spread * 2
      const tw = Math.pow(Math.max(0, Math.sin(t * (3 + rand(i, 43) * 4) + i)), 6)
      if (tw < 0.05) continue
      const r = (1 + pxPerM(cam, z) * 0.05) * tw
      ctx.fillStyle = `rgba(${w.glitter},${0.9 * tw})`
      ctx.fillRect(x - r * 2, y - r * 0.4, r * 4, r * 0.8)
    }
    ctx.restore()
  }
}

/** Draws a sprite standing on the water, and its mirror image below it. */
export function reflectSprite(ctx, cam, img, x0, w, h, z, alpha = 0.32) {
  const [x, y, ww, hh] = wallRect(cam, x0, x0 + w, 0, h, z)
  if (x + ww < -5 || x > cam.W + 5) return
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.translate(x, y + hh)
  ctx.scale(1, -0.85)
  ctx.drawImage(img, 0, -hh, ww, hh)
  ctx.restore()
}

/** A soft white foam ellipse on the water surface. */
function foam(ctx, cam, x, z, rx, a) {
  const [px, py] = P(cam, x, 0, z)
  const s = pxPerM(cam, z)
  ctx.globalAlpha = a
  ctx.beginPath()
  ctx.ellipse(px, py, rx * s, Math.max(1, rx * s * 0.16), 0, 0, Math.PI * 2)
  ctx.fill()
}

/** Wake behind a boat and the bow wave in front. speed in m/s. */
export function wake(ctx, cam, x, len, z, speed, t, ice = false) {
  const fast = Math.min(1, speed / 22)
  ctx.save()
  ctx.fillStyle = ice ? 'rgba(235,245,255,1)' : 'rgba(250,253,255,1)'
  const stern = x - len / 2
  // waterline foam along the hull, always a little
  foam(ctx, cam, x, z, len * 0.52, ice ? 0.12 : 0.28 + fast * 0.25)
  if (speed > 0.5) {
    const n = 14
    for (let i = 0; i < n; i++) {
      const d = i * (0.6 + fast * 1.2)
      const spread = 0.15 + i * 0.09 * (0.5 + fast)
      const a = (ice ? 0.18 : 0.5) * fast * (1 - i / n)
      const wob = Math.sin(t * 8 + i) * 0.05
      foam(ctx, cam, stern - d, z - spread + wob, 0.45 + i * 0.05, a)
      foam(ctx, cam, stern - d, z + spread - wob, 0.45 + i * 0.05, a)
      if (!ice) foam(ctx, cam, stern - d - 0.3, z, 0.5 + fast * 0.4, a * 0.8)
    }
    if (!ice) foam(ctx, cam, x + len / 2 - 0.2, z, 0.35 + fast * 0.6, 0.55 * fast) // bow wave
  }
  ctx.restore()
}

/** Expanding rings where something touched the water. */
export function rings(ctx, cam, x, z, age, size = 1) {
  if (age < 0 || age > 1.6) return
  const [px, py] = P(cam, x, 0, z)
  const s = pxPerM(cam, z)
  ctx.save()
  ctx.strokeStyle = `rgba(255,255,255,${0.55 * (1 - age / 1.6)})`
  ctx.lineWidth = Math.max(0.7, s * 0.03)
  for (const k of [1, 0.55]) {
    const r = (0.2 + age * 1.1 * k) * size * s
    ctx.beginPath()
    ctx.ellipse(px, py, r, r * 0.18, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
}

function buoy(ctx, cam, x, z, t, k, color) {
  const s = pxPerM(cam, z)
  const bob = Math.sin(t * 2.4 + k * 1.3) * 0.06
  const [px, py] = P(cam, x, bob, z)
  const r = 0.28 * s
  const g = ctx.createRadialGradient(px - r * 0.35, py - r * 0.9, r * 0.1, px, py - r * 0.5, r)
  g.addColorStop(0, '#ffffff')
  g.addColorStop(0.3, color)
  g.addColorStop(1, 'rgba(0,0,0,0.6)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(px, py - r * 0.55, r, Math.PI * 0.05, Math.PI * 0.95, true)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.35)'
  ctx.beginPath()
  ctx.ellipse(px, py, r * 1.2, r * 0.22, 0, 0, Math.PI * 2)
  ctx.fill()
}

/** A floating line of buoys across the river at the start and the finish. */
export function buoyLines(ctx, cam, zNear, zFar, t) {
  for (const [x, a, b] of [[START_X + 2.5, '#ff7a1a', '#ffffff'], [FINISH_X + 2, '#111111', '#ffffff']]) {
    if (sx(cam, x, zFar) > cam.W + 40 || sx(cam, x, zNear) < -40) continue
    let k = 0
    for (let z = zFar; z >= zNear; z -= 1.1, k++) {
      const [x0, y0] = P(cam, x, 0, z)
      const [x1, y1] = P(cam, x, 0, Math.max(zNear, z - 1.1))
      ctx.strokeStyle = 'rgba(40,30,20,0.5)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(x1, y1)
      ctx.stroke()
      buoy(ctx, cam, x, z, t, k, k % 2 ? a : b)
    }
  }
}

/** A striped pole standing in the water (Venetian paline), with its reflection. */
export function pole(ctx, cam, x, z, h, colors, t, top = '#d4af37', reflect = true, width = 0.26) {
  const [px, py, pw, ph] = wallRect(cam, x - width / 2, x + width / 2, 0, h, z)
  if (px + pw < -5 || px > cam.W + 5) return
  const band = Math.max(2, ph / 7)
  ctx.save()
  for (let k = 0, y = py; y < py + ph; k++, y += band) {
    ctx.fillStyle = colors[k % colors.length]
    ctx.fillRect(px, y, pw, Math.min(band, py + ph - y) + 0.5)
  }
  const g = ctx.createLinearGradient(px, 0, px + pw, 0)
  g.addColorStop(0, 'rgba(255,255,255,0.25)')
  g.addColorStop(1, 'rgba(0,0,0,0.35)')
  ctx.fillStyle = g
  ctx.fillRect(px, py, pw, ph)
  // reflection, broken by ripples
  ctx.globalAlpha = reflect ? 0.28 : 0
  for (let k = 0, y = py + ph; reflect && y < py + ph * 1.7; k++, y += band) {
    ctx.fillStyle = colors[k % colors.length]
    const wob = Math.sin(t * 3 + k + x) * pw * 0.3
    ctx.fillRect(px + wob, y, pw, band * 0.7)
  }
  ctx.globalAlpha = 1
  if (top) {
    ctx.fillStyle = top
    ctx.beginPath()
    ctx.arc(px + pw / 2, py, pw * 0.75, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

/**
 * Start/finish gantries spanning the river: a post in the water (far side),
 * a post on the near bank, a banner beam, start lights and a chequered beam.
 */
export function waterGantries({ farPost, nearPost, beamFill, trim, lights = '#ff2a1a', housing = '#111' }) {
  return (ctx, cam, now, startAt, part, t) => {
    const r = startAt - now
    const sxS = START_X + 2.5
    const sxF = FINISH_X + 2
    let on = 0
    if (r > 0 && r <= 3000) on = Math.min(5, Math.floor((3000 - r) / 600) + 1)
    if (part === 'far') {
      for (const x of [sxS, sxF]) {
        farPost(ctx, cam, x, 26.2, t)
        beam(ctx, cam, x, 6.2, 7.0, 8.8, 26.2, beamFill)
        beam(ctx, cam, x, 6.15, 6.27, 8.8, 26.2, trim)
      }
      for (let k = 0; k < 5; k++) {
        const z = 12 + k * 2.6
        const [ax, ay] = P(cam, sxS - 0.3, 6.15, z)
        const by = P(cam, sxS - 0.3, 5.3, z)[1]
        ctx.fillStyle = housing
        ctx.fillRect(ax - 0.32 * pxPerM(cam, z), ay, 0.64 * pxPerM(cam, z), by - ay)
        lightDot(ctx, cam, sxS - 0.32, 5.95, z, lights, k < on, 0.2)
        lightDot(ctx, cam, sxS - 0.32, 5.55, z, lights, k < on, 0.2)
      }
      for (let k = 0, z = 9.0; z < 26; k++, z += 1.1) beam(ctx, cam, sxF, 5.3, 6.15, z, Math.min(26.2, z + 1.1), k % 2 ? '#111' : '#f4f4f4')
    } else {
      for (const x of [sxS, sxF]) nearPost(ctx, cam, x, 8.8, t)
      finishSign(ctx, cam, sxF, 8.7)
    }
  }
}
