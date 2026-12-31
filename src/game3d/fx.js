import * as THREE from 'three'
import { GLSL_NOISE } from './noise.js'

// Particles and speed effects:
//   exhaust smoke / spray / sparks / snow, wingtip vortices (effect 19),
//   shock diamonds (effect 20) and the vapor cone (effect 21).

const PVS = /* glsl */ `
attribute float aSize; attribute float aAlpha; attribute vec3 aColor;
varying float vA; varying vec3 vC; uniform float uScale, uMaxPx;
void main(){ vC = aColor; vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float z = -mv.z;
  // fade puffs out before they reach the lens, and cap their size: smoke drifting into the chase camera
  // used to become screen-filling sprites, whose overdraw lagged the GPU until the driver reset it
  vA = aAlpha * smoothstep(1.5, 5.0, z);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = vA <= 0.0 ? 0.0 : min(aSize * uScale / max(1.5, z), uMaxPx);
  if (vA <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`
const PFS = /* glsl */ `
varying float vA; varying vec3 vC; uniform float uSoft;
void main(){ vec2 q = gl_PointCoord - 0.5; float d = length(q) * 2.0; if (d > 1.0) discard;
  float a = pow(1.0 - d, uSoft) * vA; gl_FragColor = vec4(vC * a, a); }`

/** Ring-buffer particle system updated on the CPU. */
export class Particles {
  constructor(cap, additive) {
    this.cap = cap
    this.n = 0
    this.head = 0
    this.p = new Float32Array(cap * 3)
    this.v = new Float32Array(cap * 3)
    this.life = new Float32Array(cap)
    this.max = new Float32Array(cap)
    this.size0 = new Float32Array(cap)
    this.grow = new Float32Array(cap)
    this.a0 = new Float32Array(cap)
    this.g = new Float32Array(cap)
    this.drag = new Float32Array(cap)
    this.swirl = new Float32Array(cap * 4) // cx, cy, angle, angular speed (for vortices)
    this.size = new Float32Array(cap)
    this.alpha = new Float32Array(cap)
    this.color = new Float32Array(cap * 3)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.color, 3).setUsage(THREE.DynamicDrawUsage))
    const mat = new THREE.ShaderMaterial({
      vertexShader: PVS,
      fragmentShader: PFS,
      uniforms: { uScale: { value: 600 }, uMaxPx: { value: 120 }, uSoft: { value: additive ? 2.0 : 1.3 } },
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    })
    this.points = new THREE.Points(geo, mat)
    this.points.frustumCulled = false
    this.points.renderOrder = 5
  }

  emit(x, y, z, o) {
    const i = this.head
    this.head = (this.head + 1) % this.cap
    this.n = Math.min(this.cap, this.n + 1)
    const sp = o.spread ?? 0.3
    this.p.set([x, y, z], i * 3)
    this.v.set([(o.vx ?? 0) + (Math.random() - 0.5) * sp, (o.vy ?? 0) + (Math.random() - 0.5) * sp, (o.vz ?? 0) + (Math.random() - 0.5) * sp], i * 3)
    this.life[i] = 0
    this.max[i] = o.life ?? 1
    this.size0[i] = o.size ?? 0.5
    this.grow[i] = o.grow ?? 1
    this.a0[i] = o.alpha ?? 0.5
    this.g[i] = o.g ?? 0
    this.drag[i] = o.drag ?? 0.6
    const c = o.color || [1, 1, 1]
    this.color.set(c, i * 3)
    if (o.swirl) this.swirl.set(o.swirl, i * 4)
    else this.swirl[i * 4 + 3] = 0
  }

  update(dt) {
    for (let i = 0; i < this.cap; i++) {
      if (this.life[i] >= this.max[i]) {
        this.alpha[i] = 0
        continue
      }
      this.life[i] += dt
      const k = this.life[i] / this.max[i]
      const d = Math.exp(-this.drag[i] * dt)
      this.v[i * 3] *= d
      this.v[i * 3 + 1] = this.v[i * 3 + 1] * d - this.g[i] * dt
      this.v[i * 3 + 2] *= d
      const w = this.swirl[i * 4 + 3]
      if (w) {
        // vortex: rotate around a fixed core line, radius grows as it decays
        this.swirl[i * 4 + 2] += w * dt * (1 - k * 0.6)
        const r = 0.05 + k * 0.35
        const a = this.swirl[i * 4 + 2]
        this.p[i * 3] = this.swirl[i * 4] + Math.cos(a) * r
        this.p[i * 3 + 1] = this.swirl[i * 4 + 1] + Math.sin(a) * r
        this.p[i * 3 + 2] += this.v[i * 3 + 2] * dt
      } else {
        this.p[i * 3] += this.v[i * 3] * dt
        this.p[i * 3 + 1] = Math.max(0.02, this.p[i * 3 + 1] + this.v[i * 3 + 1] * dt)
        this.p[i * 3 + 2] += this.v[i * 3 + 2] * dt
      }
      this.size[i] = this.size0[i] * (1 + k * this.grow[i])
      this.alpha[i] = this.a0[i] * Math.min(1, this.life[i] * 8) * (1 - k) * (1 - k * 0.3)
    }
    const g = this.points.geometry
    g.attributes.position.needsUpdate = true
    g.attributes.aSize.needsUpdate = true
    g.attributes.aAlpha.needsUpdate = true
    g.attributes.aColor.needsUpdate = true
  }

  setScale(h, fov) {
    this.points.material.uniforms.uScale.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(fov / 2)))
    this.points.material.uniforms.uMaxPx.value = Math.max(24, h * 0.2)
  }

  dispose() {
    this.points.geometry.dispose()
    this.points.material.dispose()
  }
}

