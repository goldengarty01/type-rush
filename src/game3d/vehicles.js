import * as THREE from 'three'
import { SPECS } from '../game/cars.js'
import { enhance, glow, pbr, solid } from './materials.js'

// 3D vehicles. Local axes: forward = -Z, up = +Y, right = +X. Origin = ground under the centre.
// Each build returns { group, wheels, exhausts, wingtips, head, vapor, update(state) }.

const SKIN = '#e9b48f'

function paint(color) {
  const m = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color),
    metalness: 0.45,
    roughness: 0.32,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
  })
  return enhance(m, { rim: 0.5 })
}

const GLASS = () =>
  enhance(new THREE.MeshPhysicalMaterial({ color: '#0b1118', metalness: 0.2, roughness: 0.04, clearcoat: 1, envMapIntensity: 1.6 }), { rim: 0.7 })
const TYRE = () => solid('#16171a', { roughness: 0.92, rim: 0.1 })
const RIM = () => new THREE.MeshStandardMaterial({ color: '#c9ccd2', metalness: 1, roughness: 0.22 })
const TRIM = () => solid('#15171b', { roughness: 0.5, rim: 0.2 })
const CHROME = () => new THREE.MeshStandardMaterial({ color: '#e6e9ee', metalness: 1, roughness: 0.12 })

function add(parent, geo, mat, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat)
  m.position.set(x, y, z)
  m.castShadow = shadow
  m.receiveShadow = true
  parent.add(m)
  return m
}

/** Profile (side view, forward = +x) → extruded body, rotated so forward = -Z. */
function extrudeProfile(points, width, bevel = 0.1, curve = 10) {
  const sh = new THREE.Shape()
  points(sh)
  const g = new THREE.ExtrudeGeometry(sh, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 4, curveSegments: curve })
  g.translate(0, 0, -(width - bevel * 2) / 2)
  g.rotateY(Math.PI / 2)
  g.computeVertexNormals()
  return g
}

/** Lower body of a road car from the 2D spec: the bodyPath outline without the roof. */
function lowerBody(s) {
  const xr = -s.L / 2
  const xf = s.L / 2
  return (p) => {
    p.moveTo(xr + 0.15, s.c + 0.06)
    p.lineTo(xr + 0.03, s.c + 0.2)
    p.quadraticCurveTo(xr - 0.04, (s.c + s.tail) / 2, xr + 0.02, s.tail)
    p.quadraticCurveTo(xr + 0.04, s.deck, xr + 0.32, s.deck)
    p.lineTo(s.rw, s.deck + 0.02)
    p.lineTo(s.cowl, s.hood + 0.04)
    p.quadraticCurveTo((s.cowl + xf) / 2, s.hood + 0.06, xf - 0.16, s.hood - 0.03)
    p.quadraticCurveTo(xf + 0.03, s.hood - 0.07, xf, s.nose)
    p.quadraticCurveTo(xf + 0.03, s.c + 0.16, xf - 0.12, s.c + 0.06)
    p.closePath()
  }
}

/** Greenhouse: a tapered prism (tumblehome) from belt line to roof. Coordinates in profile x. */
function cabinGeometry(s, W) {
  const yb0 = s.deck + 0.02
  const yb1 = s.hood + 0.04
  const wb = W / 2 - 0.08
  const wt = W / 2 - 0.26
  const v = [
    [s.rw, yb0, -wb], [s.cowl, yb1, -wb], [s.roofF, s.H, -wt], [s.roofR, s.H, -wt],
    [s.rw, yb0, wb], [s.cowl, yb1, wb], [s.roofF, s.H, wt], [s.roofR, s.H, wt],
  ]
  const faces = [
    [0, 1, 2, 3], [7, 6, 5, 4], [3, 2, 6, 7], [1, 5, 6, 2], [0, 3, 7, 4],
  ]
  const pos = []
  for (const f of faces) {
    const [a, b, c, d] = f.map((i) => v[i])
    pos.push(...a, ...b, ...c, ...a, ...c, ...d)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  // profile x → -Z, side z → X
  g.rotateY(Math.PI / 2)
  g.computeVertexNormals()
  return g
}

function wheel(r, w, rimMat, tyreMat) {
  const g = new THREE.Group()
  const tyre = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 28, 1), tyreMat)
  tyre.rotation.z = Math.PI / 2
  tyre.castShadow = true
  g.add(tyre)
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.66, r * 0.66, w + 0.02, 20), rimMat)
  hub.rotation.z = Math.PI / 2
  g.add(hub)
  // spokes so the spin is visible
  for (let k = 0; k < 5; k++) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, r * 0.18, r * 1.2), tyreMat)
    sp.rotation.x = (k / 5) * Math.PI
    g.add(sp)
  }
  return g
}

