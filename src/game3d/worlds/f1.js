import * as THREE from 'three'
import { glow, pbr, solid } from '../materials.js'
import { hash } from '../noise.js'
import { canvasTex } from '../textures.js'
import { FINISH_Z, ROAD_HALF, START_Z, toZ } from '../space.js'
import { boardTex, instanced, LEN, MIDZ, mergeColored, road, scatter, startLights } from './common.js'
import { PIT, STANDS } from '../../game/world.js'

const BOARDS = [['TYPE RUSH', '#e10600', '#ffffff'], ['FAST FINGERS', '#101418', '#ffd400'], ['QWERTY', '#ffffff', '#101418'], ['WPM', '#0a4cd6', '#ffffff'], ['SPEED', '#ffd400', '#101418']]

/** F1 circuit: kerbs, gravel, tyre walls, grandstands with a crowd, pit garages, start lights. */
export function f1World({ heightAt }) {
  const group = new THREE.Group()
  road(group, { tint: '#d8d8dc' })

  // red / white kerbs
  const kerbs = []
  for (let z = START_Z + 150; z > FINISH_Z - 200; z -= 1.6) {
    const red = Math.round(z / 1.6) % 2 === 0
    for (const sx of [-1, 1]) kerbs.push({ x: sx * (ROAD_HALF + 0.55), y: 0.04, z, color: red ? '#d01818' : '#f2f2f2' })
  }
  group.add(instanced(new THREE.BoxGeometry(1.1, 0.08, 1.6), solid('#ffffff', { roughness: 0.55, rim: 0.1 }), kerbs, { shadow: false }))

  // tyre barriers and debris fence
  const tyres = []
  for (let z = START_Z + 150; z > FINISH_Z - 200; z -= 0.9) {
    for (const sx of [-1, 1]) for (let row = 0; row < 3; row++) tyres.push({ x: sx * 27, y: 0.18 + row * 0.32, z, rx: Math.PI / 2, color: row === 1 ? (Math.round(z) % 8 < 4 ? '#c81e1e' : '#f0f0f0') : '#18191c' })
  }
  group.add(instanced(new THREE.TorusGeometry(0.34, 0.15, 8, 14), solid('#ffffff', { roughness: 0.9 }), tyres))
  const fencePosts = scatter({ step: 4, x0: 28, x1: 28, jitter: 0, seed: 3 })
  group.add(instanced(new THREE.CylinderGeometry(0.06, 0.06, 4.2, 6).translate(0, 2.1, 0), solid('#9aa1aa', { metalness: 0.8, roughness: 0.4 }), fencePosts))
  const mesh = canvasTex(64, 64, (g) => {
    g.strokeStyle = 'rgba(200,205,210,0.9)'
    g.lineWidth = 2
    for (let i = -64; i < 128; i += 8) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.stroke()
      g.beginPath(); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke()
    }
  })
  mesh.wrapS = mesh.wrapT = THREE.RepeatWrapping
  mesh.repeat.set(LEN / 3, 2)
  for (const sx of [-1, 1]) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(LEN, 4.2), new THREE.MeshStandardMaterial({ map: mesh, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.4 }))
    f.rotation.y = Math.PI / 2
    f.position.set(sx * 28, 2.1, MIDZ)
    group.add(f)
  }

  // advertising boards along the wall
  BOARDS.forEach(([t, bg, fg], i) => {
    const tex = boardTex(t, bg, fg)
    const list = scatter({ step: 60, x0: 26.3, x1: 26.3, jitter: 0, seed: 20 + i, z0: START_Z + 140 - i * 12 })
    group.add(instanced(new THREE.PlaneGeometry(9, 1.1), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }), list.map((o) => ({ ...o, y: 1.4, ry: o.side > 0 ? -Math.PI / 2 : Math.PI / 2 })), { shadow: false }))
  })

  // grandstands with a crowd (crowd sways in update)
  const crowdList = []
  const standParts = []
  for (const [a, b] of STANDS) {
    const z0 = toZ(a)
    const z1 = toZ(b)
    const len = Math.abs(z1 - z0)
    const zc = (z0 + z1) / 2
    for (const sx of [1]) {
      const g = new THREE.Group()
      for (let step = 0; step < 9; step++) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.0 + step * 0.9, len), pbr('cobble', { color: '#9aa3ad', repeat: 1 }))
        s.position.set(sx * (32 + step * 2), (1.0 + step * 0.9) / 2, zc)
        s.castShadow = s.receiveShadow = true
        g.add(s)
        for (let z = zc - len / 2 + 0.6; z < zc + len / 2; z += 0.75) {
          if (hash(z * 7 + step, 4) < 0.18) continue
          crowdList.push({ x: sx * (31.6 + step * 2) + (hash(z, step) - 0.5) * 0.4, y: 1.0 + step * 0.9 + 0.45, z, color: ['#e10600', '#ffd400', '#1e3a8a', '#ffffff', '#16a34a', '#f97316', '#111111'][Math.floor(hash(z, step + 9) * 7)] })
        }
      }
      // roof on columns
      const roof = new THREE.Mesh(new THREE.BoxGeometry(22, 0.4, len + 4), solid('#e8eaee', { roughness: 0.4, metalness: 0.3 }))
      roof.position.set(sx * 41, 13, zc)
      roof.rotation.z = sx * 0.08
      roof.castShadow = true
      g.add(roof)
      for (let z = zc - len / 2; z <= zc + len / 2; z += 24) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 13), solid('#c9ccd2', { metalness: 0.7, roughness: 0.3 }))
        col.position.set(sx * 50, 6.5, z)
        col.castShadow = true
        g.add(col)
      }
      standParts.push(g)
      group.add(g)
    }
  }
  const crowd = instanced(mergeColored([[new THREE.CapsuleGeometry(0.2, 0.45, 3, 6), new THREE.Color('#ffffff')], [new THREE.SphereGeometry(0.15, 8, 6).translate(0, 0.48, 0), new THREE.Color('#e3b08a')]]),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), crowdList, { shadow: false })
  group.add(crowd)

  // pit building and garages on the left
  for (const [a, b] of PIT) {
    const z0 = toZ(a)
    const z1 = toZ(b)
    const len = Math.abs(z1 - z0)
    const zc = (z0 + z1) / 2
    const bld = new THREE.Mesh(new THREE.BoxGeometry(14, 9, len), pbr('plaster', { color: '#dfe3e8' }))
    bld.position.set(-40, 4.5, zc)
    bld.castShadow = bld.receiveShadow = true
    group.add(bld)
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3, len - 4), new THREE.MeshPhysicalMaterial({ color: '#0d1a26', metalness: 0.3, roughness: 0.05, clearcoat: 1 }))
    glass.position.set(-32.9, 6.5, zc)
    group.add(glass)
    const doors = []
    const glowL = []
    for (let z = zc - len / 2 + 6; z < zc + len / 2 - 4; z += 9) {
      doors.push({ x: -32.95, y: 2.2, z, color: ['#e10600', '#0a4cd6', '#16a34a', '#f97316', '#111111', '#e5e7eb'][Math.floor(hash(z, 1) * 6)] })
      glowL.push({ x: -32.9, y: 4.1, z })
    }
    group.add(instanced(new THREE.BoxGeometry(0.3, 4.2, 7.4), solid('#ffffff', { roughness: 0.4 }), doors))
    group.add(instanced(new THREE.BoxGeometry(0.1, 0.12, 7.0), glow('#ffffff', 3), glowL, { shadow: false }))
    // pit wall
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.1, len), solid('#f2f2f2', { roughness: 0.6 }))
    wall.position.set(-18, 0.55, zc)
    wall.castShadow = true
    group.add(wall)
  }

  // floodlight towers and distant trees
  const towers = scatter({ step: 140, x0: 60, x1: 60, jitter: 0, seed: 8 })
  group.add(instanced(new THREE.CylinderGeometry(0.3, 0.5, 30, 8).translate(0, 15, 0), solid('#b8bdc4', { metalness: 0.7, roughness: 0.35 }), towers))
  group.add(instanced(new THREE.BoxGeometry(4, 2, 0.6).translate(0, 30.5, 0), glow('#fff6e0', 2.5), towers, { shadow: false }))
  const trees = scatter({ step: 9, x0: 62, x1: 160, seed: 12 }).map((o) => ({ ...o, y: heightAt(o.x, o.z) - 0.3, s: 0.8 + o.r * 0.9 }))
  const treeGeo = mergeColored([[new THREE.CylinderGeometry(0.2, 0.3, 3, 6).translate(0, 1.5, 0), new THREE.Color('#4a3322')], [new THREE.IcosahedronGeometry(2.4, 1).translate(0, 4.2, 0), new THREE.Color('#3d6b2a')]])
  group.add(instanced(treeGeo, solid('#ffffff', { vertexColors: true, roughness: 0.9, sss: 0.5, sssColor: '#a8ff60', flat: true }), trees))

  const lights = startLights(group, START_Z - 1, { banner: boardTex('TYPE RUSH GRAND PRIX', '#e10600', '#ffffff') })
  startLights(group, FINISH_Z - 1, { banner: boardTex('FINISH', '#101418', '#ffffff') })

  return {
    group,
    update(t, race) {
      lights(race.now, race.startAt)
      // crowd jumps when the race is on
      crowd.position.y = race.started ? Math.abs(Math.sin(t * 6)) * 0.08 : 0
    },
  }
}
