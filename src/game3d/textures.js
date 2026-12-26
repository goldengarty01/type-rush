import * as THREE from 'three'
import { fbm, makeNoise2, makeWorley, mulberry } from './noise.js'

// Procedural PBR texture sets: albedo + normal map (effect 2) + roughness map (effect 3).
// Everything is generated from noise at load time; no image files are downloaded.

const N = makeNoise2(11)
const N2 = makeNoise2(29)
const cache = new Map()

function dataTex(data, size, srgb) {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
const mix = (a, b, t) => a + (b - a) * t
const mixC = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255]

/**
 * Builds a texture set from a sampler f(u, v) → { h, c: [r,g,b], r } where u, v are 0..1
 * (tileable). Normals come from the height field by central differences.
 */
function build(size, strength, f) {
  const H = new Float32Array(size * size)
  const alb = new Uint8Array(size * size * 4)
  const rough = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const s = f(x / size, y / size)
      const i = y * size + x
      H[i] = s.h
      alb[i * 4] = clamp01(s.c[0]) * 255
      alb[i * 4 + 1] = clamp01(s.c[1]) * 255
      alb[i * 4 + 2] = clamp01(s.c[2]) * 255
      alb[i * 4 + 3] = 255
      // three reads roughness from G; AO from R (kept white here, SSAO handles AO)
      rough[i * 4] = 255
      rough[i * 4 + 1] = clamp01(s.r) * 255
      rough[i * 4 + 2] = 0
      rough[i * 4 + 3] = 255
    }
  }
  const nrm = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const at = (xx, yy) => H[((yy + size) % size) * size + ((xx + size) % size)]
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength
      const l = Math.hypot(dx, dy, 1)
      const i = (y * size + x) * 4
      nrm[i] = (-dx / l * 0.5 + 0.5) * 255
      nrm[i + 1] = (dy / l * 0.5 + 0.5) * 255
      nrm[i + 2] = (1 / l * 0.5 + 0.5) * 255
      nrm[i + 3] = 255
    }
  }
  return { map: dataTex(alb, size, true), normalMap: dataTex(nrm, size, false), roughnessMap: dataTex(rough, size, false) }
}

const W8 = makeWorley(3, 8)
const W16 = makeWorley(5, 16)
const W6 = makeWorley(9, 6)

