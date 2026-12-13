import { useEffect, useRef, useState } from 'react'
import { RACE_SECONDS, carById } from '../../shared/game.js'
import { CarPreview } from '../components/Canvases.jsx'
import { setSoundEnabled, soundEnabled, stopSound, unlockSound, updateSound } from '../game/audio.js'
import { createScene, renderRace } from '../game/scene.js'
import { serverNow, socket } from '../net.js'

const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th')
const keyName = (ch) => (ch === ' ' ? 'Space' : `"${ch}"`)

function missHint(miss) {
  if (!miss) return null
  if (miss.early) return 'Wait for the lights: typing starts on GO!'
  const { expected, pressed } = miss
  if (expected !== expected.toLowerCase() && pressed === expected.toLowerCase()) return `Needs a capital ${expected}: hold Shift`
  if (expected !== expected.toUpperCase() && pressed === expected.toUpperCase()) return `Needs a lowercase ${expected}: is Caps Lock on?`
  return `Next key is ${keyName(expected)}, you pressed ${keyName(pressed)}`
}

export default function Race({ room, onLeave }) {
  const canvasRef = useRef(null)
  const roomRef = useRef(room)
  const posRef = useRef(0)
  const liveRef = useRef({})
  const [pos, setPos] = useState(0) // number of correctly typed characters
  const [keys, setKeys] = useState({ total: 0, wrong: 0 })
  const [miss, setMiss] = useState(null)
  const [capsLock, setCapsLock] = useState(false)
  const [now, setNow] = useState(() => serverNow())
  const [soundOn, setSoundOn] = useState(soundEnabled)

  const para = room.paragraph || ''
  const me = room.players.find((p) => p.id === socket.id)
  const isHost = room.hostId === socket.id
  const sinceStart = now - room.startAt
  const phase =
    room.status === 'results' ? 'results' : sinceStart < 0 ? 'countdown' : now < room.endAt ? 'racing' : 'waiting'
  const finished = me?.finishedAt != null

  useEffect(() => {
    roomRef.current = room
    liveRef.current = { phase, finished, para }
  })

  // reset when a new race starts
  const [raceId, setRaceId] = useState(room.startAt)
  if (raceId !== room.startAt) {
    setRaceId(room.startAt)
    setPos(0)
    setKeys({ total: 0, wrong: 0 })
    setMiss(null)
  }
  useEffect(() => {
    posRef.current = 0
  }, [raceId])

  // clock tick for HUD
  useEffect(() => {
    if (room.status !== 'racing') return
    const id = setInterval(() => setNow(serverNow()), 100)
    return () => clearInterval(id)
  }, [room.status])

  // send progress
  useEffect(() => {
    if (room.status === 'racing' && pos > 0) socket.emit('race:progress', pos)
  }, [pos, room.status])

  // Keys are read from the whole page, so nothing has to stay focused.
  // A wrong key is never accepted: the car just waits for the right one.
  useEffect(() => {
    document.activeElement?.blur?.()
    const onKey = (e) => {
      unlockSound()
      if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return
      if (e.getModifierState) setCapsLock(e.getModifierState('CapsLock'))
      const { phase: ph, finished: done, para: text } = liveRef.current
      if (ph !== 'racing' && ph !== 'countdown') return
      e.preventDefault()
      if (ph === 'countdown') return setMiss({ early: true, n: Date.now() })
      if (done) return
      const expected = text[posRef.current]
      if (expected === undefined) return
      if (e.key === expected) {
        posRef.current += 1
        setPos(posRef.current)
        setKeys((k) => ({ ...k, total: k.total + 1 }))
        setMiss(null)
      } else {
        setKeys((k) => ({ total: k.total + 1, wrong: k.wrong + 1 }))
        setMiss({ expected, pressed: e.key, n: Date.now() })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // render loop
  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const scene = createScene()
    let raf
    let last = performance.now()
    const loop = (t) => {
      const dt = Math.min(0.05, (t - last) / 1000)
      last = t
      const dpr = window.devicePixelRatio || 1
      const { width, height } = canvas.getBoundingClientRect()
      const w = Math.round(width * dpr)
      const h = Math.round(height * dpr)
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      if (width && height) renderRace(ctx, scene, roomRef.current, socket.id, serverNow(), dt, width, height, dpr)
      updateSound(scene, roomRef.current, socket.id, serverNow(), dt)
      raf = requestAnimationFrame(loop)
    }
    unlockSound()
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      stopSound()
    }
  }, [])

  const elapsed = Math.min(RACE_SECONDS, Math.max(0, (finished ? me.finishedAt : sinceStart) / 1000))
  const wpm = elapsed > 0.5 ? Math.round(pos / 5 / (elapsed / 60)) : 0
  const accuracy = keys.total ? Math.round(((keys.total - keys.wrong) / keys.total) * 100) : 100
  const timeLeft = Math.max(0, Math.ceil((room.endAt - now) / 1000))
  const position =
    [...room.players]
      .sort((a, b) =>
        a.finishedAt != null && b.finishedAt != null
          ? a.finishedAt - b.finishedAt
          : (b.finishedAt != null) - (a.finishedAt != null) || b.progress - a.progress,
      )
      .findIndex((p) => p.id === socket.id) + 1

  let countdown = null
  if (phase === 'countdown') countdown = sinceStart < -3000 ? 'READY' : String(Math.ceil(-sinceStart / 1000))
  else if (phase === 'racing' && sinceStart < 800) countdown = 'GO!'

  const hint = missHint(miss)

  return (
    <div className="race-page">
      <div className="race-top">
        <button className="btn ghost small-btn" onClick={onLeave}>
          ✕ Leave
        </button>
        <div className="hud">
          <div className="hud-item">
            <span className="hud-val">{phase === 'countdown' ? RACE_SECONDS : timeLeft}</span>
            <span className="hud-label">sec</span>
          </div>
          <div className="hud-item">
            <span className="hud-val">{wpm}</span>
            <span className="hud-label">wpm</span>
          </div>
          <div className="hud-item">
            <span className="hud-val">{accuracy}%</span>
            <span className="hud-label">accuracy</span>
          </div>
          <div className="hud-item">
            <span className="hud-val">
              {position ? ordinal(position) : '-'}
              <small>/{room.players.length}</small>
            </span>
            <span className="hud-label">position</span>
          </div>
        </div>
        <div className="race-right">
          <button
            className="btn ghost small-btn sound-btn"
            onClick={() => {
              setSoundEnabled(!soundOn)
              setSoundOn(!soundOn)
            }}
            title={soundOn ? 'Mute sound' : 'Turn sound on'}
            aria-label={soundOn ? 'Mute sound' : 'Turn sound on'}
          >
            {soundOn ? '🔊 Sound' : '🔇 Muted'}
          </button>
          <div className="room-chip">{room.code}</div>
        </div>
      </div>

      <div className="track-wrap">
        <canvas ref={canvasRef} className="track-canvas" />
        <div className="minimap">
          {room.players.map((p, i) => (
            <div key={p.id} className="mm-lane">
              <span className="mm-name">{p.name}</span>
              <div className="mm-bar">
                <div
                  className={`mm-dot ${p.id === socket.id ? 'me' : ''}`}
                  style={{ left: `${(p.progress / Math.max(1, para.length)) * 100}%`, background: carById(p.carId).color }}
                  title={`Lane ${i + 1}`}
                />
              </div>
            </div>
          ))}
        </div>
        {countdown && (
          <div key={countdown} className={`countdown ${countdown === 'GO!' ? 'go' : ''}`}>
            {countdown}
          </div>
        )}
      </div>

      <div className={`typing-box ${phase !== 'racing' || finished ? 'locked' : ''}`}>
        {para ? (
          <p className="para" aria-label="Text to type">
            <span className="ok">{para.slice(0, pos)}</span>
            {pos < para.length && (
              <span key={miss?.n || 'cur'} className={`cur ${miss && !miss.early ? 'miss' : ''}`}>
                {para[pos] === ' ' && miss && !miss.early ? '␣' : para[pos]}
              </span>
            )}
            <span className="rest">{para.slice(pos + 1)}</span>
          </p>
        ) : null}
        <div className={`typing-hint ${hint ? 'warn' : ''}`}>
          {hint ||
            (phase === 'countdown'
              ? 'Hands on the keys… typing unlocks on GO.'
              : phase === 'racing' && !finished
                ? 'Just type. Every correct key pushes your car forward; a wrong key does nothing.'
                : finished
                  ? 'You finished! Waiting for the others…'
                  : phase === 'waiting'
                    ? 'Time! Calculating results…'
                    : '')}
          {capsLock && phase !== 'results' && <span className="caps">Caps Lock is on</span>}
        </div>
      </div>

      {room.status === 'results' && room.results && (
        <div className="overlay">
          <div className="card results-card">
            <h2>Race results</h2>
            <div className="podium">
              {room.results.map((r) => (
                <div key={r.id} className={`result-row place-${r.place} ${r.id === socket.id ? 'me' : ''}`}>
                  <div className="result-place">{ordinal(r.place)}</div>
                  <CarPreview carId={r.carId} className="result-car" />
                  <div className="result-name">
                    {r.name}
                    <div className="muted small">
                      {r.finished ? `Finished in ${r.time}s` : `${r.percent}% of the text`}
                    </div>
                  </div>
                  <div className="result-wpm">
                    {r.wpm}
                    <small> wpm</small>
                  </div>
                  <div className={`result-prize ${r.prize ? 'gold' : 'muted'}`}>{r.prize ? `+$${r.prize}` : '—'}</div>
                </div>
              ))}
            </div>
            {room.racerCount < 2 && <p className="muted small">Practice race: prizes are only paid when 2+ drivers race.</p>}
            <div className="row center">
              {isHost ? (
                <button className="btn primary big" onClick={() => socket.emit('room:lobby')}>
                  Back to lobby
                </button>
              ) : (
                <span className="muted">Waiting for the host…</span>
              )}
              <button className="btn" onClick={onLeave}>
                Leave room
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
