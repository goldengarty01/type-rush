import { useCallback, useEffect, useRef, useState } from 'react'
import { COUNTDOWN_MS, THEMES } from '../../shared/game.js'
import { LEVELS, levelByN, makeLevelText, wpmOf } from '../../shared/levels.js'
import { request, serverNow } from '../net.js'
import Race from './Race.jsx'

const MAX_WORDS = 10000
const CUSTOM_KEY = 'typerush:customText'
const THEME_KEY = 'typerush:practiceTheme'
const ME = 'me'

const countWords = (text) => (text.trim() ? text.trim().split(/\s+/).length : 0)

/**
 * Makes pasted text typeable on a normal keyboard: curly quotes, dashes and
 * accents become plain characters, line breaks become spaces, and anything
 * else that cannot be typed is dropped (and counted).
 */
function cleanText(raw) {
  let t = raw
    .replace(/[‘’‚‛′´`]/g, "'")
    .replace(/[“”„‟″«»]/g, '"')
    .replace(/[‐-―−]/g, '-')
    .replace(/…/g, '...')
    .replace(/[  -   　\t\r\n]/g, ' ')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
  const kept = t.replace(/[^\x20-\x7e]/g, '')
  const removed = [...t].length - kept.length
  t = kept.replace(/ +/g, ' ').trim()
  return { text: t, removed }
}

export default function Practice({ profile, onProfile, mode, onMode, onBack, onRacing }) {
  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_KEY) || 'f1')
  const [custom, setCustom] = useState(() => localStorage.getItem(CUSTOM_KEY) || '')
  const [session, setSession] = useState(null)

  useEffect(() => {
    onRacing(!!session)
  }, [session, onRacing])
  useEffect(() => () => onRacing(false), [onRacing])

  const pickTheme = (id) => {
    setTheme(id)
    localStorage.setItem(THEME_KEY, id)
  }
  const startLevel = (n) => setSession({ kind: 'level', n, text: makeLevelText(n), theme, id: Date.now() })
  const startCustom = (text) => setSession({ kind: 'custom', text, theme, id: Date.now() })

  if (session) {
    return (
      <PracticeRace
        key={session.id}
        session={session}
        profile={profile}
        onProfile={onProfile}
        onExit={() => setSession(null)}
        onRetry={() => (session.kind === 'level' ? startLevel(session.n) : startCustom(session.text))}
        onLevel={startLevel}
      />
    )
  }

  const done = profile.level || 0
  const words = countWords(custom)
  const tooLong = words > MAX_WORDS
  const cleaned = cleanText(custom)

  return (
    <div className="page">
      <div className="page-head">
        <button className="btn ghost" onClick={onBack}>
          ← Back
        </button>
        <h2>Practice</h2>
        <span />
      </div>

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={mode === 'levels'} className={`tab ${mode === 'levels' ? 'active' : ''}`} onClick={() => onMode('levels')}>
          🏁 Level practice
        </button>
        <button role="tab" aria-selected={mode === 'custom'} className={`tab ${mode === 'custom' ? 'active' : ''}`} onClick={() => onMode('custom')}>
          ✍️ Your own paragraph
        </button>
      </div>

      <div className="theme-chips">
        <span className="muted small">Track:</span>
        {THEMES.map((t) => (
          <button key={t.id} className={`chip ${theme === t.id ? 'active' : ''}`} onClick={() => pickTheme(t.id)}>
            {t.name}
          </button>
        ))}
      </div>

      {mode === 'levels' ? (
        <section className="card">
          <div className="level-head">
            <div>
              <h3>Levels</h3>
              <p className="muted small">
                Every try gets a new random text. Reach the speed and accuracy goal to pass, earn the reward the first time,
                and unlock the next level.
              </p>
            </div>
            <div className="level-progress">
              <strong>{done}</strong>/{LEVELS.length} passed
            </div>
          </div>
          <div className="level-grid">
            {LEVELS.map((L) => {
              const passed = L.n <= done
              const locked = L.n > done + 1
              const best = profile.levelBest?.[L.n]
              return (
                <button
                  key={L.n}
                  className={`level-card ${passed ? 'passed' : locked ? 'locked' : 'open'}`}
                  disabled={locked}
                  onClick={() => startLevel(L.n)}
                  title={locked ? `Pass level ${L.n - 1} to unlock` : `Play level ${L.n}`}
                >
                  <div className="level-num">{locked ? '🔒' : passed ? '✓' : L.n}</div>
                  <div className="level-title">
                    Level {L.n}: {L.title}
                  </div>
                  <div className="muted small level-desc">{L.desc}</div>
                  <div className="level-goal">
                    Goal {L.wpm} wpm · {L.accuracy}%
                  </div>
                  <div className={`level-reward ${passed ? 'muted' : ''}`}>
                    {passed ? `Reward collected${best ? ` · best ${best} wpm` : ''}` : `Reward $${L.reward}`}
                  </div>
                </button>
              )
            })}
          </div>
        </section>
      ) : (
        <section className="card custom-card">
          <h3>Your own paragraph</h3>
          <p className="muted small">
            Paste or write anything you want to practise, up to {MAX_WORDS.toLocaleString()} words. It is untimed and has no reward,
            so take your time. Your text is saved in this browser only.
          </p>
          <textarea
            className="text-input custom-text"
            value={custom}
            onChange={(e) => {
              setCustom(e.target.value)
              try {
                localStorage.setItem(CUSTOM_KEY, e.target.value)
              } catch {
                /* too big to save: still usable this session */
              }
            }}
            placeholder="Paste a paragraph, a poem, notes from class, a story…"
            rows={10}
            aria-label="Your own paragraph"
          />
          <div className="custom-foot">
            <span className={`word-count ${tooLong ? 'over' : ''}`}>
              {words.toLocaleString()} / {MAX_WORDS.toLocaleString()} words
            </span>
            {cleaned.removed > 0 && !tooLong && (
              <span className="muted small">
                {cleaned.removed} character{cleaned.removed === 1 ? '' : 's'} that can't be typed on a normal keyboard will be skipped.
              </span>
            )}
            {tooLong && <span className="error small">Too long: please cut it to {MAX_WORDS.toLocaleString()} words.</span>}
            <span className="grow" />
            {custom && (
              <button className="btn ghost small-btn" onClick={() => (setCustom(''), localStorage.removeItem(CUSTOM_KEY))}>
                Clear
              </button>
            )}
            <button className="btn primary" disabled={tooLong || cleaned.text.length < 2} onClick={() => startCustom(cleaned.text)}>
              Start practice
            </button>
          </div>
        </section>
      )}
    </div>
  )
}

function PracticeRace({ session, profile, onProfile, onExit, onRetry, onLevel }) {
  const L = session.kind === 'level' ? levelByN(session.n) : null
  const keysRef = useRef({ total: 0, wrong: 0 })
  const finishing = useRef(false)
  const [room, setRoom] = useState(() => ({
    code: L ? `LEVEL ${L.n}` : 'MY TEXT',
    theme: session.theme,
    paragraph: session.text,
    status: 'racing',
    hostId: ME,
    startAt: serverNow() + COUNTDOWN_MS,
    endAt: Infinity,
    players: [{ id: ME, name: profile.name, carId: profile.carId, progress: 0, finishedAt: null }],
  }))

  const onProgress = useCallback((pos, keys) => {
    keysRef.current = keys
    setRoom((r) => {
      const me = r.players[0]
      if (me.finishedAt != null) return r
      const done = pos >= r.paragraph.length
      return { ...r, players: [{ ...me, progress: pos, finishedAt: done ? serverNow() - r.startAt : null }] }
    })
  }, [])

  const finishedAt = room.players[0].finishedAt
  useEffect(() => {
    if (finishedAt == null || finishing.current) return
    finishing.current = true
    const { total, wrong } = keysRef.current
    const chars = session.text.length
    const accuracy = total ? Math.round(((total - wrong) / total) * 100) : 100
    let result = {
      title: L ? `Level ${L.n}: ${L.title}` : 'Your paragraph',
      wpm: wpmOf(chars, finishedAt),
      accuracy,
      time: (finishedAt / 1000).toFixed(1),
      words: countWords(session.text),
      reward: 0,
      goalWpm: L?.wpm ?? null,
      goalAcc: L?.accuracy ?? null,
      passed: !L,
    }
    const show = (extra) =>
      setTimeout(() => {
        result = { ...result, ...extra }
        setRoom((r) => ({ ...r, status: 'results', results: [{ id: ME, place: result.passed ? 1 : 3 }], practiceResult: result }))
      }, 1400)

    if (!L) return void show({ note: 'Nice work! Practise it again or try a level.' })
    const wasDone = (profile.level || 0) >= L.n
    request('practice:complete', { level: L.n, chars, ms: finishedAt, accuracy }).then((res) => {
      if (res.error) return show({ passed: false, error: res.error })
      if (res.profile) onProfile(res.profile)
      const reached = res.passed && L.n < LEVELS.length
      show({
        passed: res.passed,
        wpm: res.wpm,
        reward: res.reward,
        nextLevel: res.passed && L.n < LEVELS.length ? L.n + 1 : null,
        note: !res.passed
          ? `Reach ${L.wpm} wpm with ${L.accuracy}% accuracy to pass.`
          : L.n === LEVELS.length
            ? 'You passed every level. Champion!'
            : wasDone
              ? 'Passed again. The reward is paid only the first time.'
              : reached
                ? `Level ${L.n + 1} is unlocked.`
                : '',
      })
    })
  }, [finishedAt, L, session.text, profile.level, onProfile])

  const result = room.practiceResult
  const practice = {
    goal: L
      ? `Goal: ${L.wpm} wpm and ${L.accuracy}% accuracy. A wrong key does nothing, so press the right one to keep going.`
      : 'Your own text, no time limit. Leave whenever you want to stop.',
    onRetry,
    retryLabel: L ? (result?.passed ? 'Play again' : 'Try again') : 'Type it again',
    onNext: result?.nextLevel ? () => onLevel(result.nextLevel) : null,
  }

  return <Race room={room} myId={ME} onLeave={onExit} onProgress={onProgress} practice={practice} />
}
