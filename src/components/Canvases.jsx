import { useEffect, useRef } from 'react'
import { carById } from '../../shared/game.js'
import { carHeight, carLength, drawCar, drawCarShadow } from '../game/cars.js'
import { renderPreview } from '../game/scene.js'

function useCanvas(draw, deps) {
  const ref = useRef(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const paint = () => {
      const dpr = window.devicePixelRatio || 1
      const { width, height } = canvas.getBoundingClientRect()
      if (!width || !height) return
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      draw(canvas.getContext('2d'), width, height, dpr)
    }
    paint()
    const ro = new ResizeObserver(paint)
    ro.observe(canvas)
    return () => ro.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return ref
}

export function CarPreview({ carId, className = '' }) {
  const ref = useCanvas(
    (ctx, w, h, dpr) => {
      const def = carById(carId)
      const s = Math.min((w * 0.8) / carLength(def), (h * 0.62) / carHeight(def))
      const floor = h * 0.78
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      // showroom: back wall with a spotlight, glossy floor
      const wall = ctx.createRadialGradient(w / 2, h * 0.35, 4, w / 2, h * 0.4, w * 0.6)
      wall.addColorStop(0, '#4a505b')
      wall.addColorStop(1, '#14161b')
      ctx.fillStyle = wall
      ctx.fillRect(0, 0, w, floor)
      const fl = ctx.createLinearGradient(0, floor, 0, h)
      fl.addColorStop(0, '#2a2e36')
      fl.addColorStop(1, '#0e1014')
      ctx.fillStyle = fl
      ctx.fillRect(0, floor, w, h - floor)
      drawCarShadow(ctx, w / 2, floor, carLength(def) * s, 10)
      ctx.save()
      ctx.translate(w / 2, floor)
      ctx.scale(s, -s)
      drawCar(ctx, def, { px: s * dpr, glint: 0.35 })
      ctx.restore()
    },
    [carId],
  )
  return <canvas ref={ref} className={`car-canvas ${className}`} />
}

export function ThemePreview({ theme, carIds }) {
  const ref = useCanvas(
    (ctx, w, h, dpr) => renderPreview(ctx, theme, carIds.map(carById), w, h, dpr),
    [theme, carIds.join()],
  )
  return <canvas ref={ref} className="theme-canvas" />
}
