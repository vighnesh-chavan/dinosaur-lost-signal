# Races and dinosaurs: build contract

Adds to CONTRACT.md (read that first; where they differ, this file wins). Two ways to play:
**Solo** (as today, works from `file://`) and **Race friends** (a room of 2 to 6 people, same course, live, with tail boosts).
Skins, the skin shop and the egg bank are gone: players pick one of six dinosaurs, all free.
Priorities, in order: beautiful picture, steady 60 fps, everything else.

One owner per file. Never edit a file you do not own; if you need a change there, say so in your final report.
No git commands that change anything. No npm install. No server or browser left running after a command.
Write original work: do not open or copy other projects' code.

## Dinosaurs
Ids, everywhere: `pip`, `raptor`, `trex`, `trike`, `stego`, `para`. Data lives in `src/species.js` (lead):
`SPECIES = [{ id, name, body, belly, stripe, move, blurb }]`, `speciesId(any)` -> a valid id (`pip` when unknown).
All six have the same speed, hit box and boost strength. They differ in looks, boost animation and sound only.

### Models: one `assets/dino-<id>.glb` per new species (raptor, trex, trike, stego, para). Pip stays in creatures.glb, untouched.
Cartoon, chunky, soft sculpted, clearly the same family as Pip, but recognisable **as a black silhouette from behind at 40 m**.
They all run upright on two legs. Contents of each file:
- `body`: skinned mesh, colour attribute is the same MASK as Pip's (R belly, G stripe, B shade), under 14k triangles.
- `gear`: skinned mesh on the same armature with true colours: eyes, claws, teeth, horns, plates, crest, and one small travel item
  that suits the character (not Pip's backpack with the antenna). Under 7k triangles.
- armature with **exactly** Pip's bone names, parents and hips/thigh/shin/foot/toes positions (the gait depends on them).
  Chest, neck, head, jaw, arm, hand and tail bones may move or change length by up to about 25 %.
- empties (unparented, in model space): `mark_eyeL`, `mark_eyeR` (centre of the eyeball, scale = its half sizes x, y, z in Blender axes),
  `mark_crown` (top of the head where a hat sits), `mark_tail` (tip of the tail).
Body limits, because all share one hit box: standing height 1.65 to 1.95 with the crest or horns up to 2.1; half width of trunk under .5,
horns, plates and frill within |x| < .62; length from tail tip to nose under 2.9; feet exactly where Pip's are.
When ducking (hips drop .43, neck folds forward, head stays level) the highest point must end below 1.30.
Faces -Y in Blender. Belly paint must not show on the outer tail (from behind it reads as a ring).

### Outfits: `assets/outfits-<id>.glb`, same node naming as outfits.glb (`<era>_<bone>`, `<era>_cape0..n`), refitted per species.
Never hide what makes a species recognisable (frill, horns, crest, plates): shape or shrink the hat around it, or leave that piece out.

### `src/pip.js` (lead)
`makeKit(id, gltfScene, outfitScene)` -> kit (heavy work once per species); `makeRunner(kit)` -> `{ id, root, update(dt, pose), setOutfit(era) }` (cheap copy).
New pose modes: `dash` (the species' own tail boost) and `cheer`.

## Race rules (`src/race.js`, `src/physics.js`, `src/course.js`; lead). Pure, no DOM
`newGame(seed, { race: true })` gives `G.race = { finish, meter 0..1, dash (seconds left), down (seconds left), slow 0..1, gap, done (null | sim time) }`.
- The word for the race boost is **dash** in code ("Boost" on screen). `boost` in code is solo's double score; it does not exist in races.
- Eggs fill the meter, `dash` pickups fill 40 % of it. Full: `input.dash` starts 3 s of extra speed. A hit ends it.
- Eggs without a crash raise speed a little; being far behind raises speed a little; losing a life means a limp, a quarter slower, for nearly 3 s (`G.hurt`, wire mode `hurt`); an attack slows you for a moment.
- No lives left: `down` counts 3 s, then you are back with 3 lives and the road ahead cleared. `alive` stays true in races.
- Pickups are each player's own; runners pass through each other.
- **Attack** (F): `input.attack` starts a `RACE.attack` s move, then `RACE.cool` s wait. It lands on the closest runner within `RACE.reach` m along and `RACE.side` m across
  (`target(me, others)`). The one hit stumbles (`struck(G, by)`): slower, boost and streak gone, no life lost, `RACE.safe` s of peace after. A shield blocks it. Each species has its own move.
- `RACE.finish` metres. Extra events: `attack`, `struck`, `dashready`, `dash`, `dashend`, `downed`, `back`, `finish`.

## Network
Each device simulates its own runner. The server decides rooms, seed, start time, order of finish, and refuses impossible claims.

### `src/net.js` (runs in the browser and in Node, no DOM)
```js
makeNet({ url, on, open = u => new WebSocket(u), now = () => performance.now() / 1000 })
// on(kind, data): 'room' room | 'error' { text, why: 'code'|'full'|'busy'|'reload'|'offline'|'other' } | 'go' { seed, goAt, players }
//                 'finished' { id, time, place } | 'over' { board } | 'lost' { trying: bool } | 'back' | 'closed' { text }
net.create({ name, dino }); net.join({ code, name, dino }); net.leave(); net.start(); net.dino(id)
net.time()            // the server's clock in seconds, from the quickest recent ping
net.send(state)       // call every frame; sends at most 15 a second. state: { dist, speed, x, y, vy, lane, mode, dash, attack, grace, lives }
net.finish(time)      // race time in seconds
net.attack(id)        // my attack reached this rival. The server checks and tells everybody: on('hit', { by, to })
net.rivals()          // others now: [{ id, name, dino, seat, dist, speed, x, y, vy, lane, mode, dash, attack, grace, lives, away, left, done }]
                      // dist carried forward by speed to net.time() (at most .5 s), corrections blended over ~.15 s, big jumps at once. No garbage per frame.
net.room              // null | { code, you, host, racing, players: [{ id, name, dino, seat, on }] }   seat 0..5 = colour
```
mode is one of `run air duck bump crash cheer dash idle`. board: `[{ id, name, dino, seat, place, time|null, dist, left }]`.
Race over: everybody in the room who has not left finished, or 45 s after the first finisher. Then the room is back in the lobby and the host can start again.
Start needs 2 connected people; `goAt` is 4.5 s ahead. Someone who joins during a race waits for the next.

### Server (`server.mjs` plus `server/*.mjs`)
Page and /health exactly as today, `/ws` for rooms, `ws` package. Codes: 4 letters without I, L, O. Limits: 60 rooms, 6 people, name 12 characters,
messages 1 KB and 40 a second, 10 wrong codes a minute, room closes after 10 idle minutes, dropped player keeps the seat 15 s (token), host hands over.
Every number checked finite and in range, dino checked against SPECIES, unknown messages ignored, nothing a client sends can throw or make prototype keys.
Protocol version checked; mismatch says reload. State is in memory only.

## Interface (`src/ui.js`, `src/lobby.js`, `src/style.css`, `src/input.js`, `src/audio.js`)
Names and every other text that came from a person or the network: `textContent` only, never `innerHTML`.
```js
on: { play, pause, resume, restart, home, mute, dino(id), friends, create(name), join(code, name), leave, start, again, dash, attack }
ui.menu({ best, dinos: SPECIES, dino })
ui.show('menu'|'play'|'pause'|'over'|'loading'|'friends'|'room'|'race'|'podium')
ui.friends({ name, code, dinos, dino, busy, error, offline })   // offline: opened from a file, so say where races work
ui.room({ code, link, players, you, host, racing, dinos, dino })
ui.countdown(3|2|1|0|null)      // 0 = Go
ui.race({ place, of, time, meter, dash, attack /* 0..1 ready */, near /* somebody in reach */, lives, streak, speed, down, power, finish, runners: [{ id, name, seat, you, dist, done, left }] })   // every frame: touch the DOM only on change
ui.podium({ board, you, host, over })   // fills in while others are still running; over: everybody is in
SEAT_COLOURS (exported from src/species.js): six colours, one per seat, used for tags, dots and lists
```
`race` has a big thumb-friendly boost button on touch (acts on pointerdown) and a boost bar that begs to be pressed when full;
a course strip with everyone's dot; place in big type. Menu button in a race asks before leaving (the race goes on).
input: `take()` also gives `dash` (either Shift, or E) and `attack` (F). Typing in a text field must never reach the game, the menu keys or mute.
audio.play new names: `attack` ({ dino }: six different sounds), `struck`, `landed`, `dashready`, `dash` ({ dino }: six different sounds), `dashend`, `downed`, `back`, `finish`, `count`, `go`, `cheer`.

## Added later
- `RACE.finish` is `LOOP_LEN` (4200 m): a race is one full loop through time, and the last rift is the line. Solo is endless.
- Solo has the tail boost too: `G.tail = { meter, dash, surge }`. While it lasts the runner smashes through hazards (event `smash`).
- Score card: `net.card([eggs, boosts, hits landed, hits taken, knockouts, top km/h])`; the server passes it on as `card` in `finished` and `over`.
- `GET /address` tells a page opened on localhost this computer's network address, for the invite link and QR code.
- `src/lens.js`: contact shadows, sun rays and the wet road, at half size. Slow machines lose the lens first, then grass, then resolution. Phones never load it.
