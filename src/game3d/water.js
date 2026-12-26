import * as THREE from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import { SHARED } from './materials.js'
import { GLSL_NOISE } from './noise.js'
import { texSet } from './textures.js'

// Planar reflections (effect 7): a mirrored camera renders the scene into a texture,
// which water, ice and the wet city road sample with ripple distortion and a fresnel blend.

const MODES = { canal: 0, river: 1, ice: 2, wet: 3 }

const shader = {
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    uNormal: { value: null },
    uBase: { value: null },
    uBaseN: { value: null },
    uMode: { value: 0 },
    uTint: { value: new THREE.Color() },
    uDeep: { value: new THREE.Color() },
    uDistort: { value: 0.03 },
    uBaseRepeat: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec3 vW;
    varying vec2 vLocal;
    void main(){
      vUv = textureMatrix * vec4(position, 1.0);
      vW = (modelMatrix * vec4(position, 1.0)).xyz;
      vLocal = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse, uNormal, uBase, uBaseN;
    uniform vec3 uTint, uDeep, uSunDir, uSunColor, uSkyColor;
    uniform float uTime, uDistort;
    uniform int uMode;
    uniform vec2 uBaseRepeat;
    varying vec4 vUv;
    varying vec3 vW;
    varying vec2 vLocal;
    ${GLSL_NOISE}
    void main(){
      vec3 V = normalize(cameraPosition - vW);
      vec2 p = vW.xz;
      vec3 n;
      if (uMode <= 1) {
        // two scrolling ripple normal maps + a slow swell
        vec3 a = texture2D(uNormal, p * 0.045 + uTime * vec2(0.012, 0.03)).xyz * 2.0 - 1.0;
        vec3 b = texture2D(uNormal, p * 0.11 - uTime * vec2(0.025, -0.015)).xyz * 2.0 - 1.0;
        vec3 c = texture2D(uNormal, p * 0.27 + uTime * vec2(-0.04, 0.05)).xyz * 2.0 - 1.0;
        vec2 t = a.xy + b.xy * 0.8 + c.xy * 0.4;
        n = normalize(vec3(t.x, 2.2, t.y));
      } else if (uMode == 2) {
        vec3 a = texture2D(uBaseN, vLocal * uBaseRepeat).xyz * 2.0 - 1.0;
        n = normalize(vec3(a.x * 0.25, 1.0, a.y * 0.25));
      } else {
        vec3 a = texture2D(uBaseN, vLocal * uBaseRepeat).xyz * 2.0 - 1.0;
        n = normalize(vec3(a.x * 0.6, 1.0, a.y * 0.6));
      }
      vec4 uvp = vUv;
      uvp.xy += n.xz * uDistort * uvp.w;
      vec3 refl = texture2DProj(tDiffuse, uvp).rgb;
      float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
      vec3 H = normalize(uSunDir + V);
      float spec = pow(max(dot(n, H), 0.0), 380.0);
      vec3 col;
      if (uMode <= 1) {
        // canal: green-blue; river: muddy brown; deep where the view is steep
        float depthMix = clamp(dot(V, vec3(0.0, 1.0, 0.0)), 0.0, 1.0);
        vec3 body = mix(uTint, uDeep, depthMix);
        body *= 0.5 + 0.5 * uSkyColor;
        col = mix(body, refl, clamp(fres * 0.9 + 0.18, 0.0, 1.0));
        col += uSunColor * spec * 9.0;
        // foam lines along the banks
        float foam = smoothstep(9.2, 10.6, abs(vW.x)) * (0.5 + 0.5 * vnoise(p * 0.7 + uTime));
        col = mix(col, vec3(0.85), foam * 0.35);
      } else if (uMode == 2) {
        // ice: frosted albedo with cracks, glossy reflection on top
        vec3 base = texture2D(uBase, vLocal * uBaseRepeat).rgb * uTint;
        float frost = vnoise(p * 0.3) * 0.5 + 0.5;
        col = mix(base * (0.4 + 0.6 * uSkyColor), refl, clamp(fres * 0.8 + 0.25 * frost, 0.0, 0.85));
        col += uSunColor * spec * 3.0;
      } else {
        // wet asphalt: reflections only in puddles
        vec3 base = texture2D(uBase, vLocal * uBaseRepeat).rgb;
        float puddle = smoothstep(0.52, 0.6, fbm2(p * 0.12));
        float wet = 0.25 + puddle * 0.75;
        col = mix(base * 0.55, refl, clamp(fres * wet + puddle * 0.45, 0.0, 0.9));
        col += uSunColor * spec * (1.0 + puddle * 4.0);
      }
      gl_FragColor = vec4(col, 1.0);
    }`,
}

/**
 * A reflective surface. kind: 'canal' | 'river' | 'ice' | 'wet'.
 * size: [width, length]; returns a mesh already laid flat.
 */
export function createReflectiveSurface(kind, size, quality, opts = {}) {
  const [w, l] = size
  const geo = new THREE.PlaneGeometry(w, l, 1, 1)
  const ripple = texSet(kind === 'ice' ? 'ice' : 'sand', 256).normalMap
  const tint = { canal: '#2f6b6a', river: '#6b5432', ice: '#dfefff', wet: '#ffffff' }[kind]
  const deep = { canal: '#123a40', river: '#3a2a18', ice: '#9bbbd8', wet: '#000000' }[kind]
  const baseSet = kind === 'ice' ? texSet('ice', 256) : kind === 'wet' ? texSet('asphalt', 256) : null

  if (quality !== 'high') {
    // low quality: no mirror pass; the environment map provides sky reflections
    const m = new THREE.MeshStandardMaterial({
      color: new THREE.Color(tint).multiplyScalar(kind === 'wet' ? 1 : 0.6),
      roughness: kind === 'wet' ? 0.5 : 0.08,
      metalness: 0,
      map: baseSet?.map || null,
      normalMap: kind === 'wet' ? baseSet.normalMap : ripple,
      normalScale: new THREE.Vector2(0.4, 0.4),
    })
    if (baseSet) {
      const uvs = geo.attributes.uv
      for (let i = 0; i < uvs.count; i++) uvs.setXY(i, uvs.getX(i) * (w / 8), uvs.getY(i) * (l / 8))
    }
    const mesh = new THREE.Mesh(geo, m)
    mesh.rotation.x = -Math.PI / 2
    mesh.receiveShadow = true
    return mesh
  }

  const sh = { ...shader, uniforms: THREE.UniformsUtils.clone(shader.uniforms) }
  const mirror = new Reflector(geo, {
    textureWidth: Math.round((opts.res || 1024) * 1.6),
    textureHeight: opts.res || 1024,
    clipBias: 0.003,
    shader: sh,
    multisample: 0,
  })
  const u = mirror.material.uniforms
  Object.assign(u, { uTime: SHARED.uTime, uSunDir: SHARED.uSunDir, uSunColor: SHARED.uSunColor, uSkyColor: SHARED.uSkyColor })
  u.uNormal.value = ripple
  u.uBase.value = baseSet?.map || ripple
  u.uBaseN.value = baseSet?.normalMap || ripple
  u.uMode.value = MODES[kind]
  u.uTint.value.set(tint)
  u.uDeep.value.set(deep)
  u.uDistort.value = kind === 'ice' ? 0.006 : kind === 'wet' ? 0.012 : 0.035
  u.uBaseRepeat.value.set(w / 8, l / 8)
  mirror.rotation.x = -Math.PI / 2
  return mirror
}
