import * as THREE from 'three'
import { WATER_THEMES } from '../../shared/game.js'
import { stepRace } from '../game/scene.js'
import { carLength } from '../game/cars.js'
import { Drift, nameTag, Particles, shockDiamonds, vaporCone } from './fx.js'
import { clearMaterialCache, SHARED } from './materials.js'
import { Post } from './post.js'
import { createSky } from './sky.js'
import { laneX, LOOK3D, SCALE, START_Z, toZ } from './space.js'
import { createTerrain } from './terrain.js'
import { animateVehicle, buildVehicle, santaCap } from './vehicles.js'
import { amazonWorld } from './worlds/amazon.js'
import { christmasWorld } from './worlds/christmas.js'
import { cityWorld } from './worlds/city.js'
import { f1World } from './worlds/f1.js'
import { forestWorld } from './worlds/forest.js'
import { veniceWorld } from './worlds/venice.js'

// Chase-camera 3D race view (three.js). Shares the race simulation with the 2D view
// (stepRace), so positions, speeds and sound are identical in both.

const WORLDS = {
  f1: f1World,
  city: cityWorld,
  forest: forestWorld,
  christmas: (o) => christmasWorld(o),
  venice: veniceWorld,
  amazon: amazonWorld,
  iceriver: (o) => christmasWorld({ ...o, water: 'ice' }),
}
const SANTA = new Set(['christmas', 'iceriver'])

export function webglAvailable() {
  try {
    const c = document.createElement('canvas')
    return !!c.getContext('webgl2')
  } catch {
    return false
  }
}

function disposeTree(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose()
    if (o.material && !Array.isArray(o.material) && o.material.map && o.material.map.isCanvasTexture) o.material.map.dispose()
  })
}