function driver(parent, x, y, z, helmetColor, opts = {}) {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  add(g, new THREE.CylinderGeometry(0.2, 0.24, 0.5, 12), solid(opts.suit || '#1f2a44', { sss: 0.1 }), 0, -0.3, 0)
  const head = add(g, new THREE.SphereGeometry(0.15, 20, 14), opts.helmet === false ? solid(SKIN, { sss: 0.6, sssColor: '#ff8866' }) : paint(helmetColor), 0, 0.02, 0)
  if (opts.helmet !== false) {
    const visor = add(g, new THREE.SphereGeometry(0.152, 20, 10, -Math.PI * 0.35, Math.PI * 0.7, Math.PI * 0.35, Math.PI * 0.25), GLASS(), 0, 0.02, 0)
    visor.rotation.y = Math.PI
  }
  parent.add(g)
  return { group: g, head }
}

/** Santa cap that bends back with speed (Christmas themes). */
export function santaCap(r = 0.16) {
  const g = new THREE.Group()
  const red = solid('#d0182c', { roughness: 0.85, sss: 0.4, sssColor: '#ff4040' })
  const white = solid('#f4f4f4', { roughness: 0.95, sss: 0.6, sssColor: '#cfe0ff' })
  const brim = new THREE.Mesh(new THREE.TorusGeometry(r * 1.02, r * 0.28, 10, 24), white)
  brim.rotation.x = Math.PI / 2
  g.add(brim)
  const tip = new THREE.Group()
  const cone = new THREE.Mesh(new THREE.ConeGeometry(r * 1.0, r * 3.2, 18, 4, true), red)
  cone.position.y = r * 1.5
  tip.add(cone)
  const pom = new THREE.Mesh(new THREE.SphereGeometry(r * 0.38, 12, 10), white)
  pom.position.y = r * 3.1
  tip.add(pom)
  g.add(tip)
  g.userData.tip = tip
  for (const m of [brim, cone, pom]) m.castShadow = true
  return g
}

