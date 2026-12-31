import * as THREE from 'three'
import { fbm, makeNoise2, mulberry, ridged } from './noise.js'
import { enhance, SHARED } from './materials.js'
import { texSet } from './textures.js'

// Terrain: procedural heightmap (effect 1) shaped by hydraulic erosion (effect 13),
// drawn with geometric clipmaps (effect 14) and texture splatting (effect 15).
// The race corridor runs along the Z axis at X = 0 and is kept flat.

export const TILE = 640 // metres covered by one heightmap tile (it repeats seamlessly)
const S = 256 // heightmap resolution

/** Droplet hydraulic erosion on a wrapping (tileable) grid. */
export function erode(H, size, drops, seed = 5) {
  const r = mulberry(seed)
  const idx = (x, y) => (((y % size) + size) % size) * size + (((x % size) + size) % size)
  const P = { inertia: 0.05, capacity: 4, minSlope: 0.01, deposit: 0.3, erode: 0.3, evaporate: 0.015, gravity: 4, life: 40 }
  const sample = (x, y) => {
    const xi = Math.floor(x)
    const yi = Math.floor(y)
    const u = x - xi
    const v = y - yi
    const a = H[idx(xi, yi)], b = H[idx(xi + 1, yi)], c = H[idx(xi, yi + 1)], d = H[idx(xi + 1, yi + 1)]
    return { h: a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v, gx: (b - a) * (1 - v) + (d - c) * v, gy: (c - a) * (1 - u) + (d - b) * u }
  }
  for (let n = 0; n < drops; n++) {
    let x = r() * size
    let y = r() * size
    let dx = 0
    let dy = 0
    let speed = 1
    let water = 1
    let sed = 0
    for (let life = 0; life < P.life; life++) {
      const xi = Math.floor(x)
      const yi = Math.floor(y)
      const u = x - xi
      const v = y - yi
      const s = sample(x, y)
      dx = dx * P.inertia - s.gx * (1 - P.inertia)
      dy = dy * P.inertia - s.gy * (1 - P.inertia)
      const len = Math.hypot(dx, dy)
      if (len < 1e-6) break
      dx /= len
      dy /= len
      x += dx
      y += dy
      const nh = sample(x, y).h
      const dh = nh - s.h
      const cap = Math.max(-dh, P.minSlope) * speed * water * P.capacity
      const w = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v]
      const cells = [idx(xi, yi), idx(xi + 1, yi), idx(xi, yi + 1), idx(xi + 1, yi + 1)]
      if (sed > cap || dh > 0) {
        // deposit: fill the pit we climbed out of, or drop the excess
        const amt = dh > 0 ? Math.min(dh, sed) : (sed - cap) * P.deposit
        sed -= amt
        for (let k = 0; k < 4; k++) H[cells[k]] += amt * w[k]
      } else {
        const amt = Math.min((cap - sed) * P.erode, -dh)
        for (let k = 0; k < 4; k++) H[cells[k]] -= amt * w[k]
        sed += amt
      }
      speed = Math.sqrt(Math.max(0, speed * speed + dh * P.gravity * -1))
      water *= 1 - P.evaporate
    }
  }
  return H
}

/** Per-theme terrain recipe. */
export const TERRAIN = {
  f1: { amp: 70, flat: 34, ramp: 260, ridge: 0.2, base: -0.12, layers: ['dirt', 'grass', 'rock', 'grass'], snow: 9999, gravel: true },
  city: { amp: 30, flat: 120, ramp: 300, ridge: 0.3, base: -0.12, layers: ['cobble', 'grass', 'rock', 'grass'], snow: 9999 },
  forest: { amp: 260, flat: 26, ramp: 240, ridge: 0.85, base: -0.12, layers: ['dirt', 'grass', 'rock', 'snow'], snow: 150 },
  christmas: { amp: 150, flat: 26, ramp: 220, ridge: 0.7, base: -0.12, layers: ['snow', 'snow', 'rock', 'snow'], snow: 0 },
  venice: { amp: 6, flat: 140, ramp: 200, ridge: 0, base: -0.4, layers: ['mud', 'sand', 'rock', 'sand'], snow: 9999, river: 11 },
  amazon: { amp: 55, flat: 22, ramp: 200, ridge: 0.3, base: -0.12, layers: ['mud', 'grass', 'rock', 'grass'], snow: 9999, river: 11 },
  iceriver: { amp: 150, flat: 22, ramp: 220, ridge: 0.7, base: -0.12, layers: ['snow', 'snow', 'rock', 'snow'], snow: 0, river: 11 },
}

