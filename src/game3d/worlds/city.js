import * as THREE from 'three'
import { glow, pbr, solid } from '../materials.js'
import { GLSL_NOISE, mulberry } from '../noise.js'
import { SHARED } from '../materials.js'
import { FINISH_Z, ROAD_HALF, START_Z, Z_FAR, Z_NEAR } from '../space.js'
import { createReflectiveSurface } from '../water.js'
import { boardTex, instanced, LEN, lamps, MIDZ, road, scatter } from './common.js'

// City streets: the blocks are laid out by wave function collapse (effect 22) and the
// buildings' windows use interior mapping (effect 23) to show rooms behind the glass.

// ---------------------------------------------------------------- wave function collapse
const TILES = ['tower', 'office', 'apartment', 'shop', 'park', 'plaza', 'parking']
const W = { tower: 1.4, office: 2.4, apartment: 3, shop: 3, park: 0.7, plaza: 0.45, parking: 0.4 }
const OK = {
  tower: ['tower', 'office', 'plaza'],
  office: ['tower', 'office', 'apartment', 'shop', 'plaza'],
  apartment: ['office', 'apartment', 'shop', 'park'],
  shop: ['apartment', 'shop', 'office', 'park', 'parking'],
  park: ['apartment', 'shop', 'park'],
  plaza: ['tower', 'office', 'shop'],
  parking: ['shop', 'apartment'],
}
const bit = (t) => 1 << TILES.indexOf(t)
const ALL = (1 << TILES.length) - 1
// adjacency must be symmetric for constraint propagation: a allows b ⇔ b allows a
const COMPAT = TILES.map((t) => TILES.reduce((m, n) => (OK[t].includes(n) || OK[n].includes(t) ? m | bit(n) : m), 0))
// front row → back row: behind a tower there is only a tower or an office block
const BEHIND = TILES.map((t) => (t === 'tower' ? bit('tower') | bit('office') : ALL))
// back row → front row is the transpose of BEHIND
const FRONT = TILES.map((_, j) => TILES.reduce((m, n, i) => (BEHIND[i] & (1 << j) ? m | (1 << i) : m), 0))

/**
 * Collapses a cols × rows grid. Neighbours along the street use COMPAT; front → back uses BEHIND.
 * Returns tile names, or null on contradiction.
 */
export function waveCollapse(cols, rows, seed, bias) {
  const r = mulberry(seed)
  const n = cols * rows
  const cell = new Uint8Array(n).fill(ALL)
  const pop = (m) => {
    let c = 0
    for (; m; m &= m - 1) c++
    return c
  }
  const allowedFrom = (m, table) => {
    let out = 0
    for (let i = 0; i < TILES.length; i++) if (m & (1 << i)) out |= table[i]
    return out
  }
  const propagate = (start) => {
    const stack = [start]
    while (stack.length) {
      const i = stack.pop()
      const c = i % cols
      const row = Math.floor(i / cols)
      const nb = []
      if (c > 0) nb.push([i - 1, COMPAT])
      if (c < cols - 1) nb.push([i + 1, COMPAT])
      if (row === 0 && rows > 1) nb.push([i + cols, BEHIND])
      if (row === 1) nb.push([i - cols, FRONT])
      for (const [j, table] of nb) {
        const before = cell[j]
        const after = before & allowedFrom(cell[i], table)
        if (after === 0) return false
        if (after !== before) {
          cell[j] = after
          stack.push(j)
        }
      }
    }
    return true
  }
  for (let step = 0; step < n; step++) {
    // lowest entropy (fewest options), random tie-break
    let best = -1
    let bestE = 99
    for (let i = 0; i < n; i++) {
      const p = pop(cell[i])
      if (p <= 1) continue
      const e = p + r() * 0.5
      if (e < bestE) {
        bestE = e
        best = i
      }
    }
    if (best < 0) break
    // weighted choice among remaining options
    const opts = TILES.map((t, k) => (cell[best] & (1 << k) ? W[t] * bias(best % cols, t) : 0))
    const sum = opts.reduce((a, b) => a + b, 0)
    let x = r() * sum
    let k = 0
    while (k < opts.length - 1 && (x -= opts[k]) > 0) k++
    while (!(cell[best] & (1 << k))) k = (k + 1) % TILES.length
    cell[best] = 1 << k
    if (!propagate(best)) return null
  }
  return [...cell].map((m) => TILES[Math.max(0, Math.round(Math.log2(m & -m)))])
}