// ------------------------------------------------------------------ road cars
function roadCar(def) {
  const s = SPECS[def.type]
  const W = def.type === 'hatch' ? 1.76 : def.type === 'super' ? 2.0 : 1.88
  const g = new THREE.Group()
  const body = paint(def.color)
  add(g, extrudeProfile(lowerBody(s), W, 0.12), body)
  const cab = add(g, cabinGeometry(s, W), GLASS())
  cab.castShadow = true
  // roof panel and pillars in body colour
  const roofLen = s.roofF - s.roofR
  add(g, new THREE.BoxGeometry(W - 0.5, 0.05, roofLen + 0.04), body, 0, s.H + 0.012, -(s.roofF + s.roofR) / 2)
  if (s.pillar != null) add(g, new THREE.BoxGeometry(W - 0.2, (s.H - s.belt) * 0.9, 0.09), body, 0, (s.H + s.belt) / 2, -s.pillar)
  if (def.stripe) {
    const st = solid(def.stripe, { roughness: 0.35, rim: 0.3 })
    add(g, new THREE.BoxGeometry(0.34, 0.02, s.L * 0.36), st, 0, s.hood + 0.065, -(s.cowl + s.L / 2) / 2)
    add(g, new THREE.BoxGeometry(0.34, 0.02, roofLen), st, 0, s.H + 0.04, -(s.roofF + s.roofR) / 2)
  }
  // bumpers, grille, diffuser
  add(g, new THREE.BoxGeometry(W - 0.25, 0.16, 0.08), TRIM(), 0, s.c + 0.16, s.L / 2 - 0.02)
  add(g, new THREE.BoxGeometry(W * 0.55, 0.14, 0.06), TRIM(), 0, s.nose - 0.12, -s.L / 2 + 0.02)
  // lights (emissive → bloom)
  const tail = []
  for (const sx of [-1, 1]) {
    add(g, new THREE.BoxGeometry(0.38, 0.09, 0.04), glow('#ffffff', 4), sx * (W / 2 - 0.3), s.nose - 0.02, -s.L / 2 + 0.06, false)
    tail.push(add(g, new THREE.BoxGeometry(0.42, 0.1, 0.04), glow('#ff1a1a', 1.6).clone(), sx * (W / 2 - 0.3), s.tail - 0.06, s.L / 2 - 0.0, false))
    add(g, new THREE.BoxGeometry(0.06, 0.08, 0.16), body, sx * (W / 2 + 0.04), s.belt + 0.08, -s.cowl + 0.15) // mirrors
  }
  if (s.scoop) add(g, new THREE.BoxGeometry(0.5, 0.1, 0.8), TRIM(), 0, s.hood + 0.1, -(s.cowl + s.L / 2) / 2 - 0.2)
  if (s.intake) for (const sx of [-1, 1]) add(g, new THREE.BoxGeometry(0.06, 0.28, 0.7), TRIM(), sx * (W / 2 + 0.01), s.c + 0.42, -s.rw - 0.5)
  const wingtips = []
  if (s.wing) {
    add(g, new THREE.BoxGeometry(W - 0.1, 0.04, 0.32), TRIM(), 0, s.wing, s.L / 2 - 0.3)
    for (const sx of [-1, 1]) {
      add(g, new THREE.BoxGeometry(0.05, s.wing - s.deck, 0.1), TRIM(), sx * 0.55, (s.wing + s.deck) / 2, s.L / 2 - 0.3)
      add(g, new THREE.BoxGeometry(0.03, 0.16, 0.36), TRIM(), sx * (W / 2 - 0.04), s.wing + 0.02, s.L / 2 - 0.3)
      wingtips.push(new THREE.Vector3(sx * (W / 2 - 0.04), s.wing + 0.06, s.L / 2 - 0.15))
    }
  }
  // exhausts
  const exhausts = []
  const pipes = def.type === 'super' ? [-0.25, 0.25] : def.type === 'muscle' || def.type === 'sports' ? [-0.6, 0.6] : [0.55]
  for (const px of pipes) {
    add(g, new THREE.CylinderGeometry(0.05, 0.05, 0.18, 12).rotateX(Math.PI / 2), CHROME(), px, s.c + 0.12, s.L / 2 + 0.02, false)
    exhausts.push(new THREE.Vector3(px, s.c + 0.12, s.L / 2 + 0.1))
  }
  // wheels
  const wheels = []
  const tyreM = TYRE()
  const rimM = RIM()
  for (const wz of [-s.wb / 2 - 0.05, s.wb / 2 - 0.05]) {
    for (const sx of [-1, 1]) {
      const w = wheel(s.r, 0.25, rimM, tyreM)
      w.position.set(sx * (W / 2 - 0.12), s.r, -wz)
      g.add(w)
      wheels.push(w)
    }
  }
  const head = driver(g, -0.32, s.belt + 0.32, -((s.roofF + s.roofR) / 2) + 0.1, def.stripe || '#ffffff', { helmet: false })
  return {
    group: g, wheels, exhausts, wingtips, tail, head: head.head, headWorldY: s.belt + 0.34,
    vapor: { len: s.L * 1.15, radius: W * 0.85, y: s.H * 0.5, strength: def.type === 'super' ? 1 : def.type === 'sports' ? 0.8 : 0.45 },
    diamonds: def.type === 'super',
    radius: s.r,
  }
}