/** Builds the eroded, normalized heightmap for a theme. */
const heightCache = new Map()
/** Eroded heightmap per theme; cached, since erosion is the slowest part of loading a track. */
export function buildHeightmap(theme, quality) {
  const key = theme + ':' + quality
  if (!heightCache.has(key)) heightCache.set(key, makeHeightmap(theme, quality))
  return heightCache.get(key)
}
function makeHeightmap(theme, quality) {
  const T = TERRAIN[theme] || TERRAIN.f1
  const n = makeNoise2(theme.length * 31 + 7)
  const H = new Float32Array(S * S)
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = (x / S) * 4
      const v = (y / S) * 4
      const f = fbm(n, u, v, 6, 4) * 0.5 + 0.5
      const rdg = ridged(n, u + 3.1, v + 1.7, 6, 4)
      H[y * S + x] = f * (1 - T.ridge) + rdg * T.ridge * 0.9
    }
  }
  if (T.amp > 10) erode(H, S, quality === 'low' ? 25000 : 90000, theme.length)
  return { H, T }
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Height (metres) at world X, Z — matches the shader exactly. */
export function makeHeightAt(H, T) {
  return (X, Z) => {
    const gx = ((X / TILE) * S) % S
    const gy = ((Z / TILE) * S) % S
    const fx = gx < 0 ? gx + S : gx
    const fy = gy < 0 ? gy + S : gy
    const xi = Math.floor(fx)
    const yi = Math.floor(fy)
    const u = fx - xi
    const v = fy - yi
    const at = (a, b) => H[(b % S) * S + (a % S)]
    const raw = at(xi, yi) * (1 - u) * (1 - v) + at(xi + 1, yi) * u * (1 - v) + at(xi, yi + 1) * (1 - u) * v + at(xi + 1, yi + 1) * u * v
    return groundShape(T, X, raw)
  }
}

function groundShape(T, X, raw) {
  const ax = Math.abs(X)
  const m = smooth(T.flat, T.flat + T.ramp, ax)
  let h = T.base + (raw - 0.35) * T.amp * m
  if (T.river) {
    // river bed below the bank, rising to a low bank
    const bank = 0.7
    const bed = -2.2
    h = Math.max(h, 0) + bank
    h = ax < T.river ? bed + (bank - bed) * smooth(T.river - 3, T.river, ax) : h
  }
  return h
}

/** A square ring of grid cells (level > 0 has a hole for the finer level). */
function ringGeometry(G, hole) {
  const pos = []
  const index = []
  const half = G / 2
  for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) pos.push(i - half, 0, j - half)
  const id = (i, j) => j * (G + 1) + i
  for (let j = 0; j < G; j++) {
    for (let i = 0; i < G; i++) {
      const cx = i - half + 0.5
      const cz = j - half + 0.5
      if (hole && Math.abs(cx) < hole && Math.abs(cz) < hole) continue
      // alternate the diagonal so the mesh is symmetric
      if ((i + j) % 2) index.push(id(i, j), id(i, j + 1), id(i + 1, j), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1))
      else index.push(id(i, j), id(i, j + 1), id(i + 1, j + 1), id(i, j), id(i + 1, j + 1), id(i + 1, j))
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3))
  g.setIndex(index)
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)
  return g
}

function layerTexture(name, size) {
  // pack albedo (rgb) + roughness (a) and normal (rgb) + height (a) for splatting
  const set = texSet(name, size)
  return { alb: set.map, nrm: set.normalMap, rough: set.roughnessMap }
}

/**
 * Creates the clipmap terrain. Returns { group, update(cameraPos), heightAt, dispose }.
 */