const RECIPES = {
  asphalt: (size) =>
    build(size, 3, (u, v) => {
      const g = fbm(N, u * 64, v * 64, 3, 64)
      const coarse = fbm(N2, u * 6, v * 6, 4, 6)
      const grain = Math.random() * 0.14
      const stone = grain > 0.125 ? 0.12 : 0
      const k = 0.2 + coarse * 0.06 + g * 0.05 + stone
      // darker, smoother oily patches = shinier
      const patch = clamp01(fbm(N, u * 4 + 9, v * 4, 3, 4) * 2 + 0.1)
      return { h: g * 0.5 + grain + stone, c: [k * (1 - patch * 0.25), k * (1 - patch * 0.25), k * 1.04 * (1 - patch * 0.2)], r: 0.85 - patch * 0.4 - stone * 0.6 }
    }),
  grass: (size) =>
    build(size, 2.5, (u, v) => {
      const blades = fbm(N, u * 96, v * 24, 3, 96)
      const clump = fbm(N2, u * 8, v * 8, 4, 8)
      const c = mixC(hex('#3f6b22'), hex('#7a9a3a'), clamp01(clump + 0.5 + blades * 0.6))
      return { h: blades + clump * 0.3, c: mixC(c, hex('#6b5a35'), clamp01(-clump * 2 - 0.3)), r: 0.9 }
    }),
  dirt: (size) =>
    build(size, 4, (u, v) => {
      const [d1] = W16(u, v)
      const n = fbm(N, u * 32, v * 32, 4, 32)
      const pebble = d1 < 0.28 ? 0.25 * (1 - d1 / 0.28) : 0
      const c = mixC(hex('#5b4330'), hex('#8a6a48'), clamp01(n + 0.5 + pebble))
      return { h: n * 0.6 + pebble, c, r: 0.92 - pebble * 0.3 }
    }),
  rock: (size) =>
    build(size, 6, (u, v) => {
      const [d1, d2] = W8(u, v)
      const crack = clamp01((d2 - d1) * 4)
      const n = fbm(N, u * 24, v * 24, 5, 24)
      const strata = Math.sin((v + n * 0.15) * 60) * 0.08
      const k = 0.38 + n * 0.22 + strata
      return { h: crack * 0.6 + n * 0.5 + strata, c: [k * 0.98, k * 0.95, k * 0.9], r: 0.75 + n * 0.2 }
    }),
  snow: (size) =>
    build(size, 1.6, (u, v) => {
      const n = fbm(N, u * 16, v * 16, 5, 16)
      const sparkle = Math.random() > 0.995 ? 0.3 : 0
      return { h: n, c: [0.9 + n * 0.06, 0.93 + n * 0.05, 0.98], r: 0.55 + n * 0.25 - sparkle }
    }),
  sand: (size) =>
    build(size, 2, (u, v) => {
      const ripple = Math.sin((u * 40 + fbm(N, u * 6, v * 6, 3, 6) * 3) * Math.PI * 2) * 0.2
      const n = fbm(N2, u * 64, v * 64, 3, 64)
      return { h: ripple + n * 0.3, c: mixC(hex('#a88a5c'), hex('#d2b585'), clamp01(0.5 + n + ripple)), r: 0.95 }
    }),
  mud: (size) =>
    build(size, 3, (u, v) => {
      const n = fbm(N, u * 12, v * 12, 5, 12)
      const wet = clamp01(n * 3 + 0.2)
      return { h: n, c: mixC(hex('#4a3726'), hex('#2e2318'), wet), r: 0.95 - wet * 0.6 }
    }),
  cobble: (size) =>
    build(size, 6, (u, v) => {
      // brick-pattern paving stones with mortar gaps
      const rows = 16
      const row = Math.floor(v * rows)
      const uu = u * 8 + (row % 2) * 0.5
      const fu = uu - Math.floor(uu)
      const fv = v * rows - row
      const edge = Math.min(fu, 1 - fu) * 3, edgeV = Math.min(fv, 1 - fv)
      const gap = clamp01(Math.min(edge, edgeV) * 9)
      const id = Math.floor(uu) * 13 + row * 7
      const tone = 0.42 + (((id * 2654435761) >>> 0) % 100) / 900
      const n = fbm(N, u * 48, v * 48, 3, 48)
      const k = mix(0.2, tone + n * 0.06, gap)
      return { h: gap * 0.7 + n * 0.2, c: [k, k * 0.97, k * 0.93], r: mix(0.95, 0.7, gap) }
    }),
  brick: (size) =>
    build(size, 5, (u, v) => {
      const rows = 24
      const row = Math.floor(v * rows)
      const uu = u * 10 + (row % 2) * 0.5
      const fu = uu - Math.floor(uu)
      const fv = v * rows - row
      const gap = clamp01(Math.min(Math.min(fu, 1 - fu) * 2.6, Math.min(fv, 1 - fv)) * 10)
      const id = Math.floor(uu) * 31 + row * 17
      const t = (((id * 2654435761) >>> 0) % 100) / 100
      const n = fbm(N, u * 40, v * 40, 3, 40)
      const c = mixC(hex('#cfc6b4'), mixC(hex('#9a4a32'), hex('#c27a52'), t + n * 0.4), gap)
      return { h: gap * 0.6 + n * 0.2, c, r: 0.88 }
    }),
  plaster: (size) =>
    build(size, 2, (u, v) => {
      const n = fbm(N, u * 10, v * 10, 5, 10)
      const stain = clamp01(fbm(N2, u * 3, v * 8 + 2, 4, 3) * 2)
      const k = 0.92 + n * 0.08
      return { h: n * 0.6, c: [k * (1 - stain * 0.18), k * (1 - stain * 0.2), k * (1 - stain * 0.24)], r: 0.9 }
    }),
  wood: (size) =>
    build(size, 2, (u, v) => {
      const n = fbm(N, u * 4, v * 40, 4, 4)
      const ring = Math.sin((u * 30 + n * 4) * Math.PI) * 0.5 + 0.5
      const plank = Math.floor(v * 8)
      const seam = Math.min(v * 8 - plank, 1 - (v * 8 - plank)) < 0.04 ? 0.5 : 1
      return { h: ring * 0.3 + (seam < 1 ? -0.5 : 0), c: mixC(hex('#5a2e14'), hex('#9a5a2c'), ring * 0.6 + n).map((x) => x * seam), r: 0.45 + ring * 0.2 }
    }),
  ice: (size) =>
    build(size, 3, (u, v) => {
      const [d1, d2] = W6(u, v)
      const crack = 1 - clamp01((d2 - d1) * 14)
      const n = fbm(N, u * 10, v * 10, 4, 10)
      return { h: -crack * 0.6 + n * 0.1, c: mixC(hex('#9fc4e6'), hex('#e9f5ff'), clamp01(crack * 0.9 + n * 0.5 + 0.2)), r: 0.08 + crack * 0.5 }
    }),
  leaf: (size) =>
    build(size, 2, (u, v) => {
      const n = fbm(N, u * 20, v * 20, 4, 20)
      const vein = Math.abs(Math.sin((u + v) * 40 + n * 3)) < 0.06 ? 1 : 0
      return { h: n + vein * 0.3, c: mixC(hex('#2a5a1c'), hex('#5a8a2a'), n + 0.5 + vein * 0.3), r: 0.6 }
    }),
  bark: (size) =>
    build(size, 6, (u, v) => {
      const n = fbm(N, u * 16, v * 3, 5, 16)
      const groove = Math.abs(Math.sin(u * 50 + n * 6))
      const k = 0.2 + groove * 0.15 + n * 0.1
      return { h: groove + n, c: [k * 1.15, k * 0.9, k * 0.7], r: 0.95 }
    }),
}

/** A cached texture set by name. size: 256 (high) or 128 (low). */
export function texSet(name, size = 256, repeat = 1) {
  const key = `${name}:${size}`
  if (!cache.has(key)) cache.set(key, RECIPES[name](size))
  const set = cache.get(key)
  if (repeat === 1) return set
  const out = {}
  for (const k of Object.keys(set)) {
    out[k] = set[k].clone()
    out[k].repeat.set(repeat, repeat)
    out[k].needsUpdate = true
  }
  return out
}

export const TEX_NAMES = Object.keys(RECIPES)

/** A small canvas texture (signs, numbers, name tags). */
export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

export const rng = mulberry
