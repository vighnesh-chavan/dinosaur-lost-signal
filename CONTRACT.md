# Lost Signal: build contract

A three-lane 3D endless runner in the browser, themed on having no internet. **Pip**, a chunky young teal raptor with a backpack radio antenna, runs across a desert looking for signal. Look: stylised, soft sculpted shapes, rich golden-hour light, vertex colours with baked contact shading. Original everything.

Stack: three.js 0.188 (ES modules, `import * as THREE from 'three'`, addons via `three/addons/...`), models made by Blender 5.3 scripts. `node build.mjs` bundles all into one HTML file that must run from `file://` offline: no fetch, no CDN, no web fonts, no external files. GLBs are imported as bytes: `import bytes from '../assets/x.glb'` then `new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')`.

## Space
Metres. Three axes: Y up, runner heads toward **-Z**, runner always sits at z = 0 while the world moves toward +Z. Lanes: -1, 0, 1 at x = lane * 2.3 (`LANE_W = 2.3`). Road is |x| <= 3.9, flat, top at y = 0. An item at course distance `s` is drawn at `z = dist - s`. Blender models face -Y in Blender, which is +Z in three (toward the player/camera). Pip's model faces +Z too, so main.js turns it by PI.

## Blender (`blender/lib.py`, read it, do not edit it)
Scripts start with `import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))` and `from lib import *`. Run: `blender -b --factory-startup --python-exit-code 1 --python blender/<x>.py`. Whole script under about 60 s: while iterating, let args after `--` pick single models. Use `Field` for soft shapes, `box`/`cyl`/`join` for made things, `ao()` last, then `export()`, then `preview()` into shots/ and LOOK at the PNG. Every object: one material, colours in 'Col', transforms applied, origin on the ground at the centre (at s = front edge for `slab`). Rocks: `flat=True`. Animals, cacti, eggs: smooth.

### assets/creatures.glb (blender/creatures.py)
`pip`: one skinned mesh object `pip` + armature. Standing height about 1.75, tail included length about 2.4, under 14k triangles. Its colour attribute is a MASK, not a colour: R = belly amount, G = stripe amount, B = baked shading (`ao(only_blue=True)`). A second skinned mesh `pipgear` on the same armature with true colours: big friendly eyes (white, dark pupil, glint), claws, back spikes, nostrils, brown backpack with straps, thin antenna with a red ball tip, red neck scarf. Player sees it mostly from BEHIND, so tail, spikes, pack must look great.
Bones (Blender coords head -> tail, exact; L is +X, mirror for R):
hips (0,.10,.86)->(0,-.12,.94) root; chest (0,-.12,.94)->(0,-.36,1.10) parent hips; neck (0,-.36,1.10)->(0,-.48,1.36) chest; head (0,-.48,1.36)->(0,-.95,1.46) neck; jaw (0,-.55,1.36)->(0,-.90,1.34) head;
tail1 (0,.10,.86)->(0,.45,.86) hips; tail2 ->(0,.80,.90) tail1; tail3 ->(0,1.12,.98) tail2; tail4 ->(0,1.42,1.08) tail3;
thighL (.19,.08,.80)->(.22,-.14,.50) hips; shinL ->(.22,.14,.25) thighL; footL ->(.22,-.02,.07) shinL; toesL ->(.22,-.26,.05) footL;
armL (.20,-.36,1.02)->(.26,-.44,.86) chest; handL ->(.23,-.60,.82) armL.
`ptero`: node `ptero` (body, crested head, long beak, small feet; origin at body centre) with children `wingL`, `wingR` (origins at shoulders, extend along x) and each has a child `tipL`/`tipR` (origin at the wrist). Total span 2.1, coral/plum colours, readable against sand and sky, under 4k triangles.

