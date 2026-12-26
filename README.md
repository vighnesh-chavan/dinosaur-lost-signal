# Lost Signal

A 3D dinosaur runner through time. Play solo for as long as you last, or race 2 to 6 friends live.

![Lost Signal gameplay: a race through the eras, with attacks, tail boosts and time rifts](docs/gameplay.gif)

**Play it:** https://dinosaur-lost-signal.coditas.net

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

The shapes keep their meaning in every era: low things you jump, hanging things you duck, tall things you steer round, ramps you run up for the eggs on top. You start with 3 lives. A hit costs one and leaves you untouchable for 2 seconds; red hearts on the road add one, up to 5 (after that they pay 250 points). Clipping a ledge twice within 5 seconds counts as a hit. Your best score is kept in the browser.

## Dinosaurs

All free, all equally fast. Each has its own tail boost and its own attack: Pip (young raptor), Dash (Velociraptor), Rexy (T-Rex), Tank (Triceratops), Spike (Stegosaurus), Toot (Parasaurolophus).

## Races

One person creates a room and shares the link or the 4-letter code. Everybody runs the same course, once through all seven eras (4200 m); the last time rift is the finish line. Eggs and lightning bolts fill the boost bar; eggs in a row make you a little faster. An attack makes a runner beside you stumble and lose their boost, but never costs a life. Out of lives means 3 seconds out, then back in.

## Change it

    npm install          # once
    npm run build        # code -> lost-signal.html
    npm run models       # Blender scripts -> assets/*.glb (needs Blender)
    npm test             # rules, rooms and network
    sh test/race.sh shots/race 5 wait:12000 pic:start   # a real race against computer players
    sh test/browser.sh   # plays the built game in headless Chrome
    sh test/fps.sh       # frame rate in every era and across every rift

- `src/physics.js`, `src/course.js`: movement, speed, hazards. `src/main.js`: loop and camera. `src/world.js`: road, sky and scenery. `src/eras/`: one file per era (colours, buildings, obstacles). `src/timeline.js`: era order and length. `src/moments.js`: rifts and the missile. `src/pip.js`: dino animation and outfits (`src/species.js`: the list, `src/dashes.js`: boost and attack moves). `src/race.js`: race rules. `server/`, `src/net.js`: rooms and network. `src/lobby.js`: room, race and podium screens. `src/ui.js`, `src/audio.js`, `src/input.js`: menus, sound, controls.
- `blender/`: every model, built from code.
- Open `lost-signal.html?auto=1` to watch it play itself; `?from=2400` starts at that distance (2400 is the modern city, 3000 the far future).
- `classic/`: the first version, desert only.

Uses three.js (MIT licence).
