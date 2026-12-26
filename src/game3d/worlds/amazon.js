import * as THREE from 'three'
import { enhance, glow, pbr, solid } from '../materials.js'
import { hash } from '../noise.js'
import { canvasTex } from '../textures.js'
import { FINISH_Z, START_Z } from '../space.js'
import { createReflectiveSurface } from '../water.js'
import { boardTex, instanced, LEN, mergeColored, MIDZ, scatter, startLights } from './common.js'

const RIVER = 11

function kapokGeometry() {
  const parts = [[new THREE.CylinderGeometry(0.7, 1.4, 22, 9).translate(0, 11, 0), new THREE.Color('#8c7a62')]]
  for (let i = 0; i < 5; i++) {
    const b = new THREE.BoxGeometry(0.25, 3.4, 2.6).translate(0, 1.7, 1.3)
    b.rotateY((i / 5) * Math.PI * 2)
    parts.push([b, new THREE.Color('#7a6a52')])
  }
  for (const [x, y, z, r] of [[0, 23, 0, 6], [4.5, 21.5, 1, 4.2], [-4, 22, -1.5, 4.5], [1, 21, -4.5, 4], [-1.5, 21.5, 4, 3.8]]) {
    parts.push([new THREE.IcosahedronGeometry(r, 1).scale(1, 0.45, 1).translate(x, y, z), new THREE.Color('#2f6a24')])
  }
  return mergeColored(parts)
}

function palmGeometry() {
  const parts = []
  for (let i = 0; i < 6; i++) parts.push([new THREE.CylinderGeometry(0.22, 0.26, 1.6, 7).translate(Math.sin(i * 0.25) * 0.4 * i * 0.3, 0.8 + i * 1.55, 0), new THREE.Color('#7d6a4a')])
  for (let k = 0; k < 9; k++) {
    const f = new THREE.ConeGeometry(0.5, 4.2, 4, 1).scale(1, 1, 0.15)
    f.rotateZ(Math.PI / 2 + 0.5)
    f.translate(2.0, 9.2, 0)
    f.rotateY((k / 9) * Math.PI * 2)
    parts.push([f, new THREE.Color(k % 2 ? '#3f7d2a' : '#4c8a30')])
  }
  return mergeColored(parts)
}