### assets/props.glb (blender/props.py): each a top-level mesh node, sizes width x height x depth(z)
Hazards must read instantly at speed. `barrel` two flowering barrel cacti 1.7x0.95x0.9 (jump); `prickly` paddle cactus cluster 1.8x1.05x0.9 (jump); `saguaro` tall armed cactus 1.8x3.4 (dodge); `boulder` 2.1x2.6x2.0 (dodge); `wagon` broken covered wagon 2.0x2.7x3.4 (dodge); `log` petrified log across the whole road 7.8x0.85x0.9 (jump); `ribs` fossil spine beam across the whole road on two stone posts at x = +-4.2, lowest hanging bit at y = 1.3, top about 2.6 (duck); `slab` sandstone ledge 2.1 wide, origin at its front edge on the ground and running toward -Z: ramp from y=0 to y=2.1 over z 0..-6, then flat top at y=2.1 until z=-26, striped strata sides, eased edges, clearly runnable top.
Pickups about 0.6-0.8 tall centred on origin: `egg` golden speckled egg, `magnet`, `shield` (a teal shell crest), `boost` (a radio wave/signal-bars icon, chunky).

### assets/scenery.glb (blender/scenery.py)
`rockA` `rockB` `rockC` (1-3 m), `tuft` dry grass, `agave`, `joshua` tree 4 m, `cactusFar` 3 m saguaro (cheap), `skull` giant fossil skull 2 m, `ribcage` half-buried 3 m, `mast` leaning broken radio mast 9 m, `dish` dead satellite dish 4 m, `sign` wooden post with a crossed-out wifi symbol 2 m, `mesaA` `mesaB` `mesaC` banded mesas 60-90 wide 30-45 high, `arch` natural sandstone arch spanning the road: opening at least 11 wide and 7 high, 14 high overall, 4 deep. Triangle limits: small 600, medium 1800, mesas and arch 4000.

## Simulation (src/course.js, src/physics.js): pure JS, no three, no DOM, deterministic from seed
```js
// course.js
export const LANE_W = 2.3
export const KINDS   // kind -> { act: 'jump'|'duck'|'dodge'|'climb'|'take', wide: bool, w, h, y0, d }  hit box (fair: ~80% of the look)
export function makeCourse(seed) // -> { items, extend(toS), prune(beforeS) }
// item: { id, kind, lane, s, y, len, taken:false }  kind is a props.glb name or 'ptero'. wide items: lane 0. y = base height (pickup centre height).
// physics.js
export const DT = 1 / 120
export function newGame(seed)
// G: { dist, speed, x, y, vy, lane, grounded, duck (s left), coyote, alive, crash:null|kind, score, eggs, combo, mult, t,
//      power: { magnet, shield, boost } seconds left (shield: 0/1), bump (s left of stumble), course, events: [] }
export function step(G, input, dt)   // input: { left, right, jump, duck, duckHeld } one-shot booleans for this step
export function autopilot(G)         // -> input, plays well using only G; used for tests and demo mode
```
Speed 13 to 34 m/s, easing up over about 2500 m. Jump apex 2.3 m, about 0.65 s air; duck in the air = fast fall into a duck; input buffer 0.12 s; coyote 0.08 s. Lane change about 0.18 s, smooth, allowed in the air. Duck 0.65 s, longer while held. Pip box: w .8, standing h 1.6, ducking h .95. Slab: ground follows ramp and top; hitting its side from another lane bumps Pip back to the lane it came from (event 'bump'); landing on top from the air is fine. A bump within 5 s of the last one is a crash. Shield absorbs one crash (event 'shieldbreak', 1.2 s grace). Magnet 8 s pulls eggs from all lanes; boost 10 s doubles score. Score = metres + 10 per egg, times mult. Pteros start after 300 m, wide things after 150 m, slabs after 250 m, first 60 m empty. Mix singles, pairs, wide rows, slab runs with eggs on top, egg lines and egg arcs over jumps, a pickup every 250-400 m. Every row must be survivable from the previous one at that speed. Ptero hovers at y 1.35-2.0 in its lane: duck or dodge.
Events: { type: 'jump'|'land'|'duck'|'lane'|'egg'|'power'|'bump'|'shieldbreak'|'crash'|'milestone', ...details } (`egg` has item, `power` has kind, `milestone` every 500 points). Consumer empties the array.

