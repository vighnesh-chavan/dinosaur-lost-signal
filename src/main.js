// Lost Signal: ties the simulation, world, characters, interface and sound together.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import creatureBytes from '../assets/creatures.glb';
import propBytes from '../assets/props.glb';
import sceneryBytes from '../assets/scenery.glb';
import outfitBytes from '../assets/outfits.glb';
import raptorBytes from '../assets/dino-raptor.glb';
import raptorClothes from '../assets/outfits-raptor.glb';
import trexBytes from '../assets/dino-trex.glb';
import trexClothes from '../assets/outfits-trex.glb';
import trikeBytes from '../assets/dino-trike.glb';
import trikeClothes from '../assets/outfits-trike.glb';
import stegoBytes from '../assets/dino-stego.glb';
import stegoClothes from '../assets/outfits-stego.glb';
import paraBytes from '../assets/dino-para.glb';
import paraClothes from '../assets/outfits-para.glb';
import dinoBytes from '../assets/era-dino.glb';
import ancientBytes from '../assets/era-ancient.glb';
import medievalBytes from '../assets/era-medieval.glb';
import modernBytes from '../assets/era-modern.glb';
import futureBytes from '../assets/era-future.glb';
import dunesBytes from '../assets/era-dunes.glb';
import dino from './eras/dino.js';
import ancient from './eras/ancient.js';
import medieval from './eras/medieval.js';
import frontier from './eras/frontier.js';
import modern from './eras/modern.js';
import future from './eras/future.js';
import dunes from './eras/dunes.js';
import { LANE_W, KINDS } from './course.js';
import { DT, newGame, step, autopilot } from './physics.js';
import { bend, makeWorld, makeSolid, makeCloth } from './world.js';
import { ERA_LEN, eraAt } from './timeline.js';
import { makeRift, makeStrike } from './moments.js';
import { makeKit, makeRunner, makePtero } from './pip.js';
import { SPECIES, speciesId, SEAT_COLOURS } from './species.js';
import { RACE, target, struck, gridX, startLane } from './race.js';
import { makeBoost, boltShape } from './boost.js';
import { makeRivals } from './rivals.js';
import { makeNet } from './net.js';
import { makeParticles, makeAuras, makePicture } from './fx.js';
import { makeUI } from './ui.js';
import { makeInput } from './input.js';
import { makeAudio } from './audio.js';

const query = new URLSearchParams(location.search), AUTO = query.has('auto');
const LITE = matchMedia('(hover: none) and (pointer: coarse)').matches, CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const PTERO = 1.12, VIEW = 200, TAKE = new Set(Object.keys(KINDS).filter(k => KINDS[k].act === 'take'));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ease = (rate, dt) => 1 - Math.exp(-rate * dt), smooth01 = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- saves
const KEY = 'lost-signal', save = { best: 0, dino: 'pip', name: '' };
try { const old = JSON.parse(localStorage.getItem(KEY) ?? '{}'); save.best = Number(old.best) || 0; save.dino = speciesId(old.dino); save.name = String(old.name ?? '').slice(0, 12); } catch { /* private mode: play without saves */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* same */ } };

// ---------------------------------------------------------------- picture
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, .1, 1500);
const picture = makePicture(renderer, scene, camera, LITE), dust = makeParticles(scene);
let ratio = Math.min(devicePixelRatio, 1.5);

const parse = b => new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
const nodesOf = g => Object.fromEntries(g.scene.children.map(c => [c.name, c])), meshOf = nodes => Object.fromEntries(Object.entries(nodes).map(([n, c]) => [n, c.isMesh ? c : c.getObjectByProperty('isMesh', true)]));
const ERAS = [dino, ancient, medieval, frontier, modern, future, dunes], LAMP = { dino: [0, .1], ancient: [0, .45], medieval: [0, .8], frontier: [0, 0], modern: [.35, .9], future: [.3, .3], dunes: [0, .7] };
// the menu's own controls and the loading bar come first, so something is on screen while the models unpack
const audio = makeAudio(), ui = makeUI(new Proxy({}, { get: (_, k) => (...a) => on[k]?.(...a) })); ui.show('loading');
const breathe = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
const progress = async k => { ui.loading?.(k); await new Promise(r => setTimeout(r)); await breathe(); };
await progress(.02);
const NEW = { raptor: [raptorBytes, raptorClothes], trex: [trexBytes, trexClothes], trike: [trikeBytes, trikeClothes], stego: [stegoBytes, stegoClothes], para: [paraBytes, paraClothes] };
const [creatures, props, scenery, outfits, ...land] = await Promise.all([creatureBytes, propBytes, sceneryBytes, outfitBytes, dinoBytes, ancientBytes, medievalBytes, modernBytes, futureBytes, dunesBytes].map(parse));
await progress(.3);
const kits = { pip: makeKit('pip', creatures.scene, outfits.scene) };
for (const id in NEW) { const [m, c] = await Promise.all(NEW[id].map(parse)); kits[id] = makeKit(id, m.scene, c.scene); }
await progress(.4);
const propNodes = nodesOf(props), eraNodes = ERAS.map(d => (d.id === 'frontier' ? { ...propNodes, ...nodesOf(scenery) } : nodesOf(land[['dino', 'ancient', 'medieval', 'modern', 'future', 'dunes'].indexOf(d.id)])));

