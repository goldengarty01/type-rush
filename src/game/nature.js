// Landscape pieces shared by the forest and Christmas tracks.
import { sprite } from './scenery.js'
import { rand, sx, sy, visX } from './world.js'

/**
 * A range of jagged peaks at depth z with a lit face (toward the sun on the
 * left) and a shadow face, plus snow caps above snowLine.
 */
export function mountains(ctx, cam, z, o) {
  const { period, minH, maxH, rock, rockShade, snow, snowShade, snowLine, seed } = o
  const [a, b] = visX(cam, z)
  const peaks = []
  for (let k = Math.floor(a / period) - 2; k <= Math.floor(b / period) + 2; k++) {
    const h = minH + rand(k, seed) * (maxH - minH)
    peaks.push({ k, x: k * period + rand(k, seed + 1) * period * 0.6, h, w: h * (1.5 + rand(k, seed + 2) * 0.8) })
  }
  peaks.sort((p, q) => p.h - q.h) // lower peaks behind taller ones
  const X = (x) => sx(cam, x, z)
  const Y = (y) => sy(cam, y, z)
  for (const p of peaks) {
    const left = []
    const right = []
    const n = 9
    for (let i = 0; i <= n; i++) {
      const f = i / n
      const j = i === 0 || i === n ? 0 : (rand(p.k * 31 + i, seed + 3) - 0.5) * p.h * 0.12
      left.push([p.x - p.w * (1 - f), p.h * f + j])
      right.push([p.x + p.w * 0.85 * f, p.h * (1 - f) + j * 0.8])
    }
    // the ridge line that splits light from shadow runs down from the apex
    const ridgeFoot = [p.x + p.w * 0.12, 0]
    const ridgeMid = [p.x + p.w * 0.05, p.h * 0.5]
    // lit face
    ctx.beginPath()
    ctx.moveTo(X(left[0][0]), Y(0))
    for (const [x, y] of left) ctx.lineTo(X(x), Y(y))
    ctx.lineTo(X(ridgeMid[0]), Y(ridgeMid[1]))
    ctx.lineTo(X(ridgeFoot[0]), Y(0))
    ctx.closePath()
    const gl = ctx.createLinearGradient(0, Y(p.h), 0, Y(0))
    gl.addColorStop(0, rock)
    gl.addColorStop(1, rockShade)
    ctx.fillStyle = gl
    ctx.fill()
    // shadow face
    ctx.beginPath()
    ctx.moveTo(X(p.x), Y(p.h))
    for (const [x, y] of right) ctx.lineTo(X(x), Y(y))
    ctx.lineTo(X(ridgeFoot[0]), Y(0))
    ctx.lineTo(X(ridgeMid[0]), Y(ridgeMid[1]))
    ctx.closePath()
    ctx.fillStyle = rockShade
    ctx.fill()
    // snow cap: follows the peak outline down to a ragged snow line
    const line = snowLine * p.h
    if (p.h <= line) continue
    const capL = left.filter(([, y]) => y >= line)
    const capR = right.filter(([, y]) => y >= line)
    const drip = (x, i) => line - rand(p.k * 7 + i, seed + 4) * p.h * 0.12 - (Math.abs(x - p.x) / p.w) * p.h * 0.05
    for (const [pts, fill] of [[capL, snow], [capR, snowShade]]) {
      if (!pts.length) continue
      ctx.beginPath()
      ctx.moveTo(X(pts[0][0]), Y(pts[0][1]))
      for (const [x, y] of pts) ctx.lineTo(X(x), Y(y))
      ctx.lineTo(X(p.x + (fill === snow ? 0 : p.w * 0.02)), Y(p.h))
      const back = [...pts].reverse()
      back.forEach(([x], i) => ctx.lineTo(X(x), Y(drip(x, i))))
      ctx.closePath()
      ctx.fillStyle = fill
      ctx.fill()
    }
  }
}

/** A rolling ridge at depth z with pine silhouettes along its crest. */
export function pineRidge(ctx, cam, z, base, amp, freq, seed, fill, treeH, density = 7) {
  const heightAt = (x) => base + amp * (0.5 + 0.35 * Math.sin(x * freq + seed) + 0.15 * Math.sin(x * freq * 3.7 + seed * 2))
  ctx.beginPath()
  ctx.moveTo(0, cam.hor + 2)
  for (let px = 0; px <= cam.W + 8; px += 8) ctx.lineTo(px, sy(cam, heightAt(cam.x + ((px - cam.cx) * z) / cam.f), z))
  ctx.lineTo(cam.W, cam.hor + 2)
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
  // tree tips poking above the crest
  const step = (density * z) / cam.f
  const [a, b] = visX(cam, z)
  ctx.beginPath()
  for (let k = Math.floor(a / step); k <= Math.ceil(b / step); k++) {
    const x = k * step + rand(k, seed) * step
    const h = treeH * (0.6 + rand(k, seed + 1) * 0.7)
    const y0 = heightAt(x) - treeH * 0.3
    const w = h * 0.32
    ctx.moveTo(sx(cam, x - w, z), sy(cam, y0, z))
    ctx.lineTo(sx(cam, x, z), sy(cam, y0 + h, z))
    ctx.lineTo(sx(cam, x + w, z), sy(cam, y0, z))
  }
  ctx.fill()
}

