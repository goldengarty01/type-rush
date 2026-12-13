// Side-profile boats, drawn in metres with y up and the waterline at y = 0
// (bow toward +x). The caller translates to the waterline point and scales.
import { shade } from './world.js'

// L length, H top of the tallest part, head = [x, y, r] of the driver's head
// (a Santa cap sits there on the Christmas river).
export const BOAT_SPECS = {
  dinghy: { L: 4.3, H: 1.45, head: [-1.2, 1.3, 0.15] },
  gondola: { L: 7.4, H: 2.45, head: [-2.72, 2.12, 0.14] },
  runabout: { L: 5.8, H: 1.5, head: [-0.62, 1.36, 0.15] },
  jetski: { L: 3.3, H: 1.65, head: [0.14, 1.52, 0.15] },
  offshore: { L: 7.6, H: 1.7, head: [-0.75, 1.36, 0.16] },
  hydroplane: { L: 7.4, H: 1.95, head: [0.4, 1.02, 0.16] },
}
export const isBoatType = (type) => !!BOAT_SPECS[type]

const SKIN = '#e9b48f'

/** Text in metres (canvas fonts below 1px are unreliable, so draw it scaled). */
function label(ctx, text, x, y, size, color, align = 'left') {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 20, -size / 20)
  ctx.fillStyle = color
  ctx.font = 'bold 20px system-ui, sans-serif'
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 0, 0)
  ctx.restore()
}

function glowDot(ctx, x, y, r, color, px) {
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 6)
  g.addColorStop(0, color)
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(x - r * 6, y - r * 6, r * 12, r * 12)
  ctx.restore()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, Math.max(r, 1.2 / px), 0, Math.PI * 2)
  ctx.fill()
}

/** Fills the current path with a glossy vertical gradient of `color`. */
function gloss(ctx, color, top, bottom, light = 0.3, dark = -0.45) {
  const g = ctx.createLinearGradient(0, top, 0, bottom)
  g.addColorStop(0, shade(color, light))
  g.addColorStop(0.45, color)
  g.addColorStop(1, shade(color, dark))
  ctx.fillStyle = g
  ctx.fill()
}

