// Side-profile cars, drawn in metres with y up. The caller translates to the
// car's ground point and scales by pixels-per-metre (with y flipped).
import { shade } from './world.js'

// L length, H roof, r wheel radius, wb wheelbase, hood/deck/nose/tail heights,
// cowl = windscreen base x, roofF/roofR roof ends, rw = rear-window base x.
const SPECS = {
  hatch: { L: 4.0, H: 1.46, c: 0.16, r: 0.31, wb: 2.55, hood: 0.86, deck: 0.98, nose: 0.64, tail: 0.84, belt: 0.95, cowl: 0.7, roofF: 0.12, roofR: -1.2, rw: -1.92, pillar: -0.3 },
  sedan: { L: 4.85, H: 1.43, c: 0.16, r: 0.33, wb: 2.85, hood: 0.86, deck: 0.99, nose: 0.63, tail: 0.84, belt: 0.95, cowl: 0.68, roofF: 0.2, roofR: -0.95, rw: -1.45, pillar: -0.3 },
  muscle: { L: 4.8, H: 1.33, c: 0.17, r: 0.35, wb: 2.85, hood: 0.94, deck: 0.96, nose: 0.74, tail: 0.82, belt: 0.93, cowl: 0.55, roofF: 0.02, roofR: -0.95, rw: -1.5, pillar: -0.45, scoop: true, lip: true },
  sports: { L: 4.45, H: 1.24, c: 0.12, r: 0.34, wb: 2.6, hood: 0.78, deck: 0.9, nose: 0.5, tail: 0.8, belt: 0.84, cowl: 0.55, roofF: -0.05, roofR: -0.85, rw: -1.6, pillar: -0.6, wing: 1.12 },
  super: { L: 4.6, H: 1.12, c: 0.1, r: 0.35, wb: 2.7, hood: 0.66, deck: 0.86, nose: 0.4, tail: 0.78, belt: 0.76, cowl: 1.0, roofF: 0.35, roofR: -0.6, rw: -1.75, pillar: null, wing: 1.2, intake: true },
}

export const carLength = (car) => (car.type === 'formula' ? 5.6 : SPECS[car.type]?.L || 4.5)
export const carHeight = (car) => (car.type === 'formula' ? 1.0 : SPECS[car.type]?.H || 1.4)
export const wheelInfo = (car) =>
  car.type === 'formula' ? { r: 0.36, xs: [-1.75, 1.85] } : { r: SPECS[car.type].r, xs: [-SPECS[car.type].wb / 2 - 0.05, SPECS[car.type].wb / 2 - 0.05] }

function bodyPath(ctx, s) {
  const xr = -s.L / 2
  const xf = s.L / 2
  ctx.beginPath()
  ctx.moveTo(xr + 0.15, s.c + 0.06)
  ctx.lineTo(xr + 0.03, s.c + 0.2)
  ctx.quadraticCurveTo(xr - 0.04, (s.c + s.tail) / 2, xr + 0.02, s.tail)
  ctx.quadraticCurveTo(xr + 0.04, s.deck, xr + 0.32, s.deck)
  ctx.lineTo(s.rw, s.deck + 0.02)
  ctx.quadraticCurveTo(s.roofR - 0.18, s.H - 0.01, s.roofR, s.H)
  ctx.quadraticCurveTo((s.roofR + s.roofF) / 2, s.H + 0.035, s.roofF, s.H)
  ctx.quadraticCurveTo(s.roofF + 0.16, s.H - 0.03, s.cowl, s.hood + 0.04)
  ctx.quadraticCurveTo((s.cowl + xf) / 2, s.hood + 0.06, xf - 0.16, s.hood - 0.03)
  ctx.quadraticCurveTo(xf + 0.03, s.hood - 0.07, xf, s.nose)
  ctx.quadraticCurveTo(xf + 0.03, s.c + 0.16, xf - 0.12, s.c + 0.06)
  ctx.closePath()
}

