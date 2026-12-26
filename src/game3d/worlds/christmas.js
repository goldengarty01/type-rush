import * as THREE from 'three'
import { enhance, glow, pbr, solid } from '../materials.js'
import { hash } from '../noise.js'
import { canvasTex } from '../textures.js'
import { FINISH_Z, LANE_W, ROAD_HALF, START_Z, Z_FAR, Z_NEAR } from '../space.js'
import { createReflectiveSurface } from '../water.js'
import { instanced, LEN, MIDZ, pineGeometry, road, scatter } from './common.js'

const BELL_COLORS = ['#ff2a2a', '#ffc21a', '#2a7bff', '#22dd55', '#ff4fc8', '#ffffff'].map((c) => new THREE.Color(c))

/**
 * Christmas night: snowy pines, decorated trees whose bells change colour, glowing ice crystals,
 * snowmen, candy canes and cottages. With water: 'ice', the road becomes a frozen river.
 */
export function christmasWorld({ heightAt, quality, water }) {
  const group = new THREE.Group()
  if (water === 'ice') {
    const ice = createReflectiveSurface('ice', [24, LEN], quality, { res: 768 })
    ice.position.set(0, 0.02, MIDZ)
    group.add(ice)
  } else {
    road(group, { tint: '#b8c0d0' })
    // snow banks along the road
    for (const sx of [-1, 1]) {
      const bank = new THREE.Mesh(new THREE.CapsuleGeometry(0.6, LEN, 4, 8).rotateX(Math.PI / 2), pbr('snow', { sss: 0.5, sssColor: '#cfe2ff', rim: 0.3 }))
      bank.scale.set(1.6, 0.5, 1)
      bank.position.set(sx * (ROAD_HALF + 1.2), 0.05, MIDZ)
      bank.receiveShadow = true
      group.add(bank)
    }
  }
  const edge = water === 'ice' ? 13 : 11

  const needles = solid('#ffffff', { vertexColors: true, roughness: 0.85, sss: 0.5, sssColor: '#cfe2ff', flat: true, rim: 0.3 })
  const pines = scatter({ step: 6, x0: edge + 6, x1: 200, seed: 61 }).map((o) => ({ ...o, y: heightAt(o.x, o.z) - 0.2, s: 0.9 + o.r * 1.3, ry: o.r2 * 6 }))
  group.add(instanced(pineGeometry(true), needles, pines.filter((p) => Math.abs(p.x) < 70)))
  group.add(instanced(pineGeometry(true), needles, pines.filter((p) => Math.abs(p.x) >= 70), { shadow: false }))

  // decorated Christmas trees with bells, fairy lights, a star and presents
  const trees = []
  let k = 0
  for (let z = START_Z - 30; z > FINISH_Z - 120; z -= 150) trees.push({ x: (k++ % 2 ? 1 : -1) * (edge + 4.5), z })
  const big = new THREE.ConeGeometry(3.2, 9, 14, 3)
  big.translate(0, 5.6, 0)
  group.add(instanced(big, solid('#1d5a30', { roughness: 0.8, sss: 0.4, sssColor: '#7cff9a', rim: 0.25 }), trees.map((t) => ({ ...t, y: heightAt(t.x, t.z) }))))
  group.add(instanced(new THREE.CylinderGeometry(0.35, 0.45, 1.3).translate(0, 0.65, 0), solid('#5a3a22'), trees.map((t) => ({ ...t, y: heightAt(t.x, t.z) }))))
  const bells = []
  const fairy = []
  for (const t of trees) {
    const y0 = heightAt(t.x, t.z)
    for (let i = 0; i < 26; i++) {
      const h = 1.6 + (i / 26) * 7
      const r = 3.2 * (1 - (h - 1.1) / 9) + 0.15
      const a = i * 2.4
      bells.push({ x: t.x + Math.cos(a) * r, y: y0 + h, z: t.z + Math.sin(a) * r, seed: bells.length })
    }
    for (let i = 0; i < 70; i++) {
      const h = 1.4 + (i / 70) * 7.4
      const r = 3.2 * (1 - (h - 1.1) / 9) + 0.08
      const a = i * 0.9
      fairy.push({ x: t.x + Math.cos(a) * r, y: y0 + h, z: t.z + Math.sin(a) * r })
    }
  }
  // bells: a bell shape (lathe) whose emissive colour cycles per instance
  const bellGeo = new THREE.LatheGeometry([new THREE.Vector2(0, 0.28), new THREE.Vector2(0.08, 0.26), new THREE.Vector2(0.14, 0.12), new THREE.Vector2(0.2, 0.0), new THREE.Vector2(0.22, -0.02), new THREE.Vector2(0, -0.02)], 14)
  const bellMat = new THREE.MeshBasicMaterial({ color: '#ffffff' })
  const bellMesh = instanced(bellGeo, bellMat, bells.map((b) => ({ ...b, color: '#ffffff' })), { shadow: false })
  group.add(bellMesh)
  const fairyMesh = instanced(new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshBasicMaterial({ color: '#ffffff' }), fairy.map((f) => ({ ...f, color: '#ffffff' })), { shadow: false })
  group.add(fairyMesh)
  const starMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 5, 1.6) })
  const starShape = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2
    const r = i % 2 ? 0.28 : 0.7
    if (i === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.15, bevelEnabled: false })
  const stars = trees.map((t) => {
    const s = new THREE.Mesh(starGeo, starMat)
    s.position.set(t.x, heightAt(t.x, t.z) + 10.4, t.z)
    group.add(s)
    return s
  })
  const presents = []
  for (const t of trees) for (let i = 0; i < 5; i++) presents.push({ x: t.x + Math.cos(i * 1.3) * 2.6, y: heightAt(t.x, t.z) + 0.3, z: t.z + Math.sin(i * 1.3) * 2.6, ry: i, s: 0.6 + (i % 3) * 0.2, color: ['#d01c2c', '#1f6fd0', '#f0c020', '#22a050', '#c040c0'][i] })
  group.add(instanced(new THREE.BoxGeometry(1, 1, 1), solid('#ffffff', { roughness: 0.5, rim: 0.3 }), presents))

  // glowing ice crystals
  const crystals = scatter({ step: 38, x0: edge + 1.5, x1: edge + 8, seed: 71 }).flatMap((o) =>
    [0, 1, 2, 3].map((i) => ({ x: o.x + Math.cos(i * 1.7) * 0.8, y: heightAt(o.x, o.z) + 0.6 + i * 0.15, z: o.z + Math.sin(i * 1.7) * 0.8, rx: (hash(o.k, i) - 0.5) * 0.8, rz: (hash(o.k, i + 5) - 0.5) * 0.8, sy: 1.6 + hash(o.k, i + 9) * 1.4, s: 0.35 + hash(o.k, i + 2) * 0.4 })),
  )
  const crystalMat = enhance(new THREE.MeshPhysicalMaterial({ color: '#9fd8ff', emissive: '#2a7cff', emissiveIntensity: 1.6, roughness: 0.05, metalness: 0.1, clearcoat: 1, transparent: true, opacity: 0.85 }), { rim: 1.2 })
  group.add(instanced(new THREE.OctahedronGeometry(1, 0), crystalMat, crystals, { shadow: false }))

  // snowmen
  const snowmen = scatter({ step: 110, x0: edge + 2, x1: edge + 4, seed: 81 }).map((o) => ({ ...o, y: heightAt(o.x, o.z) }))
  const snowMat = pbr('snow', { sss: 0.7, sssColor: '#d0e4ff', rim: 0.3 })
  group.add(instanced(new THREE.SphereGeometry(0.75, 16, 12).translate(0, 0.65, 0), snowMat, snowmen))
  group.add(instanced(new THREE.SphereGeometry(0.55, 16, 12).translate(0, 1.7, 0), snowMat, snowmen))
  group.add(instanced(new THREE.SphereGeometry(0.38, 16, 12).translate(0, 2.5, 0), snowMat, snowmen))
  group.add(instanced(new THREE.CylinderGeometry(0.28, 0.28, 0.45, 14).translate(0, 3.0, 0), solid('#151515'), snowmen))
  group.add(instanced(new THREE.TorusGeometry(0.4, 0.08, 6, 14).rotateX(Math.PI / 2).translate(0, 2.18, 0), solid('#d01c2c', { sss: 0.4 }), snowmen))
  group.add(instanced(new THREE.ConeGeometry(0.06, 0.4, 8).rotateX(-Math.PI / 2).translate(0, 2.5, -0.5), solid('#ff8a1a'), snowmen, { shadow: false }))

  // candy canes with a striped texture
  const stripe = canvasTex(64, 256, (g) => {
    g.fillStyle = '#ffffff'
    g.fillRect(0, 0, 64, 256)
    g.fillStyle = '#d01c2c'
    for (let y = -64; y < 256; y += 32) {
      g.beginPath()
      g.moveTo(0, y); g.lineTo(64, y + 32); g.lineTo(64, y + 48); g.lineTo(0, y + 16)
      g.fill()
    }
  })
  const caneCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 2.4, 0), new THREE.Vector3(0, 2.9, 0.3), new THREE.Vector3(0, 2.7, 0.7), new THREE.Vector3(0, 2.3, 0.75)])
  const canes = scatter({ step: 30, x0: edge + 0.8, x1: edge + 0.8, jitter: 0, seed: 91 }).map((o) => ({ ...o, y: heightAt(o.x, o.z), ry: o.side > 0 ? Math.PI / 2 : -Math.PI / 2 }))
  group.add(instanced(new THREE.TubeGeometry(caneCurve, 30, 0.1, 8), new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.3 }), canes))

  // cottages with warm windows, icicles and roof lights
  const houses = scatter({ step: 70, x0: edge + 14, x1: edge + 30, seed: 95 }).map((o) => ({ ...o, y: heightAt(o.x, o.z), ry: o.side > 0 ? -Math.PI / 2 : Math.PI / 2 }))
  group.add(instanced(new THREE.BoxGeometry(6, 3.4, 5).translate(0, 1.7, 0), pbr('wood', { color: '#b07a52', roughness: 0.8 }), houses))
  group.add(instanced(new THREE.ConeGeometry(4.6, 2.8, 4).rotateY(Math.PI / 4).scale(1, 1, 0.85).translate(0, 4.8, 0), snowMat, houses))
  group.add(instanced(new THREE.PlaneGeometry(1.3, 1.1).translate(-1.4, 1.8, 2.51), glow('#ffb860', 4), houses, { shadow: false }))
  group.add(instanced(new THREE.PlaneGeometry(1.3, 1.1).translate(1.4, 1.8, 2.51), glow('#ffb860', 4), houses, { shadow: false }))
  const roofLights = []
  for (const h of houses) for (let i = 0; i < 12; i++) {
    const lx = -3 + i * 0.55
    const a = h.ry
    roofLights.push({ x: h.x + Math.cos(a) * lx + Math.sin(a) * 2.6, y: h.y + 3.5, z: h.z - Math.sin(a) * lx + Math.cos(a) * 2.6, color: BELL_COLORS[i % 5] })
  }
  group.add(instanced(new THREE.SphereGeometry(0.07, 6, 4), new THREE.MeshBasicMaterial({ color: '#ffffff' }), roofLights.map((l) => ({ ...l, color: l.color.clone().multiplyScalar(4) })), { shadow: false }))

  // candy-cane start/finish arches with a lit garland
  const arches = []
  for (const z of [START_Z - 1, FINISH_Z - 1]) {
    const span = water === 'ice' ? 26 : ROAD_HALF * 2 + 3
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-span / 2, 0, z), new THREE.Vector3(-span / 2, 6, z), new THREE.Vector3(0, 8.5, z), new THREE.Vector3(span / 2, 6, z), new THREE.Vector3(span / 2, 0, z)])
    const arch = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.35, 10), new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.3 }))
    arch.castShadow = true
    group.add(arch)
    const garland = []
    for (let i = 0; i <= 40; i++) garland.push({ ...curve.getPoint(i / 40), color: BELL_COLORS[i % 6].clone().multiplyScalar(5) })
    arches.push(instanced(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff' }), garland, { shadow: false }))
    group.add(arches.at(-1))
  }

  const tmp = new THREE.Color()
  const nearBells = bells.length
  return {
    group,
    smokeSources: houses.slice(0, 40).map((h) => new THREE.Vector3(h.x, h.y + 6, h.z)),
    update(t) {
      // bells drift through the colour wheel, each at its own pace (only nearby trees need updating)
      for (let i = 0; i < nearBells; i++) {
        const b = bells[i]
        const p = (t * (0.25 + hash(b.seed, 1) * 0.3) + hash(b.seed, 2) * 6) % BELL_COLORS.length
        const a = BELL_COLORS[Math.floor(p)]
        const c = BELL_COLORS[(Math.floor(p) + 1) % BELL_COLORS.length]
        tmp.copy(a).lerp(c, p - Math.floor(p)).multiplyScalar(3.5)
        bellMesh.setColorAt(i, tmp)
      }
      bellMesh.instanceColor.needsUpdate = true
      for (let i = 0; i < fairy.length; i++) {
        const tw = 0.4 + 0.6 * Math.max(0, Math.sin(t * (2 + hash(i, 3) * 3) + i))
        fairyMesh.setColorAt(i, tmp.setRGB(4 * tw, 3.2 * tw, 1.6 * tw))
      }
      fairyMesh.instanceColor.needsUpdate = true
      for (const s of stars) {
        s.rotation.y = t * 0.6
        s.scale.setScalar(1 + Math.sin(t * 3) * 0.12)
      }
      for (const m of arches) {
        for (let i = 0; i <= 40; i++) m.setColorAt(i, tmp.copy(BELL_COLORS[(i + Math.floor(t * 4)) % 6]).multiplyScalar(5))
        m.instanceColor.needsUpdate = true
      }
    },
    zRange: [Z_NEAR, Z_FAR],
    laneW: LANE_W,
  }
}
