import { WATER_THEMES, carById, rideOf } from '../../shared/game.js'
import { amazonScene } from './amazon.js'
import { isBoatType } from './boats.js'
import { iceRiverScene } from './iceriver.js'
import { veniceScene } from './venice.js'
import { wake } from './water.js'
import { carHeight, carLength, drawCar, drawCarShadow, wheelInfo } from './cars.js'
import { Smoke, Sparks, headlightPool, postProcess } from './effects.js'
import { christmasScene } from './christmas.js'
import { forestScene } from './forest.js'
import { drawFar, drawFarProps, drawGantries, drawGround, drawNearProps, drawSky } from './scenery.js'
import { FINISH_X, LANE_Z, LOOK, P, START_X, TRACK_LEN, makeCam, pxPerM } from './world.js'

// Tracks with their own scenery module; F1 and city are drawn by scenery.js.
const SCENES = { forest: forestScene, christmas: christmasScene, venice: veniceScene, amazon: amazonScene, iceriver: iceRiverScene }
const SANTA_THEMES = new Set(['christmas', 'iceriver'])

export function createScene() {
  return { cars: new Map(), smoke: new Smoke(), sparks: new Sparks(), skids: [], camX: null, startAt: null, goFired: false, t: 0, shake: 0 }
}

function tag(ctx, x, y, text, mine) {
  ctx.font = 'bold 11px system-ui, sans-serif'
  const w = ctx.measureText(text).width + 14
  ctx.fillStyle = mine ? 'rgba(255,45,45,0.92)' : 'rgba(10,12,16,0.72)'
  ctx.beginPath()
  ctx.roundRect(x - w / 2, y - 9, w, 18, 9)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x, y + 0.5)
}

/**
 * Draws one frame. cars: [{ def, x, lane, spin, blur, brake, pitch, bounce, name, mine }]
 */