function glassPath(ctx, s) {
  ctx.beginPath()
  ctx.moveTo(s.rw + 0.2, s.belt + 0.02)
  ctx.quadraticCurveTo(s.roofR - 0.08, s.H - 0.08, s.roofR + 0.06, s.H - 0.075)
  ctx.lineTo(s.roofF - 0.04, s.H - 0.075)
  ctx.quadraticCurveTo(s.roofF + 0.12, s.H - 0.1, s.cowl - 0.14, s.belt + 0.03)
  ctx.closePath()
}

/** Glossy paint: sky above the beltline, dark horizon reflection, shaded sills. */
function paintBody(ctx, color, top, bottom, glint) {
  const g = ctx.createLinearGradient(0, top, 0, bottom)
  g.addColorStop(0, shade(color, 0.42))
  g.addColorStop(0.18, shade(color, 0.12))
  g.addColorStop(0.42, color)
  g.addColorStop(0.47, shade(color, -0.32)) // horizon line in the reflection
  g.addColorStop(0.6, shade(color, -0.12))
  g.addColorStop(0.85, shade(color, -0.4))
  g.addColorStop(1, shade(color, -0.65))
  ctx.fillStyle = g
  ctx.fill()
  if (glint != null) {
    ctx.save()
    ctx.clip()
    const gl = ctx.createRadialGradient(glint, top - (top - bottom) * 0.25, 0, glint, top - (top - bottom) * 0.25, 0.9)
    gl.addColorStop(0, 'rgba(255,255,255,0.55)')
    gl.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = gl
    ctx.fillRect(glint - 1, bottom, 2, top - bottom)
    ctx.restore()
  }
}

