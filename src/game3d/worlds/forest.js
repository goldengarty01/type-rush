import * as THREE from 'three'
import { glow, pbr, solid } from '../materials.js'
import { hash } from '../noise.js'
import { canvasTex } from '../textures.js'
import { FINISH_Z, ROAD_HALF, START_Z } from '../space.js'
import { animateAnimal, buildAnimal } from './animals.js'
import { boardTex, instanced, pineGeometry, road, scatter, startLights } from './common.js'

/** Mountain forest: pines on eroded mountains, a log cabin, rocks, ferns and walking animals. */
export function forestWorld({ heightAt, snow = false }) {
  const group = new THREE.Group()
  road(group, { tint: '#c9c9c9' })

  const needles = solid('#ffffff', { vertexColors: true, roughness: 0.85, sss: 0.55, sssColor: snow ? '#d8e8ff' : '#9cff6a', flat: true, rim: 0.2 })
  const near = scatter({ step: 5, x0: 14, x1: 60, seed: 31 }).map((o) => ({ ...o, y: heightAt(o.x, o.z) - 0.2, s: 0.9 + o.r * 1.1, ry: o.r2 * 6 }))
  const far = scatter({ step: 9, x0: 60, x1: 240, seed: 33 })
    .map((o) => ({ ...o, y: heightAt(o.x, o.z) - 0.3, s: 1.1 + o.r * 1.4, ry: o.r2 * 6 }))
    .filter((o) => o.y < (snow ? 90 : 130)) // treeline
  group.add(instanced(pineGeometry(snow), needles, near))
  group.add(instanced(pineGeometry(snow), needles, far, { shadow: false }))

  // rocks and ferns along the verge
  const rocks = scatter({ step: 14, x0: 11, x1: 22, seed: 41 }).map((o) => ({ ...o, y: heightAt(o.x, o.z) + 0.1, s: 0.4 + o.r * 1.1, ry: o.r2 * 6, sy: 0.6 + o.r * 0.4 }))
  group.add(instanced(new THREE.DodecahedronGeometry(1, 1), pbr('rock', { normal: 1.5, rim: 0.2 }), rocks))
  if (!snow) {
    const ferns = scatter({ step: 3, x0: 10.5, x1: 16, seed: 43 }).map((o) => ({ ...o, y: heightAt(o.x, o.z), s: 0.5 + o.r * 0.6, ry: o.r2 * 6 }))
    const fernGeo = new THREE.ConeGeometry(0.9, 0.7, 7, 1, true)
    group.add(instanced(fernGeo, solid('#4f7f2a', { roughness: 0.8, sss: 0.8, sssColor: '#b8ff70', side: THREE.DoubleSide, flat: true }), ferns, { shadow: false }))
  }

  // wooden guard rail
  const posts = scatter({ step: 4, x0: ROAD_HALF + 1.4, x1: ROAD_HALF + 1.4, jitter: 0, seed: 2 })
  group.add(instanced(new THREE.BoxGeometry(0.2, 1.0, 0.2).translate(0, 0.5, 0), pbr('wood', { roughness: 0.8 }), posts))
  for (const sx of [-1, 1]) {
    const geo = new THREE.BoxGeometry(0.12, 0.28, START_Z - FINISH_Z + 400)
    const rail = new THREE.Mesh(geo, pbr('wood', { roughness: 0.8 }))
    rail.position.set(sx * (ROAD_HALF + 1.3), 0.8, (START_Z + FINISH_Z) / 2)
    rail.castShadow = true
    group.add(rail)
  }

  // log cabins with smoking chimneys and lit windows
  const cabins = []
  for (let z = START_Z - 120; z > FINISH_Z; z -= 420) cabins.push({ x: -34, z })
  for (const c of cabins) {
    const g = new THREE.Group()
    g.position.set(c.x, heightAt(c.x, c.z), c.z)
    const logs = new THREE.Mesh(new THREE.BoxGeometry(7, 3.2, 9), pbr('bark', { roughness: 0.95, repeat: 1 }))
    logs.position.y = 1.6
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 5.6, 2.6, 4, 1), solid(snow ? '#f2f6ff' : '#5a3a24', { roughness: 0.9, sss: snow ? 0.4 : 0 }))
    roof.rotation.y = Math.PI / 4
    roof.scale.set(1, 1, 1.5)
    roof.position.y = 4.4
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.4, 0.8), pbr('rock'))
    chim.position.set(1.8, 5, 2)
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1), glow('#ffc070', 3))
    win.position.set(3.51, 1.8, 0)
    win.rotation.y = Math.PI / 2
    g.add(logs, roof, chim, win)
    g.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true))
    g.userData.chimney = new THREE.Vector3(c.x + 1.8, g.position.y + 6.3, c.z + 2)
    group.add(g)
    c.group = g
  }

  // deer-crossing signs
  const sign = canvasTex(128, 128, (g) => {
    g.fillStyle = '#f4c20d'
    g.beginPath()
    g.moveTo(64, 4); g.lineTo(124, 64); g.lineTo(64, 124); g.lineTo(4, 64)
    g.fill()
    g.strokeStyle = '#111'
    g.lineWidth = 6
    g.stroke()
    g.fillStyle = '#111'
    g.font = 'bold 54px system-ui'
    g.textAlign = 'center'
    g.fillText('🦌', 64, 84)
  })
  const signs = scatter({ step: 260, x0: ROAD_HALF + 2.5, x1: ROAD_HALF + 2.5, jitter: 0, seed: 5, sides: [1] })
  group.add(instanced(new THREE.CylinderGeometry(0.05, 0.05, 2.4).translate(0, 1.2, 0), solid('#888', { metalness: 0.8 }), signs))
  group.add(instanced(new THREE.PlaneGeometry(1.1, 1.1).translate(0, 2.6, 0), new THREE.MeshStandardMaterial({ map: sign, side: THREE.DoubleSide }), signs))

  // animals: a small pool reused around the camera
  const kinds = snow ? [] : ['deer', 'bear', 'tiger', 'deer', 'tiger', 'deer', 'bear', 'deer']
  const pool = kinds.map((k, i) => {
    const a = buildAnimal(k, i)
    a.visible = false
    group.add(a)
    return a
  })
  const SLOT = 55

  const lights = startLights(group, START_Z - 1, { banner: boardTex('WILD FOREST', '#1f4a2a', '#ffffff'), color: '#3a2a1c' })
  startLights(group, FINISH_Z - 1, { banner: boardTex('FINISH', '#1f4a2a', '#ffffff'), color: '#3a2a1c' })

  return {
    group,
    smokeSources: cabins.map((c) => c.group.userData.chimney),
    update(t, race, cam) {
      lights(race.now, race.startAt)
      if (!pool.length) return
      const base = Math.floor(cam.z / SLOT)
      pool.forEach((a, i) => {
        const slot = base - i + 2
        const side = hash(slot, 3) < 0.5 ? -1 : 1
        const x0 = side * (13 + hash(slot, 4) * 9)
        const z0 = slot * SLOT
        if (a.userData.slot !== slot) {
          a.userData.slot = slot
          a.userData.x0 = x0
          a.userData.z0 = z0
          a.userData.range = 16 + hash(slot, 5) * 14
          a.userData.phase = hash(slot, 6) * 20
          a.userData.y0 = heightAt(x0, z0) - 0.05
        }
        a.visible = true
        animateAnimal(a, t)
      })
    },
  }
}