export function createRenderer3D(canvas, quality = 'high') {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false })
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const post = new Post(renderer, quality)
  const camera = new THREE.PerspectiveCamera(60, 2, 0.3, 3200)
  const sim = { cars: new Map(), smoke: null, sparks: null, skids: [], camX: null, startAt: null, goFired: false, t: 0, shake: 0 }

  let theme = null
  let world = null
  let scene = null
  let sky = null
  let terrain = null
  let sun = null
  let hemi = null
  let drift = null
  let look = null
  const sunColor = new THREE.Color()
  const vehicles = new Map() // player id → { key, v, tag, diamonds, vapor, lastWing }
  const smoke = new Particles(quality === 'high' ? 2400 : 1200, false)
  const glowP = new Particles(quality === 'high' ? 2400 : 1000, true)
  let size = [0, 0]
  const camPos = new THREE.Vector3(0, 3, START_Z + 12)
  const camLook = new THREE.Vector3(0, 1, START_Z - 10)
  const camOff = new THREE.Vector3(0, 3, 10)
  let goBurst = false
  let lastStart = null
  // shaders compile in the background (KHR_parallel_shader_compile) before the first frame is drawn;
  // compiling them inside the first frame froze the whole page for seconds
  let ready = false
  let warming = false

  function build(newTheme) {
    if (scene) {
      for (const v of vehicles.values()) scene.remove(v.v.group)
      disposeTree(scene)
      terrain?.dispose()
      sky?.dispose()
    }
    vehicles.clear()
    ready = false
    warming = false
    theme = newTheme
    look = LOOK3D[theme] || LOOK3D.f1
    scene = new THREE.Scene()
    terrain = createTerrain(theme, quality)
    scene.add(terrain.group)
    sky = createSky(renderer, look)
    scene.add(sky.group)
    scene.environment = sky.envMap
    scene.environmentIntensity = look.env
    sunColor.set(look.sun.color)
    sun = new THREE.DirectionalLight(sunColor, look.sun.intensity)
    sun.castShadow = true
    const res = quality === 'high' ? 2048 : 1024
    sun.shadow.mapSize.set(res, res)
    sun.shadow.radius = quality === 'high' ? 5 : 2
    sun.shadow.blurSamples = 12
    sun.shadow.bias = -0.0004
    sun.shadow.normalBias = 0.04
    const c = sun.shadow.camera
    c.left = -55
    c.right = 55
    c.top = 55
    c.bottom = -55
    c.near = 1
    c.far = 600
    scene.add(sun, sun.target)
    hemi = new THREE.HemisphereLight(look.night ? '#40507a' : '#bcd4ff', look.night ? '#101418' : '#5a5040', look.night ? 0.5 : 0.35)
    scene.add(hemi)
    world = WORLDS[theme]({ heightAt: terrain.heightAt, quality })
    scene.add(world.group)
    scene.add(smoke.points, glowP.points)
    drift = SANTA.has(theme) ? new Drift(quality === 'high' ? 9000 : 4000, 'snow') : theme === 'forest' || theme === 'amazon' ? new Drift(1500, 'pollen') : null
    if (drift) scene.add(drift.points)
    SHARED.uWaterY.value = WATER_THEMES.has(theme) ? 0 : -100
    SHARED.uSunDir.value.copy(sky.sunDir)
    SHARED.uSunColor.value.copy(sunColor).multiplyScalar(look.night ? 0.6 : 1)
    SHARED.uSkyColor.value.set(look.fog.fogColor)
    if (typeof window !== 'undefined' && window.__postDebug !== undefined) window.__r3d = { scene, terrain, world, camera, THREE, sim, post, renderer }
  }

  function vehicleFor(p, c) {
    const key = `${c.def.id}:${theme}:${p.name}:${p.id === myIdRef.id}`
    let entry = vehicles.get(p.id)
    if (entry && entry.key === key) return entry
    if (entry) {
      scene.remove(entry.v.group)
      disposeTree(entry.v.group)
    }
    const v = buildVehicle(c.def)
    if ((SANTA.has(theme) || v.sleigh) && v.head) {
      const cap = santaCap(v.sleigh ? 0.17 : 0.15)
      cap.position.y = 0.1
      v.head.add(cap)
      v.cap = cap
    }
    const tag = nameTag(p.name, p.id === myIdRef.id)
    tag.position.y = (v.sleigh ? 2.6 : 2.2) + 0.2
    v.group.add(tag)
    const diamonds = v.diamonds ? v.exhausts.map((e) => {
      const d = shockDiamonds(v.def.type === 'hydroplane' ? 2.6 : 1.7, v.def.type === 'hydroplane' ? 0.22 : 0.1)
      d.position.copy(e)
      v.group.add(d)
      return d
    }) : []
    const vapor = vaporCone(v.vapor.len, v.vapor.radius)
    vapor.position.set(0, v.vapor.y, 0)
    v.group.add(vapor)
    scene.add(v.group)
    entry = { key, v, tag, diamonds, vapor, wing: 0 }
    vehicles.set(p.id, entry)
    return entry
  }
  const myIdRef = { id: null }

  const tmp = new THREE.Vector3()
  const tmp2 = new THREE.Vector3()

  function render(_scene2d, room, myId, now, dt, w, h, dpr) {
    myIdRef.id = myId
    dt = Math.max(0, Math.min(0.05, dt || 0))
    const themeKey = room.theme || 'f1'
    if (themeKey !== theme) build(themeKey)
    stepRace(sim, room, myId, now, dt)
    // keep the 2D scene object (used by the sound) in sync with this simulation
    if (_scene2d) {
      _scene2d.cars = sim.cars
      _scene2d.camX = sim.camX
      _scene2d.t = sim.t
    }
    const t = sim.t
    const started = !!room.startAt && now >= room.startAt
    if (room.startAt !== lastStart) {
      lastStart = room.startAt
      goBurst = false
    }
    const water = WATER_THEMES.has(theme)
    const onIce = theme === 'iceriver'

    const pr = Math.min(dpr, quality === 'high' ? 1.5 : 1) * (quality === 'high' ? 1 : 0.85)
    const W = Math.max(1, Math.round(w * pr))
    const H = Math.max(1, Math.round(h * pr))
    if (size[0] !== W || size[1] !== H) {
      size = [W, H]
      renderer.setPixelRatio(1)
      renderer.setSize(W, H, false)
      post.setSize(W, H)
      camera.aspect = w / h
    }

    // vehicles
    let mine = null
    const seen = new Set()
    room.players.forEach((p) => {
      const c = sim.cars.get(p.id)
      if (!c) return
      seen.add(p.id)
      const e = vehicleFor(p, c)
      const v = e.v
      const sp = c.speed * SCALE
      const g = v.group
      const z = toZ(c.x)
      let y = 0
      let pitch = Math.max(-0.05, Math.min(0.05, c.accel * 0.003))
      let roll = 0
      if (v.boat) {
        y = Math.sin(t * 1.7 + c.lane * 1.3) * 0.06 - 0.05
        pitch += Math.min(1, sp / 40) * 0.09 + Math.sin(t * 2.1 + c.lane) * 0.015
        roll = Math.sin(t * 1.3 + c.lane * 2) * 0.02
      } else if (v.sleigh && water && !onIce) {
        y = 0.7 + Math.sin(t * 2 + c.lane) * 0.12
      } else if (!v.sleigh) {
        y = Math.abs(Math.sin(t * 23 + c.lane)) * 0.004 * Math.min(1, sp / 10)
      }
      g.position.set(laneX(c.lane), y, z)
      g.rotation.set(pitch, 0, roll)
      animateVehicle(v, { speed: sp, accel: c.accel, t, dt, brake: c.accel < -3, cap: !!v.cap })
      if (p.id === myId) mine = { c, e, sp }

      // particles from this vehicle
      const L = carLength(c.def)
      const fast = Math.min(1, sp / 40)
      const rearZ = z + L / 2
      const X = laneX(c.lane)
      if (v.sleigh) {
        if (sp > 3 && Math.random() < 0.7) glowP.emit(X + (Math.random() - 0.5), y + 0.4 + Math.random() * 0.6, rearZ - 2.5, { vx: 0, vy: 0.3, vz: 2, size: 0.12, grow: -0.5, life: 0.9, alpha: 0.9, color: [3, 2.2, 0.8], spread: 0.6, drag: 1.5 })
      } else if (v.boat) {
        if (sp > 2) {
          const n = 1 + Math.floor(fast * 4)
          for (let k = 0; k < n; k++) {
            if (onIce) smoke.emit(X + (Math.random() - 0.5) * 1.6, 0.1, rearZ, { vz: 3 + fast * 6, vy: 0.4, size: 0.4, grow: 1.5, life: 0.7, alpha: 0.35, color: [0.85, 0.9, 1], spread: 0.8 })
            else {
              const rooster = c.def.type === 'jetski' || c.def.type === 'hydroplane'
              smoke.emit(X + (Math.random() - 0.5) * 1.4, 0.15, rearZ, { vz: 4 + fast * 8, vy: (rooster ? 3.5 : 1.2) + fast * (rooster ? 4 : 1.5), g: 9, size: 0.35 + fast * 0.5, grow: 1.6, life: 0.7 + fast * 0.4, alpha: 0.55, color: [0.92, 0.95, 0.98], spread: 0.7, drag: 0.8 })
            }
          }
          // bow spray
          if (!onIce && Math.random() < fast) smoke.emit(X + (Math.random() < 0.5 ? -1 : 1) * 0.9, 0.2, z - L / 2 + 0.8, { vx: (Math.random() - 0.5) * 3, vy: 1.6, vz: sp * 0.5, g: 9, size: 0.3, grow: 1, life: 0.5, alpha: 0.5, color: [0.95, 0.97, 1] })
        }
      } else {
        for (const ex of v.exhausts.slice(0, 2)) {
          if (Math.random() < 0.35 + fast * 0.5) {
            const k = look.night ? 0.35 : 0.65
            smoke.emit(X + ex.x, ex.y + y, z + ex.z, { vz: 2 + fast * 5, vy: 0.4, size: 0.25 + fast * 0.4, grow: 2 + fast * 2, life: 0.9 + fast, alpha: 0.18 + fast * 0.12, color: [k, k, k * 1.02], drag: 1.2 })
          }
        }
        if ((c.def.type === 'formula' || c.def.type === 'super') && sp > 25 && Math.random() < dt * 14) {
          for (let k = 0; k < 6; k++) glowP.emit(X + (Math.random() - 0.5) * 0.8, 0.05, z + 0.5, { vx: (Math.random() - 0.5) * 3, vy: 1 + Math.random() * 2, vz: sp * 0.7, g: 12, size: 0.06, grow: -0.6, life: 0.35, alpha: 1, color: [4, 2.4, 0.8], drag: 0.2 })
        }
      }
      // GO: tyre smoke / spray burst
      if (started && !goBurst) {
        for (let k = 0; k < 18; k++) {
          if (water && !onIce) smoke.emit(X + (Math.random() - 0.5) * 2, 0.2, rearZ, { vz: 4, vy: 3, g: 8, size: 0.6, grow: 1.5, life: 1, alpha: 0.5, color: [0.95, 0.97, 1], spread: 1.2 })
          else if (!v.sleigh) smoke.emit(X + (Math.random() < 0.5 ? -0.8 : 0.8), 0.2, rearZ - 0.5, { vz: 3, vy: 0.8, size: 0.6, grow: 2, life: 1.6, alpha: 0.26, color: [0.82, 0.82, 0.84], spread: 1 })
        }
      }
      // wingtip vortices: spiralling condensation trails at speed
      if (v.wingtips.length && sp > 14) {
        e.wing += dt * (10 + sp)
        while (e.wing >= 1) {
          e.wing -= 1
          for (const wt of v.wingtips) {
            tmp.copy(wt)
            g.localToWorld(tmp)
            const dir = wt.x > 0 ? 1 : -1
            glowP.emit(tmp.x, tmp.y, tmp.z, { vz: 0.5, size: 0.07, grow: 1.4, life: 0.6 + fast * 0.5, alpha: 0.35 * Math.min(1, (sp - 14) / 16), color: [0.9, 0.95, 1.1], swirl: [tmp.x, tmp.y, Math.random() * 6.28, dir * 14] })
          }
        }
      }
      // shock diamonds and vapor cone intensities
      const flick = 0.85 + Math.random() * 0.15
      const dI = Math.max(0, Math.min(1, (sp - 10) / 25)) * (c.accel > -1 ? 1 : 0.4) * flick
      for (const d of e.diamonds) {
        d.material.uniforms.uI.value = dI
        d.material.uniforms.uT.value = t
        d.visible = dI > 0.02
      }
      const vI = Math.max(0, Math.min(1, (sp - 28) / 14)) * v.vapor.strength * 0.5
      e.vapor.material.uniforms.uI.value = vI
      e.vapor.material.uniforms.uT.value = t
      e.vapor.visible = vI > 0.01
    })
    for (const [id, e] of vehicles) {
      if (!seen.has(id)) {
        scene.remove(e.v.group)
        disposeTree(e.v.group)
        vehicles.delete(id)
      }
    }
    if (started) goBurst = true

    // chimney smoke near the camera
    if (world.smokeSources) {
      for (const s of world.smokeSources) {
        if (Math.abs(s.z - camPos.z) > 250 || Math.random() > dt * 6) continue
        smoke.emit(s.x, s.y, s.z, { vx: 0.6, vy: 1.2, size: 0.6, grow: 4, life: 4, alpha: 0.25, color: look.night ? [0.4, 0.45, 0.55] : [0.75, 0.75, 0.78], spread: 0.3, drag: 0.3 })
      }
    }
    smoke.update(dt)
    glowP.update(dt)

    // chase camera
    const target = mine ? mine.e.v.group.position : tmp2.set(0, 0, START_Z)
    const L = mine ? carLength(mine.c.def) : 4.5
    const back = 4.5 + L * 0.95
    const height = 1.9 + L * 0.28
    const left = room.startAt ? (room.startAt - now) / 1000 : 99
    let orbit = 0
    if (!started) orbit = left > 4 ? 0.9 + Math.sin(t * 0.3) * 0.25 : 0.9 * Math.max(0, (left - 0.6) / 3.4) ** 2
    // the camera is locked to the car; only its offset (orbit, height) is smoothed, so a fast car never escapes
    const want = tmp.set(Math.sin(orbit) * back * 1.3, height + orbit * 0.6, Math.cos(orbit) * back * (orbit ? 1.3 : 1))
    const k = 1 - Math.exp(-dt * (started ? 5 : 2.5))
    camOff.lerp(want, k)
    camPos.copy(target).add(camOff)
    const lookAt = tmp2.set(target.x * 0.75, target.y + 1.1, target.z - 14)
    camLook.copy(lookAt)
    const speedFx = mine ? Math.min(1, mine.sp / 45) : 0
    sim.shake = started && left > -1.2 ? 1 + left : 0
    const shake = Math.max(0, sim.shake) * 0.05 + speedFx * 0.012
    camera.position.copy(camPos).add(tmp.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0))
    camera.fov = 58 + speedFx * 14
    camera.updateProjectionMatrix()
    camera.lookAt(camLook)
    camera.updateMatrixWorld()

    // sun follows the action so shadows stay sharp near the cars
    {
      // move the shadow camera in whole shadow-map texels, so shadow edges don't crawl as the car drives
      const texel = 110 / sun.shadow.mapSize.x
      const f = sky.sunDir
      const r = tmp.set(0, 1, 0).cross(f).normalize()
      const u = tmp2.copy(f).cross(r).normalize()
      const px = target.x
      const pz = target.z - 18
      const a = Math.round((px * r.x + pz * r.z) / texel) * texel
      const b = Math.round((px * u.x + pz * u.z) / texel) * texel
      const c0 = px * f.x + pz * f.z
      sun.target.position.set(r.x * a + u.x * b + f.x * c0, r.y * a + u.y * b + f.y * c0, r.z * a + u.z * b + f.z * c0)
    }
    sun.position.copy(sun.target.position).addScaledVector(sky.sunDir, 220)
    sun.target.updateMatrixWorld()

    SHARED.uTime.value = t
    terrain.update(camera.position)
    sky.update(t, camera.position)
    world.update(t, { now, startAt: room.startAt, started }, camera.position)
    if (drift) drift.update(t, camera.position, H, camera.fov)
    smoke.setScale(H, camera.fov)
    glowP.setScale(H, camera.fov)

    if (!ready) {
      if (!warming) {
        warming = true
        // include effects that start hidden (vapor cone, shock diamonds…), so they don't compile mid-race
        const hidden = []
        scene.traverse((o) => {
          if (!o.visible) {
            hidden.push(o)
            o.visible = true
          }
        })
        let job
        try {
          job = renderer.compileAsync ? renderer.compileAsync(scene, camera) : Promise.resolve(renderer.compile(scene, camera))
        } catch (err) {
          job = Promise.reject(err)
        }
        for (const o of hidden) o.visible = false
        const builtFor = scene
        const done = () => {
          if (scene === builtFor) ready = true
        }
        job.then(done, done)
      }
      return false
    }
    post.render(scene, camera, look.fog, t, sky.sunDir, sunColor)
    return true
  }

  return {
    render,
    quality,
    dispose() {
      if (scene) disposeTree(scene)
      terrain?.dispose()
      sky?.dispose()
      smoke.dispose()
      glowP.dispose()
      post.dispose()
      clearMaterialCache()
      renderer.dispose()
      // release the GPU context now: browsers keep only ~16 alive and silently kill the oldest, blanking a canvas
      if (!renderer.getContext().isContextLost()) renderer.forceContextLoss()
    },
  }
}
