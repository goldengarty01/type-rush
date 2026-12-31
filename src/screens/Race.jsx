import { useEffect, useRef, useState } from 'react'
import { RACE_SECONDS, rideOf } from '../../shared/game.js'
import { CarPreview } from '../components/Canvases.jsx'
import { setSoundEnabled, soundEnabled, stopSound, unlockSound, updateSound } from '../game/audio.js'
import { createScene, renderRace } from '../game/scene.js'

const GFX_KEY = 'typerush:gfx'
const GFX_LABEL = { high: '3D High', low: '3D Low', '2d': 'Classic 2D' }
// checked once: every probe opens a WebGL context, and browsers keep only ~16 alive, closing the oldest,
// which is the race's own 3D view (probing on every re-render made the view vanish about once a second)
let webgl2Support = null
function hasWebGL2() {
  if (webgl2Support === null) {
    try {
      const gl = document.createElement('canvas').getContext('webgl2')
      webgl2Support = !!gl
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
    } catch {
      webgl2Support = false
    }
  }
  return webgl2Support
}
function initialGfx() {
  const saved = localStorage.getItem(GFX_KEY)
  if (saved && GFX_LABEL[saved]) return saved === '2d' || hasWebGL2() ? saved : '2d'
  return hasWebGL2() ? 'high' : '2d'
}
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

/**
 * The race screen. Multiplayer by default; with `practice` it runs a local solo
 * room (no time limit) and reports progress through `onProgress`.
 */