// ---------------------------------------------------------------- interior mapping material
const STYLE = { tower: 0, office: 1, apartment: 2, shop: 3 }

function buildingMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { ...SHARED, uNight: { value: 0.75 } },
    vertexShader: /* glsl */ `
      attribute vec4 aB; // seed, style, floor height, lit fraction
      varying vec3 vW; varying vec3 vN; varying vec4 vB;
      void main(){ vB = aB; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir, uSunColor, uSkyColor; uniform float uTime, uNight;
      varying vec3 vW; varying vec3 vN; varying vec4 vB;
      ${GLSL_NOISE}
      vec3 roomColor(vec3 cellId, vec3 hitP, vec3 hitN, vec3 roomSize, float lit){
        float h = h31(cellId + vB.x);
        vec3 wall = mix(vec3(0.75, 0.7, 0.62), vec3(0.6, 0.68, 0.75), h31(cellId * 1.7));
        vec3 c;
        if (hitN.y > 0.5) c = vec3(0.35, 0.22, 0.14) * (0.8 + 0.4 * h); // floor (wood)
        else if (hitN.y < -0.5) c = vec3(0.85) + vec3(1.2, 1.0, 0.7) * smoothstep(0.35, 0.0, length(fract(hitP.xz / roomSize.xz) - 0.5)) * lit; // ceiling + lamp
        else {
          c = wall;
          // furniture silhouettes against the walls
          float fy = fract(hitP.y / roomSize.y);
          float fx = fract((hitP.x + hitP.z) / roomSize.x);
          if (fy < 0.32 && abs(fx - 0.5 - (h - 0.5) * 0.4) < 0.22) c *= 0.35;
          if (fy > 0.45 && fy < 0.7 && abs(fx - 0.3) < 0.08 && h > 0.5) c = vec3(0.7, 0.2, 0.15); // picture
        }
        vec3 lamp = mix(vec3(1.0, 0.82, 0.55), vec3(0.75, 0.85, 1.0), step(0.7, h));
        return c * mix(vec3(0.05, 0.06, 0.09), lamp * 2.2, lit);
      }
      void main(){
        vec3 N = normalize(vN);
        vec3 V = normalize(cameraPosition - vW);
        float style = vB.y;
        float fh = vB.z;
        float cw = style < 0.5 ? 2.6 : 3.4;
        vec3 roomSize = vec3(cw, fh, cw);
        if (N.y > 0.5) { // roof
          float n = vnoise(vW.xz * 0.6);
          gl_FragColor = vec4(vec3(0.22, 0.22, 0.24) * (0.6 + n * 0.3) * (0.3 + uSunColor * max(0.0, dot(N, uSunDir))), 1.0);
          return;
        }
        float hcoord = abs(N.x) > 0.5 ? vW.z : vW.x;
        vec2 cell = vec2(hcoord / cw, vW.y / fh);
        vec2 f = fract(cell);
        bool ground = vW.y < fh;
        float mx = style < 0.5 ? 0.04 : style < 1.5 ? 0.1 : 0.2;
        bool win = f.x > mx && f.x < 1.0 - mx && f.y > (style < 0.5 ? 0.06 : 0.22) && f.y < (style < 0.5 ? 0.96 : 0.86);
        if (style > 2.5 && ground) win = f.y < 0.78 && f.x > 0.05 && f.x < 0.95; // shopfront
        float ndl = max(0.0, dot(N, uSunDir));
        vec3 lightF = uSkyColor * 0.35 + uSunColor * ndl * 0.9;
        vec3 col;
        if (win) {
          // interior mapping: continue the view ray into a box room behind the glass
          vec3 rd = -V;
          vec3 p = vW + rd * 0.002;
          vec3 cellId = floor(p / roomSize);
          vec3 tA;
          vec3 nextP = (cellId + step(0.0, rd)) * roomSize;
          tA = (nextP - p) / rd;
          float t = min(tA.x, min(tA.y, tA.z));
          vec3 hitN = tA.x <= t ? vec3(-sign(rd.x), 0.0, 0.0) : tA.y <= t ? vec3(0.0, -sign(rd.y), 0.0) : vec3(0.0, 0.0, -sign(rd.z));
          vec3 hitP = p + rd * t;
          float lit = step(1.0 - vB.w, h31(cellId + vB.x * 3.1));
          if (style > 2.5 && ground) lit = 1.0;
          lit *= mix(0.25, 1.0, uNight);
          vec3 inside = roomColor(cellId, hitP, hitN, roomSize, lit);
          // blinds on some windows
          float blind = step(0.75, h31(cellId + 9.0)) * step(fract(vW.y * 4.0), 0.5) * 0.6;
          inside *= 1.0 - blind;
          float fres = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
          vec3 R = reflect(-V, N);
          vec3 sky = mix(uSkyColor * 0.6, uSkyColor * 1.4, clamp(R.y * 2.0, 0.0, 1.0)) + uSunColor * pow(max(dot(R, uSunDir), 0.0), 200.0) * 6.0;
          vec3 tint = style < 0.5 ? vec3(0.55, 0.7, 0.85) : vec3(0.85, 0.9, 0.95);
          col = mix(inside * tint, sky, clamp(fres + (style < 0.5 ? 0.25 : 0.08), 0.0, 1.0));
        } else {
          vec3 base;
          float n = fbm2(vW.xy * 0.5 + vW.zz * 0.5 + vB.x);
          if (style < 0.5) base = vec3(0.16, 0.19, 0.23) + 0.05 * n; // tower: dark metal mullions
          else if (style < 1.5) base = vec3(0.62, 0.6, 0.56) * (0.85 + 0.3 * n); // concrete office
          else if (style < 2.5) { // brick apartments
            vec2 b = vec2(hcoord * 4.0 + step(1.0, mod(floor(vW.y * 8.0), 2.0)) * 0.5, vW.y * 8.0);
            float mortar = step(0.9, fract(b.x)) + step(0.85, fract(b.y));
            base = mix(vec3(0.55, 0.26, 0.18) * (0.8 + 0.4 * h21(floor(b))), vec3(0.7, 0.68, 0.62), clamp(mortar, 0.0, 1.0));
          } else base = mix(vec3(0.8, 0.74, 0.62), vec3(0.6, 0.3, 0.25), step(0.5, h21(vec2(vB.x)))) * (0.85 + 0.3 * n);
          // ledge shadow under each floor
          base *= 0.8 + 0.2 * smoothstep(0.0, 0.08, f.y);
          col = base * lightF;
          // neon sign band over shops
          if (style > 2.5 && vW.y > fh * 0.82 && vW.y < fh * 0.98) col += vec3(1.5, 0.3, 0.6) * step(0.5, h21(vec2(floor(hcoord * 0.5), vB.x))) * 2.0 * uNight;
        }
        // contact darkening near the ground
        col *= 0.55 + 0.45 * smoothstep(0.0, 3.0, vW.y);
        gl_FragColor = vec4(col, 1.0);
      }`,
  })
}

