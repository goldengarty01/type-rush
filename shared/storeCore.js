// Player profiles, money, cars and race results. Storage-agnostic: the Node
// server saves to a JSON file, the browser (serverless mode) to localStorage.
import { CARS, STARTER_BOAT, STARTER_CAR, VEHICLES, isBoatRide } from './game.js'
import { MAX_PRACTICE_WPM, levelByN, wpmOf } from './levels.js'

const KEEP_RESULTS_MS = 60 * 24 * 3600 * 1000

export const keyOf = (name) => name.trim().toLowerCase()

export const NAME_RULE = /^[\p{L}\p{N} _.-]{2,16}$/u
export function cleanName(name) {
  const clean = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : ''
  return NAME_RULE.test(clean) ? clean : null
}
export const NAME_ERROR = 'Name must be 2–16 letters, numbers, spaces or _ . -'

// Monday 00:00 (local time) of the current week.
export function weekStart(now = new Date()) {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d.getTime()
}

/** @param {{ load: () => any, save: (db: any) => void }} io */
export function createStore({ load, save }) {
  let db = load() || {}
  db.profiles ||= {}
  db.results ||= []

  const view = (key) => {
    const p = db.profiles[key]
    return p
      ? { key, name: p.name, money: p.money, owned: [...new Set([...p.owned, STARTER_BOAT])], carId: p.carId, boatId: p.boatId || STARTER_BOAT, level: p.level || 0, levelBest: { ...(p.levelBest || {}) } }
      : null
  }

  function login(name) {
    const key = keyOf(name)
    if (!db.profiles[key]) {
      db.profiles[key] = { name, money: 0, owned: [STARTER_CAR], carId: STARTER_CAR, createdAt: Date.now() }
      save(db)
    }
    return view(key)
  }

  function buyCar(key, carId) {
    const p = db.profiles[key]
    const car = VEHICLES.find((c) => c.id === carId)
    if (!p || !car) return { error: 'Unknown vehicle' }
    if (p.owned.includes(carId) || carId === STARTER_BOAT) return { error: `You already own this ${car.kind === 'boat' ? 'boat' : 'car'}` }
    if (p.money < car.price) return { error: `You need ${car.price - p.money} more` }
    p.money -= car.price
    p.owned.push(carId)
    if (car.kind === 'boat') p.boatId = carId
    else p.carId = carId
    save(db)
    return { profile: view(key) }
  }

  /** slot 'boat' picks what you ride in the Boat Race (a boat or Santa's Sleigh). */
  function selectCar(key, carId, slot = 'car') {
    const p = db.profiles[key]
    const owns = p && (p.owned.includes(carId) || carId === STARTER_BOAT)
    if (!owns) return { error: 'You do not own that' }
    if (slot === 'boat') {
      if (!isBoatRide(carId)) return { error: 'That cannot go on the water' }
      p.boatId = carId
    } else {
      if (!CARS.some((c) => c.id === carId)) return { error: 'That is not a car' }
      p.carId = carId
    }
    save(db)
    return { profile: view(key) }
  }

  /**
   * entries: [{ key, name, carId, place, wpm, prize }]
   * creditKeys: whose prize money to add to their profile (default: everyone's).
   */
  function recordRace(entries, creditKeys = null) {
    const at = Date.now()
    for (const e of entries) {
      db.results.push({ key: e.key, name: e.name, carId: e.carId, place: e.place, wpm: e.wpm, prize: e.prize, at })
      const credit = !creditKeys || creditKeys.includes(e.key)
      if (credit && e.prize && db.profiles[e.key]) db.profiles[e.key].money += e.prize
    }
    db.results = db.results.filter((r) => at - r.at < KEEP_RESULTS_MS)
    save(db)
  }

  /**
   * A finished practice level: { level, chars, ms, accuracy }.
   * Levels unlock in order; the reward is paid only the first time one is passed.
   */
  function completeLevel(key, { level, chars, ms, accuracy } = {}) {
    const p = db.profiles[key]
    const L = levelByN(Number(level))
    if (!p || !L) return { error: 'Unknown level' }
    const done = p.level || 0
    if (L.n > done + 1) return { error: 'Finish the earlier levels first' }
    chars = Number(chars)
    ms = Number(ms)
    accuracy = Math.max(0, Math.min(100, Math.round(Number(accuracy) || 0)))
    const wpm = wpmOf(chars, ms)
    if (!(chars >= L.minChars) || !(ms >= 1000) || wpm > MAX_PRACTICE_WPM) return { error: 'That result could not be counted' }
    const passed = wpm >= L.wpm && accuracy >= L.accuracy
    const reward = passed && L.n > done ? L.reward : 0
    if (passed && L.n > done) p.level = L.n
    p.money += reward
    p.levelBest ||= {}
    p.levelBest[L.n] = Math.max(p.levelBest[L.n] || 0, wpm)
    save(db)
    return { profile: view(key), passed, reward, wpm, accuracy }
  }

  function weeklyLeaderboard(limit = 25) {
    const from = weekStart()
    const rows = new Map()
    for (const r of db.results) {
      if (r.at < from) continue
      let row = rows.get(r.key)
      if (!row) {
        row = { key: r.key, name: r.name, carId: r.carId, races: 0, wins: 0, earnings: 0, bestWpm: 0, wpmSum: 0 }
        rows.set(r.key, row)
      }
      row.name = db.profiles[r.key]?.name || r.name || row.name || r.key
      row.carId = db.profiles[r.key]?.carId || r.carId || row.carId
      row.races++
      if (r.place === 1) row.wins++
      row.earnings += r.prize
      row.bestWpm = Math.max(row.bestWpm, r.wpm)
      row.wpmSum += r.wpm
    }
    const list = [...rows.values()].map(({ wpmSum, ...row }) => ({ ...row, avgWpm: Math.round(wpmSum / row.races) }))
    list.sort((a, b) => b.earnings - a.earnings || b.wins - a.wins || b.bestWpm - a.bestWpm)
    return { weekStart: from, rows: list.slice(0, limit) }
  }

  return { login, getProfile: view, buyCar, selectCar, recordRace, completeLevel, weeklyLeaderboard }
}
