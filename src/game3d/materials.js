import * as THREE from 'three'
import { GLSL_NOISE } from './noise.js'
import { texSet } from './textures.js'

// Shader injections into three's physically based materials:
//   fresnel rim light (effect 9), subsurface scattering (effect 6) and
//   water caustics (effect 8). Shared uniforms are updated once a frame.

export const SHARED = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.3, 0.8, 0.2).normalize() },
  uSunColor: { value: new THREE.Color(1, 0.95, 0.85) },
  uSkyColor: { value: new THREE.Color(0.5, 0.65, 0.9) },
  uWaterY: { value: -100 },
}

/**
 * Adds effects to a MeshStandardMaterial / MeshPhysicalMaterial.
 * opts: { rim: 0..1, sss: 0..1, sssColor, caustic: 0..1 }
 */
export function enhance(mat, opts = {}) {
  const rim = opts.rim ?? 0.35
  const sss = opts.sss ?? 0
  const caustic = opts.caustic ?? 0
  const local = {
    uRim: { value: rim },
    uSss: { value: sss },
    uSssColor: { value: new THREE.Color(opts.sssColor || '#ffffff') },
    uCaustic: { value: caustic },
  }
  const flags = `${rim > 0 ? 'R' : ''}${sss > 0 ? 'S' : ''}${caustic > 0 ? 'C' : ''}`
  mat.userData.fx = local
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, SHARED, local)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 fxWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          fxWp = instanceMatrix * fxWp;
        #endif
        vWPos = (modelMatrix * fxWp).xyz;`,
      )
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWPos;
        uniform float uTime, uRim, uSss, uCaustic, uWaterY;
        uniform vec3 uSunDir, uSunColor, uSkyColor, uSssColor;
        ${GLSL_NOISE}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{
          vec3 vdir = normalize(vViewPosition);
          vec3 Ls = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
          float ndv = saturate(dot(normal, vdir));
          ${flags.includes('R') ? `
          // fresnel rim: grazing angles pick up the sky and the sun's edge light
          float fr = pow(1.0 - ndv, 4.0);
          float sunSide = 0.5 + 0.5 * saturate(dot(vdir, -Ls));
          outgoingLight += (uSkyColor * 0.6 + uSunColor * 0.5 * sunSide) * fr * uRim;` : ''}
          ${flags.includes('S') ? `
          // subsurface scattering: light passing through thin leaves, snow, skin
          vec3 Hs = normalize(Ls + normal * 0.35);
          float back = pow(saturate(dot(vdir, -Hs)), 3.0);
          float ndl = dot(normal, Ls);
          float wrap = saturate((ndl + 0.6) / 1.6) - saturate(ndl);
          outgoingLight += uSssColor * diffuseColor.rgb * uSunColor * (back * 1.4 + wrap * 0.6) * uSss;` : ''}
          ${flags.includes('C') ? `
          // caustics: sunlight reflected off rippling water dances on walls near the waterline
          float above = vWPos.y - uWaterY;
          float band = smoothstep(-0.3, 0.2, above) * (1.0 - smoothstep(1.2, 3.2, above));
          vec2 cp = vec2(vWPos.x + vWPos.z, vWPos.y * 1.7) * 0.55;
          outgoingLight += uSunColor * caustic(cp, uTime * 1.3) * band * uCaustic * (0.4 + diffuseColor.rgb);` : ''}
        }
        #include <opaque_fragment>`,
      )
  }
  mat.customProgramCacheKey = () => `fx${flags}`
  return mat
}

const matCache = new Map()

/**
 * Standard PBR material with procedural albedo + normal + roughness maps.
 * name: a texture recipe from textures.js; repeat: UV tiling.
 */
export function pbr(name, opts = {}) {
  const key = JSON.stringify([name, opts])
  if (matCache.has(key)) return matCache.get(key)
  const set = texSet(name, opts.size || 256, opts.repeat || 1)
  const m = new THREE.MeshStandardMaterial({
    map: set.map,
    normalMap: set.normalMap,
    roughnessMap: set.roughnessMap,
    normalScale: new THREE.Vector2(opts.normal ?? 1, opts.normal ?? 1),
    roughness: opts.roughness ?? 1,
    metalness: opts.metalness ?? 0,
    color: opts.color ? new THREE.Color(opts.color) : new THREE.Color(1, 1, 1),
    side: opts.side ?? THREE.FrontSide,
  })
  enhance(m, opts)
  matCache.set(key, m)
  return m
}

export function solid(color, opts = {}) {
  const key = JSON.stringify(['solid', color, opts])
  if (matCache.has(key)) return matCache.get(key)
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness: opts.roughness ?? 0.7,
    metalness: opts.metalness ?? 0,
    emissiveIntensity: opts.emissiveIntensity ?? 1,
    transparent: !!opts.transparent,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
    flatShading: !!opts.flat,
    vertexColors: !!opts.vertexColors,
  })
  if (opts.emissive) m.emissive.set(opts.emissive)
  enhance(m, opts)
  matCache.set(key, m)
  return m
}

/** Emissive-only material (lamps, bells, windows): bright enough to bloom (effect 11). */
export function glow(color, intensity = 3) {
  const key = `glow:${color}:${intensity}`
  if (matCache.has(key)) return matCache.get(key)
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), toneMapped: true })
  matCache.set(key, m)
  return m
}

export function clearMaterialCache() {
  for (const m of matCache.values()) m.dispose()
  matCache.clear()
}