function mergeBoxes(boxes) {
  const pos = []
  const nrm = []
  const attr = []
  const idx = []
  let base = 0
  for (const b of boxes) {
    const g = new THREE.BoxGeometry(b.w, b.h, b.d)
    g.translate(b.x, b.h / 2, b.z)
    const p = g.attributes.position.array
    const n = g.attributes.normal.array
    for (let i = 0; i < p.length; i++) {
      pos.push(p[i])
      nrm.push(n[i])
    }
    for (let i = 0; i < p.length / 3; i++) attr.push(b.seed, STYLE[b.style], b.fh, b.lit)
    for (const i of g.index.array) idx.push(i + base)
    base += p.length / 3
    g.dispose()
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  g.setAttribute('aB', new THREE.Float32BufferAttribute(attr, 4))
  g.setIndex(idx)
  g.computeBoundingSphere()
  return g
}

export function cityWorld({ quality }) {
  const group = new THREE.Group()
  // wet asphalt with puddle reflections
  const wet = createReflectiveSurface('wet', [ROAD_HALF * 2, LEN], quality, { res: 768 })
  wet.position.set(0, 0.006, MIDZ)
  group.add(wet)
  road(group, { surface: true, edge: '#f3c623' })

  // sidewalks and curbs
  for (const sx of [-1, 1]) {
    const geo = new THREE.BoxGeometry(6, 0.18, LEN)
    const uv = geo.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.5, uv.getY(i) * LEN / 4)
    const walk = new THREE.Mesh(geo, pbr('cobble', { color: '#b7b2aa', normal: 1 }))
    walk.position.set(sx * (ROAD_HALF + 3), 0.09, MIDZ)
    walk.receiveShadow = true
    group.add(walk)
  }

  // blocks from wave function collapse, one strip per side
  const LOT = 14
  const cols = Math.ceil(LEN / LOT)
  const boxes = []
  const parks = []
  const plazas = []
  ;[-1, 1].forEach((side, si) => {
    let grid = null
    for (let tries = 0; !grid && tries < 30; tries++) {
      grid = waveCollapse(cols, 2, 101 + si * 7 + tries * 31, (c, t) => {
        // downtown near the start and the finish: more towers
        const z = Z_NEAR - c * LOT
        const down = Math.max(Math.exp(-(((z - START_Z) / 260) ** 2)), Math.exp(-(((z - FINISH_Z) / 260) ** 2)))
        return t === 'tower' ? 0.4 + down * 4 : t === 'office' ? 1 + down : 1
      })
    }
    if (!grid) return
    const r = mulberry(55 + si)
    for (let row = 0; row < 2; row++) {
      for (let c = 0; c < cols; c++) {
        const t = grid[row * cols + c]
        const z = Z_NEAR - c * LOT - LOT / 2
        const x = side * (ROAD_HALF + 6 + 7 + row * 16)
        if (t === 'park') {
          parks.push({ x, z })
          continue
        }
        if (t === 'plaza' || t === 'parking') {
          plazas.push({ x, z, t })
          continue
        }
        const fh = t === 'tower' ? 3.6 : 3.3
        const floors = t === 'tower' ? 14 + Math.floor(r() * 26) : t === 'office' ? 6 + Math.floor(r() * 8) : t === 'apartment' ? 4 + Math.floor(r() * 4) : 2 + Math.floor(r() * 2)
        const h = floors * fh + (row ? 6 : 0)
        boxes.push({ x, z, w: 14 - r() * 1.5, d: LOT - 0.6 - r() * 1.4, h, seed: r() * 100, style: t, fh, lit: t === 'tower' ? 0.55 : 0.4 })
        if (t === 'tower' && r() < 0.5) boxes.push({ x, z, w: 8, d: 8, h: h + 8 + r() * 16, seed: r() * 100, style: t, fh, lit: 0.5 })
      }
    }
  })
  const blds = new THREE.Mesh(mergeBoxes(boxes), buildingMaterial())
  blds.castShadow = true
  blds.receiveShadow = false
  group.add(blds)

  // parks: grass + round trees; plazas: paving with a fountain
  const parkGeo = new THREE.BoxGeometry(14, 0.2, 13.4)
  group.add(instanced(parkGeo, pbr('grass', { normal: 1 }), parks.map((p) => ({ ...p, y: 0.1 })), { shadow: false }))
  const ptrees = []
  for (const p of parks) for (let k = 0; k < 3; k++) ptrees.push({ x: p.x + (k - 1) * 4, z: p.z + (k % 2 ? 3 : -3), s: 0.9 + (k % 3) * 0.2 })
  group.add(instanced(new THREE.IcosahedronGeometry(2.2, 1).translate(0, 4.5, 0), solid('#3f6a2a', { roughness: 0.9, sss: 0.6, sssColor: '#c0ff70', flat: true }), ptrees))
  group.add(instanced(new THREE.CylinderGeometry(0.15, 0.22, 3).translate(0, 1.5, 0), solid('#4a3322'), ptrees))
  group.add(instanced(new THREE.BoxGeometry(14, 0.12, 13.4), pbr('cobble', { color: '#cfc8bc' }), plazas.map((p) => ({ ...p, y: 0.06 })), { shadow: false }))
  const fountains = plazas.filter((p) => p.t === 'plaza')
  group.add(instanced(new THREE.CylinderGeometry(2.2, 2.4, 0.6, 24).translate(0, 0.3, 0), pbr('cobble', { color: '#ddd' }), fountains))
  group.add(instanced(new THREE.CylinderGeometry(2.0, 2.0, 0.05, 24).translate(0, 0.58, 0), new THREE.MeshPhysicalMaterial({ color: '#4a8aa0', roughness: 0.05, clearcoat: 1 }), fountains, { shadow: false }))

  // street lamps (lit at dusk) and rooftop neon signs
  lamps(group, scatter({ step: 22, x0: ROAD_HALF + 1.2, x1: ROAD_HALF + 1.2, jitter: 0, seed: 4 }), { height: 6, lit: true, light: '#ffcf8a', r: 0.28 })
  const neon = ['TYPE', 'RUSH', 'WPM', 'GO!', 'KEYS', 'FAST']
  const tall = boxes.filter((b) => b.h > 40).slice(0, 18)
  tall.forEach((b, i) => {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(10, 3), new THREE.MeshBasicMaterial({ map: boardTex(neon[i % neon.length], '#000000', '#ff3fa0'), color: new THREE.Color(3, 3, 3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
    s.position.set(b.x - Math.sign(b.x) * (b.w / 2 + 0.1), b.h - 3, b.z)
    s.rotation.y = b.x > 0 ? -Math.PI / 2 : Math.PI / 2
    group.add(s)
  })

  // traffic lights over the start and finish
  const tl = []
  for (const z of [START_Z - 1, FINISH_Z - 1]) {
    const g = new THREE.Group()
    g.position.z = z
    const steel = solid('#2a2e35', { metalness: 0.6, roughness: 0.4 })
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 7.5), steel)
    pole.position.set(ROAD_HALF + 1, 3.75, 0)
    const arm = new THREE.Mesh(new THREE.BoxGeometry(ROAD_HALF * 2, 0.25, 0.25), steel)
    arm.position.set(1, 7.3, 0)
    g.add(pole, arm)
    const lamps3 = []
    for (const lx of [-5, 0, 5]) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.8, 0.5), solid('#15171b'))
      box.position.set(lx, 6.3, 0)
      g.add(box)
      const set = ['#ff2020', '#ffb020', '#20ff60'].map((c, i) => {
        const l = new THREE.Mesh(new THREE.CircleGeometry(0.2, 16), solid('#202020'))
        l.position.set(lx, 6.85 - i * 0.55, 0.26)
        l.userData.on = glow(c, 7)
        l.userData.off = l.material
        g.add(l)
        return l
      })
      lamps3.push(set)
    }
    group.add(g)
    tl.push(lamps3)
  }

  return {
    group,
    update(t, race) {
      const left = race.startAt ? (race.startAt - race.now) / 1000 : 99
      const state = left > 1.2 ? 0 : left > 0 ? 1 : 2
      for (const sets of tl) for (const s of sets) s.forEach((l, i) => (l.material = i === state ? l.userData.on : l.userData.off))
    },
    zRange: [Z_NEAR, Z_FAR],
  }
}
