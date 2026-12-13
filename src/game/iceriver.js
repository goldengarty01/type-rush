// Frozen Christmas river: the Christmas Night scenery (aurora, village,
// glowing trees, snowmen, crystals, falling snow) around a river of clear,
// cracked ice that the boats glide across.
import { christmasScene } from './christmas.js'
import { groundFinish, stripes } from './scenery.js'
import { P, groundBand, mod, pxPerM, rand, sy, visX } from './world.js'

const ICE_FAR = 25.6
const ICE_NEAR = 9.4

function ice(ctx, cam, t, look) {
  const top = sy(cam, 0, ICE_FAR)
  const bottom = sy(cam, 0, ICE_NEAR)
  const g = ctx.createLinearGradient(0, top, 0, bottom)
  g.addColorStop(0, '#5f7fb8')
  g.addColorStop(0.5, '#3f5f9c')
  g.addColorStop(1, '#2c467e')
  ctx.fillStyle = g
  ctx.fillRect(0, top, cam.W, bottom - top + 1)
  // moonlight reflected in the ice
  const mx = look.sun.x * cam.W
  const glow = ctx.createLinearGradient(mx - cam.W * 0.12, 0, mx + cam.W * 0.12, 0)
  glow.addColorStop(0, 'rgba(210,225,255,0)')
  glow.addColorStop(0.5, 'rgba(210,225,255,0.28)')
  glow.addColorStop(1, 'rgba(210,225,255,0)')
  ctx.fillStyle = glow
  ctx.fillRect(mx - cam.W * 0.12, top, cam.W * 0.24, bottom - top)
  // cracks and frozen bubbles, fixed to the ice
  ctx.strokeStyle = 'rgba(225,238,255,0.45)'
  ctx.lineWidth = 1
  for (let row = 0; row < 7; row++) {
    const z = ICE_NEAR + 1 + row * 2.2
    const [a, b] = visX(cam, z)
    ctx.beginPath()
    for (let k = Math.floor(a / 5) - 1; k <= Math.floor(b / 5) + 1; k++) {
      if (rand(k, row) < 0.45) continue
      let x = k * 5 + rand(k, row + 9) * 3
      let zz = z
      ctx.moveTo(...P(cam, x, 0, zz))
      for (let i = 0; i < 4; i++) {
        x += 0.5 + rand(k * 5 + i, row + 3) * 1.4
        zz += (rand(k * 5 + i, row + 4) - 0.5) * 1.2
        ctx.lineTo(...P(cam, x, 0, zz))
      }
    }
    ctx.stroke()
    ctx.fillStyle = 'rgba(235,245,255,0.35)'
    for (let k = Math.floor(a / 3) - 1; k <= Math.floor(b / 3) + 1; k++) {
      if (rand(k, row + 20) < 0.6) continue
      const [px, py] = P(cam, k * 3 + rand(k, row + 21) * 2, 0, z + rand(k, row + 22) * 2)
      const r = (0.06 + rand(k, row + 23) * 0.1) * pxPerM(cam, z)
      ctx.beginPath()
      ctx.ellipse(px, py, r, r * 0.35, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  // glints
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 60; i++) {
    const gx = mod(rand(i, 71) * cam.W * 3 - cam.x * pxPerM(cam, 15), cam.W)
    const gy = top + rand(i, 72) * (bottom - top)
    const tw = Math.pow(Math.max(0, Math.sin(t * 2.2 + i * 1.9)), 10)
    if (tw < 0.05) continue
    ctx.fillStyle = `rgba(255,255,255,${tw})`
    ctx.fillRect(gx - 3 * tw, gy, 6 * tw, 1)
    ctx.fillRect(gx, gy - 3 * tw, 1, 6 * tw)
  }
  ctx.restore()
}

function ground(ctx, cam, skids, t, look) {
  groundBand(ctx, cam, 300, 34, 'snow', 'rgba(35,50,110,0.32)')
  groundBand(ctx, cam, 34, ICE_FAR, 'snow', 'rgba(35,50,110,0.2)')
  ice(ctx, cam, t, look)
  groundBand(ctx, cam, ICE_NEAR, 5, 'snow', 'rgba(35,50,110,0.14)')
  // snowy lips of the banks
  stripes(ctx, cam, ICE_FAR - 0.35, ICE_FAR + 0.2, 1e6, 1e6, 'rgba(235,242,255,0.9)')
  stripes(ctx, cam, ICE_NEAR - 0.2, ICE_NEAR + 0.3, 1e6, 1e6, 'rgba(235,242,255,0.9)')
  groundFinish(ctx, cam, skids, 'rgba(235,245,255,0.45)')
}

export const iceRiverScene = { ...christmasScene, ground }
