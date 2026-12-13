// Serverless mode, for static hosting such as GitHub Pages where no game server
// can run. The room creator's browser runs the room (shared/roomEngine.js).
// Players' browsers talk to it through a free public MQTT broker over secure
// WebSockets: a plain relay that works on any network, unlike direct WebRTC,
// which fails between many home, office and mobile networks without a TURN server.
//
// Exposes the same small API the app uses from a Socket.IO socket:
// id, connected, on, off, emit, timeout(ms).emit.
import mqtt from 'mqtt'
import { createRoomEngine, randomCode } from '../shared/roomEngine.js'
import { NAME_ERROR, cleanName, createStore } from '../shared/storeCore.js'

// Tried in order. Host and guests use the first one that works for them.
const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt']
const TOPIC = 'typerush/v1/room/'
const DB_KEY = 'typerush:db'
const STATE_EVERY_MS = 80 // coalesce room updates so the broker isn't flooded

const store = createStore({
  load() {
    try {
      return JSON.parse(localStorage.getItem(DB_KEY))
    } catch {
      return null
    }
  },
  save(db) {
    localStorage.setItem(DB_KEY, JSON.stringify(db))
  },
})

const rid = () => Math.random().toString(36).slice(2, 10)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const parse = (buf) => {
  try {
    return buf.length ? JSON.parse(buf.toString()) : null
  } catch {
    return undefined
  }
}

function connectBroker(url, will) {
  return new Promise((resolve, reject) => {
    const client = mqtt.connect(url, {
      clientId: 'typerush_' + rid() + rid(),
      clean: true,
      keepalive: 20,
      connectTimeout: 8000,
      reconnectPeriod: 2000,
      will,
    })
    const fail = (err) => {
      client.end(true)
      reject(err || new Error('timeout'))
    }
    const t = setTimeout(fail, 9000)
    client.once('connect', () => {
      clearTimeout(t)
      client.removeListener('error', fail)
      resolve(client)
    })
    client.once('error', (err) => {
      clearTimeout(t)
      fail(err)
    })
  })
}

const sub = (client, topics) => new Promise((resolve, reject) => client.subscribe(topics, { qos: 1 }, (err) => (err ? reject(err) : resolve())))

