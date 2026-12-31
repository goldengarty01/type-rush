import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js'
import { GLSL_NOISE } from './noise.js'

// Post-processing chain (all in linear HDR until the last step):
//   scene → SSAO ambient occlusion (effect 4)
//         → volumetric height fog (effect 10) + crepuscular rays (effect 18)
//         → emissive bloom (effect 11)
//         → ACES filmic tone mapping + sRGB output (effect 12)

const VS = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`

const VIEWPOS = /* glsl */ `
uniform mat4 uInvProj;
vec3 viewPos(vec2 uv, float d){ vec4 c = vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); vec4 v = uInvProj * c; return v.xyz / v.w; }
`

const SSAO_FS = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDepth;
uniform mat4 uProj;
uniform vec2 uTexel;
uniform float uRadius;
${VIEWPOS}
${GLSL_NOISE}
vec3 vpAt(vec2 uv){ return viewPos(uv, texture2D(tDepth, uv).r); }
void main(){
  float d = texture2D(tDepth, vUv).r;
  if (d >= 0.99999) { gl_FragColor = vec4(1.0); return; }
  vec3 p = viewPos(vUv, d);
  // normal from the neighbour with the smaller depth step (avoids halos at edges)
  vec3 pr = vpAt(vUv + vec2(uTexel.x, 0.0)), pl = vpAt(vUv - vec2(uTexel.x, 0.0));
  vec3 pu = vpAt(vUv + vec2(0.0, uTexel.y)), pd = vpAt(vUv - vec2(0.0, uTexel.y));
  vec3 dx = abs(pr.z - p.z) < abs(p.z - pl.z) ? pr - p : p - pl;
  vec3 dy = abs(pu.z - p.z) < abs(p.z - pd.z) ? pu - p : p - pd;
  vec3 n = normalize(cross(dx, dy));
  float a = h21(gl_FragCoord.xy) * 6.2831;
  vec3 rv = vec3(cos(a), sin(a), 0.0);
  vec3 t = normalize(rv - n * dot(rv, n));
  vec3 b = cross(n, t);
  mat3 tbn = mat3(t, b, n);
  float radius = uRadius * clamp(-p.z * 0.04, 0.35, 3.0);
  float occ = 0.0;
  for (int i = 0; i < 14; i++) {
    float fi = float(i);
    vec3 k = vec3(h21(vec2(fi, 1.3)) * 2.0 - 1.0, h21(vec2(fi, 7.1)) * 2.0 - 1.0, h21(vec2(fi, 3.7)));
    k = normalize(k) * mix(0.1, 1.0, pow(fi / 14.0, 2.0));
    vec3 s = p + tbn * k * radius;
    vec4 o = uProj * vec4(s, 1.0);
    vec2 suv = o.xy / o.w * 0.5 + 0.5;
    if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) continue;
    float sz = vpAt(suv).z;
    float range = smoothstep(0.0, 1.0, radius / abs(p.z - sz));
    occ += (sz >= s.z + 0.03 * radius ? 1.0 : 0.0) * range;
  }
  gl_FragColor = vec4(vec3(1.0 - occ / 14.0), 1.0);
}`

