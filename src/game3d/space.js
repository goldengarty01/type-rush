import { FINISH_X, START_X } from '../game/world.js'

// 3D world layout. The race runs toward -Z along X = 0.
// The 2D simulation's metres are stretched by SCALE so speeds feel right from a chase camera.
export const SCALE = 1.8
export const LANE_W = 3.5
export const laneX = (lane) => (lane - 1.5) * LANE_W
export const toZ = (x2d) => -x2d * SCALE
export const START_Z = toZ(START_X)
export const FINISH_Z = toZ(FINISH_X)
export const ROAD_HALF = 8.2
export const Z_NEAR = START_Z + 160 // scenery starts behind the grid
export const Z_FAR = FINISH_Z - 260 // and runs past the finish

/** Per-theme lighting, sky and post settings. Angles in degrees; azimuth 0 = straight ahead (-Z). */
export const LOOK3D = {
  f1: {
    sun: { elev: 24, az: 28, color: '#fff4e2', intensity: 8 }, skyScale: 0.16, rayleigh: 1.4, mie: 0.004, clouds: 0.35, env: 1.26,
    fog: { fogColor: '#a9c6e6', density: 0.00048, falloff: 0.035, far: 1100, sunScatter: 0.32, rays: 0.35, bloom: 0.45, threshold: 2.6, exposure: 0.78 },
  },
  city: {
    sun: { elev: 4, az: -22, color: '#ffae6a', intensity: 5.5 }, skyScale: 0.16, rayleigh: 3.2, mie: 0.012, clouds: 0.5, env: 0.84, wet: true,
    fog: { fogColor: '#c48a7a', density: 0.00096, falloff: 0.03, far: 900, sunScatter: 0.56, rays: 0.65, bloom: 0.9, threshold: 1.4, exposure: 0.86 },
  },
  forest: {
    sun: { elev: 11, az: -30, color: '#fff0d0', intensity: 7.5 }, skyScale: 0.16, rayleigh: 1.8, mie: 0.006, clouds: 0.25, env: 1.12,
    fog: { fogColor: '#b9cdd4', density: 0.0024, falloff: 0.11, far: 1000, sunScatter: 0.63, rays: 0.9, bloom: 0.45, threshold: 2.6, exposure: 0.78, noise: 1 },
  },
  christmas: {
    night: true, sun: { elev: 26, az: 24, color: '#9fb8ff', intensity: 1.88 }, skyElev: -5, rayleigh: 2.5, mie: 0.003, clouds: 0.2, env: 0.49,
    fog: { fogColor: '#1e2a4a', density: 0.0016, falloff: 0.06, far: 800, sunScatter: 0.17, rays: 0.0, bloom: 1.1, threshold: 1.4, exposure: 1.30 },
  },
  venice: {
    sun: { elev: 14, az: 20, color: '#ffd9a0', intensity: 7.5 }, skyScale: 0.16, rayleigh: 2.2, mie: 0.008, clouds: 0.3, env: 1.19, water: 'canal',
    fog: { fogColor: '#e2c6a4', density: 0.00072, falloff: 0.04, far: 900, sunScatter: 0.49, rays: 0.55, bloom: 0.55, threshold: 2.6, exposure: 0.75 },
  },
  amazon: {
    sun: { elev: 34, az: 18, color: '#fffbea', intensity: 7.75 }, skyScale: 0.16, rayleigh: 1.6, mie: 0.01, clouds: 0.5, env: 1.19, water: 'river',
    fog: { fogColor: '#c4d6c0', density: 0.0026, falloff: 0.08, far: 900, sunScatter: 0.52, rays: 0.8, bloom: 0.45, threshold: 2.6, exposure: 0.75, noise: 1 },
  },
  iceriver: {
    night: true, sun: { elev: 26, az: 24, color: '#9fb8ff', intensity: 1.88 }, skyElev: -5, rayleigh: 2.5, mie: 0.003, clouds: 0.2, env: 0.49, water: 'ice',
    fog: { fogColor: '#1e2a4a', density: 0.0016, falloff: 0.06, far: 800, sunScatter: 0.17, rays: 0.0, bloom: 1.1, threshold: 1.4, exposure: 1.30 },
  },
}