function snakeMaterial() {
  const skin = canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = '#5c6b2a'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#20240e'
    for (let x = 8; x < w; x += 22) {
      g.beginPath()
      g.ellipse(x, h * 0.3, 8, 6, 0, 0, Math.PI * 2)
      g.ellipse(x + 11, h * 0.7, 7, 5, 0, 0, Math.PI * 2)
      g.fill()
    }
    g.fillStyle = '#c8b060'
    g.fillRect(0, h * 0.9, w, h * 0.1)
  })
  skin.wrapS = THREE.RepeatWrapping
  skin.repeat.set(4, 1)
  const m = new THREE.MeshStandardMaterial({ map: skin, roughness: 0.35, metalness: 0.1 })
  enhance(m, { rim: 0.5 })
  const fx = m.onBeforeCompile
  const u = { uSwim: { value: 0 } }
  m.onBeforeCompile = (sh) => {
    fx(sh)
    sh.uniforms.uSwim = u.uSwim
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uSwim;')
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = vec3(position);
        float along = position.z;
        transformed.x += sin(along * 0.7 - uSwim * 2.6) * 0.55 * smoothstep(-5.0, 2.0, -along + 1.0);
        transformed.y += sin(along * 0.5 - uSwim * 1.3) * 0.08;`,
      )
  }
  m.customProgramCacheKey = () => 'snake'
  m.userData.swim = u
  return m
}

/** Amazon: a muddy river through the jungle with an anaconda, piranhas, lily pads and macaws. */
export function amazonWorld({ heightAt, quality }) {
  const group = new THREE.Group()
  const water = createReflectiveSurface('river', [RIVER * 2 + 6, LEN], quality, { res: 1024 })
  water.position.set(0, 0, MIDZ)
  group.add(water)

  const leafMat = solid('#ffffff', { vertexColors: true, roughness: 0.75, sss: 0.75, sssColor: '#b8ff60', flat: true, rim: 0.2 })
  const kapok = scatter({ step: 26, x0: RIVER + 6, x1: 60, seed: 151 }).map((o) => ({ ...o, y: heightAt(o.x, o.z) - 0.5, s: 0.8 + o.r * 0.7, ry: o.r2 * 6 }))
  group.add(instanced(kapokGeometry(), leafMat, kapok))
  const palms = scatter({ step: 9, x0: RIVER + 2, x1: 34, seed: 153 }).map((o) => ({ ...o, y: heightAt(o.x, o.z) - 0.2, s: 0.8 + o.r * 0.6, ry: o.r2 * 6, rz: (o.r - 0.5) * 0.2 }))
  group.add(instanced(palmGeometry(), leafMat, palms))
  const bushes = scatter({ step: 3.2, x0: RIVER + 1, x1: 70, seed: 155 }).map((o) => ({ ...o, y: heightAt(o.x, o.z) + 0.6, s: 1.2 + o.r * 2.2, ry: o.r2 * 6, sy: 0.7 }))
  const bushGeo = mergeColored([[new THREE.IcosahedronGeometry(1, 1), new THREE.Color('#2c5e1e')]])
  group.add(instanced(bushGeo, leafMat, bushes, { shadow: false }))
  const canopy = scatter({ step: 12, x0: 60, x1: 260, seed: 157 }).map((o) => ({ ...o, y: heightAt(o.x, o.z) + 6, s: 6 + o.r * 6, sy: 0.6 }))
  group.add(instanced(bushGeo, leafMat, canopy, { shadow: false }))

  // hanging vines and mossy banks
  const vines = scatter({ step: 7, x0: RIVER + 2, x1: RIVER + 6, seed: 159 }).map((o) => ({ ...o, y: heightAt(o.x, o.z) + 4, sy: 0.8 + o.r }))
  group.add(instanced(new THREE.CylinderGeometry(0.03, 0.03, 8).translate(0, 0, 0), solid('#3a5a22', { sss: 0.4 }), vines, { shadow: false }))

  // lily pads with flowers, caustics shimmer on the bank stones
  const pads = scatter({ step: 2.6, x0: RIVER - 3, x1: RIVER + 1.5, seed: 161 }).map((o) => ({ ...o, y: 0.03, s: 0.5 + o.r * 0.6, ry: o.r2 * 6 }))
  const padGeo = new THREE.CircleGeometry(1, 16, 0.2, Math.PI * 2 - 0.4).rotateX(-Math.PI / 2)
  group.add(instanced(padGeo, solid('#3f8a2a', { roughness: 0.4, sss: 0.6, sssColor: '#c0ff60', side: THREE.DoubleSide }), pads, { shadow: false }))
  group.add(instanced(new THREE.ConeGeometry(0.18, 0.2, 8, 1, true).rotateX(Math.PI).translate(0, 0.12, 0), solid('#ff9ad0', { sss: 0.8, sssColor: '#ffc0e0', side: THREE.DoubleSide }), pads.filter((p) => p.r > 0.7), { shadow: false }))
  const stones = scatter({ step: 6, x0: RIVER - 0.5, x1: RIVER + 1.5, seed: 163 }).map((o) => ({ ...o, y: 0.1, s: 0.5 + o.r, sy: 0.5, ry: o.r2 * 6 }))
  group.add(instanced(new THREE.DodecahedronGeometry(1, 1), pbr('rock', { color: '#7a8a6a', caustic: 1.2, rim: 0.2 }), stones))

  // anaconda pool (reused around the camera)
  const snakeGeo = new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(0, 0, 5), new THREE.Vector3(0, 0, -5)), 80, 0.32, 12)
  const p = snakeGeo.attributes.position
  for (let i = 0; i < p.count; i++) {
    // taper the tail and round the head
    const z = p.getZ(i)
    const k = z > 0 ? 1 - (z / 5) * 0.85 : 1 - Math.max(0, (-z - 4.2) / 0.8) * 0.5
    p.setX(i, p.getX(i) * k)
    p.setY(i, p.getY(i) * k * 0.85)
  }
  snakeGeo.computeVertexNormals()
  const snakeMat = snakeMaterial()
  const snakes = [0, 1, 2].map(() => {
    const s = new THREE.Mesh(snakeGeo, snakeMat)
    s.castShadow = true
    const eyes = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), glow('#ffd040', 2))
    eyes.position.set(0.14, 0.2, -4.85)
    const eye2 = eyes.clone()
    eye2.position.x = -0.14
    s.add(eyes, eye2)
    group.add(s)
    return s
  })

  // piranhas leaping out of the water
  const fishGeo = mergeColored([
    [new THREE.SphereGeometry(0.22, 10, 8).scale(0.6, 1, 1.4), new THREE.Color('#8a9aa6')],
    [new THREE.SphereGeometry(0.15, 8, 6).scale(0.55, 0.8, 1).translate(0, -0.08, -0.1), new THREE.Color('#d03a22')],
    [new THREE.ConeGeometry(0.16, 0.25, 4).rotateX(Math.PI / 2).translate(0, 0, 0.38).scale(0.3, 1, 1), new THREE.Color('#6a7a86')],
  ])
  const FISH = 18
  const fish = new THREE.InstancedMesh(fishGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.4 }), FISH)
  fish.castShadow = true
  fish.frustumCulled = false
  group.add(fish)

  // macaws gliding over the river
  const birds = [0, 1, 2, 3].map((i) => {
    const g = new THREE.Group()
    const col = ['#e0281e', '#1e6ae0', '#f0c020', '#e0281e'][i]
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.5, 4, 8).rotateX(Math.PI / 2), solid(col, { sss: 0.3 }))
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.7).translate(0, 0, 0.55), solid(col))
    const wings = [-1, 1].map((sx) => {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.02, 0.3).translate(sx * 0.45, 0, 0), solid(i === 1 ? '#f0c020' : '#1e6ae0', { side: THREE.DoubleSide }))
      g.add(w)
      return w
    })
    g.add(body, tail)
    g.userData.wings = wings
    group.add(g)
    return g
  })

  // blue morpho butterflies (emissive, so they glint)
  const BUT = 30
  const butterflies = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.18, 0.14), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 1.2, 3.2), side: THREE.DoubleSide }), BUT)
  butterflies.frustumCulled = false
  group.add(butterflies)

  const lights = startLights(group, START_Z - 1, { banner: boardTex('AMAZON TYPE RUSH', '#2f6a24', '#ffd400'), color: '#4a3a22', height: 8.5 })
  startLights(group, FINISH_Z - 1, { banner: boardTex('FINISH', '#2f6a24', '#ffffff'), color: '#4a3a22', height: 8.5 })

  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  const v = new THREE.Vector3()
  const one = new THREE.Vector3(1, 1, 1)
  return {
    group,
    waterY: 0,
    update(t, race, cam) {
      lights(race.now, race.startAt)
      snakeMat.userData.swim.uSwim.value = t
      snakes.forEach((s, i) => {
        const slot = Math.floor(cam.z / 90) - i
        const side = hash(slot, 7) < 0.5 ? -1 : 1
        s.position.set(side * (RIVER - 2.6), -0.12, slot * 90 - 30 - ((t * 1.2) % 60))
      })
      for (let i = 0; i < FISH; i++) {
        const cycle = 2.6 + hash(i, 1) * 2
        const ph = ((t + hash(i, 2) * 10) % cycle) / cycle
        const jump = ph < 0.35 ? ph / 0.35 : -1
        const slot = Math.floor((t + hash(i, 2) * 10) / cycle) + i * 13
        const x = (hash(slot, 3) - 0.5) * 2 * (RIVER - 1.5)
        const z = cam.z - 10 - hash(slot, 4) * 60
        if (jump < 0) {
          m.makeScale(0, 0, 0)
        } else {
          const y = Math.sin(jump * Math.PI) * 1.1 - 0.15
          e.set(Math.cos(jump * Math.PI) * 1.1, hash(slot, 5) * 6, 0)
          q.setFromEuler(e)
          m.compose(v.set(x, y, z), q, one)
        }
        fish.setMatrixAt(i, m)
      }
      fish.instanceMatrix.needsUpdate = true
      birds.forEach((b, i) => {
        const span = 260
        const u = ((t * (6 + i) + i * 70) % span) / span
        b.position.set(-60 + u * 120, 14 + i * 3 + Math.sin(t + i) * 1.5, cam.z - 40 - i * 25)
        b.rotation.y = -Math.PI / 2
        const f = Math.sin(t * 9 + i) * 0.7
        b.userData.wings[0].rotation.z = f
        b.userData.wings[1].rotation.z = -f
      })
      for (let i = 0; i < BUT; i++) {
        const side = i % 2 ? 1 : -1
        v.set(side * (RIVER + 1 + hash(i, 1) * 5) + Math.sin(t * 0.7 + i) * 1.5, 1 + hash(i, 2) * 2.5 + Math.sin(t * 2.3 + i) * 0.4, cam.z - 5 - hash(i, 3) * 70 + Math.cos(t * 0.5 + i) * 2)
        e.set(0, t + i, Math.sin(t * 18 + i) * 0.9)
        q.setFromEuler(e)
        m.compose(v, q, one)
        butterflies.setMatrixAt(i, m)
      }
      butterflies.instanceMatrix.needsUpdate = true
    },
  }
}