const world = makeWorld(scene, renderer, ERAS.map((def, i) => ({ def, models: meshOf(eraNodes[i]) })), { lite: LITE });
await progress(.55);
const rift = makeRift(scene), strike = makeStrike(scene, LITE);
const hero = new THREE.Group(), cast = {}; scene.add(hero);
let pip, blast;                                // your dinosaur, whichever it is, and its boost
function choose(id) {
  const c = cast[id] ??= { runner: makeRunner(kits[id]), boost: makeBoost(hero, id) }; if (pip === c.runner) return;
  if (pip) { pip.root.removeFromParent(); blast.warm(false); } pip = c.runner; blast = c.boost; pip.root.rotation.y = Math.PI; hero.add(pip.root); pip.setOutfit(eraId);
}
let eraId = 'dino'; choose(save.dino);
const auras = makeAuras(hero), rivals = makeRivals(scene, kits, dust);
const lamp = new THREE.PointLight('#ffbe7a', 0, 22, 1.4); lamp.position.set(0, 3, -3.5); hero.add(lamp);

// ---------------------------------------------------------------- course objects, recycled per kind
const solid = makeSolid(), cloth = makeCloth();
const glow = bend(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .3, metalness: .25, emissive: '#ff9a1f', emissiveIntensity: .32 }));
const ruby = bend(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .22, metalness: .1, emissive: '#ff1f45', emissiveIntensity: .45 }));
const volt = bend(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .25, metalness: .1, emissive: '#2aa8ff', emissiveIntensity: .7 }));
function heartShape() {                        // a puffy heart, about .95 m across
  const s = new THREE.Shape(); s.moveTo(0, -.46); s.bezierCurveTo(-.3, -.24, -.45, -.05, -.45, .14); s.bezierCurveTo(-.45, .33, -.32, .42, -.2, .42); s.bezierCurveTo(-.1, .42, -.03, .35, 0, .25);
  s.bezierCurveTo(.03, .35, .1, .42, .2, .42); s.bezierCurveTo(.32, .42, .45, .33, .45, .14); s.bezierCurveTo(.45, -.05, .3, -.24, 0, -.46);
  const g = new THREE.ExtrudeGeometry(s, { depth: .1, bevelEnabled: true, bevelThickness: .12, bevelSize: .1, bevelOffset: -.07, bevelSegments: 5, curveSegments: 10 }); g.translate(0, 0, -.05);
  const n = g.attributes.position.count, c = new Float32Array(n * 3), lo = new THREE.Color('#d3123c'), hi = new THREE.Color('#ff7288'), at = new THREE.Color();
  for (let i = 0; i < n; i++) at.copy(lo).lerp(hi, clamp(g.attributes.position.getY(i) + .5, 0, 1)).toArray(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
const models = { ...meshOf(propNodes), life: { geometry: heartShape(), material: ruby }, dash: { geometry: boltShape(), material: null } }, spare = new Map(), live = new Map(), HAZARDS = Object.keys(KINDS).filter(k => !TAKE.has(k));
function flyer(node) {                         // wings flap, rotors spin
  const wings = ['L', 'R'].map(s => node.getObjectByName('wing' + s)), rotors = ['A', 'B', 'C', 'D'].map(s => node.getObjectByName('rotor' + s)).filter(Boolean), base = node.position.y;
  return t => { const f = Math.sin(t * 10.5); if (wings[0]) wings[0].rotation.z = f * .55 + .1; if (wings[1]) wings[1].rotation.z = -f * .55 - .1; for (const r of rotors) r.rotation.y = t * 38; node.position.y = base - (wings[0] ? f * .07 : Math.sin(t * 3) * .05); };
}
function borrow(kind, era) {
  const key = TAKE.has(kind) ? kind : era + kind, free = spare.get(key); if (free?.length) { const o = free.pop(); o.root.visible = true; return o; }
  let o;
  if (TAKE.has(kind)) { const m = new THREE.Mesh(models[kind].geometry, kind === 'life' ? ruby : kind === 'dash' ? volt : glow); m.castShadow = true; o = { root: m }; }
  else if (kind === 'ptero' && !eraNodes[era].ptero) { o = makePtero(creatures.scene); o.root.traverse(m => { if (m.isMesh) { m.castShadow = true; m.material.emissive?.set('#ff4a30'); m.material.emissiveIntensity = .3; } }); o.root.scale.setScalar(PTERO); }
  else { const node = eraNodes[era][kind].clone(true), root = new THREE.Group(); node.position.set(0, 0, 0); root.add(node); root.traverse(m => { if (m.isMesh) { m.material = kind === 'ptero' ? cloth : solid; m.castShadow = m.receiveShadow = true; } }); o = { root }; if (kind === 'ptero') { o.update = flyer(node); root.scale.setScalar(PTERO); } }
  o.root.traverse(m => { m.frustumCulled = false; }); o.kind = kind; o.key = key; scene.add(o.root); return o;     // bending moves things outside their boxes
}
function giveBack(id) { const o = live.get(id); o.root.visible = false; (spare.get(o.key) ?? spare.set(o.key, []).get(o.key)).push(o); live.delete(id); }
const clearCourse = () => { for (const id of [...live.keys()]) giveBack(id); };   // ids restart with every course
const seen = new Set();
function drawCourse(dist, x, y, t, now) {
  seen.clear(); const from = now.start, to = now.start + ERA_LEN;                   // what lies past the rift stays unseen until Pip is through
  for (const it of G.course.items) {
    const z = dist - it.s; if (z > 9 + (it.len || 0) || z < -VIEW || it.taken || it.s < from || it.s >= to) continue;
    seen.add(it.id); let o = live.get(it.id); if (!o) { o = borrow(it.kind, now.index); live.set(it.id, o); o.root.position.set(it.lane * LANE_W, it.y, z); }
    const p = o.root.position; p.z = z;
    if (TAKE.has(it.kind)) {
      const pull = it.kind === 'egg' && G.power.magnet > 0 ? clamp((z + 12) / 10.8, 0, 1) ** 2 : 0;
      p.x = lerp(it.lane * LANE_W, x, pull); p.y = lerp(it.y + Math.sin(t * 3 + it.s) * .08, y + .9, pull); o.root.rotation.y = t * 2.4 + it.s * .3;
    } else { p.x = it.lane * LANE_W; p.y = it.y; if (o.update) o.update(t + it.id * .37); }
  }
  for (const id of live.keys()) if (!seen.has(id)) giveBack(id);
}

// ---------------------------------------------------------------- game state
let G = newGame(1), mode = 'menu', modeT = 0, clock = 0, acc = 0, prev = { dist: 0, x: 0, y: 0 }, shake = 0, hit = 0, slow = 1, stride = 0, pose = { mode: 'idle', t: 0 }, blink = 0;
const input = makeInput(canvas, act => {
  if (act === 'mute') return on.mute();
  if (act === 'pause') return mode === 'play' ? on.pause() : mode === 'pause' ? on.resume() : undefined;
  if (act === 'confirm') { if (mode === 'menu') on.play(); else if (mode === 'pause') on.resume(); else if (mode === 'over' && modeT > .5) on.restart(); }
});
const on = {
  play() { begin(); }, restart() { begin(); },
  pause() { if (mode !== 'play' || race) return; setMode('pause'); ui.show('pause'); audio.setMusic('off', 0); },
  resume() { if (mode !== 'pause') return; input.clear(); setMode('play'); ui.show('play'); audio.unlock(); },
  home() { race = null; rivals.clear(); clearCourse(); G = newGame(1); prev = { dist: 0, x: 0, y: 0 }; lastDist = 0; enterEra(eraAt(0), false); setMode('menu'); showMenu(); audio.play('click'); audio.setMusic('menu', .3); },
  mute() { audio.unlock(); ui.muted(audio.toggle()); },
  dino(id) { id = speciesId(id); audio.unlock(); audio.play('click'); save.dino = id; store(); choose(id); if (mode === 'menu') showMenu(); else if (mode === 'friends') showFriends(); if (net?.room) net.dino(id); },
  // ---- races
  friends() { audio.unlock(); audio.play('click'); setMode('friends'); showFriends(); ui.show('friends'); },
  create(name) { enter(name, () => net.create({ name: save.name, dino: save.dino })); },
  join(code, name) { enter(name, () => net.join({ code, name: save.name, dino: save.dino })); },
  start() { net?.start(); }, again() { net?.start(); },
  room() { if (!net?.room) return on.home(); on.home(); setMode('room'); showRoom(); ui.show('room'); },
  leave() { net?.leave(); busy = false; if (location.search.includes('room=')) history.replaceState(null, '', location.pathname); on.home(); },
  dash() { input.press('dash'); }, attack() { input.press('attack'); },
};
const setMode = m => { mode = m; modeT = 0; };
function showMenu() { ui.menu({ best: save.best, dinos: SPECIES, dino: save.dino }); ui.show('menu'); }
function begin() {
  const seed = +(query.get('seed') ?? (Math.random() * 1e9 | 0)); clearCourse(); G = newGame(seed); world.setSeed(seed); G.dist = START; prev = { dist: START, x: 0, y: 0 }; lastDist = START; enterEra(eraAt(START), false);
  newTally(); acc = 0; slow = 1; hit = 0; shake = 0; input.clear(); setMode('play'); ui.show('play'); audio.unlock(); audio.play('start');
}
// ---------------------------------------------------------------- races with friends
let race = null, busy = false, code = (query.get('room') ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4), board = [];
const net = location.protocol === 'file:' ? null : makeNet({ url: `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`, on: (kind, d) => HEAR[kind]?.(d) });
const showFriends = error => ui.friends({ name: save.name, code, dinos: SPECIES, dino: save.dino, busy, error, offline: !net });
// a host on localhost invites phones by this computer's address on the network
let origin = location.origin; if (net && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) fetch('/address').then(r => (r.ok ? r.json() : null)).then(a => { if (a?.origin) { origin = a.origin; if (net.room && mode === 'room') showRoom(); } }).catch(() => {});
const showRoom = () => { const r = net.room; ui.room({ ...r, link: `${origin}${location.pathname}?room=${r.code}`, dinos: SPECIES, dino: save.dino }); };
const nameOf = id => race?.players.find(p => p.id === id)?.name ?? 'Somebody';
function enter(name, go) { if (!net || busy) return; save.name = String(name ?? '').trim().slice(0, 12); store(); audio.unlock(); busy = true; showFriends(); go(); }
const HEAR = {
  room(r) { busy = false; if (!r) return; code = r.code; showRoom(); if (mode === 'friends') { setMode('room'); ui.show('room'); audio.play('click'); } },
  error(e) { busy = false; if (mode === 'friends') showFriends(e.text); else ui.toast(e.text); },
  go(d) { beginRace(d); },
  hit({ by, to }) {
    if (!race) return;
    if (to === race.me.id) { if (struck(G, by)) ui.toast(`${nameOf(by)} got you!`); }
    else if (by === race.me.id) { tally.landed++; audio.play('landed'); shake = Math.max(shake, .35); ui.toast(`You hit ${nameOf(to)}!`); }
    const a = rivals.actors.get(to); if (a) dust.sparkle(a.root.position.x, a.root.position.y + 1.2, a.root.position.z, '#fff1c4', 22);
  },
  finished(f) { const news = !board.some(b => b.id === f.id); board = board.filter(b => b.id !== f.id).concat(f); if (news && mode === 'play' && race && f.id !== race.me.id) ui.toast(`${nameOf(f.id)} is home`); },
  over(d) { if (!race) return; race.over = true; race.board = d.board; if (mode === 'play') toPodium(); else showPodium(); },
  lost() { ui.toast('Connection lost, trying again'); }, back() { ui.toast('Back online'); },
  closed(e) { busy = false; if (mode === 'menu') return; on.home(); on.friends(); showFriends(e?.text ?? 'The room has closed.'); },
};
function beginRace({ seed, goAt, players }) {
  const me = players.find(p => p.id === net.room.you); if (!me) return;
  clearCourse(); G = newGame(seed, { race: true }); world.setSeed(seed); G.lane = startLane(me.seat); G.x = G.lane * LANE_W; board = [];
  race = { goAt, players, me, t: net.time() - goAt, sim: 0, side: 1, count: null, over: false, board: null };
  prev = { dist: 0, x: G.x, y: 0 }; lastDist = 0; choose(me.dino); rivals.set(players.filter(p => p !== me), 'dino'); enterEra(eraAt(0), false);
  newTally(); acc = 0; slow = 1; hit = 0; shake = 0; input.clear(); setMode('play'); ui.show('race'); audio.unlock();
}
function toPodium() { setMode('podium'); showPodium(); ui.show('podium'); }
function showPodium() {
  const list = race.board ?? race.players.map(p => { const r = net.rivals().find(q => q.id === p.id), f = board.find(b => b.id === p.id); return { ...p, place: f?.place ?? null, time: f?.time ?? null, card: p === race.me ? myCard() : f?.card ?? null, dist: p === race.me ? G.dist : r?.dist ?? 0, left: !!r?.left }; })
    .sort((a, b) => (a.time ?? 1e9) - (b.time ?? 1e9) || b.dist - a.dist);
  ui.podium({ board: list, you: race.me.id, host: net.room?.host, over: race.over });
}
/** the race clock: runs with the frames, and is gently kept on the server's time */
function raceClock(dt) {
  const real = net.time() - race.goAt, off = real - race.t - dt; race.t = Math.abs(off) > .25 ? real : race.t + dt + off * Math.min(1, dt * 1.5);
  const n = race.t < 0 ? Math.ceil(-race.t) : race.t < .8 ? 0 : null;
  if (n !== race.count && (n === null || n <= 3)) { race.count = n; ui.countdown(n); if (n !== null) audio.play(n ? 'count' : 'go'); }
}
function raceSim() {
  if (race.t - race.sim > .5) race.sim = race.t - DT;                 // the page was asleep: that time is lost, like standing still
  while (race.sim + DT <= race.t) {
    prev = { dist: G.dist, x: G.x, y: G.y }; race.sim += DT;
    const i = AUTO ? { ...autopilot(G), attack: !!inReach() } : input.take(); step(G, i, DT);
    for (const e of G.events) { react(e); if (e.type === 'finish') { net.card(myCard()); net.finish(race.sim); } if (e.type === 'attack') strikeOut(); } G.events.length = 0;
  }
  acc = clamp(race.t - race.sim, 0, DT);
}
const inReach = () => (G.race.done === null && !G.race.down ? target(G, net.rivals()) : null);
function strikeOut() { const t = inReach(); if (t) { race.side = Math.sign(t.x - G.x) || (G.x > 0 ? -1 : 1); net.attack(t.id); } else race.side = G.x > .5 ? -1 : 1; }
const state = {};
function raceFrame(dt, dist, x, y, want, E, scroll) {
  const all = net.rivals(), r = G.race; let place = 1, of = 1, lead = 0;
  for (const o of all) { if (o.left) continue; of++; lead = Math.max(lead, o.dist); if (o.done || o.dist > G.dist) if (r.done === null) place++; }
  r.gap = Math.min(lead, r.finish) - G.dist; if (r.done !== null) place = board.find(b => b.id === race.me.id)?.place ?? place;
  if (r.done === null) race.place = place; else place = board.find(b => b.id === race.me.id)?.place ?? race.place;
  Object.assign(state, { dist: G.dist, speed: G.speed, x: G.x, y: G.y, vy: G.vy, lane: G.lane, mode: want, dash: r.dash, attack: r.attack, side: race.side, grace: r.done === null ? G.grace : 0, lives: G.lives }); net.send(state); if (clock - (race.told ?? 0) > 2) { race.told = clock; net.card(myCard()); }
  rivals.update(dt, clock, { dist, x }, all, race.t < 1.4 ? 1 - smooth01(race.t / 1.4) : 0, E.start, E.start + ERA_LEN, camera, scroll);
  if (mode === 'play') {
    const runners = all.filter(o => !o.left).map(o => ({ id: o.id, name: o.name, seat: o.seat, you: false, dist: o.dist, done: !!o.done, left: false })); runners.push({ id: race.me.id, name: race.me.name, seat: race.me.seat, you: true, dist: G.dist, done: r.done !== null, left: false });
    ui.race({ place, of, time: r.done === null ? Math.max(0, race.t) : r.done, meter: r.meter, dash: r.dash, attack: 1 - r.cool / RACE.cool, near: !r.cool && !!inReach(), lives: G.lives, streak: G.combo, speed: race.t < 0 ? 0 : G.speed, down: r.down, power: G.power, finish: r.finish, runners });
    if (r.done !== null && G.t - r.done > 3) toPodium();
  } else if (mode === 'podium' && !race.over && clock - (race.shown ?? 0) > .5) { race.shown = clock; showPodium(); }
}
function finish() {
  const score = Math.floor(G.score), isBest = score > save.best; save.best = Math.max(save.best, score); store();
  setMode('over'); ui.over({ score, best: save.best, eggs: G.eggs, dist: Math.floor(G.dist), isBest, cause: G.crash, line: ERAS[eraNow.index].crash?.[G.crash], era: eraNow.id, eraName: ERAS[eraNow.index].name, year: yearAt(eraNow), loop: eraNow.loop, secs: G.t, top: tally.top, boosts: tally.boosts, smashed: tally.smashed }); ui.show('over'); audio.setMusic('menu', .15);
}
const START = +(query.get('from') ?? 0), white = new THREE.Color('#fff'), tint = new THREE.Color();
// what the score card counts: boosts, hits landed, hits taken, knockouts, hazards smashed, top speed (km/h)
let tally = {}; const newTally = () => { tally = { boosts: 0, landed: 0, taken: 0, outs: 0, smashed: 0, top: 0 }; }; newTally();
const myCard = () => [G.eggs, tally.boosts, tally.landed, tally.taken, tally.outs, Math.round(tally.top)];
const tail = () => G.race ?? G.tail;
const RIFT = { dino: ['#5dff8a', '#ff7a2a'], ancient: ['#ffc23a', '#19b7b0'], medieval: ['#6aa8ff', '#e0455a'], frontier: ['#ff9a4a', '#c23a6a'], modern: ['#ff4fc8', '#3a7bff'], future: ['#3af0ff', '#a04aff'], dunes: ['#ff8a2a', '#5a35c8'] };
let eraNow = eraAt(0), riftT = 9;
const yearAt = E => { const d = ERAS[E.index]; return Math.round(lerp(d.from, d.to, E.u)); };
const yearText = y => (y <= -1e6 ? `${Math.round(-y / 1e6)} million BC` : y < 0 ? `${Math.round(-y).toLocaleString('en-US')} BC` : `${y >= 10000 ? Math.round(y).toLocaleString('en-US') : Math.round(y)}`);
function enterEra(E, show) {
  eraNow = E; const d = ERAS[E.index], next = ERAS[(E.index + 1) % ERAS.length]; clearCourse(); world.setEra(E.index); eraId = d.id; pip.setOutfit(d.id); rivals.outfit(d.id); audio.setEra?.(d.id);
  rift.colours(...RIFT[next.id]);
  if (show) { riftT = 0; shake = Math.max(shake, .5); audio.play('rift'); tint.set(d.sky[0].hor).lerp(white, .55); ui.eraCard?.(d.name, yearText(d.from)); }
}
function react(e) {
  if (e.type === 'era') return;
  if (e.type === 'dash') tally.boosts++; if (e.type === 'lifelost' || e.type === 'struck') tally.taken++; if (e.type === 'downed') { tally.taken++; tally.outs++; }
  if (e.type === 'smash') { tally.smashed++; audio.play('landed'); shake = Math.max(shake, .45); dust.burst(e.item.lane * LANE_W, G.y + .6, -1.5); dust.sparkle(e.item.lane * LANE_W, G.y + 1.2, -1.5, '#ffd34a', 16); return; }
  if (e.type === 'dashready' && !race && !tally.boosts && !tally.hinted) { tally.hinted = true; ui.toast(LITE ? 'Boost ready!' : 'Boost ready: press Shift'); }
  audio.play(e.type, e.type === 'dash' || e.type === 'attack' ? { dino: pip.id } : e);
  if (e.type === 'dash') { shake = Math.max(shake, .35); dust.dust(G.x, G.y, .6, 22, 2.2); }
  if (e.type === 'attack') dust.dust(G.x, G.y, 0, 8, 1.4);
  if (e.type === 'struck') { shake = .7; hit = .5; dust.burst(G.x, G.y, -.3); }
  if (e.type === 'downed') { shake = 1; hit = 1; dust.burst(G.x, G.y, -.5); ui.flash(); }
  if (e.type === 'back') dust.sparkle(G.x, G.y + 1, 0, '#8df07a', 30);
  if (e.type === 'finish') { shake = .4; for (const c of SEAT_COLOURS) dust.sparkle(G.x + (Math.random() - .5) * 3, G.y + 2, -1, c, 14); }
  if (e.type === 'jump') dust.dust(G.x, G.y, .2, 7, 1.2);
  if (e.type === 'land') { dust.dust(G.x, G.y, 0, 13, 1.7); shake = Math.max(shake, .1); }
  if (e.type === 'egg') dust.sparkle(G.x, G.y + 1, -.6, '#ffd34a', 9);
  if (e.type === 'power') { dust.sparkle(G.x, G.y + 1, -.6, e.kind === 'life' ? '#ff5f7d' : '#5ff5dc', 26); if (riftT > 2.6 && strike.state.p < 0) ui.toast({ magnet: 'Egg magnet', shield: 'Shield up', boost: 'Double score', dash: 'Boost charge', life: e.full ? 'Lives full: +250' : 'Extra life' }[e.kind] ?? 'Power up'); }
  if (e.type === 'bump') { shake = .45; hit = .6; dust.dust(G.x, G.y + .6, -.4, 12, 1.6); }
  if (e.type === 'shieldbreak') { shake = .5; ui.flash(); dust.sparkle(G.x, G.y + 1, -.5, '#5ff5dc', 40); }
  if (e.type === 'lifelost') { shake = .8; hit = .9; dust.burst(G.x, G.y, -.5); ui.flash(); if (riftT > 2.6 && strike.state.p < 0) ui.toast(e.left === 1 ? 'Last life' : `${e.left} lives left`); }
  if (e.type === 'milestone' && !race && Math.floor(G.score / 500) % 2 === 0 && riftT > 3.5 && strike.state.p < -.2) ui.toast(`${e.score ?? Math.floor(G.score / 500) * 500} points`);
  if (e.type === 'crash') { shake = 1; hit = 1; slow = .3; dust.burst(G.x, G.y, -.5); ui.flash(); }
}

// ---------------------------------------------------------------- loop
const eye = new THREE.Vector3(2.6, 1.7, -4.6), aim = new THREE.Vector3(0, 1.1, 0), wantEye = new THREE.Vector3(), wantAim = new THREE.Vector3();
let camY = 0;
function simulate(dt) {
  if (race) { raceClock(dt); raceSim(); return; }
  if (mode !== 'play' || !G.alive) return;
  acc = Math.min(acc + dt, .1);
  while (acc >= DT && G.alive) {
    prev = { dist: G.dist, x: G.x, y: G.y }; step(G, AUTO ? { ...autopilot(G), dash: true } : input.take(), DT); acc -= DT;
    for (const e of G.events) react(e); G.events.length = 0;
  }
  G.course.prune?.(G.dist - 40);
}
function frame(dt) {
  clock += dt; modeT += dt;
  const still = mode === 'pause'; if (still) dt = 0;
  slow += (1 - slow) * ease(1.6, dt); const wasDist = lastDist; simulate(dt * (G.alive ? 1 : slow));
  const k = G.alive && (mode === 'play' || mode === 'pause' || race) ? acc / DT : 1, dist = lerp(prev.dist, G.dist, k), y = lerp(prev.y, G.y, k);
  let x = lerp(prev.x, G.x, k); const line = race && race.t < 1.4 ? 1 - smooth01(race.t / 1.4) : 0; if (line) x += (gridX(race.me.seat) - x) * line;      // from the starting line into the lane
  tally.top = Math.max(tally.top, G.speed * 3.6);
  const scroll = Math.max(0, dist - wasDist); lastDist = dist;
  if (mode === 'play' && !G.alive && !crashT) crashT = clock; if (G.alive) crashT = 0;
  if (crashT && mode === 'play' && clock - crashT > 1.25) finish();

  // Pip
  const early = race && race.t < 0, want = mode === 'menu' || mode === 'friends' || mode === 'room' || early ? 'idle' : race?.sim && G.race.done !== null && G.speed < 5 ? 'cheer' : !G.alive || G.race?.down > 0 ? 'crash' : G.bump > 0 ? 'bump' : G.duck > 0 && G.grounded ? 'duck' : !G.grounded ? 'air' : 'run';
  if (want !== pose.mode) pose = { mode: want, t: 0 }; else pose.t += dt * (want === 'crash' ? Math.max(slow, .55) : 1);
  const lean = clamp((G.lane * LANE_W - x) / LANE_W, -1, 1), climb = G.grounded && scroll > .001 && y > .01 && y < 2.09 ? Math.atan2(6 * .35, 6) : 0;
  hero.position.set(x, y, 0); pip.root.visible = !(G.alive && G.grace > .15 && mode === 'play' && !(G.race && G.race.done !== null) && Math.sin(G.grace * (CALM ? 16 : 38)) > .35);   // blinks while nothing can hurt Pip
  pip.update(dt, { ...pose, speed: G.speed, vy: G.vy, lean, pitch: y > prevY + 1e-5 ? climb : 0, dash: tail().dash, attack: (G.race?.attack ?? 0) / RACE.attack, side: race?.side }); prevY = y;
  const tip = blast.update(dt, clock, tail().dash > 0, pip); if (tip && tail().dash > 0 && Math.random() < dt * 45) dust.sparkle(tip.x, tip.y, tip.z, blast.tone[0], 2);
  blast.attack(G.race?.attack > 0 ? 1 - G.race.attack / RACE.attack : -1, race?.side ?? 1);
  auras.update(clock, dt, G.power);
  if (want === 'run' && scroll) { stride += scroll; const len = Math.max(1.5 + G.speed * .04, G.speed / 8.6); if (stride > len) { stride = 0; audio.step(G.speed); dust.dust(x, y, .3, 2, .7 + G.speed * .02); } }
  if (scroll && Math.random() < dt * 40) dust.mote(G.speed);

  // world
  const E = eraAt(dist); if (E.start !== eraNow.start) enterEra(E, true); eraNow = E;
  const [l0, l1] = LAMP[E.id]; lamp.intensity = 26 * lerp(l0, l1, E.u); glow.emissiveIntensity = .3 + .5 * lerp(l0, l1, E.u);
  riftT += dt; const boom = strike.update(dist, dt, clock, world.fog.color); if (boom.cue && mode === 'play') audio.play(boom.cue);
  world.update(dist, E.u, dt, x); drawCourse(dist, x, y, clock, E); dust.update(dt, scroll);
  const toRift = dist - (E.start + ERA_LEN); rift.update(toRift, clock);
  if (boom.glow) { world.hemi.intensity += boom.glow * 2.2; world.sun.intensity *= 1 - .6 * boom.glow; }
  if (G.alive) shake = Math.max(shake, boom.shake);
  const leap = Math.exp(-riftT * 4.5), pullIn = mode === 'play' ? Math.max(0, 1 + toRift / 26) ** 2 : 0, soft = CALM ? .35 : 1;
  picture.flash(Math.min(1, Math.max(leap * .95, boom.flash) * soft), CALM ? 0 : Math.min(1, pullIn + leap) * .8, boom.flash > leap ? white : tint);

  if (race) raceFrame(dt, dist, x, y, want, E, scroll);

  // camera
  const wide = camera.aspect < 1 ? 1.45 : 1, fast = clamp((G.speed - 13) / 21, 0, 1.25), standing = mode === 'menu' || mode === 'friends' || mode === 'room';
  if (standing) { const a = Math.sin(clock * .25) * .35 + .55; wantEye.set(Math.sin(a) * 4.7 * wide, 1.75, -Math.cos(a) * 4.7 * wide); wantAim.set(0, camera.aspect < 1 ? .75 : .95, 0); if (mode !== 'menu' && camera.aspect > 1.2) wantAim.x -= mode === 'room' ? 3.7 : 3.1; }     // the dinosaur stands beside the card
  else {
    camY += (y * (G.grounded ? .85 : .4) - camY) * ease(6, dt);
    wantEye.set(x * .72, 3.55 + camY + (wide - 1) * 1.8, (6.1 + fast * .5) * wide); wantAim.set(x * .8, 1.35 + camY * .9, -7);
    if (!G.alive) { wantEye.set(x * .8 + 2.4, 2.3 + y, 4.6 * wide); wantAim.set(x, .8 + y, -.4); }
    if (mode === 'podium') { const a = Math.sin(clock * .3) * .5 + .3; wantEye.set(x + Math.sin(a) * 5 * wide, 1.9, -Math.cos(a) * 5 * wide); wantAim.set(x, 1.15, 0); }
  }
  const rate = standing || mode === 'podium' ? 2.2 : modeT < 1.3 && G.dist < 40 ? 4.5 : G.alive ? 11 : 3.2;
  eye.lerp(wantEye, ease(rate, dt)); aim.lerp(wantAim, ease(rate, dt)); camera.position.copy(eye);
  shake = Math.max(0, shake - dt * 2.2); hit = Math.max(0, hit - dt * 1.4);
  if (!CALM) { const s = shake * shake * .35; camera.position.x += Math.sin(clock * 71) * s; camera.position.y += Math.sin(clock * 93) * s; }
  camera.lookAt(aim); if (!CALM && G.alive && mode === 'play') camera.rotateZ(-lean * .035);
  const fov = (camera.aspect < 1 ? 66 : 58) + (mode === 'play' && G.alive ? fast * 15 : 0);
  if (Math.abs(fov - camera.fov) > .02) { camera.fov += (fov - camera.fov) * ease(3, dt); camera.updateProjectionMatrix(); dust.resize(canvas.height, camera.fov); }
  picture.set(mode === 'play' && G.alive && !CALM ? .02 + fast * .06 : 0, hit); camera.updateMatrixWorld(); world.air(camera); picture.scene(world.wet, world.puddles, sunrays.copy(world.skyU.glow.value).multiplyScalar(.42), world.rays, world.fog.color, world.skyU.mid.value); picture.render();

  if (race) audio.setMusic('run', clamp((G.speed - 13) / 30, 0, 1));
  else if (mode === 'play') { ui.hud({ tail: G.tail, score: Math.floor(G.score), best: save.best, eggs: G.eggs, mult: G.mult, power: G.power, lives: G.lives, speed: G.speed, year: yearAt(E), era: ERAS[E.index].name, eraId: E.id, loop: E.loop }); audio.setMusic(G.alive ? 'run' : 'off', fast); }
}
const sunrays = new THREE.Color();
let lastDist = 0, crashT = 0, prevY = 0;

function resize() {
  const w = innerWidth, h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); picture.resize(w, h, ratio);
  camera.aspect = w / h; camera.updateProjectionMatrix(); dust.resize(canvas.height, camera.fov);
}
addEventListener('resize', resize); resize();
document.addEventListener('visibilitychange', () => { if (document.hidden) on.pause(); });

let last = performance.now(), costs = [], settled = 0, level = 2;
function tick(now) {
  requestAnimationFrame(tick); if (now - last < 10) return;       // an even 60 on 120 Hz screens, rather than a mix of 120 and 60
  const gap = (now - last) / 1000; last = now; frame(Math.min(gap, .05));
  if (gap < .2 && ++settled > 60) costs.push(gap);                 // a machine that struggles loses the lens effects, then the grass, then resolution
  if (costs.length === 90) { const mid = costs.sort((a, b) => a - b)[45]; costs = [];
    if (mid > .019) { if (level === 2 && !LITE) { level = 1; picture.quality(false); } else if (level > 0 && !LITE) { level = 0; world.grass(false); } else if (ratio > .75) { ratio = Math.max(.75, ratio * .82); resize(); } } }
}
// draw every era and hazard once now, so nothing has to be built or uploaded in the middle of a run
pip.root.updateMatrixWorld(true);
for (let i = 0; i < ERAS.length; i++) {
  world.setEra(i); rift.update(-60, 0); strike.warm(i === 5);
  for (const k of [...HAZARDS, ...(i ? [] : TAKE)]) { const pair = [borrow(k, i), borrow(k, i)]; pair.forEach((o, n) => { o.root.position.set(0, 0, -20); live.set(`warm${k}${n}`, o); }); }
  if (i < 2) rivals.warm(!i);
  world.update(i * 40, 0); renderer.setRenderTarget(null); picture.render(); clearCourse(); await progress(.6 + .4 * (i + 1) / ERAS.length);
}
strike.warm(false); enterEra(eraAt(0), false); last = performance.now(); showMenu(); if (code) { setMode('friends'); showFriends(); ui.show('friends'); } frame(0); requestAnimationFrame(tick);
window.game = { ui, drawn: () => [...live].map(([id, o]) => ({ id, kind: o.kind, x: o.root.position.x, z: o.root.position.z, visible: o.root.visible })), get G() { return G; }, get mode() { return mode; }, get era() { return eraNow; }, world, strike, picture, get ratio() { return ratio; }, get level() { return level; }, renderer, camera, on, scene, frame, simulate, save, net, rivals, choose, get race() { return race; }, get runner() { return pip; } };
window.ready = true;
