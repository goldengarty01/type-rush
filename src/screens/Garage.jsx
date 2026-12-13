import { useState } from 'react'
import { BOATS, CARS, STARTER_BOAT } from '../../shared/game.js'
import { CarPreview } from '../components/Canvases.jsx'
import { request } from '../net.js'

const SLEIGH = CARS.find((c) => c.id === 'sleigh')

export default function Garage({ profile, onProfile, onBack }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function act(event, carId, slot) {
    setBusy(true)
    setError('')
    let res = await request(event, { carId, slot })
    // buying the sleigh from the boat section puts it straight on the water
    if (!res.error && event === 'shop:buy' && slot === 'boat' && res.profile.boatId !== carId) res = await request('shop:select', { carId, slot })
    setBusy(false)
    if (res.error) setError(res.error)
    else onProfile(res.profile)
  }

  const card = (v, slot) => {
    const owned = v.id === STARTER_BOAT || profile.owned.includes(v.id)
    const selected = (slot === 'boat' ? profile.boatId : profile.carId) === v.id
    const affordable = profile.money >= v.price
    return (
      <div key={`${slot}-${v.id}`} className={`card car-card ${selected ? 'selected' : ''}`}>
        <CarPreview carId={v.id} />
        <div className="car-meta">
          <div>
            <div className="car-name">{v.name}</div>
            <div className="muted small">{slot === 'boat' && v.kind !== 'boat' ? 'Flies over the water · also a car' : v.tier}</div>
          </div>
          <div className="price">{v.price ? `$${v.price}` : 'Free'}</div>
        </div>
        {selected ? (
          <button className="btn" disabled>
            {slot === 'boat' ? 'On the water' : 'Driving'}
          </button>
        ) : owned ? (
          <button className="btn" disabled={busy} onClick={() => act('shop:select', v.id, slot)}>
            {slot === 'boat' ? 'Use in Boat Race' : 'Drive this'}
          </button>
        ) : (
          <button className="btn primary" disabled={busy || !affordable} onClick={() => act('shop:buy', v.id, slot)}>
            {affordable ? `Buy for $${v.price}` : `Need $${v.price - profile.money} more`}
          </button>
        )}
      </div>
    )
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
      <p className="muted">
        Win races to earn money: 1st place $100, 2nd place $75. Cars and boats change your look, not your speed.
      </p>
      {error && <p className="error">{error}</p>}
      <h3 className="shop-head">
        🏎️ Cars <span className="muted small">for Type Racer</span>
      </h3>
      <div className="car-grid">{CARS.map((c) => card(c, 'car'))}</div>
      <h3 className="shop-head">
        🚤 Boats <span className="muted small">for Boat Race</span>
      </h3>
      <div className="car-grid">{[...BOATS, SLEIGH].map((b) => card(b, 'boat'))}</div>
    </div>
  )
}