/** Shock diamonds: standing bright nodes in a supersonic-looking exhaust plume. */
export function shockDiamonds(len = 1.8, r = 0.12) {
  const geo = new THREE.CylinderGeometry(r * 0.45, r, len, 20, 30, true)
  geo.rotateX(Math.PI / 2)
  geo.translate(0, 0, len / 2)
  const m = new THREE.ShaderMaterial({
    uniforms: { uI: { value: 0 }, uT: { value: 0 }, uLen: { value: len } },
    vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV;
      void main(){ vP = position; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform float uI, uT, uLen; ${GLSL_NOISE}
      void main(){
        float u = vP.z / uLen;
        float nodes = pow(abs(cos(u * 3.14159 * 5.5)), 10.0) * (1.0 - u);
        float core = pow(abs(dot(vN, vV)), 2.0);
        float flick = 0.75 + 0.25 * vnoise(vec2(u * 20.0 - uT * 40.0, uT * 9.0));
        vec3 hot = mix(vec3(0.7, 0.85, 1.6), vec3(2.2, 0.9, 0.3), smoothstep(0.1, 0.8, u));
        vec3 c = hot * (nodes * 3.0 + 0.4 * (1.0 - u)) * core * flick * uI;
        gl_FragColor = vec4(c, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  })
  const mesh = new THREE.Mesh(geo, m)
  mesh.renderOrder = 6
  return mesh
}

/** Vapor cone: a thin condensation shell that flares back from the nose at top speed. */
export function vaporCone(len, radius) {
  const geo = new THREE.ConeGeometry(radius, len, 48, 12, true)
  geo.rotateX(-Math.PI / 2) // apex forward (-Z)
  geo.translate(0, 0, 0)
  const m = new THREE.ShaderMaterial({
    uniforms: { uI: { value: 0 }, uT: { value: 0 } },
    vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
      void main(){ vP = position; vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; varying vec2 vUv; uniform float uI, uT; ${GLSL_NOISE}
      void main(){
        float edge = pow(1.0 - abs(dot(vN, vV)), 2.0);
        float along = vUv.y; // 0 at the open rim (rear), 1 at the apex (front)
        float ring = smoothstep(0.0, 0.25, along) * (1.0 - smoothstep(0.55, 1.0, along));
        float streak = fbm2(vec2(vUv.x * 30.0, along * 3.0 - uT * 6.0));
        float a = edge * ring * (0.4 + streak) * uI;
        gl_FragColor = vec4(vec3(0.95, 0.97, 1.0) * a, a * 0.8);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    side: THREE.DoubleSide,
  })
  const mesh = new THREE.Mesh(geo, m)
  mesh.renderOrder = 7
  return mesh
}

/** Falling snow (or drifting pollen/insects) in a box that follows the camera. */
export class Drift {
  constructor(count, kind) {
    this.kind = kind
    this.count = count
    const pos = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) pos.set([(Math.random() - 0.5) * 90, Math.random() * 40, (Math.random() - 0.5) * 140], i * 3)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const color = kind === 'snow' ? new THREE.Color(1.6, 1.7, 1.9) : new THREE.Color(2.0, 1.8, 1.1)
    this.points = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        uniforms: { uT: { value: 0 }, uOrigin: { value: new THREE.Vector3() }, uC: { value: color }, uScale: { value: 600 }, uSnow: { value: kind === 'snow' ? 1 : 0 } },
        vertexShader: `uniform float uT, uScale, uSnow; uniform vec3 uOrigin; varying float vA;
          void main(){
            vec3 p = position;
            float fall = uSnow > 0.5 ? 1.6 : 0.1;
            p.y = mod(p.y - uT * fall * (0.7 + fract(p.x * 13.1) * 0.6), 40.0);
            p.x += sin(uT * 0.7 + p.y * 0.3 + p.z) * (uSnow > 0.5 ? 0.8 : 1.6);
            p.z += cos(uT * 0.5 + p.x) * 0.5;
            vec3 rel = mod(p - uOrigin + vec3(45.0, 0.0, 70.0), vec3(90.0, 40.0, 140.0)) - vec3(45.0, 0.0, 70.0);
            vec3 w = uOrigin + rel; w.y = p.y;
            vec4 mv = viewMatrix * vec4(w, 1.0);
            vA = smoothstep(0.0, 6.0, -mv.z) * (1.0 - smoothstep(50.0, 70.0, -mv.z));
            gl_Position = projectionMatrix * mv;
            gl_PointSize = (uSnow > 0.5 ? 0.09 : 0.05) * uScale / max(1.0, -mv.z);
          }`,
        fragmentShader: `uniform vec3 uC; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; float a = (1.0 - d) * vA; gl_FragColor = vec4(uC * a, a); }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      }),
    )
    this.points.frustumCulled = false
    this.points.renderOrder = 8
  }

  update(t, cam, h, fov) {
    const u = this.points.material.uniforms
    u.uT.value = t
    u.uOrigin.value.set(cam.x, 0, cam.z)
    u.uScale.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(fov / 2)))
  }
}

/** Floating name tag above a vehicle. */
export function nameTag(text, mine) {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 64
  const x = c.getContext('2d')
  x.font = 'bold 30px system-ui, sans-serif'
  const w = Math.min(250, x.measureText(text).width + 36)
  x.fillStyle = mine ? 'rgba(230,40,40,0.92)' : 'rgba(10,12,16,0.72)'
  x.beginPath()
  x.roundRect((256 - w) / 2, 8, w, 48, 24)
  x.fill()
  x.fillStyle = '#fff'
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.fillText(text, 128, 33)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, color: new THREE.Color(0.85, 0.85, 0.85), sizeAttenuation: true }))
  s.scale.set(2.4, 0.6, 1)
  s.renderOrder = 10
  return s
}