function head(ctx, x, y, r, hat, o) {
  ctx.fillStyle = SKIN
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#5a3a24'
  ctx.beginPath()
  ctx.arc(x - r * 0.15, y + r * 0.1, r * 0.95, Math.PI * 0.55, Math.PI * 1.25) // hair at the back
  ctx.fill()
  ctx.fillStyle = '#1a1a1a'
  ctx.beginPath()
  ctx.arc(x + r * 0.55, y + r * 0.15, r * 0.12, 0, Math.PI * 2)
  ctx.fill()
  if (o.santa) return
  if (hat === 'cap') {
    ctx.fillStyle = o.hatColor || '#1f3b73'
    ctx.beginPath()
    ctx.arc(x, y + r * 0.25, r * 0.98, 0, Math.PI)
    ctx.fill()
    ctx.fillRect(x, y + r * 0.2, r * 1.5, r * 0.22) // peak
  } else if (hat === 'helmet') {
    ctx.fillStyle = o.hatColor || '#f4f4f4'
    ctx.beginPath()
    ctx.arc(x, y + r * 0.05, r * 1.18, -0.35, Math.PI + 0.2)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = 'rgba(20,30,50,0.85)'
    ctx.fillRect(x + r * 0.2, y - r * 0.05, r * 1.0, r * 0.4) // visor
  } else if (hat === 'boater') {
    ctx.fillStyle = '#e8cf8a'
    ctx.beginPath()
    ctx.ellipse(x, y + r * 0.55, r * 1.75, r * 0.22, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillRect(x - r * 0.95, y + r * 0.55, r * 1.9, r * 0.75)
    ctx.fillStyle = '#c1121f'
    ctx.fillRect(x - r * 0.95, y + r * 0.62, r * 1.9, r * 0.25)
  }
}

/** Seated figure: hips at (x, seat), head above. */
function seated(ctx, x, seat, o, { shirt = '#f4f4f4', vest = null, lean = 0.1, hat = 'cap', armTo = null } = {}) {
  const hx = x + lean
  const hy = seat + 0.72
  ctx.fillStyle = shirt
  ctx.beginPath()
  ctx.moveTo(x - 0.17, seat)
  ctx.lineTo(x + 0.17, seat)
  ctx.lineTo(hx + 0.16, hy - 0.2)
  ctx.lineTo(hx - 0.15, hy - 0.2)
  ctx.closePath()
  ctx.fill()
  if (vest) {
    ctx.fillStyle = vest
    ctx.fillRect(x - 0.18, seat + 0.12, 0.36, 0.32)
  }
  if (armTo) {
    ctx.strokeStyle = shade(shirt, -0.15)
    ctx.lineWidth = 0.1
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(hx, hy - 0.3)
    ctx.lineTo(armTo[0], armTo[1])
    ctx.stroke()
    ctx.fillStyle = SKIN
    ctx.beginPath()
    ctx.arc(armTo[0], armTo[1], 0.05, 0, Math.PI * 2)
    ctx.fill()
  }
  head(ctx, hx, hy, 0.15, hat, o)
}

function navLights(ctx, o, bowX, bowY, mastX, mastY) {
  if (!o.lights) return
  glowDot(ctx, bowX, bowY, 0.05, 'rgba(80,255,120,0.95)', o.px)
  glowDot(ctx, mastX, mastY, 0.05, 'rgba(255,250,225,0.95)', o.px)
}

// ---------------------------------------------------------------- boats
function dinghy(ctx, car, o) {
  // outboard motor at the stern
  ctx.fillStyle = '#2b2f36'
  ctx.fillRect(-2.27, 0, 0.12, 0.62) // shaft
  ctx.beginPath()
  ctx.roundRect(-2.5, 0.55, 0.55, 0.46, 0.12)
  ctx.fillStyle = '#16181c'
  ctx.fill()
  ctx.fillStyle = '#e5e7eb'
  ctx.fillRect(-2.46, 0.74, 0.47, 0.06)
  // hull
  ctx.beginPath()
  ctx.moveTo(-2.0, 0.62)
  ctx.quadraticCurveTo(0.4, 0.6, 2.15, 0.82)
  ctx.quadraticCurveTo(2.05, 0.25, 1.4, 0.0)
  ctx.lineTo(-2.0, 0.0)
  ctx.closePath()
  gloss(ctx, car.color, 0.8, 0)
  ctx.strokeStyle = shade(car.color, -0.5)
  ctx.lineWidth = 0.06
  ctx.beginPath()
  ctx.moveTo(-2.0, 0.6)
  ctx.quadraticCurveTo(0.4, 0.58, 2.15, 0.8)
  ctx.stroke()
  // rivets and a ridge along the side
  ctx.fillStyle = 'rgba(255,255,255,0.35)'
  for (let x = -1.8; x < 1.6; x += 0.3) ctx.fillRect(x, 0.46, 0.03, 0.03)
  ctx.fillStyle = 'rgba(0,0,0,0.18)'
  ctx.fillRect(-2.0, 0.22, 3.6, 0.05)
  label(ctx, 'TR-1', 0.3, 0.34, 0.2, '#f8fafc')
  seated(ctx, -1.25, 0.55, o, { shirt: '#3b82f6', vest: '#f97316', lean: 0.05, hat: 'cap', armTo: [-1.95, 0.92] })
  // tiller
  ctx.strokeStyle = '#111'
  ctx.lineWidth = 0.05
  ctx.beginPath()
  ctx.moveTo(-2.0, 0.88)
  ctx.lineTo(-1.6, 0.98)
  ctx.stroke()
  navLights(ctx, o, 2.05, 0.86, -2.2, 1.05)
}

function gondola(ctx, car, o) {
  const phase = o.spin * 0.32
  const sweep = Math.sin(phase)
  // oar: pushed against the forcola, blade in the water behind
  const hand = [-2.48 + sweep * 0.12, 1.5]
  const blade = [-3.95 - sweep * 0.45, -0.05]
  ctx.strokeStyle = '#a0723f'
  ctx.lineWidth = 0.07
  ctx.beginPath()
  ctx.moveTo(hand[0] + 0.25, hand[1] + 0.25)
  ctx.lineTo(blade[0], blade[1])
  ctx.stroke()
  ctx.fillStyle = '#8a5f32'
  ctx.save()
  ctx.translate(blade[0], blade[1])
  ctx.rotate(Math.atan2(hand[1] - blade[1], hand[0] - blade[0]))
  ctx.fillRect(0, -0.07, 0.7, 0.14)
  ctx.restore()
  // forcola (oar lock)
  ctx.fillStyle = '#6b4423'
  ctx.beginPath()
  ctx.moveTo(-2.25, 0.55)
  ctx.quadraticCurveTo(-2.4, 0.95, -2.2, 1.2)
  ctx.lineTo(-2.1, 1.15)
  ctx.quadraticCurveTo(-2.25, 0.9, -2.1, 0.55)
  ctx.fill()
  // hull: long, black, lifting at both ends
  ctx.beginPath()
  ctx.moveTo(-3.7, 1.25)
  ctx.quadraticCurveTo(-3.35, 0.55, -2.7, 0.52)
  ctx.lineTo(2.6, 0.55)
  ctx.quadraticCurveTo(3.3, 0.62, 3.55, 1.05)
  ctx.quadraticCurveTo(3.35, 0.2, 2.6, 0.0)
  ctx.lineTo(-2.9, 0.0)
  ctx.quadraticCurveTo(-3.5, 0.2, -3.7, 1.25)
  ctx.closePath()
  gloss(ctx, car.color, 1.1, 0, 0.35, -0.2)
  ctx.strokeStyle = '#d4af37'
  ctx.lineWidth = 0.035
  ctx.beginPath()
  ctx.moveTo(-3.3, 0.62)
  ctx.lineTo(2.9, 0.62)
  ctx.stroke()
  // ferro: the steel comb on the bow
  ctx.fillStyle = '#d9dde3'
  ctx.beginPath()
  ctx.moveTo(3.4, 0.95)
  ctx.lineTo(3.62, 1.0)
  ctx.quadraticCurveTo(3.8, 1.5, 3.62, 1.82)
  ctx.lineTo(3.48, 1.78)
  ctx.closePath()
  ctx.fill()
  for (let k = 0; k < 6; k++) ctx.fillRect(3.62, 1.05 + k * 0.11, 0.2, 0.045)
  // passenger seat: red velvet with gold
  ctx.fillStyle = '#9b1c2c'
  ctx.beginPath()
  ctx.roundRect(-0.6, 0.55, 1.3, 0.32, 0.08)
  ctx.fill()
  ctx.fillStyle = '#d4af37'
  ctx.fillRect(-0.62, 0.84, 1.34, 0.05)
  ctx.fillStyle = '#c99a2e'
  ctx.beginPath()
  ctx.arc(0.05, 0.98, 0.09, 0, Math.PI * 2) // little brass seahorse
  ctx.fill()
  if (o.empty) return
  // gondolier: standing at the stern in a striped shirt
  const x = -2.72
  ctx.fillStyle = '#1b1f2a'
  ctx.fillRect(x - 0.14, 0.55, 0.12, 0.8)
  ctx.fillRect(x + 0.02, 0.55, 0.12, 0.8)
  ctx.save()
  ctx.beginPath()
  ctx.rect(x - 0.2, 1.33, 0.42, 0.66)
  ctx.clip()
  ctx.fillStyle = '#f5f5f5'
  ctx.fillRect(x - 0.2, 1.33, 0.42, 0.66)
  ctx.fillStyle = '#1e3a8a'
  for (let y = 1.36; y < 2.0; y += 0.13) ctx.fillRect(x - 0.2, y, 0.42, 0.06)
  ctx.restore()
  ctx.strokeStyle = '#f5f5f5'
  ctx.lineWidth = 0.09
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x + 0.05, 1.88)
  ctx.lineTo(hand[0], hand[1])
  ctx.stroke()
  ctx.fillStyle = SKIN
  ctx.beginPath()
  ctx.arc(hand[0], hand[1], 0.055, 0, Math.PI * 2)
  ctx.fill()
  head(ctx, x, 2.12, 0.14, 'boater', o)
  navLights(ctx, o, 3.5, 1.1, -3.6, 1.35)
}