// ------------------------------------------------------------------ formula car
function formulaCar(def) {
  const g = new THREE.Group()
  const body = paint(def.color)
  const carbon = solid('#141518', { roughness: 0.35, metalness: 0.3, rim: 0.4 })
  const accent = solid(def.stripe || '#ffffff', { roughness: 0.35, rim: 0.4 })
  // monocoque: lofted along z using a lathe-like stretched capsule
  const tub = add(g, new THREE.CapsuleGeometry(0.36, 2.6, 8, 18), body, 0, 0.42, 0.1)
  tub.rotation.x = Math.PI / 2
  tub.scale.set(1.15, 1, 0.62)
  const nose = add(g, new THREE.ConeGeometry(0.24, 1.6, 16), body, 0, 0.32, -2.15)
  nose.rotation.x = -Math.PI / 2
  nose.scale.set(1.4, 1, 0.7)
  // sidepods
  for (const sx of [-1, 1]) {
    const pod = add(g, new THREE.CapsuleGeometry(0.26, 1.3, 6, 14), body, sx * 0.62, 0.36, 0.45)
    pod.rotation.x = Math.PI / 2
    pod.scale.set(1.2, 1, 0.75)
    add(g, new THREE.BoxGeometry(0.04, 0.32, 0.9), accent, sx * 0.88, 0.4, 0.45)
  }
  // engine cover / airbox
  const air = add(g, new THREE.CapsuleGeometry(0.18, 1.3, 6, 12), body, 0, 0.78, 0.75)
  air.rotation.x = Math.PI / 2 + 0.12
  // front wing
  add(g, new THREE.BoxGeometry(1.9, 0.04, 0.5), carbon, 0, 0.12, -2.65)
  add(g, new THREE.BoxGeometry(1.8, 0.03, 0.22), accent, 0, 0.2, -2.55)
  const wingtips = []
  for (const sx of [-1, 1]) {
    add(g, new THREE.BoxGeometry(0.03, 0.26, 0.56), carbon, sx * 0.95, 0.2, -2.62)
    wingtips.push(new THREE.Vector3(sx * 0.96, 0.3, -2.4))
  }
  // rear wing on endplates
  add(g, new THREE.BoxGeometry(1.05, 0.05, 0.36), carbon, 0, 0.98, 2.35)
  add(g, new THREE.BoxGeometry(1.05, 0.04, 0.2), accent, 0, 1.08, 2.42)
  for (const sx of [-1, 1]) {
    add(g, new THREE.BoxGeometry(0.03, 0.62, 0.62), carbon, sx * 0.54, 0.78, 2.35)
    wingtips.push(new THREE.Vector3(sx * 0.55, 1.08, 2.62))
  }
  add(g, new THREE.BoxGeometry(0.08, 0.5, 0.1), carbon, 0, 0.72, 2.2)
  // halo
  const halo = add(g, new THREE.TorusGeometry(0.34, 0.035, 8, 24, Math.PI * 1.1), carbon, 0, 0.82, -0.25)
  halo.rotation.set(-Math.PI / 2, 0, -Math.PI * 0.05)
  add(g, new THREE.CylinderGeometry(0.03, 0.03, 0.34), carbon, 0, 0.72, -0.62)
  // rain light
  const tail = [add(g, new THREE.BoxGeometry(0.12, 0.1, 0.03), glow('#ff1a1a', 2).clone(), 0, 0.5, 2.48, false)]
  const exhausts = [new THREE.Vector3(0, 0.58, 2.45)]
  add(g, new THREE.CylinderGeometry(0.06, 0.07, 0.22, 12).rotateX(Math.PI / 2), CHROME(), 0, 0.58, 2.35, false)
  const wheels = []
  const tyreM = TYRE()
  const rimM = RIM()
  for (const [wz, wr, ww] of [[-1.75, 0.34, 0.32], [1.85, 0.37, 0.4]]) {
    for (const sx of [-1, 1]) {
      const w = wheel(wr, ww, rimM, tyreM)
      w.position.set(sx * 0.82, wr, wz)
      g.add(w)
      wheels.push(w)
    }
  }
  const d = driver(g, 0, 0.82, -0.12, def.stripe || '#ffe14a')
  return {
    group: g, wheels, exhausts, wingtips, tail, head: d.head, headWorldY: 0.84,
    vapor: { len: 5.6, radius: 1.3, y: 0.55, strength: 1 }, diamonds: true, radius: 0.36,
  }
}

