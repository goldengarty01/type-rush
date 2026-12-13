import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Server } from 'socket.io'
import { createRoomEngine } from '../shared/roomEngine.js'
import { NAME_ERROR, cleanName } from '../shared/storeCore.js'
import { store } from './store.js'

const PORT = Number(process.env.PORT) || 3001
const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist')

// ---- Static files (production: `npm run build` then `npm start`) ----
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json',
}
const httpServer = http.createServer((req, res) => {
  let file = path.join(DIST, decodeURIComponent(req.url.split('?')[0]))
  if (file !== DIST && !file.startsWith(DIST + path.sep)) {
    res.writeHead(403)
    return res.end()
  }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) file = path.join(DIST, 'index.html')
    fs.readFile(file, (err2, data) => {
      if (err2) {
        res.writeHead(404)
        return res.end('Game server is running. In development open the Vite URL instead.')
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' })
      res.end(data)
    })
  })
})

const io = new Server(httpServer)

const engine = createRoomEngine({
  send: (ids, event, data) => ids.forEach((id) => io.to(id).emit(event, data)),
  onRaceEnd(room) {
    // Practice races (one player) don't pay out or count toward the leaderboard.
    if (room.racerCount < 2) return
    store.recordRace(room.results)
    for (const p of room.players) io.to(p.id).emit('profile', store.getProfile(p.key))
  },
})

const ack = (cb, payload) => typeof cb === 'function' && cb(payload)
const clientOf = (socket) => {
  const p = store.getProfile(socket.data.key)
  return { id: socket.id, key: p.key, name: p.name, carId: p.carId, boatId: p.boatId }
}

io.on('connection', (socket) => {
  socket.on('profile:login', ({ name } = {}, cb) => {
    const clean = cleanName(name)
    if (!clean) return ack(cb, { error: NAME_ERROR })
    engine.leave(socket.id)
    const profile = store.login(clean)
    socket.data.key = profile.key
    ack(cb, { profile })
  })

  for (const [event, fn] of [['shop:buy', store.buyCar], ['shop:select', store.selectCar]]) {
    socket.on(event, ({ carId, slot } = {}, cb) => {
      if (!socket.data.key) return ack(cb, { error: 'Not logged in' })
      const res = fn(socket.data.key, carId, slot)
      ack(cb, res)
      if (res.profile) engine.setCar(socket.id, res.profile.carId, res.profile.boatId)
    })
  }

  socket.on('leaderboard:get', (_, cb) => ack(cb, store.weeklyLeaderboard()))

  socket.on('practice:complete', (data, cb) => {
    if (!socket.data.key) return ack(cb, { error: 'Not logged in' })
    ack(cb, store.completeLevel(socket.data.key, data))
  })

  socket.on('room:create', (_, cb) => {
    if (!socket.data.key) return ack(cb, { error: 'Not logged in' })
    ack(cb, engine.create(clientOf(socket)))
  })

  socket.on('room:join', ({ code } = {}, cb) => {
    if (!socket.data.key) return ack(cb, { error: 'Not logged in' })
    ack(cb, engine.join(clientOf(socket), code))
  })

  for (const event of ['room:leave', 'room:settings', 'race:start', 'race:progress', 'room:lobby']) {
    socket.on(event, (data) => engine.handle(socket.id, event, data))
  }

  socket.on('disconnect', () => engine.leave(socket.id))
})

httpServer.listen(PORT, () => console.log(`Type Rush server on http://localhost:${PORT}`))