export function drawWorld(ctx, w) {
  const look = LOOK[w.theme] || LOOK.f1
  const cam = makeCam(w.camX, w.cssW, w.cssH)
  ctx.setTransform(w.dpr, 0, 0, w.dpr, 0, 0)
  ctx.save()
  ctx.translate(w.shakeX || 0, w.shakeY || 0)

  const custom = SCENES[w.theme]
  const water = WATER_THEMES.has(w.theme)
  drawSky(ctx, cam, look)
  if (custom) {
    custom.far(ctx, cam, look, w.t)
    custom.ground(ctx, cam, w.skids || [], w.t, look)
    custom.farProps(ctx, cam, look, w.t)
    custom.gantries(ctx, cam, w.now, w.startAt, 'far', w.t)
  } else {
    drawFar(ctx, cam, w.theme, look)
    drawGround(ctx, cam, w.theme, w.skids || [])
    drawFarProps(ctx, cam, w.theme, look, w.t)
    drawGantries(ctx, cam, w.theme, w.now, w.startAt, 'far')
  }

  // lanes from far to near so nearer cars overlap farther ones
  for (let lane = LANE_Z.length - 1; lane >= 0; lane--) {
    const z = LANE_Z[lane]
    const s = pxPerM(cam, z)
    for (const c of w.cars) {
      if (c.lane !== lane) continue
      const L = carLength(c.def)
      const [gx, gy] = P(cam, c.x, 0, z)
      if (gx < -L * s || gx > cam.W + L * s) continue
      const opts = { px: s, spin: c.spin, blur: c.blur, pitch: c.pitch, brake: c.brake, lights: look.dusk, glint: c.glint, santa: SANTA_THEMES.has(w.theme) }
      if (water) {
        // boats bob and lift their bows; the sleigh flies low over open water
        const ice = w.theme === 'iceriver'
        const boat = isBoatType(c.def.type)
        const fly = !boat && !ice ? 0.6 + Math.sin(w.t * 2.3 + lane) * 0.1 : 0
        const bob = boat ? Math.sin(w.t * 2.2 + lane * 1.9) * (ice ? 0.01 : 0.05) : 0
        if (boat) opts.pitch = (ice ? 0 : Math.sin(w.t * 1.7 + lane) * 0.015) + Math.min(1, (c.speed || 0) / 20) * (ice ? 0.01 : 0.05)
        if (look.dusk) headlightPool(ctx, cam, c.x + L / 2, z)
        if (boat) wake(ctx, cam, c.x, L, z, c.speed || 0, w.t, ice)
        else drawCarShadow(ctx, gx + s * 0.25, gy, L * s * 1.02, (cam.y * cam.f * 1.9) / (z * z), fly ? 0.25 : 0.55)
        ctx.save() // reflection in the water or the ice
        ctx.globalAlpha = ice ? 0.2 : 0.24
        ctx.translate(gx, gy + fly * s)
        ctx.scale(s, s * 0.9)
        drawCar(ctx, c.def, opts)
        ctx.restore()
        ctx.save()
        ctx.translate(gx, gy - (fly + bob) * s)
        ctx.scale(s, -s)
        drawCar(ctx, c.def, opts)
        ctx.restore()
        continue
      }
      if (look.dusk) headlightPool(ctx, cam, c.x + L / 2, z)
      drawCarShadow(ctx, gx + s * 0.25, gy, L * s * 1.02, (cam.y * cam.f * 1.9) / (z * z))
      ctx.save()
      ctx.translate(gx, gy - (c.bounce || 0) * s)
      ctx.scale(s, -s)
      drawCar(ctx, c.def, opts)
      ctx.restore()
    }
    w.smoke?.draw(ctx, cam, lane)
    w.sparks?.draw(ctx, cam, lane)
  }

  if (custom) {
    custom.gantries(ctx, cam, w.now, w.startAt, 'near', w.t)
    custom.nearProps(ctx, cam, look, w.t)
    custom.overlay(ctx, cam, look, w.t)
  } else {
    drawGantries(ctx, cam, w.theme, w.now, w.startAt, 'near')
    drawNearProps(ctx, cam, w.theme, look)
  }

  for (const c of w.cars) {
    if (!c.name) continue
    const z = LANE_Z[c.lane]
    const lift = water && c.def.type === 'sleigh' && w.theme !== 'iceriver' ? 0.6 : 0
    const [tx, ty] = P(cam, c.x, carHeight(c.def) + lift + (SANTA_THEMES.has(w.theme) && c.def.type !== 'sleigh' ? 1.25 : 0.75), z) // clear of the Santa cap
    if (tx > -60 && tx < cam.W + 60) tag(ctx, tx, ty, c.mine ? `${c.name} (you)` : c.name, c.mine)
  }
  ctx.restore()
  postProcess(ctx, look, w.cssW, w.cssH, w.dpr, w.speedFx || 0)
}

/** Camera x that keeps your car ~36% across, shifted to fit rivals when possible. */
function cameraX(scene, myId, cssW, cssH) {
  const cam = makeCam(0, cssW, cssH)
  const cars = [...scene.cars.values()]
  if (!cars.length) return START_X
  const me = scene.cars.get(myId) || cars.reduce((a, b) => (b.x > a.x ? b : a))
  const zMe = LANE_Z[me.lane]
  const pref = me.x - ((0.36 * cssW - cam.cx) * zMe) / cam.f
  // each car on screen between 6% and 94% → allowed camera interval
  let lo = -Infinity
  let hi = Infinity
  for (const c of cars) {
    const z = LANE_Z[c.lane]
    const L = carLength(c.def)
    lo = Math.max(lo, c.x + L / 2 - ((0.94 * cssW - cam.cx) * z) / cam.f)
    hi = Math.min(hi, c.x - L / 2 - ((0.06 * cssW - cam.cx) * z) / cam.f)
  }
  return lo <= hi ? Math.min(Math.max(pref, lo), hi) : pref
}

/**
 * Advances the shared race simulation one frame (car positions, speeds, camera x).
 * Both the 2D and the 3D renderer, and the sound, read scene.cars afterwards.
 */
