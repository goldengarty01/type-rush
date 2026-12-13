import { io } from 'socket.io-client'
import { createRelaySocket } from './relay.js'

// 'relay' for static hosting (GitHub Pages), where no game server can run:
// set by `vite --mode pages` via .env.pages.
export const NO_SERVER = import.meta.env.VITE_NETWORK === 'relay'

export const socket = NO_SERVER ? createRelaySocket() : io()

/** Emit with an acknowledgement; resolves to the reply or { error }. */
export function request(event, data) {
  return new Promise((resolve) => {
    socket.timeout(NO_SERVER ? 40000 : 6000).emit(event, data, (err, res) => {
      resolve(err ? { error: NO_SERVER ? 'Connection timed out. Please try again.' : 'Server did not respond. Is it running?' } : res)
    })
  })
}

// Host clock offset, so countdowns line up for everyone in the room.
let offset = 0
export const syncClock = (serverNow) => {
  if (typeof serverNow === 'number') offset = serverNow - Date.now()
}
export const serverNow = () => Date.now() + offset
