import * as THREE from 'three'
import { glow, pbr, solid } from '../materials.js'
import { hash } from '../noise.js'
import { canvasTex } from '../textures.js'
import { FINISH_Z, LANE_W, ROAD_HALF, START_Z, Z_FAR, Z_NEAR } from '../space.js'

export const LEN = Z_NEAR - Z_FAR
export const MIDZ = (Z_NEAR + Z_FAR) / 2

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _s = new THREE.Vector3()
const _p = new THREE.Vector3()
const _e = new THREE.Euler()

/** InstancedMesh from a list of { x, y, z, ry, rx, rz, s, sx, sy, sz }. */
export function instanced(geo, mat, list, opts = {}) {
  const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length))
  list.forEach((o, i) => {
    _e.set(o.rx || 0, o.ry || 0, o.rz || 0)
    _q.setFromEuler(_e)
    const s = o.s ?? 1
    _s.set((o.sx ?? 1) * s, (o.sy ?? 1) * s, (o.sz ?? 1) * s)
    _p.set(o.x, o.y || 0, o.z)
    _m.compose(_p, _q, _s)
    im.setMatrixAt(i, _m)
    if (o.color) im.setColorAt(i, new THREE.Color(o.color))
  })
  im.count = list.length
  im.castShadow = opts.shadow !== false
  im.receiveShadow = true
  im.instanceMatrix.needsUpdate = true
  if (im.instanceColor) im.instanceColor.needsUpdate = true
  im.computeBoundingSphere()
  return im
}

/** Seeded placements along both sides of the track. */
export function scatter({ step, x0, x1, seed = 1, jitter = 0.8, sides = [-1, 1], z0 = Z_NEAR, z1 = Z_FAR, keep }) {
  const out = []
  let k = 0
  for (let z = z0; z > z1; z -= step) {
    for (const side of sides) {
      k++
      const r1 = hash(k, seed)
      const r2 = hash(k, seed + 1)
      const x = side * (x0 + r1 * (x1 - x0))
      const zz = z - r2 * step * jitter
      const o = { x, z: zz, side, r: hash(k, seed + 2), r2: hash(k, seed + 3), k }
      if (!keep || keep(o)) out.push(o)
    }
  }
  return out
}

/** Asphalt road with lane lines and the start/finish lines. */
export function road(group, opts = {}) {
  const w = ROAD_HALF * 2
  if (!opts.surface) {
    const geo = new THREE.PlaneGeometry(w, LEN, 1, 1)
    const uv = geo.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / 7), uv.getY(i) * (LEN / 7))
    const m = new THREE.Mesh(geo, pbr('asphalt', { roughness: 1, normal: 0.8, rim: 0.05, color: opts.tint || '#ffffff' }))
    m.rotation.x = -Math.PI / 2
    m.position.set(0, 0.005, MIDZ)
    m.receiveShadow = true
    group.add(m)
  }
  const paint = solid('#f2f2ee', { roughness: 0.6, rim: 0 })
  // dashed lane dividers
  const dashes = []
  for (let lane = 1; lane < 4; lane++) {
    const x = (lane - 2) * LANE_W
    for (let z = Z_NEAR; z > Z_FAR; z -= 9) dashes.push({ x, y: 0.02, z })
  }
  group.add(instanced(new THREE.PlaneGeometry(0.15, 3.8).rotateX(-Math.PI / 2), paint, dashes, { shadow: false }))
  // solid edge lines
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.PlaneGeometry(0.22, LEN).rotateX(-Math.PI / 2), opts.edge ? solid(opts.edge, { rim: 0 }) : paint)
    e.position.set(sx * (ROAD_HALF - 0.4), 0.02, MIDZ)
    e.receiveShadow = true
    group.add(e)
  }
  const checker = canvasTex(256, 32, (g) => {
    for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) {
      g.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f4'
      g.fillRect(i * 8, j * 8, 8, 8)
    }
  })
  for (const z of [START_Z, FINISH_Z]) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: checker, roughness: 0.7 }))
    line.position.set(0, 0.025, z)
    line.receiveShadow = true
    group.add(line)
  }
  // grid boxes for each lane
  const grid = []
  for (let lane = 0; lane < 4; lane++) for (const dz of [-0.2, 5.2]) grid.push({ x: (lane - 1.5) * LANE_W, y: 0.022, z: START_Z + 4 + dz })
  group.add(instanced(new THREE.PlaneGeometry(2.4, 0.14).rotateX(-Math.PI / 2), paint, grid, { shadow: false }))
}