// ------------------------------------------------------------------ sleigh
function reindeer(lead) {
  const g = new THREE.Group()
  const fur = solid('#7a5233', { roughness: 0.9, sss: 0.3, sssColor: '#c08050' })
  const dark = solid('#4a3020', { roughness: 0.9 })
  const body = add(g, new THREE.CapsuleGeometry(0.28, 0.75, 6, 12), fur, 0, 1.05, 0)
  body.rotation.x = Math.PI / 2
  const neck = add(g, new THREE.CylinderGeometry(0.1, 0.15, 0.55, 10), fur, 0, 1.38, -0.55)
  neck.rotation.x = -0.6
  const head = add(g, new THREE.CapsuleGeometry(0.11, 0.22, 4, 10), fur, 0, 1.62, -0.72)
  head.rotation.x = Math.PI / 2 + 0.3
  const nose = add(g, new THREE.SphereGeometry(0.06, 10, 8), lead ? glow('#ff2020', 5) : dark, 0, 1.57, -0.92, false)
  for (const sx of [-1, 1]) {
    const antler = new THREE.Group()
    antler.position.set(sx * 0.08, 1.78, -0.66)
    add(antler, new THREE.CylinderGeometry(0.015, 0.025, 0.36), solid('#c9a77a'), sx * 0.08, 0.15, 0).rotation.z = -sx * 0.5
    add(antler, new THREE.CylinderGeometry(0.012, 0.018, 0.18), solid('#c9a77a'), sx * 0.12, 0.26, -0.06).rotation.x = -0.8
    g.add(antler)
  }
  const legs = []
  for (const [lx, lz] of [[-0.15, -0.38], [0.15, -0.38], [-0.15, 0.38], [0.15, 0.38]]) {
    const pivot = new THREE.Group()
    pivot.position.set(lx, 0.95, lz)
    add(pivot, new THREE.CylinderGeometry(0.045, 0.035, 0.85, 8), dark, 0, -0.42, 0)
    g.add(pivot)
    legs.push(pivot)
  }
  // jingle-bell collar
  add(g, new THREE.TorusGeometry(0.15, 0.03, 8, 16), solid('#b01020'), 0, 1.3, -0.45).rotation.x = Math.PI / 2 - 0.6
  add(g, new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshStandardMaterial({ color: '#ffd54a', metalness: 1, roughness: 0.25 }), 0, 1.2, -0.58)
  g.userData.legs = legs
  g.userData.nose = nose
  return g
}

function sleigh(def) {
  const g = new THREE.Group()
  const red = paint(def.color)
  const gold = new THREE.MeshStandardMaterial({ color: '#e8b83a', metalness: 1, roughness: 0.25 })
  const L = 2.8
  // curled sleigh body from a side profile
  add(g, extrudeProfile((p) => {
    p.moveTo(-L / 2, 0.45)
    p.lineTo(L / 2 - 0.3, 0.45)
    p.quadraticCurveTo(L / 2 + 0.25, 0.5, L / 2 + 0.1, 1.05)
    p.quadraticCurveTo(L / 2 - 0.05, 1.25, L / 2 - 0.25, 1.05)
    p.lineTo(-L / 2 + 0.35, 0.95)
    p.quadraticCurveTo(-L / 2 - 0.1, 1.55, -L / 2 - 0.25, 1.45)
    p.quadraticCurveTo(-L / 2 - 0.15, 0.7, -L / 2, 0.45)
  }, 1.4, 0.1), red).position.z = 1.6
  add(g, new THREE.BoxGeometry(1.42, 0.06, 2.4), gold, 0, 0.97, 1.6)
  // runners
  for (const sx of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.6, 0.1, 3.2), new THREE.Vector3(sx * 0.6, 0.08, 1.0), new THREE.Vector3(sx * 0.6, 0.1, -0.1),
      new THREE.Vector3(sx * 0.6, 0.45, -0.45), new THREE.Vector3(sx * 0.6, 0.7, -0.2),
    ])
    add(g, new THREE.TubeGeometry(curve, 40, 0.045, 8), gold)
    for (const z of [0.6, 2.4]) add(g, new THREE.CylinderGeometry(0.03, 0.03, 0.4), gold, sx * 0.6, 0.3, z)
  }
  // Santa
  const santa = new THREE.Group()
  santa.position.set(0, 1.0, 1.9)
  add(santa, new THREE.SphereGeometry(0.42, 18, 14), solid('#c8102e', { sss: 0.3, sssColor: '#ff5050' }), 0, 0.35, 0).scale.set(1, 1.1, 0.9)
  add(santa, new THREE.TorusGeometry(0.3, 0.06, 8, 18), solid('#141414'), 0, 0.3, 0).rotation.x = Math.PI / 2
  add(santa, new THREE.SphereGeometry(0.17, 18, 14), solid(SKIN, { sss: 0.6, sssColor: '#ff8866' }), 0, 0.9, 0)
  add(santa, new THREE.SphereGeometry(0.17, 14, 10, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), solid('#f5f5f5', { sss: 0.5 }), 0, 0.86, -0.04)
  g.add(santa)
  // sack of presents
  add(g, new THREE.SphereGeometry(0.42, 14, 10), solid('#7a5a32', { roughness: 0.95 }), 0, 1.35, 2.75).scale.set(1, 1.15, 0.9)
  const deer = [reindeer(true), reindeer(false)]
  deer[0].position.set(0, 0, -2.6)
  deer[1].position.set(0, 0, -1.2)
  g.add(...deer)
  // reins
  for (const sx of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(sx * 0.2, 1.4, 1.7), new THREE.Vector3(sx * 0.15, 1.25, 0), new THREE.Vector3(sx * 0.12, 1.35, -2.4)])
    add(g, new THREE.TubeGeometry(c, 20, 0.012, 5), solid('#3a2a1a'), 0, 0, 0, false)
  }
  g.position.z = -0.3
  const outer = new THREE.Group()
  outer.add(g)
  return {
    group: outer, wheels: [], exhausts: [], wingtips: [], tail: [], deer, head: santa.children[2], headWorldY: 1.9, sleigh: true,
    vapor: { len: 6.8, radius: 1.6, y: 1.1, strength: 0.4 }, radius: 0.3,
  }
}