export function createTerrain(theme, quality) {
  const { H, T } = buildHeightmap(theme, quality)
  const heightAt = makeHeightAt(H, T)
  const hTex = new THREE.DataTexture(H, S, S, THREE.RedFormat, THREE.FloatType)
  hTex.minFilter = hTex.magFilter = THREE.NearestFilter
  hTex.needsUpdate = true

  const size = quality === 'low' ? 128 : 256
  const L = T.layers.map((n) => layerTexture(n, size))
  const G = quality === 'low' ? 48 : 64
  const levels = quality === 'low' ? 5 : 6
  const base = quality === 'low' ? 3 : 2

  const uniforms = {
    uHeight: { value: hTex },
    uAmp: { value: T.amp },
    uBase: { value: T.base },
    uFlat: { value: T.flat },
    uRamp: { value: T.ramp },
    uRiver: { value: T.river || 0 },
    uSnow: { value: T.snow },
    uGravel: { value: T.gravel ? 1 : 0 },
    uL0: { value: L[0].alb }, uL1: { value: L[1].alb }, uL2: { value: L[2].alb }, uL3: { value: L[3].alb },
    uN0: { value: L[0].nrm }, uN1: { value: L[1].nrm }, uN2: { value: L[2].nrm }, uN3: { value: L[3].nrm },
  }

  const group = new THREE.Group()
  const meshes = []
  for (let lv = 0; lv < levels; lv++) {
    const scale = base * 2 ** lv
    const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 })
    enhance(mat, { rim: 0.15, sss: theme === 'christmas' || theme === 'iceriver' ? 0.25 : 0, sssColor: '#bfd8ff' })
    const fxCompile = mat.onBeforeCompile
    const lvU = { uScale: { value: scale }, uOffset: { value: new THREE.Vector2() }, uGrid: { value: G } }
    mat.onBeforeCompile = (sh) => {
      fxCompile(sh)
      Object.assign(sh.uniforms, uniforms, lvU)
      const terrainFn = `
        uniform sampler2D uHeight;
        uniform float uAmp, uBase, uFlat, uRamp, uRiver, uScale, uGrid;
        uniform vec2 uOffset;
        varying vec3 vTW;
        varying float vSlope;
        float rawH(vec2 xz){
          vec2 g = xz / ${TILE.toFixed(1)} * ${S.toFixed(1)};
          vec2 i = floor(g); vec2 f = g - i;
          ivec2 a = ivec2(mod(i, ${S.toFixed(1)}));
          ivec2 b = ivec2(mod(i + 1.0, ${S.toFixed(1)}));
          float h00 = texelFetch(uHeight, ivec2(a.x, a.y), 0).r;
          float h10 = texelFetch(uHeight, ivec2(b.x, a.y), 0).r;
          float h01 = texelFetch(uHeight, ivec2(a.x, b.y), 0).r;
          float h11 = texelFetch(uHeight, ivec2(b.x, b.y), 0).r;
          return mix(mix(h00, h10, f.x), mix(h01, h11, f.x), f.y);
        }
        float terrH(vec2 xz){
          float ax = abs(xz.x);
          float m = smoothstep(uFlat, uFlat + uRamp, ax);
          float h = uBase + (rawH(xz) - 0.35) * uAmp * m;
          if (uRiver > 0.0) {
            h = max(h, 0.0) + 0.7;
            if (ax < uRiver) h = -2.2 + 2.9 * smoothstep(uRiver - 3.0, uRiver, ax);
          }
          return h;
        }
        vec2 clipXZ(){
          // geomorph: near the ring's outer edge odd vertices slide onto the coarser grid
          vec2 g = position.xz;
          float edge = max(abs(g.x), abs(g.y)) / (uGrid * 0.5);
          float a = smoothstep(0.78, 0.96, edge);
          vec2 odd = mod(g + uGrid * 0.5, 2.0);
          return (g - odd * a) * uScale + uOffset;
        }`
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${terrainFn}`)
        .replace(
          '#include <beginnormal_vertex>',
          `vec2 cxz = clipXZ();
          float e = uScale * 0.5;
          float hl = terrH(cxz - vec2(e, 0.0)), hr = terrH(cxz + vec2(e, 0.0));
          float hd = terrH(cxz - vec2(0.0, e)), hu = terrH(cxz + vec2(0.0, e));
          vec3 objectNormal = normalize(vec3(hl - hr, 2.0 * e, hd - hu));
          vSlope = 1.0 - objectNormal.y;`,
        )
        .replace('#include <begin_vertex>', `vec3 transformed = vec3(cxz.x, terrH(cxz), cxz.y);\nvTW = transformed;`)
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uL0, uL1, uL2, uL3, uN0, uN1, uN2, uN3;
          uniform float uSnow, uGravel, uRiver;
          varying vec3 vTW;
          varying float vSlope;`,
        )
        .replace(
          '#include <map_fragment>',
          `// texture splatting: blend layers by height, slope, distance from the track and noise
          vec2 tuv = vTW.xz * 0.12;
          vec2 tuv2 = vTW.xz * 0.013;
          float nz = fbm2(vTW.xz * 0.02);
          float wLow = 1.0 - smoothstep(2.0, 9.0, vTW.y + nz * 6.0);
          float wSteep = smoothstep(0.22, 0.45, vSlope + (nz - 0.5) * 0.15);
          float wHigh = smoothstep(uSnow - 20.0, uSnow + 10.0, vTW.y + nz * 30.0) * (1.0 - wSteep * 0.7);
          float wMid = 1.0;
          if (uGravel > 0.5) wLow = max(wLow * 0.3, 1.0 - smoothstep(18.0, 26.0, abs(vTW.x) + nz * 3.0));
          if (uRiver > 0.0) wLow = max(wLow, 1.0 - smoothstep(uRiver + 0.5, uRiver + 4.0, abs(vTW.x)));
          vec4 w = vec4(wLow, wMid * (1.0 - wLow), wSteep, wHigh);
          w.y *= (1.0 - w.z) * (1.0 - w.w);
          w.x *= (1.0 - w.z) * (1.0 - w.w);
          w.z *= (1.0 - w.w);
          w /= max(1e-3, w.x + w.y + w.z + w.w);
          // two scales of each texture break up visible tiling
          vec3 c0 = mix(texture2D(uL0, tuv).rgb, texture2D(uL0, tuv2).rgb, 0.35);
          vec3 c1 = mix(texture2D(uL1, tuv).rgb, texture2D(uL1, tuv2).rgb, 0.4);
          vec3 c2 = mix(texture2D(uL2, tuv * 0.5).rgb, texture2D(uL2, tuv2).rgb, 0.35);
          vec3 c3 = mix(texture2D(uL3, tuv).rgb, texture2D(uL3, tuv2).rgb, 0.3);
          vec3 splat = c0 * w.x + c1 * w.y + c2 * w.z + c3 * w.w;
          diffuseColor.rgb *= splat * (0.85 + nz * 0.3);
          vec3 sn = (texture2D(uN0, tuv).xyz * w.x + texture2D(uN1, tuv).xyz * w.y + texture2D(uN2, tuv * 0.5).xyz * w.z + texture2D(uN3, tuv).xyz * w.w) * 2.0 - 1.0;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `float roughnessFactor = roughness * (0.9 - w.w * 0.25 - w.z * 0.1);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `// detail normal from the splatted layers, applied in view space around the geometric normal
          normal = normalize(normal + (viewMatrix * vec4(sn.x, 0.0, -sn.y, 0.0)).xyz * 0.6);`,
        )
    }
    mat.customProgramCacheKey = () => `terrain${lv}`
    const mesh = new THREE.Mesh(ringGeometry(G, lv === 0 ? 0 : G / 4 - 1), mat)
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    mesh.userData.scale = scale
    mesh.userData.u = lvU
    meshes.push(mesh)
    group.add(mesh)
  }

  return {
    group,
    heightAt,
    update(cam) {
      for (const m of meshes) {
        const step = m.userData.scale * 2
        m.userData.u.uOffset.value.set(Math.floor(cam.x / step) * step, Math.floor(cam.z / step) * step)
      }
    },
    dispose() {
      hTex.dispose()
      for (const m of meshes) {
        m.geometry.dispose()
        m.material.dispose()
      }
    },
    shared: SHARED,
  }
}