function runabout(ctx, car, o) {
  ctx.beginPath()
  ctx.moveTo(-2.9, 0.98)
  ctx.lineTo(2.2, 0.95)
  ctx.quadraticCurveTo(2.85, 0.92, 2.95, 0.8)
  ctx.quadraticCurveTo(2.7, 0.15, 1.6, 0.0)
  ctx.lineTo(-2.9, 0.0)
  ctx.closePath()
  ctx.save()
  gloss(ctx, car.color, 1.0, 0, 0.35, -0.4)
  ctx.clip()
  // varnished planks and a white boot stripe
  ctx.strokeStyle = 'rgba(255,220,170,0.25)'
  ctx.lineWidth = 0.02
  for (let y = 0.22; y < 1; y += 0.17) {
    ctx.beginPath()
    ctx.moveTo(-3, y)
    ctx.lineTo(3, y - 0.03)
    ctx.stroke()
  }
  ctx.fillStyle = '#f4efe6'
  ctx.fillRect(-3, 0.04, 6, 0.1)
  ctx.fillStyle = 'rgba(255,255,255,0.22)'
  ctx.fillRect(-3, 0.72, 6, 0.05)
  ctx.restore()
  // chrome cutwater and deck rail
  ctx.strokeStyle = '#dfe5ec'
  ctx.lineWidth = 0.045
  ctx.beginPath()
  ctx.moveTo(2.95, 0.82)
  ctx.quadraticCurveTo(2.72, 0.2, 1.7, 0.03)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(-2.9, 0.99)
  ctx.lineTo(2.3, 0.96)
  ctx.stroke()
  // driver, windscreen, flag
  seated(ctx, -0.65, 0.8, o, { shirt: '#f8fafc', lean: 0.03, hat: 'none', armTo: [-0.05, 1.08] })
  if (!o.santa) {
    ctx.fillStyle = '#111'
    ctx.fillRect(-0.55, 1.36, 0.17, 0.06) // sunglasses
  }
  ctx.fillStyle = 'rgba(170,215,240,0.5)'
  ctx.beginPath()
  ctx.moveTo(0.1, 0.97)
  ctx.lineTo(0.3, 1.34)
  ctx.lineTo(0.48, 1.34)
  ctx.lineTo(0.62, 0.97)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = '#dfe5ec'
  ctx.lineWidth = 0.03
  ctx.stroke()
  ctx.strokeStyle = '#c7ccd3'
  ctx.lineWidth = 0.03
  ctx.beginPath()
  ctx.moveTo(-2.75, 0.98)
  ctx.lineTo(-2.75, 1.62)
  ctx.stroke()
  const wave = Math.sin(o.spin * 0.6) * 0.04
  ctx.fillStyle = '#1d4ed8'
  ctx.beginPath()
  ctx.moveTo(-2.75, 1.62)
  ctx.lineTo(-3.15, 1.55 + wave)
  ctx.lineTo(-2.75, 1.42)
  ctx.fill()
  navLights(ctx, o, 2.85, 0.98, -2.75, 1.66)
}

