// Procedural noise (effect 1). Seeded gradient noise + fractal sums, used by the
// textures, the terrain and the props. GLSL versions live at the bottom.

export function mulberry(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 2D gradient (Perlin-style) noise, tileable with a given period. Returns roughly -1..1. */
export function makeNoise2(seed = 1) {
  const r = mulberry(seed)
  const perm = new Uint8Array(512)
  const p = [...Array(256).keys()]
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[p[i], p[j]] = [p[j], p[i]]
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255]
  const gx = new Float32Array(256)
  const gy = new Float32Array(256)
  for (let i = 0; i < 256; i++) {
    const a = r() * Math.PI * 2
    gx[i] = Math.cos(a)
    gy[i] = Math.sin(a)
  }
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10)
  return (x, y, period = 256) => {
    const xi = Math.floor(x)
    const yi = Math.floor(y)
    const xf = x - xi
    const yf = y - yi
    const X0 = ((xi % period) + period) % period
    const Y0 = ((yi % period) + period) % period
    const X1 = (X0 + 1) % period
    const Y1 = (Y0 + 1) % period
    const g = (X, Y, dx, dy) => {
      const h = perm[(perm[X & 255] + Y) & 511]
      return gx[h] * dx + gy[h] * dy
    }
    const u = fade(xf)
    const v = fade(yf)
    const a = g(X0, Y0, xf, yf) + (g(X1, Y0, xf - 1, yf) - g(X0, Y0, xf, yf)) * u
    const b = g(X0, Y1, xf, yf - 1) + (g(X1, Y1, xf - 1, yf - 1) - g(X0, Y1, xf, yf - 1)) * u
    return (a + (b - a) * v) * 1.41
  }
}

/** Fractal Brownian motion: octaves of noise, each twice the frequency, half the amplitude. */
export function fbm(n, x, y, oct = 5, period = 256, lac = 2, gain = 0.5) {
  let s = 0
  let a = 0.5
  let f = 1
  for (let i = 0; i < oct; i++) {
    s += a * n(x * f, y * f, period * f)
    f *= lac
    a *= gain
  }
  return s
}

/** Ridged multifractal, for sharp mountain crests. */
export function ridged(n, x, y, oct = 5, period = 256) {
  let s = 0
  let a = 0.5
  let f = 1
  let w = 1
  for (let i = 0; i < oct; i++) {
    let v = 1 - Math.abs(n(x * f, y * f, period * f))
    v *= v * w
    w = Math.min(1, v * 2)
    s += v * a
    f *= 2
    a *= 0.5
  }
  return s
}

/** Worley (cellular) distance to nearest feature point, tileable. */
export function makeWorley(seed = 7, cells = 8) {
  const r = mulberry(seed)
  const pts = []
  for (let i = 0; i < cells * cells; i++) pts.push([r(), r()])
  return (x, y) => {
    const cx = Math.floor(x * cells)
    const cy = Math.floor(y * cells)
    let d1 = 9
    let d2 = 9
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const X = cx + i
        const Y = cy + j
        const k = (((Y % cells) + cells) % cells) * cells + (((X % cells) + cells) % cells)
        const px = (X + pts[k][0]) / cells
        const py = (Y + pts[k][1]) / cells
        const d = Math.hypot(px - x, py - y) * cells
        if (d < d1) {
          d2 = d1
          d1 = d
        } else if (d < d2) d2 = d
      }
    }
    return [d1, d2]
  }
}

export const hash = (i, s = 0) => {
  const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453
  return x - Math.floor(x)
}

// GLSL: hash, value noise 2D/3D, fbm, and an animated caustic pattern.
export const GLSL_NOISE = /* glsl */ `
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float h31(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),u.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),u.x), u.y); }
float vnoise3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x), mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x), mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y), f.z); }
float fbm2(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<5;i++){ s+=a*vnoise(p); p*=2.03; a*=0.5; } return s; }
float fbm3(vec3 p){ float s=0.0, a=0.5; for(int i=0;i<3;i++){ s+=a*vnoise3(p); p*=2.07; a*=0.5; } return s; }
// water caustics: sharp bright lines where refracted light gathers (effect 8)
float caustic(vec2 p, float t){
  vec2 q = p;
  float c = 0.0;
  for(int i=0;i<3;i++){
    float fi = float(i);
    q = p*(1.0+fi*0.6) + vec2(sin(t*0.6+fi*1.7+q.y*0.9), cos(t*0.5-fi*1.3+q.x*0.8))*0.9;
    vec2 g = fract(q) - 0.5;
    vec2 id = floor(q);
    float d1 = 9.0, d2 = 9.0;
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
      vec2 o = vec2(x,y);
      vec2 r = vec2(h21(id+o), h21(id+o+7.1));
      r = 0.5+0.4*sin(t*0.9+6.2831*r);
      float d = length(g + 0.5 - o - r);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    c += pow(1.0 - smoothstep(0.0, 0.22, d2 - d1), 3.0) * (0.45 + 0.2*fi);
  }
  return c;
}
`
