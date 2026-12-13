import { useState } from 'react'
import { CARS } from '../../shared/game.js'
import { CarPreview } from '../components/Canvases.jsx'
import { request } from '../net.js'

export default function Garage({ profile, onProfile, onBack }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function act(event, carId) {
    setBusy(true)
    setError('')
    const res = await request(event, { carId })
    setBusy(false)
    if (res.error) setError(res.error)
    else onProfile(res.profile)
  }

  return (
    <div className="page">
      <div className="page-head">
        <button className="btn ghost" onClick={onBack}>
          ← Back
        </button>
        <h2>Garage &amp; shop</h2>
        <div className="money">${profile.money}</div>
      </div>
      <p className="muted">Win races to earn money: 1st place $100, 2nd place $75. Cars change your look, not your speed.</p>
      {error && <p className="error">{error}</p>}
      <div className="car-grid">
        {CARS.map((car) => {
          const owned = profile.owned.includes(car.id)
          const selected = profile.carId === car.id
          const affordable = profile.money >= car.price
          return (
            <div key={car.id} className={`card car-card ${selected ? 'selected' : ''}`}>
              <CarPreview carId={car.id} />
              <div className="car-meta">
                <div>
                  <div className="car-name">{car.name}</div>
                  <div className="muted small">{car.tier}</div>
                </div>
                <div className="price">{car.price ? `$${car.price}` : 'Free'}</div>
              </div>
              {selected ? (
                <button className="btn" disabled>
                  Driving
                </button>
              ) : owned ? (
                <button className="btn" disabled={busy} onClick={() => act('shop:select', car.id)}>
                  Drive this
                </button>
              ) : (
                <button className="btn primary" disabled={busy || !affordable} onClick={() => act('shop:buy', car.id)}>
                  {affordable ? `Buy for $${car.price}` : `Need $${car.price - profile.money} more`}
                </button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