/** Five-light start gantry (F1 style); returns an updater for the countdown. */
export function startLights(group, z, opts = {}) {
  const g = new THREE.Group()
  g.position.z = z
  const steel = solid(opts.color || '#1e2228', { roughness: 0.45, metalness: 0.6, rim: 0.3 })
  const span = opts.span || ROAD_HALF * 2 + 10
  const h = opts.height || 7
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, h + 1, 0.5), steel)
    post.position.set(sx * span / 2, (h + 1) / 2, 0)
    post.castShadow = true
    g.add(post)
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(span, 1.0, 0.7), steel)
  beam.position.y = h
  beam.castShadow = true
  g.add(beam)
  if (opts.banner) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(span * 0.6, 0.9), new THREE.MeshStandardMaterial({ map: opts.banner, roughness: 0.6 }))
    b.position.set(0, h + 1.0, 0.36)
    b.rotation.y = Math.PI
    g.add(b)
  }
  const off = new THREE.MeshStandardMaterial({ color: '#2a0505', roughness: 0.3 })
  const on = glow('#ff2a1a', 8)
  const green = glow('#22ff66', 6)
  const lamps = []
  for (let i = 0; i < 5; i++) {
    for (const row of [0.2, -0.2]) {
      const l = new THREE.Mesh(new THREE.CircleGeometry(0.17, 18), off)
      l.position.set((i - 2) * 0.75, h + row, 0.36)
      l.rotation.y = 0
      g.add(l)
      lamps.push({ mesh: l, i })
      const l2 = l.clone()
      l2.position.z = -0.36
      l2.rotation.y = Math.PI
      g.add(l2)
      lamps.push({ mesh: l2, i })
    }
  }
  group.add(g)
  return (now, startAt) => {
    const left = startAt ? (startAt - now) / 1000 : 99
    const lit = left > 0 && left <= 3.2 ? Math.min(5, Math.floor((3.2 - left) / 0.6) + 1) : 0
    const go = left <= 0 && left > -2.5
    for (const l of lamps) l.mesh.material = go && opts.greenAtGo ? green : l.i < lit ? on : off
  }
}

/** Generic sponsor-style board texture (made-up words, no real brands). */
export function boardTex(text, bg, fg) {
  return canvasTex(512, 96, (g, w, h) => {
    g.fillStyle = bg
    g.fillRect(0, 0, w, h)
    g.fillStyle = fg
    g.font = 'bold 62px system-ui, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(text, w / 2, h / 2 + 3)
  })
}

/** Simple pine tree geometry (trunk + stacked cones) merged into one buffer with vertex colors. */
export function pineGeometry(snow = false) {
  const parts = []
  const trunk = new THREE.CylinderGeometry(0.18, 0.28, 2.4, 7)
  trunk.translate(0, 1.2, 0)
  parts.push([trunk, new THREE.Color('#4a3322')])
  for (let i = 0; i < 4; i++) {
    const c = new THREE.ConeGeometry(2.1 - i * 0.42, 2.6, 9)
    c.translate(0, 2.4 + i * 1.5, 0)
    parts.push([c, new THREE.Color(i % 2 ? '#1f4a2a' : '#24552f')])
    if (snow) {
      const s = new THREE.ConeGeometry(1.4 - i * 0.3, 1.0, 9)
      s.translate(0, 3.3 + i * 1.5, 0)
      parts.push([s, new THREE.Color('#eef4ff')])
    }
  }
  return mergeColored(parts)
}

/** Merge geometries, baking a flat color per part into a 'color' attribute. */
export function mergeColored(parts) {
  let count = 0
  const geos = parts.map(([g, c]) => {
    const ng = g.index ? g.toNonIndexed() : g
    count += ng.attributes.position.count
    return [ng, c]
  })
  const pos = new Float32Array(count * 3)
  const nrm = new Float32Array(count * 3)
  const col = new Float32Array(count * 3)
  let o = 0
  for (const [g, c] of geos) {
    pos.set(g.attributes.position.array, o * 3)
    nrm.set(g.attributes.normal.array, o * 3)
    for (let i = 0; i < g.attributes.position.count; i++) col.set([c.r, c.g, c.b], (o + i) * 3)
    o += g.attributes.position.count
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
  out.setAttribute('color', new THREE.BufferAttribute(col, 3))
  out.computeBoundingSphere()
  return out
}

/** Street / canal lamp: post + emissive globe (blooms at dusk and night). */
export function lamps(group, list, opts = {}) {
  const post = solid(opts.post || '#22262c', { roughness: 0.5, metalness: 0.5, rim: 0.3 })
  const h = opts.height || 5
  group.add(instanced(new THREE.CylinderGeometry(0.07, 0.11, h, 8).translate(0, h / 2, 0), post, list))
  group.add(instanced(new THREE.SphereGeometry(opts.r || 0.22, 12, 8).translate(0, h + 0.1, 0), glow(opts.light || '#ffd9a0', opts.lit ? 6 : 1.2), list, { shadow: false }))
}
