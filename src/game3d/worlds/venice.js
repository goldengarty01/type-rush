import * as THREE from 'three'
import { palazzoSprite } from '../../game/venice.js'
import { enhance, pbr, solid } from '../materials.js'
import { hash } from '../noise.js'
import { canvasTex } from '../textures.js'
import { FINISH_Z, START_Z, Z_FAR, Z_NEAR } from '../space.js'
import { createReflectiveSurface } from '../water.js'
import { boardTex, instanced, LEN, lamps, MIDZ, scatter, startLights } from './common.js'

const CANAL = 11 // half width of the water between the fondamenta
const VARIANTS = 12

/** Atlas of painted palazzo facades (from the 2D game's facade painter). */
function facadeAtlas() {
  const cols = 4
  const rows = 3
  const cw = 256
  const ch = 320
  const info = []
  const tex = canvasTex(cols * cw, rows * ch, (g) => {
    for (let i = 0; i < VARIANTS; i++) {
      const p = palazzoSprite(i * 7 + 3)
      const cx = (i % cols) * cw
      const cy = Math.floor(i / cols) * ch
      g.drawImage(p.img, cx, cy, cw, ch)
      info.push({ w: p.w, h: p.h, u0: cx / (cols * cw), v0: 1 - (cy + ch) / (rows * ch), u1: (cx + cw) / (cols * cw), v1: 1 - cy / (rows * ch) })
    }
  })
  tex.anisotropy = 8
  return { tex, info }
}

function palazziGeometry(list, info) {
  const pos = []
  const nrm = []
  const uv = []
  const quad = (a, b, c, d, n, u0, v0, u1, v1) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d)
    for (let i = 0; i < 6; i++) nrm.push(...n)
    uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1)
  }
  for (const p of list) {
    const f = info[p.v]
    const x0 = p.x
    const x1 = p.x + p.side * p.depth
    const z0 = p.z + p.w / 2
    const z1 = p.z - p.w / 2
    const y0 = 0
    const y1 = p.h
    const yb = p.h * ((f.h - 2) / f.h) // the sprite has 2 m of sky above the cornice
    const vTop = f.v1
    if (p.side > 0) quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], f.u0, f.v0, f.u1, vTop)
    else quad([x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [1, 0, 0], f.u0, f.v0, f.u1, vTop)
    // sides and roof sample a plain strip of the same facade
    const su = f.u0 + 0.01
    const sv = f.v0 + (f.v1 - f.v0) * 0.3
    const s2 = sv + 0.002
    const zA = p.side > 0 ? z0 : z1
    const zB = p.side > 0 ? z1 : z0
    quad([x0, y0, zA], [x1, y0, zA], [x1, yb, zA], [x0, yb, zA], [0, 0, p.side > 0 ? 1 : -1], su, sv, su + 0.002, s2)
    quad([x1, y0, zB], [x0, y0, zB], [x0, yb, zB], [x1, yb, zB], [0, 0, p.side > 0 ? -1 : 1], su, sv, su + 0.002, s2)
    quad([x0 + p.side * 0.3, yb, z0], [x1, yb, z0], [x1, yb, z1], [x0 + p.side * 0.3, yb, z1], [0, 1, 0], su, sv, su + 0.002, s2)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.computeBoundingSphere()
  return g
}