/**
 * A pine (spruce) tree, 6 m wide and 14 m tall in sprite units, lit from the
 * left. snowy: snow resting on every tier.
 */
export function pineSprite(seed, snowy = false, night = false) {
  return sprite(`pine${seed}${snowy ? 's' : ''}${night ? 'n' : ''}`, 6, 14, 12, (g) => {
    const H = 14
    const Y = (y) => H - y
    const hue = 138 + rand(seed, 1) * 22
    const light = night ? 16 : 26 + rand(seed, 2) * 6
    // trunk
    g.fillStyle = night ? '#2b2018' : '#4a3424'
    g.fillRect(2.78, Y(2.2), 0.44, 2.2)
    const tiers = 8 + Math.floor(rand(seed, 3) * 3)
    for (let i = 0; i < tiers; i++) {
      const f = i / tiers
      const yb = 1.3 + f * 11.2
      const yt = yb + 2.6 - f * 0.9
      const half = 2.9 * (1 - f * 0.86) + (rand(seed + i, 4) - 0.5) * 0.3
      const droop = 0.35 + rand(seed + i, 5) * 0.25
      const gr = g.createLinearGradient(3 - half, 0, 3 + half, 0)
      gr.addColorStop(0, `hsl(${hue},38%,${light + 9}%)`)
      gr.addColorStop(0.55, `hsl(${hue},40%,${light}%)`)
      gr.addColorStop(1, `hsl(${hue + 8},45%,${light - 12}%)`)
      g.fillStyle = gr
      g.beginPath()
      g.moveTo(3, Y(yt))
      g.quadraticCurveTo(3 - half * 0.45, Y(yb + 0.9), 3 - half, Y(yb - droop))
      // ragged lower edge of the branches
      for (let k = 1; k <= 8; k++) {
        const x = 3 - half + (k / 8) * half * 2
        g.lineTo(x, Y(yb - droop * 0.4 + (k % 2 ? 0.25 : -0.1) * (1 - f)))
      }
      g.lineTo(3 + half, Y(yb - droop))
      g.quadraticCurveTo(3 + half * 0.45, Y(yb + 0.9), 3, Y(yt))
      g.fill()
      // needle texture
      g.strokeStyle = `hsla(${hue},45%,${light - 14}%,0.55)`
      g.lineWidth = 0.05
      g.beginPath()
      for (let k = 0; k < 10; k++) {
        const x = 3 + (rand(seed * 13 + i * 7 + k, 6) - 0.5) * half * 1.6
        const y = yb + rand(seed * 17 + i * 5 + k, 7) * (yt - yb) * 0.6
        g.moveTo(x, Y(y))
        g.lineTo(x + (x < 3 ? -0.3 : 0.3), Y(y - 0.25))
      }
      g.stroke()
      if (snowy) {
        g.fillStyle = night ? '#c9d6f0' : '#f4f8ff'
        g.beginPath()
        g.moveTo(3, Y(yt - 0.05))
        g.quadraticCurveTo(3 - half * 0.42, Y(yb + 0.85), 3 - half * 0.95, Y(yb - droop + 0.12))
        g.quadraticCurveTo(3 - half * 0.5, Y(yb + 0.5), 3 - half * 0.1, Y(yb + 0.62))
        g.quadraticCurveTo(3 + half * 0.4, Y(yb + 0.45), 3 + half * 0.92, Y(yb - droop + 0.1))
        g.quadraticCurveTo(3 + half * 0.4, Y(yb + 0.8), 3, Y(yt - 0.05))
        g.fill()
        g.fillStyle = night ? 'rgba(90,110,160,0.5)' : 'rgba(150,170,210,0.45)'
        g.beginPath()
        g.moveTo(3 + half * 0.1, Y(yb + 0.58))
        g.quadraticCurveTo(3 + half * 0.45, Y(yb + 0.4), 3 + half * 0.92, Y(yb - droop + 0.1))
        g.quadraticCurveTo(3 + half * 0.5, Y(yb + 0.62), 3 + half * 0.1, Y(yb + 0.75))
        g.fill()
      }
    }
  })
}