function jetski(ctx, car, o) {
  const stripe = car.stripe || '#111'
  ctx.beginPath()
  ctx.moveTo(-1.6, 0.05)
  ctx.lineTo(1.25, 0.05)
  ctx.quadraticCurveTo(1.7, 0.15, 1.65, 0.46)
  ctx.quadraticCurveTo(1.25, 0.62, 0.85, 0.72)
  ctx.lineTo(0.62, 0.98)
  ctx.lineTo(0.4, 0.98)
  ctx.lineTo(0.28, 0.8)
  ctx.lineTo(-1.15, 0.8)
  ctx.lineTo(-1.6, 0.62)
  ctx.closePath()
  gloss(ctx, car.color, 0.95, 0.05)
  ctx.fillStyle = stripe
  ctx.beginPath()
  ctx.moveTo(-1.55, 0.3)
  ctx.lineTo(1.4, 0.36)
  ctx.lineTo(1.3, 0.46)
  ctx.lineTo(-1.5, 0.42)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#1b1d22'
  ctx.beginPath()
  ctx.roundRect(-1.15, 0.78, 1.3, 0.14, 0.07) // seat
  ctx.fill()
  ctx.fillRect(-1.6, 0.05, 3.0, 0.07)
  // rider leaning into the handlebars
  ctx.strokeStyle = '#1f2937'
  ctx.lineWidth = 0.13
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-0.45, 0.92)
  ctx.lineTo(-0.15, 0.62)
  ctx.lineTo(-0.05, 0.82)
  ctx.stroke()
  ctx.fillStyle = '#ef4444'
  ctx.beginPath()
  ctx.moveTo(-0.55, 0.9)
  ctx.lineTo(-0.3, 0.9)
  ctx.lineTo(0.15, 1.4)
  ctx.lineTo(-0.12, 1.44)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#facc15'
  ctx.fillRect(-0.38, 1.0, 0.3, 0.26) // vest
  ctx.strokeStyle = '#ef4444'
  ctx.lineWidth = 0.08
  ctx.beginPath()
  ctx.moveTo(0.05, 1.33)
  ctx.lineTo(0.55, 1.05)
  ctx.stroke()
  ctx.fillStyle = '#2b2f36'
  ctx.fillRect(0.5, 0.98, 0.1, 0.12) // handlebar
  head(ctx, 0.14, 1.52, 0.15, 'helmet', { ...o, hatColor: '#111827' })
  navLights(ctx, o, 1.55, 0.5, -1.4, 0.8)
}

