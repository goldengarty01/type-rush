import { io } from 'socket.io-client'
import { createP2PSocket } from './p2p.js'

// 'p2p' for static hosting (GitHub Pages): set by `vite --mode p2p` via .env.p2p.
export const P2P = import.meta.env.VITE_NETWORK === 'p2p'

export const socket = P2P ? createP2PSocket() : io()

/** Emit with an acknowledgement; resolves to the reply or { error }. */
export function request(event, data) {
  return new Promise((resolve) => {
    socket.timeout(P2P ? 40000 : 6000).emit(event, data, (err, res) => {
      resolve(err ? { error: P2P ? 'Connection timed out. Please try again.' : 'Server did not respond. Is it running?' } : res)
    })
  })
}

// Host clock offset, so countdowns line up for everyone in the room.
let offset = 0
export const syncClock = (serverNow) => {
  if (typeof serverNow === 'number') offset = serverNow - Date.now()
}
export const serverNow = () => Date.now() + offset
