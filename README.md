# Lost Signal

A 3D dinosaur runner through time. Play solo for as long as you last, or race 2 to 6 friends live.

![Lost Signal gameplay: a race through the eras, with attacks, tail boosts and time rifts](docs/gameplay.gif)

**Play it:** https://lost-signal.vighnesh-chavan.workers.dev or https://dinosaur-lost-signal.coditas.net

Solo: double-click `lost-signal.html`. One file, no server, works offline.
Races need the server: `node server.mjs`, then open http://localhost:3000 (or the deployed address) and choose **Race friends**.

| Do | Keys | Phone |
|---|---|---|
| change lane | ← → or A D | swipe sideways |
| jump | ↑, W or Space | tap or swipe up |
| duck, or drop fast in the air | ↓ or S | swipe down |
| tail boost | Shift or E, when the bar is full | round button |
| attack (races) | F | round button |
| pause / mute | P or Esc / M | buttons |

Every 600 m a time rift throws you into the next era, and the road, buildings, obstacles, weather, music and outfit all change:

dinosaurs -> ancient -> medieval -> frontier desert -> modern city -> far future (a missile ends it) -> desert planet -> dinosaurs again, a little faster.

The shapes keep their meaning in every era: low things you jump, hanging things you duck, tall things you steer round, ramps you run up for the eggs on top. You start with 3 lives. A hit costs one, leaves you untouchable for 2 seconds and limping, a quarter slower, for nearly 3 (a boost shakes it off); red hearts on the road add one, up to 5 (after that they pay 250 points). Clipping a ledge twice within 5 seconds counts as a hit. Your best score is kept in the browser.

The speed never stops rising: about 47 km/h at the start, 105 after one loop, 125 after two, and on from there. The picture stays sharp at any speed; only a boost blurs its rim a little. Races use the same speeds.

It gets harder too. The road between obstacles shrinks from about 1.4 seconds at the start to 0.75 after one loop and 0.5 after two, and fewer rows leave a lane free. In solo, eggs, hearts and pickups thin out and the boost bar fills more slowly. The second loop is meant to beat almost everybody, but there is always a way through: `npm test` searches for one.

**Graphics** (menu and pause): Auto starts at full quality, lowers it only if this machine is what makes frames late (not when the browser saves battery by drawing 30 a second), and tries to raise it again between runs. High is always full quality; Medium and Low are for slower machines.

## Dinosaurs

All free, all equally fast. Each has its own tail boost and its own attack: Pip (young raptor), Dash (Velociraptor), Rexy (T-Rex), Tank (Triceratops), Spike (Stegosaurus), Toot (Parasaurolophus).

## Races

One person creates a room and shares the link or the 4-letter code. Everybody runs the same course, once through all seven eras (4200 m); the last time rift is the finish line. Eggs and lightning bolts fill the boost bar; eggs in a row make you a little faster. An attack makes a runner beside you stumble and lose their boost, but never costs a life. Out of lives means 3 seconds out, then back in.

## Change it

    npm install          # once
    npm run build        # code -> lost-signal.html (offline, one file) and dist/ (what the server sends)
    npm run models       # Blender scripts -> assets/*.glb (needs Blender)
    npm test             # rules, rooms and network
    node test/players.mjs # how far simulated players get, from casual to pro
    sh test/race.sh shots/race 5 wait:12000 pic:start   # a real race against computer players
    sh test/browser.sh   # plays the built game in headless Chrome
    sh test/fps.sh       # drawn frames per second in every era and across every rift, at full quality

Every push runs the tests, a build and the built game in Chrome on GitHub (`.github/workflows/test.yml`).

- `src/physics.js`, `src/course.js`: movement, speed, hazards. `src/main.js`: game states, races and the loop. `src/assets.js`: loading models. `src/objects.js`: hazards and pickups on the road. `src/eye.js`: camera. `src/quality.js`: graphics settings. `src/glow.js`: glow. `src/world.js`: road, sky and scenery. `src/eras/`: one file per era (colours, buildings, obstacles). `src/timeline.js`: era order and length. `src/moments.js`: rifts and the missile. `src/pip.js`: dino animation and outfits (`src/species.js`: the list, `src/dashes.js`: boost and attack moves). `src/race.js`: race rules. `server/`, `src/net.js`: rooms and network. `src/lobby.js`: room, race and podium screens. `src/ui.js`, `src/audio.js`, `src/input.js`: menus, sound, controls.
- `blender/`: every model, built from code.
- Open `lost-signal.html?auto=1` to watch it play itself; `?from=2400` starts at that distance (2400 is the modern city, 3000 the far future).
- `classic/`: the first version, desert only.

## Put it online

The game runs on Cloudflare's free plan: it serves `dist/`, and `cloudflare/worker.mjs` runs the race rooms. Every push to `main` tests, builds, deploys and then checks the live game (`.github/workflows/deploy.yml`); **Actions > deploy > Run workflow** does the same by hand. It needs two repository secrets, `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` (a token made from the "Edit Cloudflare Workers" template). A deploy may cut off races in progress.

    npm run build && npm ci --prefix cloudflare
    cd cloudflare && npx wrangler dev                  # the Cloudflare version on this machine
    node test/cloudflare.mjs http://localhost:8787     # from the main folder: is it healthy?

Uses three.js (MIT licence).
