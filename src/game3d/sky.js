import * as THREE from 'three'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import { GLSL_NOISE } from './noise.js'

// Physically based sky with Rayleigh + Mie scattering (effect 16). The same sky is
// prefiltered into an environment map for image-based lighting (effect 17).

export function sunVector(elev, az) {
  const e = THREE.MathUtils.degToRad(elev)
  const a = THREE.MathUtils.degToRad(az)
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).normalize()
}

function makeSky(look) {
  const sky = new Sky()
  sky.scale.setScalar(2500)
  const u = sky.material.uniforms
  u.rayleigh.value = look.rayleigh
  u.mieCoefficient.value = look.mie
  u.mieDirectionalG.value = 0.8
  u.cloudCoverage.value = look.clouds
  u.cloudDensity.value = 0.45
  u.sunPosition.value.copy(sunVector(look.skyElev ?? look.sun.elev, look.sun.az))
  u.showSunDisc.value = look.night ? 0 : 1
  // Sky.js radiance is far brighter than lit ground; scale it so one exposure fits both
  const scale = (look.skyScale ?? 1).toFixed(3)
  sky.material.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('gl_FragColor = vec4( texColor, 1.0 );', `gl_FragColor = vec4( min(texColor * ${scale}, vec3(14.0)), 1.0 );`)
  }
  sky.material.customProgramCacheKey = () => `sky${scale}`
  return sky
}

function stars() {
  const n = 2400
  const pos = new Float32Array(n * 3)
  const col = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const u = Math.random() * 2 - 1
    const t = Math.random() * Math.PI * 2
    const y = Math.abs(u) * 0.95 + 0.03
    const r = Math.sqrt(1 - y * y)
    pos.set([Math.cos(t) * r * 2200, y * 2200, Math.sin(t) * r * 2200], i * 3)
    const b = 0.6 + Math.random() * 2.4
    col.set([b * (0.85 + Math.random() * 0.15), b * 0.92, b], i * 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `attribute vec3 color; varying vec3 vC; uniform float uTime;
      void main(){ vC = color * (0.7 + 0.3 * sin(uTime * 2.0 + position.x * 0.37 + position.z * 0.11));
        vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = 2.2; }`,
    fragmentShader: `varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(vC * (1.0 - d * 2.0), 1.0); }`,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    transparent: true,
  })
  const p = new THREE.Points(g, m)
  p.frustumCulled = false
  p.renderOrder = -1
  return p
}

function moon(dir) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(38, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.7, 3.0) }))
  m.position.copy(dir).multiplyScalar(2100)
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(420, 420),
    new THREE.ShaderMaterial({
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 vUv; void main(){ float d = length(vUv - 0.5) * 2.0; gl_FragColor = vec4(vec3(0.5, 0.6, 0.9) * pow(max(0.0, 1.0 - d), 3.0) * 0.8, 1.0); }`,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  )
  halo.position.copy(m.position).multiplyScalar(1.01)
  halo.lookAt(0, 0, 0)
  const g = new THREE.Group()
  g.add(m, halo)
  return g
}

/** Animated aurora curtains for the Christmas night. */
function aurora() {
  const geo = new THREE.PlaneGeometry(3400, 520, 200, 1)
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; uniform float uTime;
      void main(){ vUv = uv; vec3 p = position; p.z += sin(p.x * 0.004 + uTime * 0.15) * 260.0 + sin(p.x * 0.011 - uTime * 0.1) * 80.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `varying vec2 vUv; uniform float uTime; ${GLSL_NOISE}
      void main(){
        float rays = fbm2(vec2(vUv.x * 60.0 + uTime * 0.3, uTime * 0.1));
        float fade = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.35, 1.0, vUv.y));
        float band = smoothstep(0.2, 0.8, fbm2(vec2(vUv.x * 4.0 - uTime * 0.05, 1.0)));
        vec3 c = mix(vec3(0.1, 1.0, 0.55), vec3(0.6, 0.3, 1.0), smoothstep(0.4, 1.0, vUv.y));
        gl_FragColor = vec4(c * rays * fade * band * 0.9, 1.0);
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const mesh = new THREE.Mesh(geo, m)
  mesh.position.set(0, 620, -1900)
  mesh.frustumCulled = false
  return mesh
}

/**
 * Builds the sky for a theme. Returns { group, sunDir, envMap, update(t, camPos) }.
 */
export function createSky(renderer, look) {
  const group = new THREE.Group()
  const sky = makeSky(look)
  group.add(sky)
  const sunDir = sunVector(look.sun.elev, look.sun.az)

  // image-based lighting: a smooth sky dome in the same colours (Sky.js itself can produce
  // non-finite values in a cube capture, so the environment uses this analytic version)
  const pm = new THREE.PMREMGenerator(renderer)
  const envScene = new THREE.Scene()
  const zen = new THREE.Color(look.night ? '#0a1430' : look.envZenith || '#3f78c8')
  const hor = new THREE.Color(look.fog.fogColor).multiplyScalar(look.night ? 0.6 : 1.15)
  const gnd = new THREE.Color(look.night ? '#1a2030' : look.envGround || '#4a4a40')
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(500, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { uZen: { value: zen }, uHor: { value: hor }, uGnd: { value: gnd }, uSun: { value: sunDir }, uSunC: { value: new THREE.Color(look.sun.color).multiplyScalar(look.night ? 2 : 12) } },
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 uZen, uHor, uGnd, uSun, uSunC; varying vec3 vD;
        void main(){
          float y = vD.y;
          vec3 c = y > 0.0 ? mix(uHor, uZen, pow(clamp(y, 0.0, 1.0), 0.6)) : mix(uHor, uGnd, clamp(-y * 4.0, 0.0, 1.0));
          float s = max(dot(normalize(vD), uSun), 0.0);
          c += uSunC * (pow(s, 600.0) + 0.04 * pow(s, 8.0));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  )
  envScene.add(dome)
  const envMap = pm.fromScene(envScene, 0.02, 0.1, 1000).texture
  pm.dispose()
  dome.geometry.dispose()
  dome.material.dispose()

  const extras = []
  if (look.night) {
    const s = stars()
    const mo = moon(sunDir)
    const au = aurora()
    group.add(s, mo, au)
    extras.push(s, au)
  }

  return {
    group,
    sunDir,
    envMap,
    update(t, camPos) {
      group.position.set(camPos.x, 0, camPos.z)
      sky.material.uniforms.time.value = t
      for (const e of extras) e.material.uniforms.uTime.value = t
    },
    dispose() {
      envMap.dispose()
      sky.geometry.dispose()
      sky.material.dispose()
    },
  }
}