function offshore(ctx, car, o) {
  const stripe = car.stripe || '#fff'
  ctx.beginPath()
  ctx.moveTo(-3.8, 1.05)
  ctx.lineTo(2.6, 0.95)
  ctx.quadraticCurveTo(3.55, 0.9, 3.85, 0.78)
  ctx.quadraticCurveTo(3.3, 0.22, 2.0, 0.02)
  ctx.lineTo(-3.8, 0.02)
  ctx.closePath()
  ctx.save()
  gloss(ctx, car.color, 1.05, 0)
  ctx.clip()
  ctx.fillStyle = stripe
  ctx.beginPath()
  ctx.moveTo(-3.9, 0.55)
  ctx.lineTo(2.6, 0.5)
  ctx.lineTo(3.4, 0.62)
  ctx.lineTo(2.6, 0.62)
  ctx.lineTo(-3.9, 0.68)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = shade(car.color, -0.55)
  ctx.fillRect(-4, 0.02, 8, 0.16)
  ctx.restore()
  // race number
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.arc(1.2, 0.36, 0.2, 0, Math.PI * 2)
  ctx.fill()
  label(ctx, '7', 1.2, 0.36, 0.28, '#111', 'center')
  // low canopy with the driver inside
  ctx.fillStyle = 'rgba(20,28,40,0.9)'
  ctx.beginPath()
  ctx.moveTo(-1.6, 0.98)
  ctx.quadraticCurveTo(-0.9, 1.6, 0.5, 0.96)
  ctx.closePath()
  ctx.fill()
  head(ctx, -0.75, 1.24, 0.15, 'helmet', { ...o, hatColor: '#fafafa' })
  ctx.fillStyle = 'rgba(160,200,230,0.32)'
  ctx.beginPath()
  ctx.moveTo(-1.6, 0.98)
  ctx.quadraticCurveTo(-0.9, 1.6, 0.5, 0.96)
  ctx.closePath()
  ctx.fill()
  // exhaust stacks
  ctx.fillStyle = '#9ca3af'
  ctx.fillRect(-3.65, 1.02, 0.12, 0.28)
  ctx.fillRect(-3.4, 1.02, 0.12, 0.28)
  navLights(ctx, o, 3.7, 0.85, -3.5, 1.35)
}