/** Venice: a canal between painted palazzi, stone quays, striped mooring poles and arched bridges. */
export function veniceWorld({ quality }) {
  const group = new THREE.Group()
  const water = createReflectiveSurface('canal', [CANAL * 2 + 0.5, LEN], quality, { res: 1024 })
  water.position.set(0, 0, MIDZ)
  group.add(water)

  // stone quays (fondamenta) with caustics dancing on their faces
  const stone = pbr('cobble', { color: '#d8cdb8', normal: 1.2, caustic: 0.35, rim: 0.2 })
  for (const sx of [-1, 1]) {
    const q = new THREE.Mesh(new THREE.BoxGeometry(5, 1.6, LEN), stone)
    q.position.set(sx * (CANAL + 2.5), -0.1, MIDZ)
    q.receiveShadow = q.castShadow = true
    group.add(q)
  }

  // palazzi
  const { tex, info } = facadeAtlas()
  const list = []
  for (const side of [-1, 1]) {
    let z = Z_NEAR
    let k = side > 0 ? 0 : 500
    while (z > Z_FAR) {
      k++
      const v = Math.floor(hash(k, 1) * VARIANTS)
      const f = info[v]
      const w = f.w * 1.25
      if (hash(k, 2) < 0.1) {
        z -= 6 // a side canal
        continue
      }
      list.push({ x: side * (CANAL + 5), z: z - w / 2, w, h: f.h * 1.35, depth: 12, side, v })
      z -= w
    }
  }
  const pmat = enhance(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, alphaTest: 0.5, side: THREE.DoubleSide }), { caustic: 0.45, rim: 0.15 })
  const blds = new THREE.Mesh(palazziGeometry(list, info), pmat)
  blds.castShadow = blds.receiveShadow = true
  group.add(blds)
  // terracotta roofs
  group.add(instanced(new THREE.BoxGeometry(12, 0.6, 1).translate(0, 0.3, 0), solid('#a5482c', { roughness: 0.8 }), list.map((p) => ({ x: p.x + p.side * 6.2, y: p.h * ((info[p.v].h - 2) / info[p.v].h) - 0.05, z: p.z, sz: p.w * 0.98, sx: 0.97 }))))

  // striped mooring poles in the water
  const POLE = [['#1d4ed8', '#f8fafc'], ['#c1121f', '#f8fafc'], ['#0f766e', '#facc15']]
  POLE.forEach(([a, b], i) => {
    const t = canvasTex(32, 128, (g) => {
      for (let y = 0; y < 128; y += 32) {
        g.fillStyle = a
        g.fillRect(0, y, 32, 16)
        g.fillStyle = b
        g.fillRect(0, y + 16, 32, 16)
      }
    })
    const poles = scatter({ step: 46, x0: CANAL - 1.2, x1: CANAL - 0.6, seed: 120 + i, z0: Z_NEAR - i * 15 })
    const grp = poles.flatMap((o) => [0, 1, 2].map((j) => ({ x: o.x - o.side * j * 0.1, z: o.z - j * 0.9, y: -1, ry: j, rz: (hash(o.k, j) - 0.5) * 0.08 })))
    group.add(instanced(new THREE.CylinderGeometry(0.13, 0.15, 6).translate(0, 3, 0), enhance(new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }), { rim: 0.3 }), grp))
  })

  // moored gondolas along the quays
  const moored = scatter({ step: 34, x0: CANAL - 0.9, x1: CANAL - 0.9, jitter: 0.3, seed: 130 })
  group.add(instanced(new THREE.CapsuleGeometry(0.55, 6.4, 4, 10).rotateX(Math.PI / 2).scale(1, 0.45, 1), solid('#101114', { roughness: 0.25, rim: 0.5 }), moored.map((o) => ({ ...o, y: 0.05 }))))

  // arched stone bridges across the canal (high enough for the boats)
  const bridges = []
  for (let z = START_Z - 210; z > FINISH_Z + 60; z -= 330) bridges.push(z)
  const archShape = new THREE.Shape()
  archShape.moveTo(-CANAL - 6, -0.5)
  archShape.lineTo(-CANAL - 6, 6.2)
  archShape.quadraticCurveTo(0, 9.4, CANAL + 6, 6.2)
  archShape.lineTo(CANAL + 6, -0.5)
  archShape.lineTo(CANAL + 1, -0.5)
  archShape.quadraticCurveTo(0, 12.5, -CANAL - 1, -0.5)
  archShape.closePath()
  const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: 5, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.15, bevelSegments: 2, curveSegments: 24 })
  archGeo.translate(0, 0, -2.5)
  const bmat = pbr('brick', { color: '#f0e6d6', caustic: 0.5, rim: 0.2 })
  for (const z of bridges) {
    const b = new THREE.Mesh(archGeo, bmat)
    b.position.z = z
    b.castShadow = b.receiveShadow = true
    group.add(b)
  }

  lamps(group, scatter({ step: 28, x0: CANAL + 1, x1: CANAL + 1, jitter: 0, seed: 140 }).map((o) => ({ ...o, y: 0.7 })), { height: 3.6, light: '#ffd9a0', post: '#1a1c1f' })

  // bell tower in the distance
  const tower = new THREE.Group()
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(9, 70, 9), pbr('brick', { color: '#e0a080' }))
  shaft.position.y = 35
  const cap = new THREE.Mesh(new THREE.ConeGeometry(6.8, 14, 4), solid('#2f6a4a', { metalness: 0.5, roughness: 0.4 }))
  cap.position.y = 77
  cap.rotation.y = Math.PI / 4
  tower.add(shaft, cap)
  tower.position.set(-60, 0, FINISH_Z - 120)
  tower.traverse((o) => o.isMesh && (o.castShadow = true))
  group.add(tower)

  const lights = startLights(group, START_Z - 1, { banner: boardTex('REGATA TYPE RUSH', '#7a1020', '#ffd400'), height: 8.5 })
  startLights(group, FINISH_Z - 1, { banner: boardTex('FINISH', '#7a1020', '#ffffff'), height: 8.5 })
  return {
    group,
    waterY: 0,
    update(t, race) {
      lights(race.now, race.startAt)
    },
  }
}