export function stepRace(scene, room, myId, now, dt, cssW = 1200, cssH = 500) {
  dt = Math.max(0, Math.min(0.1, dt || 0))
  scene.t += dt
  if (scene.startAt !== room.startAt) {
    scene.startAt = room.startAt
    scene.cars.clear()
    scene.smoke = new Smoke()
    scene.sparks = new Sparks()
    scene.skids = []
    scene.goFired = false
    scene.camX = null
  }

  const len = room.paragraph?.length || 1
  const water = WATER_THEMES.has(room.theme)
  const onIce = room.theme === 'iceriver'
  const started = room.startAt && now >= room.startAt
  const sinceGo = now - room.startAt

  const ids = new Set()
  room.players.forEach((p, lane) => {
    ids.add(p.id)
    const def = room.game ? rideOf(room.game, p) : carById(p.carId)
    const half = carLength(def) / 2
    let c = scene.cars.get(p.id)
    if (!c) {
      c = { x: START_X - half - 0.6, speed: 0, accel: 0, emit: 0, spin: 0 }
      scene.cars.set(p.id, c)
    }
    let target = START_X - half - 0.6 + (p.progress / len) * TRACK_LEN
    if (p.finishedAt != null) target = FINISH_X + 30 + (3 - lane) * 3
    const prev = c.x
    c.x += (target - c.x) * Math.min(1, dt * 2.6)
    const v = (c.x - prev) / Math.max(dt, 1e-3)
    const prevSpeed = c.speed
    c.speed = c.speed * 0.85 + v * 0.15
    c.accel = c.accel * 0.8 + ((c.speed - prevSpeed) / Math.max(dt, 1e-3)) * 0.2
    c.spin += (c.speed * dt) / wheelInfo(def).r
    c.lane = lane
    c.def = def
    c.player = p
    if (started && sinceGo < 1200 && c.x > prev + 0.01 && (!water || onIce)) {
      const rx = c.x + wheelInfo(def).xs[0]
      for (const dz of [-0.8, 0.8]) scene.skids.push({ x0: prev + wheelInfo(def).xs[0], x1: rx, z: LANE_Z[lane] + dz })
    }
  })
  for (const id of scene.cars.keys()) if (!ids.has(id)) scene.cars.delete(id)

  // Lock the camera to the followed car; only the framing offset is smoothed,
  // so a fast car never drifts away from its spot on screen.
  const follow = scene.cars.get(myId) || [...scene.cars.values()].reduce((a, b) => (!a || b.x > a.x ? b : a), null)
  const offset = cameraX(scene, myId, cssW, cssH) - (follow?.x ?? START_X)
  scene.camOffset = scene.camX == null ? offset : scene.camOffset + (offset - scene.camOffset) * Math.min(1, dt * 3)
  scene.camX = (follow?.x ?? START_X) + scene.camOffset
}