## World (src/world.js)
```js
export function bend(material)   // patches onBeforeCompile AND keeps any existing patch: after #include <project_vertex>, curves far things down and sideways in view space. Shadow pass must stay unbent. Returns material.
export const bendUniforms        // { bendX: {value}, bendY: {value} } shared by every bent material
export function makeWorld(scene, renderer, scenery /* {name: Mesh} */, { lite }) // -> { update(dist, dayT, dt, playerX), sun, setSeed(seed) }
```
dayT 0..1: 0 golden morning, .3 bright noon, .5 sunset, .7 night with stars, moon and rare meteors, 1 dawn, wraps. Owns sky dome (shader, sun disc, moon, stars, thin clouds), fog matching the horizon, sun/moon directional light with a tight crisp shadow around the player (area z +6..-60), hemisphere light, sandy ground with dunes rising beyond |x| > 5, dirt road with three readable lanes, roadside pebbles, scenery chunks merged with BufferGeometryUtils so each chunk is one draw call and is recycled, distant parallax mesas (not bent), an `arch` every ~500 m. Nothing scenic inside |x| < 5.2 except the arch. No pop-in: things appear inside fog about 220 m out.

## Pip (src/pip.js)
```js
export const SKINS  // [{ id, name, cost, body, belly, stripe }] 5 skins, first is free teal; cost in total eggs
export function makePip(gltfScene) // -> { root, update(dt, pose), setSkin(id), antennaTip: THREE.Object3D }
// pose: { mode: 'idle'|'run'|'air'|'duck'|'crash'|'bump', speed, vy, lean (-1..1 sideways), t (seconds in this mode), pitch (ground slope) }
export function makePtero(gltfScene) // -> { root, update(t) } cloned per call, flapping
```
Model faces +Z. Everything is procedural bone animation with leg IK, blended smoothly between modes (no snaps), squash and stretch on landing, tail and neck follow-through, blinking, bobbing pack. Rotate bones about model axes: local = P^-1 * R * P * rest, P being the parent's rest world rotation.

## Shell (src/index.html, src/style.css, src/ui.js, src/input.js, src/audio.js)
index.html has `<canvas id="view">`, `<style>/*CSS*/</style>` in head and `<script type="module">/*JS*/</script>` last in body.
```js
export function makeUI(on) // on: { play, pause, resume, restart, home, mute, skin(id) } -> { show(screen) 'menu'|'play'|'pause'|'over'|'loading', hud({score, best, eggs, mult, power, speed}), over({score, best, eggs, dist, isBest, cause}), menu({best, bank, skins, owned, skin}), toast(text), flash(), muted(bool) }
export function makeInput(el, onAction) // -> { take() returns the one-shot input object for physics and clears it, clear() }; onAction('confirm'|'pause'|'mute') for menu keys; keys + swipe + tap
export function makeAudio() // -> { unlock(), toggle() -> muted, setMusic('menu'|'run'|'off', intensity 0..1), step(speed), play(name, detail) } names: every physics event type plus 'click', 'start'
```
Everything synthesised with WebAudio: an original upbeat desert groove, sound effects. UI: fits the theme (offline, weak signal), bold, readable, system fonts only, works on phones, respects prefers-reduced-motion. Score zero-padded.

## Main (src/main.js, src/fx.js): owned by the lead
Loop, camera, obstacle pools, particles, post-processing, saves.

## Checking
`node build.mjs <out.html> <entry.js>` bundles a throwaway entry of your own in `shots/<your slice>/`, then `node test/shoot.mjs <out.html> <dir> wait:500 pic:a` takes pictures (page must set `window.ready = true`). build.mjs needs src/index.html and src/style.css; the lead has put placeholder ones there.
