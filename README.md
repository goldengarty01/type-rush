# Type Rush

Multiplayer typing games. First game: **Type Racer**. Up to 4 players race cars by typing a paragraph in 40 seconds, on four tracks: F1 circuit, city streets, a wild forest and a Christmas night.

## Run it

```
npm install
npm run dev
```

Open the "Local" URL Vite prints (usually http://localhost:5173). Friends on the same Wi-Fi can open the "Network" URL.

`npm run dev` starts two things: the game server (port 3001) and the web app (Vite).

For production: `npm run build`, then `npm start`. The game server then serves the built app at http://localhost:3001.

## Two network modes

- **Server mode** (`npm run dev`, `npm start`): the Node game server runs every room and keeps everyone's money and the leaderboard in `server/data/db.json`.
- **Serverless mode** (`npm run dev:pages`, `npm run build:pages`): no game server. This is the version on GitHub Pages, which can only host static files.
  - The browser that creates a room runs it. Players' browsers exchange messages through a free public MQTT broker over secure WebSockets (EMQX, with HiveMQ as a fallback), so it works between any networks.
  - The host must keep their tab open during the game. If the host leaves, the room closes.
  - Each player's money, cars and leaderboard are saved in their own browser (localStorage), so the leaderboard shows the races played on that device.

## Hosting on GitHub Pages

Every push to `main` runs `.github/workflows/pages.yml`, which lints, builds the serverless version and publishes it to GitHub Pages. In the repo settings, Pages must use **GitHub Actions** as its source.

## How it works

- **Rooms:** create a room to get a 5-letter code. Up to 4 players join with it. The host picks the game and the track, then starts the race.
- **Race:** a 3-2-1 countdown, then 40 seconds. Every correct letter moves your car forward. A mistake stalls you until you fix it. First to finish wins. If nobody finishes, the player furthest along wins.
- **Money:** 1st place wins $100 and 2nd place $75. Paid only when 2+ players race. Solo races are practice.
- **Boat Race:** the second game, with the same rules as the car race. Pick it in the lobby, then a river: **Venice Canals**, **Amazon River** (anaconda, piranhas, giant lilies) or **Frozen Christmas River** (boats glide on ice and everyone wears a Santa cap).
- **Garage:** buy cars from Rookie Hatch (free) up to Apex F1 ($1500), and boats from the River Dinghy (free) up to the Hydro Rocket ($1400). Santa's Sleigh works in both games: it flies low over the water. Cars and boats are cosmetic, so speed comes only from typing.
- **Practice** (from the home screen, no room needed):
  - **Level practice:** 10 levels, from home-row words up to symbols and a two-paragraph endurance run. Each try gets a new random text. Reach the level's WPM and accuracy goal to pass; the first pass pays a reward ($10 up to $150) and unlocks the next level.
  - **Your own paragraph:** paste any text up to 10,000 words and type it untimed, with no reward. Curly quotes, dashes and accents are turned into plain keyboard characters.
- **Leaderboard:** this week's (Monday to Sunday) top drivers by money won, then wins, then best WPM.
- **Graphics:** races are shown from a 3D chase camera behind your car (three.js, WebGL 2). The menu at the top right of the race screen switches between **3D High**, **3D Low** and **Classic 2D** (the side view). If 3D High runs slowly, the game drops to 3D Low by itself, and to Classic 2D if 3D Low is still too slow or WebGL 2 is missing.

Player data is saved in `server/data/db.json`. Profiles are keyed by driver name, with no passwords.

## Code map

- `shared/game.js`: rules, cars, games and themes (used by both server and client)
- `shared/roomEngine.js`: rooms, race timer, results, anti-cheat. Run by the server, or by the host's browser in serverless mode
- `shared/storeCore.js`: profiles, money, cars, practice levels and rewards, weekly leaderboard
- `shared/paragraphs.js`: race paragraphs; `shared/levels.js`: the 10 practice levels and their random text
- `server/`: Socket.IO game server and JSON file storage
- `src/net.js`, `src/relay.js`: networking for server mode and serverless mode
- `src/game/`: side-view perspective renderer, in metres. The camera stands beside the track, so farther lanes and scenery are smaller and scroll slower (parallax).
  - `world.js`: constants, camera projection, lighting presets, perspective ground textures
  - `scenery.js`: sky, clouds, hills/skyline, track and road, grandstands, pit garages, city buildings, trees, lamps, pedestrians, start/finish gantries
  - `cars.js`: side-profile cars with glossy paint, spinning motion-blurred wheels, lights
  - `effects.js`: smoke, sparks, headlight pools, lens flare, colour grading
  - `nature.js`: mountain ranges, pine trees and forested ridges shared by the forest and Christmas tracks
  - `forest.js`: forest track: pines, log cabin, deer, bears and tigers, sunbeams
  - `boats.js`: side-profile boats (dinghy, gondola, runabout, jet ski, offshore racer, hydroplane)
  - `water.js`: river surface, ripples, reflections, wakes, buoys and water-track gantries
  - `venice.js`, `amazon.js`, `iceriver.js`: the three Boat Race rivers
  - `christmas.js`: Christmas track: snow, aurora, ice crystals, snowmen, fairy lights, trees whose bells change colour
  - `scene.js`: race simulation, camera, frame assembly
  - `audio.js`: all sound, synthesized live with the Web Audio API: an engine voice per car type, sleigh bells, hoof beats and Santa's laugh, track ambience, countdown beeps and cheers
- `src/game3d/`: the 3D chase-camera renderer (loaded only when a 3D mode is on). It reads the same race simulation as the 2D view (`stepRace` in `src/game/scene.js`).
  - `index.js`: builds a track, places the vehicles, chase camera, particles, per-frame update
  - `noise.js`: seeded gradient, fractal and cellular noise (JavaScript and GLSL), animated caustics
  - `textures.js`: procedural texture sets (albedo, normal map, roughness map) for asphalt, grass, rock, snow, brick and more
  - `materials.js`: fresnel rim light, subsurface scattering and water caustics injected into three's PBR materials
  - `terrain.js`: heightmap with hydraulic erosion, drawn with geometric clipmaps and texture splatting
  - `sky.js`: Rayleigh/Mie scattering sky, image-based lighting, stars, moon and aurora
  - `water.js`: planar reflections for the canal, river, frozen river and wet city road
  - `post.js`: SSAO ambient occlusion, volumetric height fog, crepuscular rays, bloom, ACES filmic tone mapping, FXAA
  - `fx.js`: smoke and spray particles, wingtip vortices, shock diamonds, vapor cone, snow, name tags
  - `vehicles.js`: 3D cars (bodies extruded from the 2D profiles), the F1 car, Santa's sleigh with reindeer, the six boats, Santa caps
  - `worlds/`: one file per track. `city.js` lays out the blocks with wave function collapse and draws windows with interior mapping.
- `src/screens/`: Login, Home, Lobby, Race, Practice, Garage, Leaderboard. Practice reuses the Race screen with a local solo room.
