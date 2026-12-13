// Side-view world. Units are metres.
//   x: along the track (cars drive toward +x)
//   y: height above the ground
//   z: distance from the camera (lane 0 is nearest)
// The camera sits beside the track at height CAM_Y looking across it, so
//   screenX = cx + (x - camX) * f / z      screenY = horizon + (CAM_Y - y) * f / z
// Everything far away moves slower (parallax) and is drawn smaller.

export const START_X = 40
export const TRACK_LEN = 900
export const FINISH_X = START_X + TRACK_LEN
export const LANE_Z = [12, 15.5, 19, 22.5]
export const ROAD_NEAR = 10
export const ROAD_FAR = 24.5
export const CAM_Y = 4

export const STANDS = [[START_X - 260, START_X + 420], [FINISH_X - 320, FINISH_X + 260]]
export const PIT = [[START_X - 220, START_X + 260]]
export const inRanges = (ranges, x) => ranges.some(([a, b]) => x >= a && x < b)

export const LOOK = {
  f1: {
    sky: ['#3f7fcf', '#7fb6e8', '#cfe6f7', '#eef6fb'], haze: '207,227,243', dusk: false,
    sun: { x: 0.84, y: 0.08, color: '255,250,235' }, grade: 'rgba(255,240,215,0.22)',
  },
  city: {
    sky: ['#16224a', '#4a3f7d', '#c8617a', '#ffb067'], haze: '255,170,120', dusk: true,
    sun: { x: 0.78, y: 0.27, color: '255,196,120' }, grade: 'rgba(255,140,70,0.26)',
  },
  // early morning in a mountain forest: low sun from the left, cool air
  forest: {
    sky: ['#4f86c6', '#8dbde6', '#cfe4ee', '#eef1e2'], haze: '214,228,222', dusk: false,
    sun: { x: 0.16, y: 0.1, color: '255,244,214' }, grade: 'rgba(225,245,215,0.2)',
  },
  // snowy Christmas night under a full moon
  christmas: {
    sky: ['#070d24', '#13214d', '#2a3d74', '#5d6fa6'], haze: '150,170,215', dusk: true,
    sun: { x: 0.82, y: 0.11, color: '214,226,255' }, grade: 'rgba(140,170,255,0.2)',
    glow: 0.32, clouds: false, flare: false,
  },
}

// Boat Race tracks
LOOK.venice = {
  sky: ['#4a7fc4', '#8cb8e0', '#f0d6ae', '#f7e2c2'], haze: '240,215,185', dusk: false,
  sun: { x: 0.8, y: 0.16, color: '255,226,170' }, grade: 'rgba(255,205,140,0.22)',
}
LOOK.amazon = {
  sky: ['#5f97cf', '#9fc9e3', '#dcebdc', '#eef3e2'], haze: '215,232,210', dusk: false,
  sun: { x: 0.82, y: 0.1, color: '255,250,225' }, grade: 'rgba(210,245,200,0.18)',
}
LOOK.iceriver = { ...LOOK.christmas }

export function makeCam(camX, cssW, cssH) {
  return { x: camX, y: CAM_Y, f: cssH * 1.25, cx: cssW / 2, hor: cssH * 0.3, W: cssW, H: cssH }
}
export const sx = (cam, x, z) => cam.cx + ((x - cam.x) * cam.f) / z
export const sy = (cam, y, z) => cam.hor + ((cam.y - y) * cam.f) / z
export const P = (cam, x, y, z) => [sx(cam, x, z), sy(cam, y, z)]
export const pxPerM = (cam, z) => cam.f / z
/** World x range visible at depth z. */
export const visX = (cam, z) => [cam.x - (cam.cx * z) / cam.f, cam.x + ((cam.W - cam.cx) * z) / cam.f]
/** Depth whose ground line is at screen y. */
export const zAtY = (cam, y) => (cam.y * cam.f) / Math.max(0.001, y - cam.hor)

export const mod = (a, n) => ((a % n) + n) % n

