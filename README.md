# Lost Signal

A 3D endless runner for when there's no internet. Double-click `lost-signal.html` to play: one file, no server, works offline.

| Do | Keys | Phone |
|---|---|---|
| change lane | ← → or A D | swipe sideways |
| jump | ↑, W or Space | tap or swipe up |
| duck, or drop fast in the air | ↓ or S | swipe down |
| pause / mute | P or Esc / M | buttons |

Every 600 m a time rift throws you into the next era, and the road, buildings, obstacles, weather, music and outfit all change:

dinosaurs -> ancient -> medieval -> frontier desert -> modern city -> far future (a missile ends it) -> desert planet -> dinosaurs again, a little faster.

The shapes keep their meaning in every era: low things you jump, hanging things you duck, tall things you steer round, ramps you run up for the eggs on top. You start with 3 lives. A hit costs one and leaves you untouchable for 2 seconds; red hearts on the road add one, up to 5 (after that they pay 250 points). Clipping a ledge twice within 5 seconds counts as a hit. Eggs unlock skins; your best score is kept in the browser.

## Change it

    npm install          # once
    npm run build        # code -> lost-signal.html
    npm run models       # Blender scripts -> assets/*.glb (needs Blender)
    npm test             # game rules
    sh test/browser.sh   # plays the built game in headless Chrome
    sh test/fps.sh       # frame rate in every era and across every rift

- `src/physics.js`, `src/course.js`: movement, speed, hazards. `src/main.js`: loop and camera. `src/world.js`: road, sky and scenery. `src/eras/`: one file per era (colours, buildings, obstacles). `src/timeline.js`: era order and length. `src/moments.js`: rifts and the missile. `src/pip.js`: dino animation, skins and outfits. `src/ui.js`, `src/audio.js`, `src/input.js`: menus, sound, controls.
- `blender/`: every model, built from code.
- Open `lost-signal.html?auto=1` to watch it play itself; `?from=2400` starts at that distance (2400 is the modern city, 3000 the far future).
- `classic/`: the first version, desert only.

Uses three.js (MIT licence).
