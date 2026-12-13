// Peer-to-peer mode, for static hosting such as GitHub Pages where no game
// server can run. The room creator's browser runs the room (shared/roomEngine.js)
// and the other players connect straight to it over WebRTC via PeerJS. PeerJS's
// free public broker only introduces the browsers to each other.
//
// Exposes the same small API the app uses from a Socket.IO socket:
// id, connected, on, off, emit, timeout(ms).emit.
import Peer from 'peerjs'
import { createRoomEngine, randomCode } from '../shared/roomEngine.js'
import { NAME_ERROR, cleanName, createStore } from '../shared/storeCore.js'

const ROOM_PREFIX = 'typerush-v1-room-'
const CLIENT_PREFIX = 'typerush-v1-player-'
const DB_KEY = 'typerush:db'
const CONNECT_TIMEOUT_MS = 15000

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

export function createP2PSocket() {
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

  let profileKey = null
  // Current room link: { role: 'host', peer, engine, conns } or { role: 'guest', peer, conn }
  let link = null
  let lastRecorded = null

  const me = () => {
    const p = store.getProfile(profileKey)
    return { id: socket.id, key: p.key, name: p.name, carId: p.carId }
  }

  // Every room event reaches the app through here, on host and guests alike.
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
    try {
      old.peer.destroy()
    } catch {
      /* already gone */
    }
    if (reason) fire('room:closed', reason)
  }

  function openPeer(id) {
    return new Promise((resolve, reject) => {
      const peer = new Peer(id, { debug: 0 })
      const t = setTimeout(() => {
        peer.destroy()
        reject(new Error('Could not reach the matchmaking service. Check your internet connection.'))
      }, CONNECT_TIMEOUT_MS)
      peer.once('open', () => {
        clearTimeout(t)
        resolve(peer)
      })
      peer.once('error', (err) => {
        clearTimeout(t)
        peer.destroy()
        reject(err)
      })
    })
  }

  // ---- Hosting ----
  async function hostRoom() {
    for (let tries = 0; tries < 5; tries++) {
      const code = randomCode()
      let peer
      try {
        peer = await openPeer(ROOM_PREFIX + code)
      } catch (err) {
        if (err.type === 'unavailable-id') continue // code taken somewhere else: pick another
        throw err
      }
      const conns = new Map() // playerId -> DataConnection
      const engine = createRoomEngine({
        send(ids, event, data) {
          for (const id of ids) {
            if (id === socket.id) deliver(event, data)
            else if (conns.get(id)?.open) conns.get(id).send({ t: 'ev', event, data })
          }
        },
      })
      const room = { role: 'host', peer, engine, conns }
      link = room
      peer.on('connection', (conn) => acceptGuest(room, conn))
      peer.on('disconnected', () => {
        // Lost the broker (not the players): reconnect so new players can still join.
        if (link === room && !room.closing) setTimeout(() => !peer.destroyed && peer.reconnect(), 1000)
      })
      peer.on('error', () => {})
      return engine.create(me(), code)
    }
    throw new Error('Could not create a room. Please try again.')
  }

  function acceptGuest(room, conn) {
    let playerId = null
    const drop = () => {
      if (!playerId || room.conns.get(playerId) !== conn) return
      room.conns.delete(playerId)
      room.engine.leave(playerId)
    }
    conn.on('data', (msg) => {
      if (!msg || typeof msg !== 'object') return
      if (msg.t === 'hello' && !playerId) {
        const name = cleanName(msg.name)
        const id = typeof msg.id === 'string' && msg.id.length < 40 ? msg.id : null
        if (!name || !id || id === socket.id || room.conns.has(id)) {
          conn.send({ t: 'ack', res: { error: 'Could not join that room' } })
          return
        }
        const client = { id, key: name.toLowerCase(), name, carId: msg.carId }
        const res = room.engine.join(client, room.engine.roomOf(socket.id)?.code)
        if (!res.error) {
          playerId = id
          room.conns.set(id, conn)
        }
        conn.send({ t: 'ack', res })
        // Send the room state again now that the guest is listening.
        if (!res.error) room.engine.setCar(id, msg.carId)
      } else if (msg.t === 'ev' && playerId && !['room:create', 'room:join'].includes(msg.event)) {
        room.engine.handle(playerId, msg.event, msg.data)
      }
    })
    conn.on('close', drop)
    conn.on('error', drop)
    conn.on('iceStateChanged', (s) => (s === 'failed' || s === 'closed') && drop())
  }

  // ---- Joining ----
  async function joinRoom(rawCode) {
    const code = String(rawCode || '').trim().toUpperCase()
    if (!/^[A-Z0-9]{5}$/.test(code)) return { error: 'No room with that code' }
    const peer = await openPeer(CLIENT_PREFIX + rid() + rid())
    const room = { role: 'guest', peer, conn: null }
    link = room
    return new Promise((resolve) => {
      let settled = false
      const finish = (res) => {
        if (settled) return
        settled = true
        clearTimeout(t)
        if (res.error && link === room) closeRoom()
        resolve(res)
      }
      const t = setTimeout(() => finish({ error: 'Could not connect to that room. Check the code and try again.' }), CONNECT_TIMEOUT_MS)
      peer.on('error', (err) => {
        if (err.type === 'peer-unavailable') finish({ error: 'No room with that code' })
        else if (!settled) finish({ error: 'Could not connect to that room.' })
      })
      const conn = peer.connect(ROOM_PREFIX + code, { reliable: true, serialization: 'json' })
      room.conn = conn
      conn.on('open', () => {
        const p = me()
        conn.send({ t: 'hello', id: p.id, name: p.name, carId: p.carId })
      })
      conn.on('data', (msg) => {
        if (msg?.t === 'ack') finish(msg.res)
        else if (msg?.t === 'ev' && link === room) deliver(msg.event, msg.data)
      })
      const lost = () => {
        if (link === room && !room.closing && settled) closeRoom('The host left or the connection dropped, so the room closed.')
      }
      conn.on('close', lost)
      conn.on('iceStateChanged', (s) => (s === 'failed' || s === 'closed') && lost())
    })
  }

  function toRoom(event, data) {
    if (!link) return
    if (link.role === 'host') link.engine.handle(socket.id, event, data)
    else if (link.conn?.open) link.conn.send({ t: 'ev', event, data })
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
        const res = fn(profileKey, data?.carId)
        if (res.profile) toRoom('room:car', { carId: res.profile.carId })
        return res
      }
      case 'leaderboard:get':
        return store.weeklyLeaderboard()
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