function drawWheel(ctx, x, r, spin, blur, caliper) {
  ctx.save()
  ctx.translate(x, r)
  // tyre
  const t = ctx.createRadialGradient(0, 0, r * 0.6, 0, 0, r)
  t.addColorStop(0, '#2a2a2c')
  t.addColorStop(0.75, '#141415')
  t.addColorStop(1, '#0a0a0a')
  ctx.fillStyle = t
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.fill()
  // rim
  const rr = r * 0.66
  const rim = ctx.createLinearGradient(-rr, rr, rr, -rr)
  rim.addColorStop(0, '#5d636b')
  rim.addColorStop(0.5, '#e6e9ee')
  rim.addColorStop(1, '#8a9098')
  ctx.fillStyle = '#16181b'
  ctx.beginPath()
  ctx.arc(0, 0, rr, 0, Math.PI * 2)
  ctx.fill()
  if (caliper) {
    ctx.fillStyle = caliper
    ctx.beginPath()
    ctx.arc(0, 0, rr * 0.78, Math.PI * 0.15, Math.PI * 0.55)
    ctx.lineTo(0, 0)
    ctx.fill()
  }
  ctx.strokeStyle = rim
  ctx.lineWidth = rr * 0.16
  ctx.beginPath()
  ctx.arc(0, 0, rr * 0.92, 0, Math.PI * 2)
  ctx.stroke()
  ctx.globalAlpha = 1 - blur * 0.85
  ctx.lineWidth = rr * 0.2
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (let k = 0; k < 5; k++) {
    const a = -spin + (k * Math.PI * 2) / 5
    ctx.moveTo(Math.cos(a) * rr * 0.2, Math.sin(a) * rr * 0.2)
    ctx.lineTo(Math.cos(a) * rr * 0.85, Math.sin(a) * rr * 0.85)
  }
  ctx.stroke()
  ctx.globalAlpha = 1
  if (blur > 0.05) {
    const b = ctx.createRadialGradient(0, 0, rr * 0.15, 0, 0, rr * 0.9)
    b.addColorStop(0, `rgba(200,204,210,${0.55 * blur})`)
    b.addColorStop(1, `rgba(120,125,132,${0.35 * blur})`)
    ctx.fillStyle = b
    ctx.beginPath()
    ctx.arc(0, 0, rr * 0.9, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = '#c9ced5'
  ctx.beginPath()
  ctx.arc(0, 0, rr * 0.16, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function lamp(ctx, x, y, w, h, color, glow, px) {
  ctx.save()
  ctx.fillStyle = color
  if (glow) {
    ctx.shadowColor = color
    ctx.shadowBlur = glow * px
  }
  ctx.beginPath()
  ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawRoadCar(ctx, car, o) {
  const s = SPECS[car.type]
  const xr = -s.L / 2
  const xf = s.L / 2
  const [wr, wf] = [-s.wb / 2 - 0.05, s.wb / 2 - 0.05]
  const color = car.color

  bodyPath(ctx, s)
  paintBody(ctx, color, s.H, s.c, o.glint == null ? null : xr + (o.glint % 1) * s.L)
  ctx.strokeStyle = shade(color, -0.6)
  ctx.lineWidth = 0.015
  bodyPath(ctx, s)
  ctx.stroke()

  // wheel wells
  ctx.save()
  bodyPath(ctx, s)
  ctx.clip()
  ctx.fillStyle = '#0b0c0e'
  for (const wx of [wr, wf]) {
    ctx.beginPath()
    ctx.arc(wx, s.r, s.r * 1.13, 0, Math.PI * 2)
    ctx.fill()
  }
  // sill and lower shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)'
  ctx.fillRect(xr, s.c, s.L, 0.1)
  if (car.stripe) {
    ctx.fillStyle = car.stripe
    ctx.globalAlpha = 0.9
    ctx.fillRect(xr, s.belt - 0.2, s.L, 0.06)
    ctx.fillRect(xr, s.belt - 0.3, s.L, 0.03)
    ctx.globalAlpha = 1
  }
  // character line catching the light
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'
  ctx.lineWidth = 0.018
  ctx.beginPath()
  ctx.moveTo(xr + 0.2, s.belt - 0.07)
  ctx.lineTo(xf - 0.3, s.belt - 0.1)
  ctx.stroke()
  // door shut lines and handle
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'
  ctx.lineWidth = 0.012
  ctx.beginPath()
  ctx.moveTo(s.cowl - 0.12, s.belt + 0.02)
  ctx.lineTo(s.cowl - 0.18, s.c + 0.14)
  if (s.pillar != null) {
    ctx.moveTo(s.pillar, s.belt + 0.02)
    ctx.lineTo(s.pillar - 0.03, s.c + 0.14)
  }
  ctx.stroke()
  ctx.fillStyle = 'rgba(0,0,0,0.45)'
  ctx.fillRect((s.pillar ?? s.rw + 0.6) + 0.12, s.belt - 0.12, 0.16, 0.035)
  if (s.intake) {
    ctx.fillStyle = '#0c0d10'
    ctx.beginPath()
    ctx.moveTo(-0.95, 0.35)
    ctx.quadraticCurveTo(-0.5, 0.62, -0.05, 0.62)
    ctx.lineTo(-0.2, 0.36)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()

  // glass
  glassPath(ctx, s)
  const gl = ctx.createLinearGradient(0, s.H, 0, s.belt)
  gl.addColorStop(0, '#6f8aa6')
  gl.addColorStop(0.35, '#2c3a4b')
  gl.addColorStop(1, '#0f151d')
  ctx.fillStyle = gl
  ctx.fill()
  ctx.save()
  glassPath(ctx, s)
  ctx.clip()
  ctx.fillStyle = 'rgba(255,255,255,0.18)'
  ctx.beginPath()
  const gx = s.rw + 0.6 + ((o.glint ?? 0.3) % 1) * 0.8
  ctx.moveTo(gx, s.H)
  ctx.lineTo(gx + 0.25, s.H)
  ctx.lineTo(gx - 0.15, s.belt)
  ctx.lineTo(gx - 0.4, s.belt)
  ctx.fill()
  if (s.pillar != null) {
    ctx.fillStyle = '#111318'
    ctx.fillRect(s.pillar - 0.05, s.belt, 0.1, s.H)
  }
  ctx.restore()

  // mirror
  ctx.fillStyle = shade(color, -0.1)
  ctx.beginPath()
  ctx.ellipse(s.cowl - 0.08, s.belt + 0.1, 0.1, 0.06, -0.2, 0, Math.PI * 2)
  ctx.fill()

  if (s.scoop) {
    ctx.fillStyle = '#121417'
    ctx.beginPath()
    ctx.moveTo(1.0, s.hood + 0.05)
    ctx.lineTo(1.25, s.hood + 0.14)
    ctx.lineTo(1.75, s.hood + 0.14)
    ctx.lineTo(1.8, s.hood + 0.02)
    ctx.fill()
  }
  if (s.lip) {
    ctx.fillStyle = '#121417'
    ctx.fillRect(xr + 0.02, s.deck - 0.01, 0.35, 0.06)
  }
  if (s.wing) {
    ctx.fillStyle = '#121417'
    ctx.fillRect(xr + 0.3, s.deck - 0.02, 0.05, s.wing - s.deck)
    ctx.beginPath()
    ctx.moveTo(xr - 0.02, s.wing)
    ctx.quadraticCurveTo(xr + 0.25, s.wing + 0.07, xr + 0.55, s.wing + 0.02)
    ctx.lineTo(xr + 0.55, s.wing - 0.03)
    ctx.lineTo(xr - 0.02, s.wing - 0.04)
    ctx.fill()
  }

  // lights
  lamp(ctx, xf - 0.1, s.nose + 0.07, 0.14, 0.05, '#fff7df', o.lights ? 14 : 3, o.px)
  const tail = o.brake ? '#ff2a36' : '#c4101f'
  lamp(ctx, xr + 0.05, s.tail - 0.05, 0.06, 0.07, tail, o.brake ? 16 : o.lights ? 9 : 3, o.px)
  ctx.fillStyle = '#26282c'
  ctx.beginPath()
  ctx.ellipse(xr + 0.25, s.c + 0.1, 0.07, 0.04, 0, 0, Math.PI * 2)
  ctx.fill()

  const caliper = car.type === 'sports' || car.type === 'super' ? '#e10600' : car.type === 'muscle' ? '#facc15' : null
  drawWheel(ctx, wr, s.r, o.spin, o.blur, caliper)
  drawWheel(ctx, wf, s.r, o.spin, o.blur, caliper)
}

function drawFormula(ctx, car, o) {
  const c = car.color
  const acc = car.stripe || '#fff'
  // floor & plank
  ctx.fillStyle = '#0d0e10'
  ctx.fillRect(-2.55, 0.05, 4.4, 0.08)
  // rear wing
  ctx.fillStyle = '#121417'
  ctx.fillRect(-2.78, 0.3, 0.06, 0.68)
  ctx.beginPath()
  ctx.moveTo(-2.85, 0.98)
  ctx.lineTo(-2.3, 1.02)
  ctx.lineTo(-2.28, 0.9)
  ctx.lineTo(-2.85, 0.88)
  ctx.fill()
  ctx.fillStyle = c
  ctx.fillRect(-2.9, 0.86, 0.12, 0.2)
  // engine cover + fin
  ctx.beginPath()
  ctx.moveTo(-2.35, 0.32)
  ctx.quadraticCurveTo(-1.2, 0.62, -0.1, 0.98)
  ctx.lineTo(0.15, 0.98)
  ctx.lineTo(0.25, 0.6)
  ctx.lineTo(-0.2, 0.15)
  ctx.lineTo(-2.35, 0.15)
  ctx.closePath()
  paintBody(ctx, c, 0.98, 0.15, o.glint == null ? null : -2 + (o.glint % 1) * 2.2)
  // sidepod
  ctx.beginPath()
  ctx.moveTo(-1.45, 0.16)
  ctx.quadraticCurveTo(-1.2, 0.55, -0.2, 0.6)
  ctx.lineTo(0.55, 0.6)
  ctx.quadraticCurveTo(0.65, 0.4, 0.55, 0.16)
  ctx.closePath()
  paintBody(ctx, c, 0.62, 0.1, null)
  ctx.fillStyle = acc
  ctx.fillRect(-1.1, 0.4, 1.5, 0.04)
  // tub + nose
  ctx.beginPath()
  ctx.moveTo(0.2, 0.15)
  ctx.lineTo(0.2, 0.68)
  ctx.quadraticCurveTo(1.0, 0.68, 1.4, 0.56)
  ctx.quadraticCurveTo(2.3, 0.36, 2.75, 0.22)
  ctx.lineTo(2.78, 0.14)
  ctx.lineTo(1.2, 0.15)
  ctx.closePath()
  paintBody(ctx, c, 0.68, 0.14, o.glint == null ? null : 0.4 + (o.glint % 1) * 2)
  ctx.fillStyle = acc
  ctx.fillRect(1.3, 0.45, 1.2, 0.035)
  // front wing
  ctx.fillStyle = '#121417'
  ctx.fillRect(2.45, 0.06, 0.48, 0.05)
  ctx.fillRect(2.5, 0.12, 0.4, 0.04)
  ctx.fillStyle = c
  ctx.fillRect(2.4, 0.05, 0.08, 0.22)
  // cockpit, helmet, halo
  ctx.fillStyle = '#0b0c0f'
  ctx.fillRect(0.25, 0.66, 0.75, 0.06)
  const helm = ctx.createRadialGradient(0.5, 0.86, 0.02, 0.48, 0.8, 0.16)
  helm.addColorStop(0, '#fff8cf')
  helm.addColorStop(0.6, '#f59e0b')
  helm.addColorStop(1, '#8a5205')
  ctx.fillStyle = helm
  ctx.beginPath()
  ctx.arc(0.48, 0.8, 0.14, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#111'
  ctx.fillRect(0.53, 0.78, 0.1, 0.05)
  ctx.strokeStyle = '#25282e'
  ctx.lineWidth = 0.05
  ctx.beginPath()
  ctx.moveTo(0.12, 0.72)
  ctx.quadraticCurveTo(0.3, 0.98, 0.75, 0.95)
  ctx.lineTo(1.05, 0.7)
  ctx.stroke()
  // suspension
  ctx.strokeStyle = '#1b1c1f'
  ctx.lineWidth = 0.03
  ctx.beginPath()
  ctx.moveTo(1.3, 0.5)
  ctx.lineTo(1.85, 0.4)
  ctx.moveTo(1.3, 0.3)
  ctx.lineTo(1.85, 0.3)
  ctx.moveTo(-1.3, 0.45)
  ctx.lineTo(-1.75, 0.38)
  ctx.stroke()
  lamp(ctx, -2.78, 0.3, 0.035, 0.03, '#ff2030', o.brake ? 14 : 5, o.px)
  drawWheel(ctx, -1.75, 0.36, o.spin, o.blur, '#e10600')
  drawWheel(ctx, 1.85, 0.34, o.spin * 1.06, o.blur, '#e10600')
}

/**
 * Draws a car whose ground centre is at the origin (metres, y up).
 * o: { px, spin, blur, pitch, brake, lights, glint }
 */
export function drawCar(ctx, car, opts = {}) {
  const o = { px: 1, spin: 0, blur: 0, pitch: 0, brake: false, lights: false, glint: 0.3, ...opts }
  ctx.save()
  if (o.pitch) {
    // squat on the rear axle when accelerating
    const rx = wheelInfo(car).xs[0]
    ctx.translate(rx, 0)
    ctx.rotate(o.pitch)
    ctx.translate(-rx, 0)
  }
  if (car.type === 'formula') drawFormula(ctx, car, o)
  else drawRoadCar(ctx, car, o)
  ctx.restore()
}

/** Soft contact shadow under a car, drawn in screen space. */
export function drawCarShadow(ctx, x, y, lenPx, depthPx, alpha = 0.55) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(1, depthPx / lenPx)
  const g = ctx.createRadialGradient(0, 0, lenPx * 0.1, 0, 0, lenPx * 0.6)
  g.addColorStop(0, `rgba(0,0,0,${alpha})`)
  g.addColorStop(0.7, `rgba(0,0,0,${alpha * 0.45})`)
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(0, 0, lenPx * 0.6, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}