/** Advances the race simulation one frame and draws it in 2D. Sizes are CSS pixels. */
export function renderRace(ctx, scene, room, myId, now, dt, cssW, cssH, dpr) {
  stepRace(scene, room, myId, now, dt, cssW, cssH)
  const water = WATER_THEMES.has(room.theme)
  const onIce = room.theme === 'iceriver'
  const started = room.startAt && now >= room.startAt

  if (started && !scene.goFired) {
    scene.goFired = true
    scene.shake = 1
    for (const c of scene.cars.values()) {
      const rx = c.x + wheelInfo(c.def).xs[0]
      for (let k = 0; k < 34; k++) {
        if (water && !onIce) scene.smoke.emit(rx, 0.2, LANE_Z[c.lane] + (k % 2 ? -0.7 : 0.7), c.lane, { kind: 'spray', vx: -4, vy: 3.2, g: 7, size: 0.5, grow: 1.4, life: 0.9, alpha: 0.55, spread: 0.6 })
        else scene.smoke.emit(rx, 0.2, LANE_Z[c.lane] + (k % 2 ? -0.9 : 0.9), c.lane, { kind: 'tyre', vx: -5, vy: 0.9, size: 0.9, grow: 2.6, life: 2.0, alpha: 0.45, spread: 0.6 })
      }
    }
  }
  scene.shake = Math.max(0, scene.shake - dt * 1.4)

  for (const c of scene.cars.values()) {
    const z = LANE_Z[c.lane]
    const rear = c.x - carLength(c.def) / 2
    const fast = Math.min(1, c.speed / 25)
    c.emit += dt * (started ? 10 + fast * 34 : 6)
    while (c.emit >= 1) {
      c.emit -= 1
      if (c.def.type === 'sleigh') {
        if (fast > 0.1 && Math.random() < 0.5) scene.sparks.emit(rear + 0.2, z - 0.2, c.lane, 2)
        continue
      }
      if (isBoatType(c.def.type)) {
        // spray off the stern; a tall rooster tail for the jet ski and hydroplane
        if (fast < 0.04) continue
        const rooster = c.def.type === 'jetski' || c.def.type === 'hydroplane'
        if (onIce) scene.smoke.emit(rear, 0.1, z + (Math.random() - 0.5) * 0.8, c.lane, { kind: 'tyre', vx: -2 - fast * 3, vy: 0.3, size: 0.25 + fast * 0.3, grow: 1.2, life: 0.7, alpha: 0.25 })
        else scene.smoke.emit(rear, 0.15, z + (Math.random() - 0.5) * 0.6, c.lane, { kind: 'spray', vx: -2.5 - fast * 5, vy: (rooster ? 3 : 1.2) + fast * (rooster ? 5 : 2), g: 9, size: 0.2 + fast * (rooster ? 0.6 : 0.35), grow: 1.1, life: 0.55 + fast * 0.35, alpha: 0.5, spread: 0.3 })
        continue
      }
      scene.smoke.emit(rear - 0.05, 0.22, z - 0.3, c.lane, { vx: -1.5 - fast * 5, vy: 0.4 + fast * 0.4, size: 0.25 + fast * 0.35, grow: 0.9 + fast * 1.8, life: 0.8 + fast, alpha: 0.22 + fast * 0.2 })
    }
    if (started && c.accel > 6 && Math.random() < dt * (c.accel / 3)) {
      scene.smoke.emit(c.x + wheelInfo(c.def).xs[0], 0.15, z - 0.9, c.lane, { kind: 'tyre', vx: -3, size: 0.6, grow: 2.2, life: 1.1, alpha: 0.3, spread: 0.4 })
    }
    if ((c.def.type === 'formula' || c.def.type === 'super') && c.speed > 16 && Math.random() < dt * 6) {
      scene.sparks.emit(c.x - 0.6, z - 0.4, c.lane, 5 + Math.floor(Math.random() * 6))
    }
  }
  scene.smoke.update(dt)
  scene.sparks.update(dt)

  const mine = scene.cars.get(myId)
  const speedFx = mine ? Math.min(1, mine.speed / 30) : 0
  const amp = scene.shake * 5 + speedFx * 0.8

  drawWorld(ctx, {
    theme: room.theme, camX: scene.camX, cssW, cssH, dpr, now, startAt: room.startAt, t: scene.t,
    smoke: scene.smoke, sparks: scene.sparks, skids: scene.skids, speedFx,
    shakeX: (Math.random() - 0.5) * amp, shakeY: (Math.random() - 0.5) * amp,
    cars: [...scene.cars.values()].map((c) => ({
      def: c.def, x: c.x, lane: c.lane, speed: c.speed, spin: c.spin, blur: Math.min(1, c.speed / 14),
      brake: started && c.accel < -4, pitch: Math.max(-0.035, Math.min(0.035, c.accel * 0.004)),
      bounce: started ? Math.sin(scene.t * 30 + c.lane * 2) * 0.012 * Math.min(1, c.speed / 6) : 0,
      glint: (c.x - scene.camX) * 0.02,
      name: c.player.name, mine: c.player.id === myId,
    })),
  })
}

/** Static picture used for theme cards in the lobby. */
export function renderPreview(ctx, theme, defs, cssW, cssH, dpr) {
  const cam = makeCam(0, cssW, cssH)
  const camX = START_X - ((0.62 * cssW - cam.cx) * LANE_Z[1]) / cam.f
  drawWorld(ctx, {
    theme, camX, cssW, cssH, dpr, now: 0, startAt: 1e12, t: 0,
    cars: defs.map((def, lane) => ({ def, x: START_X - carLength(def) / 2 - 0.6, lane, spin: 0, blur: 0 })),
  })
}
