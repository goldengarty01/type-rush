import { useState } from 'react'
import { boatById, carById } from '../../shared/game.js'
import { CarPreview } from '../components/Canvases.jsx'

export default function Home({ profile, onCreate, onJoin, onNavigate, onLogout, busy, error }) {
  const [code, setCode] = useState('')
  const car = carById(profile.carId)

  return (
    <div className="page">
      <div className="home-grid">
        <section className="card hero-card">
          <div className="logo small-logo">
            TYPE<span>RUSH</span>
          </div>
          <h2>Welcome, {profile.name}</h2>
          <CarPreview carId={profile.carId} className="hero-car" />
          <p className="muted">
            Driving: <strong>{car.name}</strong> · {car.tier} · Boat: <strong>{boatById(profile.boatId).name}</strong>
          </p>
          <div className="row">
            <button className="btn" onClick={() => onNavigate('garage')}>
              Garage &amp; shop
            </button>
            <button className="btn" onClick={() => onNavigate('leaderboard')}>
              Weekly leaderboard
            </button>
          </div>
        </section>

        <section className="card play-card">
          <h3>Create a room</h3>
          <p className="muted">You will get a code to share with up to 3 friends.</p>
          <button className="btn primary big" disabled={busy} onClick={onCreate}>
            Create room
          </button>

          <div className="divider">
            <span>or</span>
          </div>

          <h3>Join with a code</h3>
          <form
            className="join-row"
            onSubmit={(e) => {
              e.preventDefault()
              onJoin(code)
            }}
          >
            <input
              className="text-input code-input"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              placeholder="ABCDE"
              maxLength={5}
              aria-label="Room code"
            />
            <button className="btn primary" disabled={busy || code.length !== 5}>
              Join
            </button>
          </form>
          {error && <p className="error">{error}</p>}
          <button className="link-btn" onClick={onLogout}>
            Switch driver
          </button>
        </section>

        <section className="card practice-card">
          <div>
            <h3>Practice</h3>
            <p className="muted small">Train on your own: no room needed.</p>
          </div>
          <div className="practice-options">
            <button className="practice-option" onClick={() => onNavigate('practice-levels')}>
              <span className="po-icon">🏁</span>
              <span>
                <strong>Level practice</strong>
                <span className="muted small">
                  10 levels with rewards · {profile.level || 0}/10 passed
                </span>
              </span>
            </button>
            <button className="practice-option" onClick={() => onNavigate('practice-custom')}>
              <span className="po-icon">✍️</span>
              <span>
                <strong>Your own paragraph</strong>
                <span className="muted small">Paste any text up to 10,000 words</span>
              </span>
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