export default function Race({ room, onLeave, myId = socket.id, onProgress = null, practice = null }) {
  const canvasRef = useRef(null)
  const paraRef = useRef(null)
  const idRef = useRef(myId)
  const roomRef = useRef(room)
  const posRef = useRef(0)
  const liveRef = useRef({})
  const [pos, setPos] = useState(0) // number of correctly typed characters
  const [keys, setKeys] = useState({ total: 0, wrong: 0 })
  const [miss, setMiss] = useState(null)
  const [capsLock, setCapsLock] = useState(false)
  const [now, setNow] = useState(() => serverNow())
  const [soundOn, setSoundOn] = useState(soundEnabled)
  const [gfx, setGfxState] = useState(initialGfx)
  const [gfxNote, setGfxNote] = useState('')
  const [glEpoch, setGlEpoch] = useState(0)
  const loadingRef = useRef(null)
  const setGfx = (g) => {
    localStorage.setItem(GFX_KEY, g)
    setGfxState(g)
  }

  const para = room.paragraph || ''
  const me = room.players.find((p) => p.id === myId)
  const isHost = room.hostId === myId
  const sinceStart = now - room.startAt
  const phase =
    room.status === 'results' ? 'results' : sinceStart < 0 ? 'countdown' : now < room.endAt ? 'racing' : 'waiting'
  const finished = me?.finishedAt != null

  useEffect(() => {
    roomRef.current = room
    idRef.current = myId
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
    if (room.status !== 'racing' || pos === 0) return
    if (onProgress) onProgress(pos, keys)
    else socket.emit('race:progress', pos)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos, room.status])

  // long texts scroll so the cursor stays in view
  useEffect(() => {
    const box = paraRef.current
    const cur = box?.querySelector('.cur')
    if (!box || !cur || box.scrollHeight <= box.clientHeight) return
    const lineH = parseFloat(getComputedStyle(box).lineHeight) || 30
    const want = Math.max(0, (Math.round(cur.offsetTop / lineH) - 1) * lineH)
    if (Math.abs(box.scrollTop - want) > 4) box.scrollTop = want
  }, [pos, raceId])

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

  // render loop: 3D chase camera (three.js) or the classic 2D side view
  useEffect(() => {
    const canvas = canvasRef.current
    const scene = createScene()
    let raf
    let last = performance.now()
    let prevT = last
    let ctx = null
    let r3d = null
    let dead = false
    // frame-rate check: median frame time over 6 s of steady running (startup shader compiles, hidden tabs and
    // covered windows don't count), so a short hitch can't swap the graphics mid-race
    const frameMs = []
    let checked = false
    let watchStart = 0
    let lostTimer = 0
    let lostR3d = null
    const onLost = (e) => {
      e.preventDefault()
      console.warn('WebGL context lost; restarting the 3D view')
      lostR3d = r3d
      r3d = null
      clearTimeout(lostTimer)
      lostTimer = setTimeout(() => !dead && setGlEpoch((n) => n + 1), 600)
    }
    canvas.addEventListener('webglcontextlost', onLost)
    if (gfx === '2d') ctx = canvas.getContext('2d')
    else {
      import('../game3d/index.js')
        .then(({ createRenderer3D }) => {
          if (dead) return
          r3d = createRenderer3D(canvas, gfx)
          watchStart = performance.now()
        })
        .catch((err) => {
          console.error('3D view failed, using 2D', err)
          if (!dead) {
            setGfxNote('3D graphics are not available here, so the classic view is on.')
            setGfx('2d')
          }
        })
    }
    const loop = (t) => {
      const dt = Math.min(0.05, (t - last) / 1000)
      last = t
      const dpr = window.devicePixelRatio || 1
      const { width, height } = canvas.getBoundingClientRect()
      try {
        if (ctx) {
          const w = Math.round(width * dpr)
          const h = Math.round(height * dpr)
          if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w
            canvas.height = h
          }
          if (width && height) renderRace(ctx, scene, roomRef.current, idRef.current, serverNow(), dt, width, height, dpr)
        } else if (r3d && width && height) {
          const gap = t - prevT
          prevT = t
          const shown = r3d.render(scene, roomRef.current, idRef.current, serverNow(), dt, width, height, dpr)
          if (loadingRef.current) loadingRef.current.hidden = shown
          if (!shown) {
            // still compiling shaders: don't count these frames toward the speed check
            frameMs.length = 0
            watchStart = t - 4000
          } else if (!checked) {
            if (document.hidden || gap > 250) {
              // tab hidden, window covered or a long stall: start the measurement over
              frameMs.length = 0
              watchStart = Math.max(watchStart, t - 4000)
            } else if (t - watchStart > 4000) frameMs.push(gap)
            if (frameMs.length > 60 && t - watchStart > 10000) {
              checked = true
              const sorted = [...frameMs].sort((a, b) => a - b)
              const fps = 1000 / sorted[sorted.length >> 1]
              if (gfx === 'high' && fps < 22) {
                setGfxNote('3D High was slow on this device, so 3D Low is on. You can change it at the top right.')
                setGfx('low')
              } else if (gfx === 'low' && fps < 10) {
                setGfxNote('3D was too slow on this device, so the classic view is on. You can change it at the top right.')
                setGfx('2d')
              }
            }
          }
        }
      } catch (err) {
        console.error('render failed, using 2D', err)
        setGfxNote('3D graphics hit a problem, so the classic view is on.')
        setGfx('2d')
        return
      }
      updateSound(scene, roomRef.current, idRef.current, serverNow(), dt)
      raf = requestAnimationFrame(loop)
    }
    unlockSound()
    raf = requestAnimationFrame(loop)
    return () => {
      dead = true
      cancelAnimationFrame(raf)
      clearTimeout(lostTimer)
      canvas.removeEventListener('webglcontextlost', onLost)
      for (const r of [r3d, lostR3d]) {
        try {
          r?.dispose()
        } catch {
          // a lost context can refuse cleanup; the browser frees it anyway
        }
      }
      stopSound()
    }
  }, [gfx, glEpoch])

  const elapsed = Math.min(practice ? Infinity : RACE_SECONDS, Math.max(0, (finished ? me.finishedAt : sinceStart) / 1000))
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
      .findIndex((p) => p.id === myId) + 1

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
            <span className="hud-val">{practice ? Math.floor(elapsed) : phase === 'countdown' ? RACE_SECONDS : timeLeft}</span>
            <span className="hud-label">{practice ? 'time' : 'sec'}</span>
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
            {practice ? (
              <>
                <span className="hud-val">{Math.floor((pos / Math.max(1, para.length)) * 100)}%</span>
                <span className="hud-label">done</span>
              </>
            ) : (
              <>
                <span className="hud-val">
                  {position ? ordinal(position) : '-'}
                  <small>/{room.players.length}</small>
                </span>
                <span className="hud-label">position</span>
              </>
            )}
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
          <select
            className="gfx-select"
            value={gfx}
            onChange={(e) => {
              setGfxNote('')
              setGfx(e.target.value)
            }}
            title="Graphics"
            aria-label="Graphics quality"
          >
            {Object.entries(GFX_LABEL).map(([k, label]) => (
              <option key={k} value={k} disabled={k !== '2d' && !hasWebGL2()}>
                {label}
              </option>
            ))}
          </select>
          <div className="room-chip">{room.code}</div>
        </div>
      </div>

      <div className="track-wrap">
        <canvas key={gfx + glEpoch} ref={canvasRef} className="track-canvas" />
        {gfx !== '2d' && (
          <div ref={loadingRef} className="gfx-loading">
            Loading track…
          </div>
        )}
        {gfxNote && <div className="gfx-note">{gfxNote}</div>}
        <div className="minimap">
          {room.players.map((p, i) => (
            <div key={p.id} className="mm-lane">
              <span className="mm-name">{p.name}</span>
              <div className="mm-bar">
                <div
                  className={`mm-dot ${p.id === myId ? 'me' : ''}`}
                  style={{ left: `${(p.progress / Math.max(1, para.length)) * 100}%`, background: rideOf(room.game, p).color }}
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
          <p ref={paraRef} className={`para ${practice ? 'scroll' : ''}`} aria-label="Text to type">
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
              : phase === 'racing' && !finished && practice
                ? practice.goal
              : phase === 'racing' && !finished
                ? `Just type. Every correct key pushes your ${room.game === 'boatrace' ? 'boat' : 'car'} forward; a wrong key does nothing.`
                : finished
                  ? practice
                    ? 'Finished! Checking your result…'
                    : 'You finished! Waiting for the others…'
                  : phase === 'waiting'
                    ? 'Time! Calculating results…'
                    : '')}
          {capsLock && phase !== 'results' && <span className="caps">Caps Lock is on</span>}
        </div>
      </div>

      {practice && room.status === 'results' && room.practiceResult && (
        <PracticeResults result={room.practiceResult} practice={practice} onLeave={onLeave} />
      )}

      {!practice && room.status === 'results' && room.results && (
        <div className="overlay">
          <div className="card results-card">
            <h2>Race results</h2>
            <div className="podium">
              {room.results.map((r) => (
                <div key={r.id} className={`result-row place-${r.place} ${r.id === myId ? 'me' : ''}`}>
                  <div className="result-place">{ordinal(r.place)}</div>
                  <CarPreview carId={rideOf(room.game, r).id} className="result-car" />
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

function PracticeResults({ result: r, practice, onLeave }) {
  return (
    <div className="overlay">
      <div className="card results-card practice-results">
        <h2>{r.title}</h2>
        {r.goalWpm != null && (
          <div className={`verdict ${r.passed ? 'pass' : 'fail'}`}>{r.passed ? 'Level passed!' : 'Not quite: try again'}</div>
        )}
        <div className="stat-row">
          <div className={`stat ${r.goalWpm != null ? (r.wpm >= r.goalWpm ? 'good' : 'bad') : ''}`}>
            <span className="stat-val">{r.wpm}</span>
            <span className="stat-label">wpm{r.goalWpm != null && ` · goal ${r.goalWpm}`}</span>
          </div>
          <div className={`stat ${r.goalAcc != null ? (r.accuracy >= r.goalAcc ? 'good' : 'bad') : ''}`}>
            <span className="stat-val">{r.accuracy}%</span>
            <span className="stat-label">accuracy{r.goalAcc != null && ` · goal ${r.goalAcc}%`}</span>
          </div>
          <div className="stat">
            <span className="stat-val">{r.time}s</span>
            <span className="stat-label">time · {r.words} words</span>
          </div>
        </div>
        {r.reward > 0 && <p className="reward">+${r.reward} reward!</p>}
        {r.note && <p className="muted center-text">{r.note}</p>}
        {r.error && <p className="error center-text">{r.error}</p>}
        <div className="row center">
          {practice.onNext && (
            <button className="btn primary big" onClick={practice.onNext}>
              Next level →
            </button>
          )}
          <button className={`btn big ${practice.onNext ? '' : 'primary'}`} onClick={practice.onRetry}>
            {practice.retryLabel || 'Try again'}
          </button>
          <button className="btn" onClick={onLeave}>
            Back to practice
          </button>
        </div>
      </div>
    </div>
  )
}