const COMPOSITE_FS = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor, tDepth, tAO;
uniform mat4 uCamWorld;
uniform vec3 uCamPos, uSunDir, uSunColor, uFogColor;
uniform vec2 uSunUv, uAOTexel;
uniform float uAspect, uTime, uAO, uDensity, uFalloff, uFogBase, uFogFar, uSunScatter, uRays, uRayVis, uNoise;
uniform int uSteps;
${VIEWPOS}
${GLSL_NOISE}
// NaN -> 0, +/-inf -> 14 (bit test: Direct3D compilers drop isnan()/isinf() as "cannot happen")
float fin(float x){ uint b = floatBitsToUint(x); if ((b & 0x7f800000u) != 0x7f800000u) return clamp(x, 0.0, 14.0); return (b & 0x007fffffu) != 0u ? 0.0 : 14.0; }
vec3 fin3(vec3 c){ return vec3(fin(c.r), fin(c.g), fin(c.b)); }
float hg(float c, float g){ float g2 = g * g; return (1.0 - g2) / (12.566 * pow(1.0 + g2 - 2.0 * g * c, 1.5)); }
void main(){
  vec3 col = texture2D(tColor, vUv).rgb;
  // the sun disc can overflow half floats; keep every value finite so bloom cannot smear it
  col = fin3(col);
  float d = texture2D(tDepth, vUv).r;
  bool sky = d >= 0.99999;
  // ambient occlusion (blurred 5-tap)
  if (!sky && uAO > 0.0) {
    float ao = texture2D(tAO, vUv).r * 0.4;
    ao += texture2D(tAO, vUv + vec2(uAOTexel.x, 0.0)).r * 0.15;
    ao += texture2D(tAO, vUv - vec2(uAOTexel.x, 0.0)).r * 0.15;
    ao += texture2D(tAO, vUv + vec2(0.0, uAOTexel.y)).r * 0.15;
    ao += texture2D(tAO, vUv - vec2(0.0, uAOTexel.y)).r * 0.15;
    col *= mix(1.0, ao, uAO);
  }
  // volumetric fog: march the view ray through height-falloff fog with drifting noise
  vec3 wp = (uCamWorld * vec4(viewPos(vUv, sky ? 0.9999 : d), 1.0)).xyz;
  vec3 rd = normalize(wp - uCamPos);
  float dist = sky ? uFogFar : min(length(wp - uCamPos), uFogFar);
  float stepL = dist / float(uSteps);
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float T = 1.0;
  vec3 L = vec3(0.0);
  float ph = hg(dot(rd, uSunDir), 0.62);
  vec3 inscat = uFogColor + uSunColor * ph * uSunScatter;
  for (int i = 0; i < 16; i++) {
    if (i >= uSteps) break;
    vec3 p = uCamPos + rd * (float(i) + jit) * stepL;
    float h = max(0.0, p.y - uFogBase);
    float dens = uDensity * exp(-h * uFalloff);
    dens *= mix(1.0, 0.35 + 1.3 * vnoise3(p * 0.018 + vec3(uTime * 0.6, 0.0, uTime * 0.25)), uNoise);
    float sc = dens * stepL;
    L += T * (1.0 - exp(-sc)) * inscat;
    T *= exp(-sc);
  }
  col = col * T + L;
  // crepuscular rays: radial blur of the visible sky toward the sun
  if (uRays > 0.0 && uRayVis > 0.0) {
    vec2 dl = (vUv - uSunUv) / 40.0 * 0.95;
    vec2 uv = vUv;
    float decay = 1.0;
    float ill = 0.0;
    for (int i = 0; i < 40; i++) {
      uv -= dl;
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
      // only open sky near the sun emits rays; trees, stands and buildings cut them into shafts
      float s = step(0.99999, texture2D(tDepth, uv).r);
      float near = pow(max(0.0, 1.0 - length((uv - uSunUv) * vec2(uAspect, 1.0)) * 2.2), 3.0);
      ill += s * near * decay;
      decay *= 0.955;
    }
    ill /= 40.0;
    col += uSunColor * ill * uRays * uRayVis * 6.0;
  }
  // vignette
  vec2 q = vUv - 0.5;
  col *= 1.0 - dot(q, q) * 0.55;
  gl_FragColor = vec4(fin3(col), 1.0);
}`

export class Post {
  constructor(renderer, quality) {
    this.renderer = renderer
    this.quality = quality
    const hi = quality === 'high'
    const opts = { type: THREE.HalfFloatType, depthBuffer: true }
    this.rtScene = new THREE.WebGLRenderTarget(4, 4, { ...opts, samples: 0, depthTexture: new THREE.DepthTexture(4, 4) })
    this.rtScene.depthTexture.type = THREE.UnsignedIntType
    this.rtAO = new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedByteType, depthBuffer: false })
    this.rtComp = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false })
    this.ssao = new FullScreenQuad(
      new THREE.ShaderMaterial({
        vertexShader: VS,
        fragmentShader: SSAO_FS,
        uniforms: { tDepth: { value: null }, uProj: { value: new THREE.Matrix4() }, uInvProj: { value: new THREE.Matrix4() }, uTexel: { value: new THREE.Vector2() }, uRadius: { value: 0.9 } },
        depthTest: false,
        depthWrite: false,
      }),
    )
    this.comp = new FullScreenQuad(
      new THREE.ShaderMaterial({
        vertexShader: VS,
        fragmentShader: COMPOSITE_FS,
        uniforms: {
          tColor: { value: null }, tDepth: { value: null }, tAO: { value: null },
          uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() },
          uCamPos: { value: new THREE.Vector3() }, uSunDir: { value: new THREE.Vector3() }, uSunColor: { value: new THREE.Color() },
          uFogColor: { value: new THREE.Color() }, uSunUv: { value: new THREE.Vector2() }, uAOTexel: { value: new THREE.Vector2() },
          uAspect: { value: 2 }, uTime: { value: 0 }, uAO: { value: hi ? 0.85 : 0 }, uDensity: { value: 0.002 }, uFalloff: { value: 0.05 }, uFogBase: { value: 0 },
          uFogFar: { value: 900 }, uSunScatter: { value: 1 }, uRays: { value: 0.5 }, uRayVis: { value: 1 }, uNoise: { value: 1 },
          uSteps: { value: hi ? 12 : 6 },
        },
        depthTest: false,
        depthWrite: false,
      }),
    )
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.55, 1.0)
    this.output = new OutputPass()
    this.rtLDR = new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedByteType, depthBuffer: false })
    this.fxaa = new FullScreenQuad(new THREE.ShaderMaterial({ ...FXAAShader, uniforms: THREE.UniformsUtils.clone(FXAAShader.uniforms), depthTest: false, depthWrite: false }))
    this._sun = new THREE.Vector3()
  }

  setSize(w, h) {
    this.rtScene.setSize(w, h)
    const s = this.quality === 'high' ? 0.5 : 0.25
    this.rtAO.setSize(Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)))
    this.rtComp.setSize(w, h)
    this.rtLDR.setSize(w, h)
    this.fxaa.material.uniforms.resolution.value.set(1 / w, 1 / h)
    this.bloom.setSize(Math.round(w / 2), Math.round(h / 2))
    this.ssao.material.uniforms.uTexel.value.set(1 / w, 1 / h)
    this.comp.material.uniforms.uAOTexel.value.set(1 / this.rtAO.width, 1 / this.rtAO.height)
  }

  /** fx: { fogColor, density, falloff, fogBase, far, sunScatter, rays, bloom, threshold, exposure, noise } */
  render(scene, camera, fx, time, sunDir, sunColor) {
    const r = this.renderer
    const dbg = typeof window !== 'undefined' ? window.__postDebug : null
    if (dbg === 'raw') {
      r.setRenderTarget(null)
      r.toneMapping = THREE.ACESFilmicToneMapping
      r.toneMappingExposure = fx.exposure ?? 1
      r.render(scene, camera)
      return
    }
    r.setRenderTarget(this.rtScene)
    r.render(scene, camera)

    if (this.quality === 'high') {
      const u = this.ssao.material.uniforms
      u.tDepth.value = this.rtScene.depthTexture
      u.uProj.value.copy(camera.projectionMatrix)
      u.uInvProj.value.copy(camera.projectionMatrixInverse)
      r.setRenderTarget(this.rtAO)
      this.ssao.render(r)
    }

    const c = this.comp.material.uniforms
    c.tColor.value = this.rtScene.texture
    c.tDepth.value = this.rtScene.depthTexture
    c.tAO.value = this.rtAO.texture
    c.uInvProj.value.copy(camera.projectionMatrixInverse)
    c.uCamWorld.value.copy(camera.matrixWorld)
    c.uCamPos.value.copy(camera.position)
    c.uSunDir.value.copy(sunDir)
    c.uSunColor.value.copy(sunColor).multiplyScalar(fx.sunScatterColor ?? 1)
    c.uFogColor.value.set(fx.fogColor)
    c.uDensity.value = fx.density
    c.uFalloff.value = fx.falloff
    c.uFogBase.value = fx.fogBase ?? 0
    c.uFogFar.value = fx.far ?? 900
    c.uSunScatter.value = fx.sunScatter ?? 1
    c.uNoise.value = fx.noise ?? 1
    c.uTime.value = time
    c.uAspect.value = camera.aspect
    // sun on screen for the rays; fade out when it is behind the camera or far off-screen
    this._sun.copy(camera.position).addScaledVector(sunDir, 1000).project(camera)
    const behind = this._sun.z > 1
    c.uSunUv.value.set(this._sun.x * 0.5 + 0.5, this._sun.y * 0.5 + 0.5)
    const off = Math.max(Math.abs(this._sun.x), Math.abs(this._sun.y))
    c.uRayVis.value = behind ? 0 : Math.max(0, 1 - Math.max(0, off - 1) * 1.5)
    c.uRays.value = fx.rays ?? 0.5
    if (dbg) {
      if (dbg.includes('noao')) c.uAO.value = 0
      if (dbg.includes('nofog')) c.uDensity.value = 0
      if (dbg.includes('norays')) c.uRays.value = 0
    }
    r.setRenderTarget(this.rtComp)
    this.comp.render(r)

    this.bloom.strength = dbg && dbg.includes('nobloom') ? 0 : fx.bloom ?? 0.6
    this.bloom.threshold = fx.threshold ?? 1.0
    this.bloom.render(r, null, this.rtComp)

    r.toneMapping = THREE.ACESFilmicToneMapping
    r.toneMappingExposure = fx.exposure ?? 1
    // tone map into an 8-bit buffer, then FXAA to the screen (antialiasing without MSAA)
    this.output.renderToScreen = false
    this.output.render(r, this.rtLDR, this.rtComp)
    this.fxaa.material.uniforms.tDiffuse.value = this.rtLDR.texture
    r.setRenderTarget(null)
    this.fxaa.render(r)
  }

  dispose() {
    this.rtScene.dispose()
    this.rtScene.depthTexture.dispose()
    this.rtAO.dispose()
    this.rtComp.dispose()
    this.ssao.dispose()
    this.comp.dispose()
    this.bloom.dispose()
    this.output.dispose()
    this.rtLDR.dispose()
    this.fxaa.dispose()
  }
}
