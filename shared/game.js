// Rules and data shared by the server and the browser.

export const MAX_PLAYERS = 4
export const RACE_SECONDS = 40
export const COUNTDOWN_MS = 4000 // 1s "get ready" + 3, 2, 1
export const PRIZES = [100, 75] // 1st, 2nd; everyone else gets 0
export const MAX_CHARS_PER_SEC = 25 // ~300 wpm, anything faster is rejected

export const GAMES = [
  { id: 'typeracer', name: 'Type Racer', desc: 'Type the paragraph to drive. Fastest fingers win.', available: true },
  { id: 'boatrace', name: 'Boat Race', desc: 'Type to power your boat down the river. Fastest fingers win.', available: true },
  { id: 'soon-2', name: 'Coming soon', desc: 'Another typing game is on the way.', available: false },
]

export const THEMES = [
  { id: 'f1', name: 'F1 Circuit', desc: 'Grandstands, kerbs and a start gantry.' },
  { id: 'city', name: 'City Streets', desc: 'Downtown blocks, crosswalks and traffic lanes.' },
  { id: 'forest', name: 'Wild Forest', desc: 'Pine forest, mountains, deer, bears and tigers.' },
  { id: 'christmas', name: 'Christmas Night', desc: 'Snow, ice crystals and trees with glowing bells.' },
]

// Cars are cosmetic: speed comes only from typing, so races stay fair.
export const CARS = [
  { id: 'rookie', name: 'Rookie Hatch', type: 'hatch', price: 0, color: '#3b82f6', tier: 'Starter' },
  { id: 'sleigh', name: "Santa's Sleigh", type: 'sleigh', price: 100, color: '#c8102e', tier: 'Holiday special' },
  { id: 'cruiser', name: 'Cruiser GT', type: 'sedan', price: 150, color: '#d9dde3', tier: 'Sedan' },
  { id: 'thunder', name: 'Thunder V8', type: 'muscle', price: 300, color: '#f59e0b', stripe: '#111111', tier: 'Muscle' },
  { id: 'viper', name: 'Viper RS', type: 'sports', price: 500, color: '#dc2626', stripe: '#ffffff', tier: 'Sports' },
  { id: 'phantom', name: 'Phantom X', type: 'super', price: 900, color: '#10b981', stripe: '#0b0f14', tier: 'Supercar' },
  { id: 'apex', name: 'Apex F1', type: 'formula', price: 1500, color: '#e10600', stripe: '#ffffff', tier: 'Formula' },
]

export const STARTER_CAR = 'rookie'
export const carById = (id) => CARS.find((c) => c.id === id) || CARS[0]

// ---- Boat Race
export const BOAT_THEMES = [
  { id: 'venice', name: 'Venice Canals', desc: 'Palaces, gondolas, striped mooring poles and laundry lines.' },
  { id: 'amazon', name: 'Amazon River', desc: 'Jungle, giant lily pads, a huge anaconda and jumping piranhas.' },
  { id: 'iceriver', name: 'Frozen Christmas River', desc: 'Glide over a frozen river past snowmen and glowing trees.' },
]

// Boats are cosmetic too. Santa's Sleigh (a car) can also be used here.
export const BOATS = [
  { id: 'dinghy', name: 'River Dinghy', type: 'dinghy', kind: 'boat', price: 0, color: '#2f7dd1', tier: 'Starter boat' },
  { id: 'gondola', name: 'Gondola', type: 'gondola', kind: 'boat', price: 150, color: '#16181d', tier: 'Classic' },
  { id: 'runabout', name: 'Mahogany Runabout', type: 'runabout', kind: 'boat', price: 300, color: '#8a4b22', tier: 'Speedboat' },
  { id: 'wavejet', name: 'Wave Jet', type: 'jetski', kind: 'boat', price: 450, color: '#f59e0b', stripe: '#111111', tier: 'Jet ski' },
  { id: 'offshore', name: 'Thunder Offshore', type: 'offshore', kind: 'boat', price: 800, color: '#dc2626', stripe: '#ffffff', tier: 'Powerboat' },
  { id: 'hydro', name: 'Hydro Rocket', type: 'hydroplane', kind: 'boat', price: 1400, color: '#10b981', stripe: '#0b0f14', tier: 'Hydroplane' },
]
export const STARTER_BOAT = 'dinghy'
export const BOAT_RIDES = [...BOATS, CARS.find((c) => c.id === 'sleigh')]
export const isBoatRide = (id) => BOAT_RIDES.some((b) => b.id === id)
export const boatById = (id) => BOAT_RIDES.find((b) => b.id === id) || BOATS[0]
export const VEHICLES = [...CARS, ...BOATS]
export const vehicleById = (id) => VEHICLES.find((v) => v.id === id) || CARS[0]

/** Tracks for a game, and the one a room starts on. */
export const themesFor = (game) => (game === 'boatrace' ? BOAT_THEMES : THEMES)
export const WATER_THEMES = new Set(BOAT_THEMES.map((t) => t.id))
/** What a player (or a result row) drives in this room's game. */
export const rideOf = (game, p) => (game === 'boatrace' ? boatById(p.boatId) : carById(p.carId))
