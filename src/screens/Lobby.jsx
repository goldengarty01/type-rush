import { useState } from 'react'
import { CARS, GAMES, MAX_PLAYERS, THEMES, carById } from '../../shared/game.js'
import { CarPreview, ThemePreview } from '../components/Canvases.jsx'
import { NO_SERVER, request, socket } from '../net.js'

export default function Lobby({ room, profile, onProfile, onLeave }) {
  const [copied, setCopied] = useState(false)
  const isHost = room.hostId === socket.id
  const carIds = room.players.map((p) => p.carId)
  const owned = CARS.filter((c) => profile.owned.includes(c.id))

  const setSettings = (patch) => socket.emit('room:settings', { game: room.game, theme: room.theme, ...patch })

  function copy() {
    navigator.clipboard?.writeText(room.code).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    })
  }

  async function changeCar(carId) {
    const res = await request('shop:select', { carId })
    if (res.profile) onProfile(res.profile)
  }

  return (
    <div className="page">
      <div className="page-head">
        <button className="btn ghost" onClick={onLeave}>
          ← Leave room
        </button>
        <h2>Room lobby</h2>
        <div />
      </div>

      <div className="lobby-grid">
        <section className="card code-card">
          <div className="muted small">ROOM CODE · share it with friends</div>
          <div className="room-code">{room.code}</div>
          <button className="btn" onClick={copy}>
            {copied ? 'Copied!' : 'Copy code'}
          </button>
          {NO_SERVER && isHost && <p className="muted small">Your browser is hosting this room. Keep this tab open until the race is over.</p>}
        </section>

        <section className="card">
          <h3>
            Drivers {room.players.length}/{MAX_PLAYERS}
          </h3>
          <div className="slots">
            {Array.from({ length: MAX_PLAYERS }, (_, i) => {
              const p = room.players[i]
              if (!p)
                return (
                  <div key={i} className="slot empty-slot">
                    Waiting for driver…
                  </div>
                )
              const me = p.id === socket.id
              return (
                <div key={p.id} className={`slot ${me ? 'me' : ''}`}>
                  <CarPreview carId={p.carId} className="slot-car" />
                  <div className="slot-info">
                    <div className="slot-name">
                      {p.name} {p.id === room.hostId && <span className="badge">HOST</span>}
                      {me && <span className="badge you">YOU</span>}
                    </div>
                    {me && owned.length > 1 ? (
                      <select className="select" value={p.carId} onChange={(e) => changeCar(e.target.value)}>
                        {owned.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="muted small">{carById(p.carId).name}</div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      </div>

      <section className="card">
        <h3>Choose game {!isHost && <span className="muted small">· host picks</span>}</h3>
        <div className="game-grid">
          {GAMES.map((g) => (
            <button
              key={g.id}
              className={`game-card ${room.game === g.id ? 'active' : ''}`}
              disabled={!g.available || !isHost}
              onClick={() => setSettings({ game: g.id })}
            >
              <div className="game-name">{g.name}</div>
              <div className="muted small">{g.desc}</div>
            </button>
          ))}
        </div>

        {room.game === 'typeracer' && (
          <>
            <h3 className="mt">Track</h3>
            <div className="theme-grid">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  className={`theme-card ${room.theme === t.id ? 'active' : ''}`}
                  disabled={!isHost}
                  onClick={() => setSettings({ theme: t.id })}
                >
                  <ThemePreview theme={t.id} carIds={carIds} />
                  <div className="theme-label">
                    <strong>{t.name}</strong>
                    <span className="muted small">{t.desc}</span>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}

        <div className="start-row">
          {isHost ? (
            <>
              <button className="btn primary big" onClick={() => socket.emit('race:start')}>
                Start race
              </button>
              {room.players.length < 2 && <span className="muted small">Solo races are practice only: no prize money.</span>}
            </>
          ) : (
            <span className="muted">Waiting for the host to start the race…</span>
          )}
        </div>
      </section>
    </div>
  )
}