function hydroplane(ctx, car, o) {
  const stripe = car.stripe || '#111'
  // tail wing
  ctx.fillStyle = shade(car.color, -0.25)
  ctx.beginPath()
  ctx.moveTo(-3.4, 0.55)
  ctx.lineTo(-3.15, 1.85)
  ctx.lineTo(-2.85, 1.85)
  ctx.lineTo(-2.55, 0.6)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = stripe
  ctx.fillRect(-3.75, 1.75, 1.25, 0.16)
  // body: riding high on the sponsons
  ctx.beginPath()
  ctx.moveTo(-3.7, 0.3)
  ctx.lineTo(-3.6, 0.7)
  ctx.lineTo(-1.0, 0.92)
  ctx.quadraticCurveTo(1.5, 0.8, 3.7, 0.45)
  ctx.lineTo(3.6, 0.15)
  ctx.lineTo(1.2, 0.1)
  ctx.lineTo(-3.7, 0.3)
  ctx.closePath()
  ctx.save()
  gloss(ctx, car.color, 0.95, 0.1)
  ctx.clip()
  ctx.fillStyle = stripe
  ctx.fillRect(-4, 0.42, 8, 0.09)
  ctx.restore()
  // sponson touching the water at the front, prop at the back
  ctx.fillStyle = shade(car.color, -0.4)
  ctx.beginPath()
  ctx.moveTo(1.3, 0.12)
  ctx.lineTo(3.65, 0.14)
  ctx.lineTo(3.5, 0.0)
  ctx.lineTo(1.6, 0.0)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#c0c6cf'
  ctx.fillRect(-3.65, 0.0, 0.1, 0.32)
  // engine cowl and air intake
  ctx.fillStyle = shade(car.color, -0.15)
  ctx.beginPath()
  ctx.moveTo(-2.4, 0.86)
  ctx.quadraticCurveTo(-1.5, 1.3, -0.3, 0.9)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#16181d'
  ctx.fillRect(-0.55, 0.92, 0.22, 0.22)
  // canopy and driver
  head(ctx, 0.4, 1.02, 0.15, 'helmet', { ...o, hatColor: '#fde047' })
  ctx.fillStyle = 'rgba(150,200,235,0.38)'
  ctx.beginPath()
  ctx.moveTo(-0.15, 0.88)
  ctx.quadraticCurveTo(0.35, 1.38, 1.15, 0.85)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'
  ctx.lineWidth = 0.025
  ctx.stroke()
  navLights(ctx, o, 3.6, 0.42, -3.0, 1.9)
}

const DRAW = { dinghy, gondola, runabout, jetski, offshore, hydroplane }

/**
 * Draws a boat at the origin. o: { px, spin, blur, santa, lights, empty }.
 * cap(ctx, x, y, w, o) draws the Santa cap (passed in by cars.js).
 */
export function drawBoat(ctx, car, o, cap) {
  DRAW[car.type](ctx, car, o)
  if (o.santa && cap && !o.empty) {
    const [x, y, r] = BOAT_SPECS[car.type].head
    cap(ctx, x, y + r * 0.7, r * 2.5, o)
  }
}