export function createRelaySocket() {
  const listeners = new Map()
  const fire = (event, data) => {
    for (const fn of [...(listeners.get(event) || [])]) fn(data)
  }

  const socket = {
    id: 'p' + rid() + rid(),
    connected: true,
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, new Set())
      listeners.get(event).add(fn)
    },
    off(event, fn) {
      listeners.get(event)?.delete(fn)
    },
    emit(event, data, cb) {
      dispatch(event, data).then(
        (res) => typeof cb === 'function' && cb(res),
        (err) => typeof cb === 'function' && cb({ error: err?.message || 'Something went wrong' }),
      )
    },
    timeout(ms) {
      return {
        emit(event, data, cb) {
          let done = false
          const t = setTimeout(() => {
            done = true
            cb(new Error('timeout'))
          }, ms)
          socket.emit(event, data, (res) => {
            if (done) return
            clearTimeout(t)
            cb(null, res)
          })
        },
      }
    },
  }

  const secret = rid() + rid() // proves to the host that messages with our id are ours
  let profileKey = null
  let link = null // { role: 'host' | 'guest', client, base, ... }
  let lastRecorded = null

  const me = () => {
    const p = store.getProfile(profileKey)
    return { id: socket.id, key: p.key, name: p.name, carId: p.carId, boatId: p.boatId }
  }

  // Every room update reaches the app through here, on host and guests alike.
  function deliver(event, data) {
    if (event === 'room:state') recordResults(data)
    fire(event, data)
  }

  // Each browser keeps its own money and leaderboard, so each one records the
  // results it saw and pays only its own player.
  function recordResults(state) {
    if (state.status !== 'results' || !state.results || state.racerCount < 2) return
    const raceId = `${state.code}:${state.startAt}`
    if (raceId === lastRecorded) return
    lastRecorded = raceId
    store.recordRace(state.results, [profileKey])
    fire('profile', store.getProfile(profileKey))
  }

  function closeRoom(reason) {
    const old = link
    link = null
    if (!old) return
    old.closing = true
    clearTimeout(old.stateTimer)
    const { client, base } = old
    if (old.role === 'host') {
      client.publish(base + '/room', '', { qos: 1 }) // tell guests the room is closed
    } else {
      client.publish(base + '/up', JSON.stringify({ t: 'bye', id: socket.id, secret }), { qos: 1 })
    }
    setTimeout(() => client.end(), 300)
    if (reason) fire('room:closed', reason)
  }

  // ---- Hosting ----
  async function hostRoom() {
    for (const url of BROKERS) {
      const code = randomCode() // 32^5 codes: a clash with a live room is very unlikely
      const base = TOPIC + code
      let client
      try {
        // If this tab vanishes, the broker tells the guests the room closed.
        client = await connectBroker(url, { topic: base + '/room', payload: '', qos: 1, retain: false })
      } catch {
        continue // broker unreachable: try the next one
      }
      return startHosting(client, base, code)
    }
    throw new Error('Could not reach the game relay. Check your internet connection.')
  }

  async function startHosting(client, base, code) {
    const guests = new Map() // playerId -> secret
    const room = { role: 'host', client, base, guests, stateTimer: null, pending: null, lastSent: 0 }

    const publishState = () => {
      room.stateTimer = null
      if (link !== room || !room.pending) return
      room.lastSent = Date.now()
      client.publish(base + '/state', JSON.stringify(room.pending))
      room.pending = null
    }
    const engine = createRoomEngine({
      send(ids, event, data) {
        if (link !== room || event !== 'room:state') return
        if (ids.includes(socket.id)) deliver(event, data)
        room.pending = data
        if (!room.stateTimer) room.stateTimer = setTimeout(publishState, Math.max(0, room.lastSent + STATE_EVERY_MS - Date.now()))
      },
    })
    room.engine = engine
    link = room

    client.on('message', (topic, buf) => {
      if (link !== room || topic !== base + '/up') return
      const msg = parse(buf)
      if (!msg || typeof msg !== 'object' || typeof msg.id !== 'string' || msg.id.length > 40) return
      const known = guests.get(msg.id)
      if (msg.t === 'hello') {
        const reply = (res) => client.publish(`${base}/to/${msg.id}`, JSON.stringify({ t: 'ack', res }), { qos: 1 })
        if (known) return reply(known === msg.secret ? { code } : { error: 'Could not join that room' })
        const name = cleanName(msg.name)
        if (!name || msg.id === socket.id || typeof msg.secret !== 'string') return reply({ error: 'Could not join that room' })
        const res = engine.join({ id: msg.id, key: name.toLowerCase(), name, carId: msg.carId, boatId: msg.boatId }, code)
        if (!res.error) guests.set(msg.id, msg.secret)
        reply(res)
      } else if (known && known === msg.secret) {
        if (msg.t === 'bye') {
          guests.delete(msg.id)
          engine.leave(msg.id)
        } else if (msg.t === 'ev') {
          engine.handle(msg.id, msg.event, msg.data)
        }
      }
    })
    await sub(client, base + '/up')
    return engine.create(me(), code)
  }

  // ---- Joining ----
  async function joinRoom(rawCode) {
    const code = String(rawCode || '').trim().toUpperCase()
    if (!/^[A-Z0-9]{5}$/.test(code)) return { error: 'No room with that code' }
    const base = TOPIC + code
    // The host may be on any broker, so ask on all of them at once.
    const attempts = BROKERS.map((url) => askToJoin(url, base))
    const winner = await new Promise((resolve) => {
      let left = attempts.length
      for (const a of attempts) {
        a.done.then((r) => {
          if (r.res) resolve(r)
          else if (--left === 0) resolve(null)
        })
      }
    })
    for (const a of attempts) if (a !== winner?.attempt) a.cancel()
    if (!winner) {
      const results = await Promise.all(attempts.map((a) => a.done))
      return { error: results.some((r) => r.reachable) ? 'No room with that code' : 'Could not reach the game relay. Check your internet connection.' }
    }
    const { room, res } = winner
    if (res.error) {
      room.client.end(true)
      return res
    }
    room.joined = true
    link = room
    if (room.lastState) deliver('room:state', room.lastState)
    return res
  }

  function askToJoin(url, base) {
    const room = { role: 'guest', client: null, base, joined: false, lastState: null }
    let cancelled = false
    const attempt = {
      cancel() {
        cancelled = true
        room.client?.end(true)
      },
    }
    attempt.done = (async () => {
      const bye = JSON.stringify({ t: 'bye', id: socket.id, secret })
      try {
        room.client = await connectBroker(url, { topic: base + '/up', payload: bye, qos: 1, retain: false })
      } catch {
        return { reachable: false }
      }
      if (cancelled) {
        room.client.end(true)
        return { reachable: true }
      }
      const { client } = room
      let resolveAck
      const ack = new Promise((r) => (resolveAck = r))
      client.on('message', (topic, buf) => {
        const msg = parse(buf)
        if (topic === `${base}/to/${socket.id}`) {
          if (msg?.t === 'ack') resolveAck(msg.res)
        } else if (topic === base + '/state') {
          if (!msg?.players?.some((p) => p.id === socket.id)) return
          if (link === room) deliver('room:state', msg)
          else room.lastState = msg
        } else if (topic === base + '/room' && msg === null && link === room) {
          closeRoom('The host left, so the room closed.')
        }
      })
      client.on('connect', () => {
        // The broker dropped us long enough to tell the host we left.
        if (link === room) closeRoom('Connection lost, so you left the room.')
      })
      try {
        await sub(client, [`${base}/to/${socket.id}`, base + '/state', base + '/room'])
      } catch {
        client.end(true)
        return { reachable: true }
      }
      const p = me()
      client.publish(base + '/up', JSON.stringify({ t: 'hello', id: p.id, secret, name: p.name, carId: p.carId, boatId: p.boatId }), { qos: 1 })
      const res = await Promise.race([ack, wait(6000).then(() => null)])
      if (!res) client.end(true)
      return { reachable: true, res, room, attempt }
    })()
    return attempt
  }

  function toRoom(event, data) {
    if (!link) return
    if (link.role === 'host') link.engine.handle(socket.id, event, data)
    else link.client.publish(link.base + '/up', JSON.stringify({ t: 'ev', id: socket.id, secret, event, data }))
  }

  // ---- Event routing ----
  async function dispatch(event, data) {
    switch (event) {
      case 'profile:login': {
        const clean = cleanName(data?.name)
        if (!clean) return { error: NAME_ERROR }
        closeRoom()
        const profile = store.login(clean)
        profileKey = profile.key
        return { profile }
      }
      case 'shop:buy':
      case 'shop:select': {
        if (!profileKey) return { error: 'Not logged in' }
        const fn = event === 'shop:buy' ? store.buyCar : store.selectCar
        const res = fn(profileKey, data?.carId, data?.slot)
        if (res.profile) toRoom('room:car', { carId: res.profile.carId, boatId: res.profile.boatId })
        return res
      }
      case 'leaderboard:get':
        return store.weeklyLeaderboard()
      case 'practice:complete':
        if (!profileKey) return { error: 'Not logged in' }
        return store.completeLevel(profileKey, data)
      case 'room:create':
        if (!profileKey) return { error: 'Not logged in' }
        closeRoom()
        return hostRoom()
      case 'room:join':
        if (!profileKey) return { error: 'Not logged in' }
        closeRoom()
        return joinRoom(data?.code)
      case 'room:leave':
        closeRoom()
        return {}
      default:
        toRoom(event, data)
        return {}
    }
  }

  window.addEventListener('pagehide', () => closeRoom())
  return socket
}