export function rand(i, s = 0) {
  const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453
  return x - Math.floor(x)
}

export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16)
  const t = amt < 0 ? 0 : 255
  const p = Math.min(1, Math.abs(amt))
  const mix = (c) => Math.round((t - c) * p + c)
  return `rgb(${mix(n >> 16)},${mix((n >> 8) & 255)},${mix(n & 255)})`
}

export function makeCanvas(w, h) {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

export function quad(ctx, a, b, c, d) {
  ctx.beginPath()
  ctx.moveTo(a[0], a[1])
  ctx.lineTo(b[0], b[1])
  ctx.lineTo(c[0], c[1])
  ctx.lineTo(d[0], d[1])
  ctx.closePath()
}

/** Quad on the ground: x0..x1 along the track, z0..z1 in depth. */
export function groundQuad(ctx, cam, x0, x1, z0, z1) {
  quad(ctx, P(cam, x0, 0, z0), P(cam, x1, 0, z0), P(cam, x1, 0, z1), P(cam, x0, 0, z1))
}

/** Quad standing upright, facing the camera: x0..x1, y0..y1 at depth z. */
export function wallRect(cam, x0, x1, y0, y1, z) {
  const a = sx(cam, x0, z)
  const b = sx(cam, x1, z)
  const top = sy(cam, y1, z)
  return [a, top, b - a, sy(cam, y0, z) - top]
}

// ------------------------------------------------------------ textures

const texCache = {}
function noiseTexture(key, w, h, base, spots) {
  if (texCache[key]) return texCache[key]
  const c = makeCanvas(w, h)
  const g = c.getContext('2d')
  g.fillStyle = base
  g.fillRect(0, 0, w, h)
  const img = g.getImageData(0, 0, w, h)
  for (let p = 0; p < img.data.length; p += 4) {
    const v = (Math.random() - 0.5) * spots
    img.data[p] = Math.max(0, Math.min(255, img.data[p] + v))
    img.data[p + 1] = Math.max(0, Math.min(255, img.data[p + 1] + v))
    img.data[p + 2] = Math.max(0, Math.min(255, img.data[p + 2] + v))
  }
  g.putImageData(img, 0, 0)
  for (let k = 0; k < 40; k++) {
    const x = Math.random() * w
    const y = Math.random() * h
    const r = 10 + Math.random() * 50
    for (const ox of [-w, 0, w]) {
      const gr = g.createRadialGradient(x + ox, y, 0, x + ox, y, r)
      gr.addColorStop(0, Math.random() < 0.6 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.05)')
      gr.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = gr
      g.fillRect(x + ox - r, y - r, r * 2, r * 2)
    }
  }
  texCache[key] = c
  return c
}

export const TEX = {
  asphalt: () => noiseTexture('asphalt', 512, 256, '#3a3d42', 34),
  cityRoad: () => noiseTexture('cityRoad', 512, 256, '#303338', 30),
  grass: () => {
    if (texCache.grass) return texCache.grass
    const c = noiseTexture('grass0', 512, 256, '#4f8f3a', 40)
    const g = c.getContext('2d')
    for (let k = 0; k < 2500; k++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(30,70,20,0.35)' : 'rgba(150,200,90,0.25)'
      g.fillRect(Math.random() * 512, Math.random() * 256, 1, 3)
    }
    return (texCache.grass = c)
  },
  runoff: () => noiseTexture('runoff', 512, 256, '#3d7f5a', 26),
  concrete: () => noiseTexture('concrete', 512, 256, '#8e9196', 22),
  pavement: () => {
    if (texCache.pavement) return texCache.pavement
    const c = noiseTexture('pave0', 512, 256, '#9fa3a8', 22)
    const g = c.getContext('2d')
    g.fillStyle = 'rgba(0,0,0,0.12)'
    for (let x = 0; x < 512; x += 32) g.fillRect(x, 0, 2, 256)
    for (let y = 0; y < 256; y += 32) g.fillRect(0, y, 512, 2)
    return (texCache.pavement = c)
  },
  forestFloor: () => {
    if (texCache.forestFloor) return texCache.forestFloor
    const c = noiseTexture('forest0', 512, 256, '#44502c', 38)
    const g = c.getContext('2d')
    for (let k = 0; k < 2200; k++) {
      // fallen needles and moss
      g.strokeStyle = ['rgba(120,82,40,0.45)', 'rgba(70,100,40,0.4)', 'rgba(30,40,18,0.4)', 'rgba(160,130,70,0.3)'][k % 4]
      g.lineWidth = 1
      const x = Math.random() * 512
      const y = Math.random() * 256
      const a = Math.random() * Math.PI
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + Math.cos(a) * 5, y + Math.sin(a) * 2)
      g.stroke()
    }
    return (texCache.forestFloor = c)
  },
  dirt: () => {
    if (texCache.dirt) return texCache.dirt
    const c = noiseTexture('dirt0', 512, 256, '#7d6a52', 42)
    const g = c.getContext('2d')
    for (let k = 0; k < 900; k++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(40,30,20,0.35)' : 'rgba(220,205,180,0.35)'
      g.fillRect(Math.random() * 512, Math.random() * 256, 2 + Math.random() * 2, 1 + Math.random())
    }
    return (texCache.dirt = c)
  },
  snow: () => {
    if (texCache.snow) return texCache.snow
    const c = noiseTexture('snow0', 512, 256, '#dfe7f2', 12)
    const g = c.getContext('2d')
    for (let k = 0; k < 500; k++) {
      g.fillStyle = Math.random() < 0.7 ? 'rgba(150,170,210,0.18)' : 'rgba(255,255,255,0.9)'
      g.fillRect(Math.random() * 512, Math.random() * 256, 1 + Math.random() * 3, 1)
    }
    return (texCache.snow = c)
  },
  snowRoad: () => {
    if (texCache.snowRoad) return texCache.snowRoad
    const c = noiseTexture('snowRoad0', 512, 256, '#454b55', 26)
    const g = c.getContext('2d')
    for (let k = 0; k < 260; k++) {
      // powder blown across the tarmac
      g.fillStyle = `rgba(225,232,245,${0.08 + Math.random() * 0.22})`
      g.fillRect(Math.random() * 512, Math.random() * 256, 20 + Math.random() * 90, 1 + Math.random() * 2)
    }
    return (texCache.snowRoad = c)
  },
}
export const TEX_PX_PER_M = 64

