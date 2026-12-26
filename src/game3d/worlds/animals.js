import * as THREE from 'three'
import { solid } from '../materials.js'
import { canvasTex } from '../textures.js'

// Low-poly walking animals for the forest: deer, bear and tiger.

let tigerTex = null
function tigerSkin() {
  if (!tigerTex) {
    tigerTex = canvasTex(256, 64, (g, w, h) => {
      g.fillStyle = '#e8893a'
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#f4e0c0'
      g.fillRect(0, h * 0.75, w, h * 0.25)
      g.fillStyle = '#1a120c'
      for (let x = 6; x < w; x += 14 + (x % 7)) {
        g.beginPath()
        g.moveTo(x, 0)
        g.quadraticCurveTo(x + 6, h * 0.35, x - 2, h * 0.7)
        g.lineTo(x + 4, h * 0.7)
        g.quadraticCurveTo(x + 10, h * 0.35, x + 5, 0)
        g.fill()
      }
    })
  }
  return tigerTex
}

const SPECS = {
  deer: { color: '#a87148', body: [0.28, 0.8], legLen: 0.85, neck: 0.55, headY: 1.75, speed: 1.4, stride: 1.4 },
  bear: { color: '#4a3220', body: [0.5, 0.9], legLen: 0.6, neck: 0.25, headY: 1.25, speed: 0.9, stride: 1.1 },
  tiger: { color: '#e8893a', body: [0.36, 1.1], legLen: 0.6, neck: 0.2, headY: 1.05, speed: 1.8, stride: 1.7 },
}

export function buildAnimal(kind, seed = 0) {
  const s = SPECS[kind]
  const g = new THREE.Group()
  const furOpts = { roughness: 0.95, sss: 0.35, sssColor: kind === 'bear' ? '#80503a' : '#ffb070' }
  const fur = kind === 'tiger' ? new THREE.MeshStandardMaterial({ map: tigerSkin(), roughness: 0.9 }) : solid(s.color, furOpts)
  const dark = solid(kind === 'tiger' ? '#2a1a10' : '#2e2016', { roughness: 0.9 })
  const legTop = s.legLen + 0.05
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(s.body[0], s.body[1], 6, 14), fur)
  body.rotation.x = Math.PI / 2
  body.position.y = legTop + s.body[0] * 0.6
  g.add(body)
  const headG = new THREE.Group()
  headG.position.set(0, s.headY, -(s.body[1] / 2 + s.body[0] + s.neck * 0.4))
  if (s.neck > 0.3) {
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, s.neck), fur)
    neck.position.set(0, -s.neck * 0.45, 0.12)
    neck.rotation.x = -0.5
    headG.add(neck)
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(kind === 'bear' ? 0.3 : 0.18, 14, 10), fur)
  head.scale.set(1, 0.95, 1.25)
  headG.add(head)
  const snout = new THREE.Mesh(new THREE.SphereGeometry(kind === 'bear' ? 0.14 : 0.1, 10, 8), kind === 'bear' ? solid('#6b4a32') : fur)
  snout.position.set(0, -0.05, -0.2)
  headG.add(snout)
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(kind === 'bear' ? 0.09 : 0.06, 8, 6), fur)
    ear.position.set(sx * 0.13, 0.16, 0.05)
    headG.add(ear)
    if (kind === 'deer' && seed % 2 === 0) {
      const ant = new THREE.Group()
      ant.position.set(sx * 0.08, 0.15, 0)
      for (let k = 0; k < 3; k++) {
        const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.32 - k * 0.06), solid('#d9c39a'))
        tine.position.set(sx * (0.06 + k * 0.05), 0.15 + k * 0.1, -0.02 * k)
        tine.rotation.z = -sx * (0.4 + k * 0.25)
        ant.add(tine)
      }
      headG.add(ant)
    }
  }
  g.add(headG)
  if (kind === 'tiger') {
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.9), fur)
    tail.position.set(0, legTop + 0.2, s.body[1] / 2 + s.body[0] + 0.3)
    tail.rotation.x = 1.0
    g.add(tail)
    g.userData.tail = tail
  }
  const legs = []
  const hx = s.body[0] * 0.65
  const hz = s.body[1] / 2
  for (const [lx, lz] of [[-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz]]) {
    const pivot = new THREE.Group()
    pivot.position.set(lx, legTop, lz)
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(kind === 'bear' ? 0.11 : 0.05, kind === 'bear' ? 0.1 : 0.035, s.legLen), kind === 'deer' ? dark : fur)
    leg.position.y = -s.legLen / 2
    pivot.add(leg)
    g.add(pivot)
    legs.push(pivot)
  }
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true
      o.receiveShadow = true
    }
  })
  g.userData = { ...g.userData, legs, headG, spec: s, kind }
  return g
}

/** Walk back and forth along the treeline; deer stop to graze. */
export function animateAnimal(a, t) {
  const { legs, headG, spec, kind, x0, z0, range, phase } = a.userData
  const cycle = 10
  const local = t + phase
  const grazing = kind === 'deer' && local % cycle > 6
  const walkT = kind === 'deer' ? Math.floor(local / cycle) * 6 + Math.min(local % cycle, 6) : local
  const d = walkT * spec.speed
  const u = d % (range * 2)
  const out = u < range
  const off = out ? u : range * 2 - u
  a.position.z = z0 - off
  a.position.x = x0
  a.rotation.y = out ? 0 : Math.PI
  const ph = grazing ? 0 : (d / spec.stride) * Math.PI * 2
  const amp = grazing ? 0 : 0.55
  legs[0].rotation.x = Math.sin(ph) * amp
  legs[3].rotation.x = Math.sin(ph) * amp
  legs[1].rotation.x = Math.sin(ph + Math.PI) * amp
  legs[2].rotation.x = Math.sin(ph + Math.PI) * amp
  // grazing: lower the head to the grass
  headG.position.y = spec.headY - (grazing ? spec.headY * 0.55 : 0)
  headG.rotation.x = grazing ? -0.5 + Math.sin(t * 3) * 0.05 : Math.sin(ph * 2) * 0.04
  if (a.userData.tail) a.userData.tail.rotation.z = Math.sin(t * 2.5) * 0.4
  a.position.y = a.userData.y0 + (grazing ? 0 : Math.abs(Math.sin(ph)) * 0.03)
}
