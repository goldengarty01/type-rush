// Room and race rules. Transport-agnostic: the Node server runs it for every
// room, and in serverless mode the room creator's browser runs it for theirs.
import {
  COUNTDOWN_MS, GAMES, MAX_CHARS_PER_SEC, MAX_PLAYERS, PRIZES, RACE_SECONDS, boatById, carById, themesFor,
} from './game.js'
import { PARAGRAPHS } from './paragraphs.js'

export const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function randomCode() {
  return Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('')
}

/**
 * @param {object} opts
 * @param {(ids: string[], event: string, data: any) => void} opts.send  deliver an event to clients
 * @param {(room: object) => void} [opts.onRaceEnd]  called once results are ready
 */
export function createRoomEngine({ send, onRaceEnd = () => {} }) {
  const rooms = new Map()
  const clientRoom = new Map() // clientId -> room code

  function publicRoom(room) {
    return {
      code: room.code,
      hostId: room.hostId,
      game: room.game,
      theme: room.theme,
      status: room.status,
      paragraph: room.status === 'lobby' ? null : room.paragraph,
      startAt: room.startAt,
      endAt: room.endAt,
      racerCount: room.racerCount,
      results: room.results,
      players: room.players.map(({ id, name, carId, boatId, progress, finishedAt }) => ({ id, name, carId, boatId, progress, finishedAt })),
      serverNow: Date.now(),
    }
  }

  const broadcast = (room) => send(room.players.map((p) => p.id), 'room:state', publicRoom(room))
  const roomOf = (id) => rooms.get(clientRoom.get(id))

  function addToRoom(client, room) {
    room.players.push({
      id: client.id, key: client.key, name: client.name, carId: carById(client.carId).id, boatId: boatById(client.boatId).id, progress: 0, finishedAt: null,
    })
    clientRoom.set(client.id, room.code)
  }

  function leave(id) {
    const room = roomOf(id)
    clientRoom.delete(id)
    if (!room) return
    room.players = room.players.filter((p) => p.id !== id)
    if (!room.players.length) {
      clearTimeout(room.timer)
      rooms.delete(room.code)
      return
    }
    if (room.hostId === id) room.hostId = room.players[0].id
    if (room.status === 'racing') maybeEndRace(room)
    broadcast(room)
  }

  function maybeEndRace(room) {
    if (room.status === 'racing' && room.players.every((p) => p.finishedAt != null)) endRace(room)
  }

  function endRace(room) {
    if (room.status !== 'racing') return
    clearTimeout(room.timer)
    const ranked = [...room.players].sort((a, b) => {
      if (a.finishedAt != null && b.finishedAt != null) return a.finishedAt - b.finishedAt
      if (a.finishedAt != null) return -1
      if (b.finishedAt != null) return 1
      return b.progress - a.progress
    })
    const multiplayer = room.racerCount >= 2
    room.results = ranked.map((p, i) => {
      const secs = (p.finishedAt ?? RACE_SECONDS * 1000) / 1000
      return {
        id: p.id,
        key: p.key,
        name: p.name,
        carId: p.carId,
        boatId: p.boatId,
        place: i + 1,
        wpm: Math.round(p.progress / 5 / (secs / 60)),
        percent: Math.round((p.progress / room.paragraph.length) * 100),
        finished: p.finishedAt != null,
        time: Math.round(secs * 10) / 10,
        prize: multiplayer && p.progress > 0 ? PRIZES[i] || 0 : 0,
      }
    })
    room.status = 'results'
    broadcast(room)
    onRaceEnd(room)
  }

  /** client: { id, key, name, carId } */
  function create(client, code) {
    leave(client.id)
    if (!code) do code = randomCode()
    while (rooms.has(code))
    const room = {
      code, hostId: client.id, game: 'typeracer', theme: 'f1', status: 'lobby',
      players: [], paragraph: null, lastParagraph: -1, startAt: null, endAt: null, results: null, timer: null, racerCount: 0,
    }
    rooms.set(code, room)
    addToRoom(client, room)
    broadcast(room)
    return { code }
  }

  function join(client, code) {
    const room = rooms.get(String(code || '').trim().toUpperCase())
    if (!room) return { error: 'No room with that code' }
    if (room.players.some((p) => p.id === client.id)) return { code: room.code }
    if (room.status !== 'lobby') return { error: 'That room is mid-race. Try again in a moment.' }
    if (room.players.length >= MAX_PLAYERS) return { error: 'Room is full (4 players max)' }
    if (room.players.some((p) => p.key === client.key)) return { error: 'Someone with your name is already in that room' }
    leave(client.id)
    addToRoom(client, room)
    broadcast(room)
    return { code: room.code }
  }

  function setCar(id, carId, boatId) {
    const room = roomOf(id)
    const p = room?.players.find((pl) => pl.id === id)
    if (!p || room.status === 'racing') return
    if (carId) p.carId = carById(carId).id
    if (boatId) p.boatId = boatById(boatId).id
    broadcast(room)
  }

  function settings(id, { game, theme } = {}) {
    const room = roomOf(id)
    if (!room || room.hostId !== id || room.status !== 'lobby') return
    if (GAMES.some((g) => g.id === game && g.available)) room.game = game
    const themes = themesFor(room.game)
    if (themes.some((t) => t.id === theme)) room.theme = theme
    else if (!themes.some((t) => t.id === room.theme)) room.theme = themes[0].id
    broadcast(room)
  }

  function start(id) {
    const room = roomOf(id)
    if (!room || room.hostId !== id || room.status === 'racing') return
    let idx
    do idx = Math.floor(Math.random() * PARAGRAPHS.length)
    while (PARAGRAPHS.length > 1 && idx === room.lastParagraph)
    room.lastParagraph = idx
    room.paragraph = PARAGRAPHS[idx]
    const now = Date.now()
    room.status = 'racing'
    room.startAt = now + COUNTDOWN_MS
    room.endAt = room.startAt + RACE_SECONDS * 1000
    room.racerCount = room.players.length
    room.results = null
    for (const p of room.players) {
      p.progress = 0
      p.finishedAt = null
    }
    clearTimeout(room.timer)
    room.timer = setTimeout(() => endRace(room), room.endAt - now + 250)
    broadcast(room)
  }

  function progress(id, value) {
    const room = roomOf(id)
    if (!room || room.status !== 'racing') return
    const now = Date.now()
    if (now < room.startAt - 250 || now > room.endAt + 500) return
    const p = room.players.find((pl) => pl.id === id)
    if (!p || p.finishedAt != null) return
    let n = Math.floor(Number(value))
    if (!Number.isFinite(n)) return
    const maxAllowed = Math.ceil(((now - room.startAt) / 1000) * MAX_CHARS_PER_SEC) + 8
    n = Math.max(0, Math.min(n, room.paragraph.length, maxAllowed))
    if (n <= p.progress) return
    p.progress = n
    if (n >= room.paragraph.length) p.finishedAt = Math.max(1, now - room.startAt)
    broadcast(room)
    maybeEndRace(room)
  }

  function backToLobby(id) {
    const room = roomOf(id)
    if (!room || room.hostId !== id || room.status !== 'results') return
    room.status = 'lobby'
    room.results = null
    room.paragraph = null
    for (const p of room.players) {
      p.progress = 0
      p.finishedAt = null
    }
    broadcast(room)
  }

  /** Room events a member can send: returns true if the event was a room event. */
  function handle(id, event, data) {
    switch (event) {
      case 'room:leave': leave(id); return true
      case 'room:settings': settings(id, data); return true
      case 'room:car': setCar(id, data?.carId, data?.boatId); return true
      case 'race:start': start(id); return true
      case 'race:progress': progress(id, data); return true
      case 'room:lobby': backToLobby(id); return true
      default: return false
    }
  }

  return { create, join, leave, handle, setCar, roomOf, hasRoom: (code) => rooms.has(code) }
}