const patterns = new WeakMap()
function patternFor(ctx, name) {
  let m = patterns.get(ctx)
  if (!m) patterns.set(ctx, (m = {}))
  return (m[name] ||= ctx.createPattern(TEX[name](), 'repeat'))
}

/** Fills the ground between depths z0 (far) and z1 (near) with a perspective texture. */
export function groundBand(ctx, cam, z0, z1, tex, tint = null) {
  const yTop = Math.max(cam.hor, sy(cam, 0, z0))
  const yBot = Math.min(cam.H + 2, sy(cam, 0, z1))
  if (yBot <= yTop) return
  const pat = patternFor(ctx, tex)
  const steps = Math.max(4, Math.ceil((yBot - yTop) / 6))
  ctx.fillStyle = pat
  for (let k = 0; k < steps; k++) {
    const ya = yTop + ((yBot - yTop) * k) / steps
    const yb = yTop + ((yBot - yTop) * (k + 1)) / steps
    const z = zAtY(cam, (ya + yb) / 2)
    const s = cam.f / z / TEX_PX_PER_M
    pat.setTransform(new DOMMatrix([s, 0, 0, s * 0.35, cam.cx - (cam.x * cam.f) / z, ya]))
    ctx.fillRect(0, ya, cam.W, yb - ya + 0.6)
  }
  if (tint) {
    ctx.fillStyle = tint
    ctx.fillRect(0, yTop, cam.W, yBot - yTop)
  }
}
