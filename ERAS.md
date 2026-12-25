# Time-travel update: contract

Read CONTRACT.md for space, tools and style; this file wins where they differ. **Top priority of the whole game: beautiful graphics at a steady 60 fps.**

Pip now runs through time. Every 600 m he passes through a glowing time rift and the entire world swaps: `dino` (dinosaur age) -> `ancient` -> `medieval` -> `frontier` (done: the existing desert, your worked example) -> `modern` -> `future` (ends with a missile strike, done by the lead) -> `dunes` (an original desert planet) -> back to `dino`, faster. Order and lengths: `src/timeline.js`.
Everything original. No copying from films, games or brands: no Dune sandworms, ornithopters, stillsuits or names, no real logos.

## An era = `blender/era_<id>.py` -> `assets/era-<id>.glb`, plus `src/eras/<id>.js`
Study `src/eras/frontier.js` (exact format; copy its shape), `src/world.js` (`makeEra`, `SKY` defaults, kit functions) and `blender/props.py`/`scenery.py` for technique. Do not edit those.

**Hazards**, top-level nodes, SAME NAMES AND SIZES as the frontier ones because the hit boxes are fixed (`KINDS` in src/course.js), only new looks. Each must be recognisable instantly for what Pip has to do:
| node | what it does | size w x h x d |
|---|---|---|
| `barrel`, `prickly` | low, jump over (two different ones) | 1.7 x 0.95 x 0.9 |
| `log` | low barrier across the whole road, jump | 7.8 x 0.85 x 0.9 |
| `ribs` | high beam across the whole road on posts at x = +-4.25, duck; lowest hanging bit exactly y = 1.3, top about 2.6; nothing may hang lower between the posts | 9.2 wide |
| `ptero` | flyer at head height facing +Z, origin at body centre, span about 2.1, height under 0.8, duck. Optional child nodes with origins at their joints: `wingL`/`wingR` (flapped by the game) or `rotorA`..`rotorD` (spun about Y) | 2.1 x 0.7 x 1.2 |
| `saguaro` | tall and slim, dodge | 1.6 x 3.3 x 0.9 |
| `boulder` | bulky, dodge | 2.1 x 2.6 x 2.0 |
| `wagon` | vehicle or long thing, dodge | 2.0 x 2.7 x 3.4 |
| `slab` | runnable ledge: front edge at origin on the ground, ramp y 0 to 2.1 over z 0..-6, flat top y = 2.1 to z = -26, 2.1 wide, top clearly walkable, eased edges | |

**Scenery**: 8-14 models of your choosing with your own names, designed so the roadside feels like a real, dense, lived-in place. Origins on the ground at centre. Include 2-4 big silhouettes for the far ring, one structure that can span the road once per loop (opening at least 11 wide, 7 high) and tall hero pieces near the road. Buildings facing the road should have their front on +X so `yaw` 0 on the left side and PI on the right side makes them face it; use `put`/`landmark` with chosen yaw. Nothing may overhang |x| < 5.2 except the spanning structure. Nothing visibly floating; buildings need foundations sunk 0.5 m.
**Glow**: colour functions may return a 4th value 0..1 (or use `glow(colour, amount)`): that surface shines by itself (lava, windows, neon). `glowPower` in the sky key scales it, up to about 2.5 for bloom at night.
**Budget**: hazards up to 3000 triangles each (slab, log, ribs 4500), scenery 300-2500 each, far silhouettes up to 3500. GLB under 2.2 MB. `calls` under 90 and `tris` under 450000 in every test picture (shadows included).

**The era file**: name, year range, two sky keys (start and end of the era: make the drift dramatic), land tints, height function, road style (0 dirt, 1 stone slabs, 2 cobbles, 3 asphalt, 4 metal panels; marks 0 flagstones, 1 painted dashes, 2 glowing strips, 3 none), `berm`/`verge` (colour and width of the strip beside the road, e.g. pavement), far ring, `layout(k, kit)` for the twelve 40 m chunks, `crash` lines (short, funny, one per hazard kind). Set `glowPower` in the sky keys. Hazards must stand out from the road by brightness or hue at both ends of the era. `disc2: [azimuth, elevation, angular radius]` adds a second moon. Land beyond |x| 5.4 should start flat for a few metres where buildings stand.
Optional `extra(ctx)` returns `update({ time, dt, dist, u, playerX })` for living details (smoke, birds, flying traffic, banners): few draw calls, no allocation per frame, use `bend()` on materials near the road, add objects to `group` (or `far` for unbent distant things). World z of something at course distance s is `dist - s`; wrap with PERIOD.

**Check**: `node test/era.mjs <id>` renders your era with the real engine (hazards.png shows them on the road; it also takes harness steps, e.g. `node test/era.mjs dino shots/eras/dino "js:shot(40,0)" pic:a "js:(move(-3,2,-2,3,2,-9),shot(60,.3,1))" pic:b`). LOOK at every picture and iterate until it would pass as a polished commercial game. Also check chunk positions all round the loop (dist 0..480).

## Other slices
- **Rules** (src/course.js, src/physics.js, test/game.test.mjs): hazards clear of each rift: nothing solid from 14 m before a rift to 1.9 s of travel after it; no slab may cross one; no solid hazard in the last STRIKE_LEN of the strike era (egg lines and at most one pickup instead). `speedAt` still reaches 34 at 2500 m, then +2 for each completed loop up to 40. Event `{ type: 'era', index, loop, id }` when Pip crosses a rift. G gets `era` = eraAt(dist) kept current without allocating every step. Fairness tests must cover at least 2.5 loops (10500 m).
- **Shell** (src/ui.js, src/style.css, src/index.html, src/audio.js): HUD year counter with the era name (`hud({... , year, era })`; year is a number, negative = BC; print large ones like 66,000,000 BC as "66 MILLION BC"), a big short era title card (`eraCard(name, yearText)`) that never hides the road's centre, and a loop badge from loop 2 on. Loading screen with progress (`loading(0..1)`). `over({..., era, eraName, cause, line })`: show `line` instead of the built-in cause text when given, and how far through time Pip got. Audio: `setEra(id)` gives each of the 7 eras its own original groove (scale, tempo, instruments; synthesised), switching on the next bar; effects `rift` (whoosh through time), `siren`, `missile` (falling whistle), `boom` (deep blast with long tail). `mute` still works.
- **Outfits** (blender/outfits.py -> assets/outfits.glb, src/pip.js): `pip.setOutfit(eraId | null)`: one outfit per era worn on the existing body, visible from behind: dino none; ancient golden headdress and collar; medieval knight's helmet with plume and small cape; frontier cowboy hat and bandana; modern backwards cap and headphones; future glowing visor and light-up backpack fins; dunes hooded desert cloak and goggles. Rigid parts modelled in Pip's rest pose (same space as creatures.glb) and attached to the matching bone at load; capes may use 2-3 jointed parts driven like the tail. Under 3000 triangles each, one shared material supporting glow, casts shadows. They must not clip badly in run, jump, duck and crash; keep the head-top under 0.35 m above Pip's own.