// ------------------------------------------------------------------ boats
/** Hull from a top-view outline (bow at -Z), extruded upward with a rounded edge. */
function hull(L, W, H, bowFrac = 0.38, bevel = 0.12) {
  const sh = new THREE.Shape()
  const bowStart = L / 2 - L * bowFrac
  sh.moveTo(-W / 2, -L / 2)
  sh.lineTo(W / 2, -L / 2)
  sh.lineTo(W / 2, bowStart)
  sh.quadraticCurveTo(W / 2, L / 2 - 0.2, 0, L / 2)
  sh.quadraticCurveTo(-W / 2, L / 2 - 0.2, -W / 2, bowStart)
  sh.closePath()
  const g = new THREE.ExtrudeGeometry(sh, { depth: H, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 16 })
  g.rotateX(-Math.PI / 2) // shape y → -Z (bow forward), extrude → +Y
  // V-shaped bottom: pull the lowest vertices toward the keel
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    if (y < H * 0.3) p.setX(i, p.getX(i) * (0.55 + 0.45 * (Math.max(0, y) / (H * 0.3)) ** 0.7))
  }
  g.computeVertexNormals()
  return g
}

function boat(def) {
  const g = new THREE.Group()
  const t = def.type
  const body = paint(def.color)
  const white = paint('#f2f2f0')
  const exhausts = []
  const wingtips = []
  let head = null
  let rower = null
  const dark = TRIM()
  if (t === 'dinghy') {
    add(g, hull(4.1, 1.9, 0.45, 0.35, 0.22), solid('#5a636e', { roughness: 0.6, rim: 0.3 }), 0, -0.25, 0)
    add(g, new THREE.BoxGeometry(1.3, 0.05, 3.2), solid('#2a2f36'), 0, 0.12, 0.2)
    add(g, new THREE.BoxGeometry(0.3, 0.6, 0.35), solid(def.color), 0, 0.45, 2.05)
    head = driver(g, 0, 1.0, 1.2, def.color, { helmet: false, suit: '#2f7dd1' }).head
  } else if (t === 'gondola') {
    // long black banana-shaped hull with raised ends
    add(g, extrudeProfile((p) => {
      p.moveTo(-3.6, 0.9)
      p.quadraticCurveTo(-3.2, 0.15, -2.2, 0.0)
      p.lineTo(2.2, 0.0)
      p.quadraticCurveTo(3.4, 0.2, 3.75, 1.35)
      p.lineTo(3.6, 1.4)
      p.quadraticCurveTo(3.0, 0.55, 2.0, 0.55)
      p.lineTo(-2.2, 0.55)
      p.quadraticCurveTo(-3.1, 0.6, -3.5, 1.0)
      p.closePath()
    }, 1.35, 0.1), solid('#101114', { roughness: 0.25, metalness: 0.1, rim: 0.6 }), 0, -0.35, 0)
    // ferro (silver comb) on the bow
    add(g, new THREE.BoxGeometry(0.06, 0.75, 0.28), CHROME(), 0, 1.4, -3.65)
    for (let k = 0; k < 6; k++) add(g, new THREE.BoxGeometry(0.05, 0.04, 0.28), CHROME(), 0, 1.15 + k * 0.08, -3.85)
    add(g, new THREE.BoxGeometry(0.9, 0.35, 1.0), solid('#7a1020', { roughness: 0.9 }), 0, 0.35, 0.2) // seat
    // gondolier standing at the stern with an oar
    const gg = new THREE.Group()
    gg.position.set(0.15, 0.2, 2.75)
    for (let k = 0; k < 5; k++) add(gg, new THREE.CylinderGeometry(0.21, 0.21, 0.1, 14), solid(k % 2 ? '#ffffff' : '#1a2a6a', { sss: 0.2 }), 0, 1.0 + k * 0.1, 0)
    add(gg, new THREE.CylinderGeometry(0.16, 0.18, 0.8, 10), solid('#151515'), 0, 0.45, 0)
    head = add(gg, new THREE.SphereGeometry(0.14, 16, 12), solid(SKIN, { sss: 0.6, sssColor: '#ff8866' }), 0, 1.68, 0)
    add(gg, new THREE.CylinderGeometry(0.2, 0.2, 0.06, 18), solid('#e8d08a'), 0, 1.8, 0) // straw boater
    add(gg, new THREE.CylinderGeometry(0.12, 0.12, 0.12, 14), solid('#e8d08a'), 0, 1.86, 0)
    const oar = new THREE.Group()
    oar.position.set(0.25, 1.3, 0)
    add(oar, new THREE.CylinderGeometry(0.025, 0.025, 3.6), solid('#c7a36a'), 0.6, -1.0, 0).rotation.z = 0.5
    gg.add(oar)
    g.add(gg)
    rower = oar
  } else if (t === 'runabout') {
    add(g, hull(5.6, 2.0, 0.75, 0.4), pbr('wood', { roughness: 0.4, rim: 0.4 }), 0, -0.3, 0)
    add(g, new THREE.BoxGeometry(1.9, 0.04, 1.5), white, 0, 0.58, -1.6)
    const ws = add(g, new THREE.BoxGeometry(1.7, 0.4, 0.04), GLASS(), 0, 0.8, -0.6)
    ws.rotation.x = -0.4
    add(g, new THREE.BoxGeometry(1.6, 0.3, 0.6), solid('#e8dcc2', { roughness: 0.8 }), 0, 0.6, 0.3)
    head = driver(g, -0.35, 1.25, -0.1, '#ffffff', { helmet: false, suit: '#f2f2f0' }).head
    exhausts.push(new THREE.Vector3(0, 0.3, 2.9))
  } else if (t === 'jetski') {
    add(g, hull(3.2, 1.15, 0.55, 0.45, 0.14), body, 0, -0.25, 0)
    add(g, new THREE.CapsuleGeometry(0.22, 1.0, 6, 12).rotateX(Math.PI / 2), solid('#151515', { roughness: 0.6 }), 0, 0.55, 0.3)
    add(g, new THREE.BoxGeometry(0.8, 0.05, 0.05), CHROME(), 0, 0.95, -0.55)
    head = driver(g, 0, 1.45, 0.1, def.stripe || '#111111', { suit: '#0b3a6a' }).head
  } else if (t === 'offshore') {
    add(g, hull(7.4, 2.2, 0.9, 0.42), white, 0, -0.35, 0)
    add(g, new THREE.BoxGeometry(2.24, 0.25, 6.0), body, 0, 0.2, 0.2)
    add(g, new THREE.BoxGeometry(2.0, 0.08, 5.2), solid(def.stripe || '#fff'), 0, 0.4, 0.2)
    const canopy = add(g, new THREE.SphereGeometry(0.75, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), GLASS(), 0, 0.55, 0.4)
    canopy.scale.set(1.2, 0.8, 1.8)
    for (const sx of [-0.5, 0.5]) {
      add(g, new THREE.BoxGeometry(0.45, 0.6, 0.5), dark, sx, 0.4, 3.6)
      exhausts.push(new THREE.Vector3(sx, 0.2, 3.9))
    }
    head = driver(g, -0.35, 1.0, 0.3, '#ffffff').head
  } else if (t === 'hydroplane') {
    // three-point hydroplane: two sponsons, a cockpit pod, a tail wing with fins
    for (const sx of [-1, 1]) add(g, hull(6.8, 0.9, 0.5, 0.3, 0.1), body, sx * 1.15, -0.15, -0.2)
    add(g, new THREE.BoxGeometry(2.2, 0.12, 5.0), body, 0, 0.32, 0)
    add(g, new THREE.BoxGeometry(1.9, 0.04, 4.2), solid(def.stripe || '#111'), 0, 0.4, 0)
    const pod = add(g, new THREE.CapsuleGeometry(0.42, 2.4, 6, 14).rotateX(Math.PI / 2), body, 0, 0.6, 0.6)
    pod.scale.set(1, 0.8, 1)
    add(g, new THREE.SphereGeometry(0.45, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), GLASS(), 0, 0.85, -0.2).scale.set(0.9, 0.8, 1.3)
    add(g, new THREE.BoxGeometry(2.9, 0.06, 0.6), dark, 0, 1.55, 2.95)
    for (const sx of [-1, 1]) {
      add(g, new THREE.BoxGeometry(0.06, 1.1, 0.8), body, sx * 1.4, 1.1, 2.95)
      wingtips.push(new THREE.Vector3(sx * 1.45, 1.65, 3.3))
    }
    add(g, new THREE.CylinderGeometry(0.3, 0.26, 0.6, 16).rotateX(Math.PI / 2), CHROME(), 0, 0.75, 3.05)
    exhausts.push(new THREE.Vector3(0, 0.75, 3.4))
    head = driver(g, 0, 1.0, -0.2, def.stripe || '#ffe14a').head
  }
  return {
    group: g, wheels: [], exhausts, wingtips, tail: [], head, headWorldY: head ? head.getWorldPosition(new THREE.Vector3()).y : 1.2,
    rower, boat: true,
    vapor: { len: (t === 'gondola' ? 7.4 : t === 'offshore' ? 7.6 : 6) * 1.05, radius: 1.8, y: 0.6, strength: t === 'hydroplane' ? 1 : t === 'offshore' ? 0.6 : 0.2 },
    diamonds: t === 'hydroplane' || t === 'offshore', radius: 0.3,
  }
}

const BOAT_TYPES = new Set(['dinghy', 'gondola', 'runabout', 'jetski', 'offshore', 'hydroplane'])

/** Builds the 3D model for a vehicle def from shared/game.js. */
export function buildVehicle(def) {
  const v = def.type === 'formula' ? formulaCar(def) : def.type === 'sleigh' ? sleigh(def) : BOAT_TYPES.has(def.type) ? boat(def) : roadCar(def)
  v.group.traverse((o) => {
    if (o.isMesh) o.receiveShadow = true
  })
  v.def = def
  return v
}

/** Per-frame animation of a vehicle. st: { speed, accel, t, dt, brake, cap } */
export function animateVehicle(v, st) {
  const spin = (st.speed * st.dt) / (v.radius || 0.33)
  for (const w of v.wheels) w.rotation.x -= spin
  for (const m of v.tail) m.material.color.setRGB(1, 0.1, 0.1).multiplyScalar(st.brake ? 5 : 1.6)
  if (v.deer) {
    const gallop = st.t * (3 + Math.min(st.speed, 40) * 0.25)
    v.deer.forEach((d, i) => {
      const legs = d.userData.legs
      const ph = gallop + i * 0.7
      legs[0].rotation.x = Math.sin(ph) * 0.7
      legs[1].rotation.x = Math.sin(ph + 0.4) * 0.7
      legs[2].rotation.x = Math.sin(ph + Math.PI) * 0.7
      legs[3].rotation.x = Math.sin(ph + Math.PI + 0.4) * 0.7
      d.position.y = Math.abs(Math.sin(ph)) * 0.12 * Math.min(1, st.speed / 6)
    })
  }
  if (v.rower) v.rower.rotation.x = Math.sin(st.t * 2.2) * 0.45
  if (v.cap) {
    const tip = v.cap.userData.tip
    const k = Math.min(1, st.speed / 25)
    tip.rotation.x = 0.35 + k * 0.9 + Math.sin(st.t * 14) * 0.08 * k
  }
}
