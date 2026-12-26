// Lost Signal: ties the simulation, world, characters, interface and sound together.
import * as THREE from 'three';
import dino from './eras/dino.js';
import ancient from './eras/ancient.js';
import medieval from './eras/medieval.js';
import frontier from './eras/frontier.js';
import modern from './eras/modern.js';
import future from './eras/future.js';
import dunes from './eras/dunes.js';
import { LANE_W } from './course.js';
import { DT, newGame, step, autopilot } from './physics.js';
import { makeWorld } from './world.js';
import { ERA_LEN, eraAt } from './timeline.js';
import { makeRift, makeStrike } from './moments.js';
import { makeKit, makeRunner } from './pip.js';
import { SPECIES, speciesId, SEAT_COLOURS } from './species.js';
import { RACE, target, struck, gridX, startLane } from './race.js';
import { makeBoost } from './boost.js';
import { makeRivals } from './rivals.js';
import { makeNet } from './net.js';
import { makeParticles, makeAuras, makePicture } from './fx.js';
import { makeUI } from './ui.js';
import { makeInput } from './input.js';
import { makeAudio } from './audio.js';
import { DINO, LAND, PTERO, load, forget, whenSlow, nodesOf, meshOf } from './assets.js';
import { makeObjects } from './objects.js';
import { makeEye } from './eye.js';
import { makeQuality, choiceOf } from './quality.js';

const query = new URLSearchParams(location.search), AUTO = query.has('auto');
const LITE = matchMedia('(hover: none) and (pointer: coarse)').matches, CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ease = (rate, dt) => 1 - Math.exp(-rate * dt), smooth01 = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- saves
const KEY = 'lost-signal', save = { best: 0, dino: 'pip', name: '', quality: 'auto' };
try { const old = JSON.parse(localStorage.getItem(KEY) ?? '{}'); save.best = Number(old.best) || 0; save.dino = speciesId(old.dino); save.name = String(old.name ?? '').slice(0, 12); save.quality = choiceOf(old.quality); } catch { /* private mode: play without saves */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* same */ } };

// ---------------------------------------------------------------- picture
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, .1, 1500);
const picture = makePicture(renderer, scene, camera, LITE), dust = makeParticles(scene);
let ratio = Math.min(devicePixelRatio, 1.5);

const ERAS = [dino, ancient, medieval, frontier, modern, future, dunes], LAMP = { dino: [0, .1], ancient: [0, .45], medieval: [0, .8], frontier: [0, 0], modern: [.35, .9], future: [.3, .3], dunes: [0, .7] };
// the menu's own controls and the loading bar come first, so something is on screen while the models unpack
const audio = makeAudio(), ui = makeUI(new Proxy({}, { get: (_, k) => (...a) => on[k]?.(...a) })); ui.show('loading');
const breathe = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
const progress = async k => { ui.loading?.(k); await new Promise(r => setTimeout(r)); await breathe(); };
whenSlow(() => ui.toast('Slow connection, still trying')); await progress(.02);
const kits = {}, eraNodes = [];
const loadKit = async id => { const [m, c] = await Promise.all(DINO[id].map(load)); kits[id] ??= makeKit(id, m.scene, c.scene); };
const loadLand = async i => { eraNodes[i] = Object.assign({}, ...(await Promise.all(LAND[i].map(load))).map(nodesOf)); };
// first only what the menu shows: your dinosaur and the first era. The rest follows behind the menu, at the end of this file.
await Promise.all([loadKit(save.dino).then(() => progress(.3)), loadLand(0)]);
await progress(.4);
const world = makeWorld(scene, renderer, [{ def: ERAS[0], models: meshOf(eraNodes[0]) }], { lite: LITE });
await progress(.7);
const rift = makeRift(scene), strike = makeStrike(scene, LITE);
const hero = new THREE.Group(), cast = {}; scene.add(hero);
let pip, blast;                                // your dinosaur, whichever it is, and its boost
function choose(id) {
  const c = cast[id] ??= { runner: makeRunner(kits[id]), boost: makeBoost(hero, id) }; if (pip === c.runner) return;
  if (pip) { pip.root.removeFromParent(); blast.warm(false); } pip = c.runner; blast = c.boost; pip.root.rotation.y = Math.PI; hero.add(pip.root); pip.setOutfit(eraId);
}
let eraId = 'dino'; choose(save.dino);
const eye = makeEye(camera, CALM), auras = makeAuras(hero), rivals = makeRivals(scene, kits, dust);
const objects = makeObjects(scene, eraNodes), lamp = new THREE.PointLight('#ffbe7a', 0, 22, 1.4); lamp.position.set(0, 3, -3.5); hero.add(lamp);

// ---------------------------------------------------------------- game state
let G = newGame(1), mode = 'menu', modeT = 0, clock = 0, acc = 0, prev = { dist: 0, x: 0, y: 0 }, shake = 0, hit = 0, slow = 1, stride = 0, pose = { mode: 'idle', t: 0 }, blink = 0, rush = 0;
const input = makeInput(canvas, act => {
  if (act === 'mute') return on.mute();
  if (act === 'pause') return mode === 'play' ? on.pause() : mode === 'pause' ? on.resume() : undefined;
  if (act === 'confirm') { if (mode === 'menu') on.play(); else if (mode === 'pause') on.resume(); else if (mode === 'over' && modeT > .5) on.restart(); }
});
const on = {
  play() { audio.unlock(); if (loaded) return begin(); if (mode !== 'menu') return; hurry = true; setMode('wait'); ui.show('loading'); }, restart() { begin(); },
  pause() { if (mode !== 'play' || race) return; setMode('pause'); ui.show('pause'); audio.setMusic('off', 0); },
  resume() { if (mode !== 'pause') return; input.clear(); setMode('play'); ui.show('play'); audio.unlock(); },
  home() { race = null; rivals.clear(); objects.clear(); G = newGame(1); prev = { dist: 0, x: 0, y: 0 }; lastDist = 0; enterEra(eraAt(0), false); setMode('menu'); showMenu(); audio.play('click'); audio.setMusic('menu', .3); },
  mute() { audio.unlock(); ui.muted(audio.toggle()); },
  quality(choice) { audio.play('click'); save.quality = choiceOf(choice); store(); quality.set(save.quality); ui.quality(save.quality); },
  dino(id) { id = speciesId(id); audio.unlock(); audio.play('click'); save.dino = id; store(); if (kits[id]) choose(id); else loadKit(id).then(() => { if (save.dino === id && !race) choose(id); }); if (mode === 'menu') showMenu(); else if (mode === 'friends') showFriends(); if (net?.room) net.dino(id); },
  // ---- races
  friends() { audio.unlock(); audio.play('click'); setMode('friends'); showFriends(); ui.show('friends'); },
  create(name) { enter(name, () => net.create({ name: save.name, dino: save.dino })); },
  join(code, name) { enter(name, () => net.join({ code, name: save.name, dino: save.dino })); },
  start() { net?.start(); }, again() { net?.start(); },
  room() { if (!net?.room) return on.home(); on.home(); setMode('room'); showRoom(); ui.show('room'); },
  leave() { net?.leave(); busy = false; if (location.search.includes('room=')) history.replaceState(null, '', location.pathname); on.home(); },
  dash() { input.press('dash'); }, attack() { input.press('attack'); },
};
const setMode = m => { mode = m; modeT = 0; if (m === 'menu' || m === 'over') quality.between(); };
function showMenu() { ui.menu({ best: save.best, dinos: SPECIES, dino: save.dino }); ui.show('menu'); }
function begin() {
  const seed = +(query.get('seed') ?? (Math.random() * 1e9 | 0)); objects.clear(); G = newGame(seed); world.setSeed(seed); G.dist = START; prev = { dist: START, x: 0, y: 0 }; lastDist = START; enterEra(eraAt(START), false);
  newTally(); acc = 0; slow = 1; hit = 0; shake = 0; input.clear(); setMode('play'); ui.show('play'); audio.unlock(); audio.play('start');
}
// ---------------------------------------------------------------- races with friends
let loaded = false, hurry = false, allHere; const ready = new Promise(r => { allHere = r; });       // loaded: every era is built
let race = null, busy = false, code = (query.get('room') ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4), board = [];
const net = location.protocol === 'file:' ? null : makeNet({ url: `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`, on: (kind, d) => HEAR[kind]?.(d) });
const showFriends = error => ui.friends({ name: save.name, code, dinos: SPECIES, dino: save.dino, busy, error, offline: !net });
// a host on localhost invites phones by this computer's address on the network
let origin = location.origin; if (net && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) fetch('/address').then(r => (r.ok ? r.json() : null)).then(a => { if (a?.origin) { origin = a.origin; if (net.room && mode === 'room') showRoom(); } }).catch(() => {});
const showRoom = () => { const r = net.room; ui.room({ ...r, link: `${origin}${location.pathname}?room=${r.code}`, dinos: SPECIES, dino: save.dino }); };
const nameOf = id => race?.players.find(p => p.id === id)?.name ?? 'Somebody';
function enter(name, go) { if (!net || busy) return; save.name = String(name ?? '').trim().slice(0, 12); store(); audio.unlock(); busy = true; showFriends(); ready.then(() => { if (mode === 'friends') go(); else busy = false; }); }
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
  objects.clear(); G = newGame(seed, { race: true }); world.setSeed(seed); G.lane = startLane(me.seat); G.x = G.lane * LANE_W; board = [];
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
const state = {}, STANDING = new Set(['menu', 'wait', 'friends', 'room']);
function raceFrame(dt, dist, x, y, want, E, scroll) {
  const all = net.rivals(), r = G.race; let place = 1, of = 1, lead = 0;
  for (const o of all) { if (o.left) continue; of++; lead = Math.max(lead, o.dist); if (o.done || o.dist > G.dist) if (r.done === null) place++; }
  r.gap = Math.min(lead, r.finish) - G.dist; if (r.done !== null) place = board.find(b => b.id === race.me.id)?.place ?? place;
  if (r.done === null) race.place = place; else place = board.find(b => b.id === race.me.id)?.place ?? race.place;
  Object.assign(state, { dist: G.dist, speed: G.speed, x: G.x, y: G.y, vy: G.vy, lane: G.lane, mode: want === 'run' && G.hurt > 0 ? 'hurt' : want, dash: r.dash, attack: r.attack, side: race.side, grace: r.done === null ? G.grace : 0, lives: G.lives }); net.send(state); if (clock - (race.told ?? 0) > 2) { race.told = clock; net.card(myCard()); }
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
const START = Math.max(0, Number(query.get('from')) || 0), white = new THREE.Color('#fff'), tint = new THREE.Color();
// what the score card counts: boosts, hits landed, hits taken, knockouts, hazards smashed, top speed (km/h)
let tally = {}; const newTally = () => { tally = { boosts: 0, landed: 0, taken: 0, outs: 0, smashed: 0, top: 0 }; }; newTally();
const myCard = () => [G.eggs, tally.boosts, tally.landed, tally.taken, tally.outs, Math.round(tally.top)];
const tail = () => G.race ?? G.tail;
const RIFT = { dino: ['#5dff8a', '#ff7a2a'], ancient: ['#ffc23a', '#19b7b0'], medieval: ['#6aa8ff', '#e0455a'], frontier: ['#ff9a4a', '#c23a6a'], modern: ['#ff4fc8', '#3a7bff'], future: ['#3af0ff', '#a04aff'], dunes: ['#ff8a2a', '#5a35c8'] };
let eraNow = eraAt(0), riftT = 9;
const yearAt = E => { const d = ERAS[E.index]; return Math.round(lerp(d.from, d.to, E.u)); };
const yearText = y => (y <= -1e6 ? `${Math.round(-y / 1e6)} million BC` : y < 0 ? `${Math.round(-y).toLocaleString('en-US')} BC` : `${y >= 10000 ? Math.round(y).toLocaleString('en-US') : Math.round(y)}`);
function enterEra(E, show) {
  eraNow = E; const d = ERAS[E.index], next = ERAS[(E.index + 1) % ERAS.length]; objects.clear(); world.setEra(E.index); eraId = d.id; pip.setOutfit(d.id); rivals.outfit(d.id); audio.setEra?.(d.id);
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
  const early = race && race.t < 0, want = STANDING.has(mode) || early ? 'idle' : race?.sim && G.race.done !== null && G.speed < 5 ? 'cheer' : !G.alive || G.race?.down > 0 ? 'crash' : G.bump > 0 ? 'bump' : G.duck > 0 && G.grounded ? 'duck' : !G.grounded ? 'air' : 'run';
  if (want !== pose.mode) pose = { mode: want, t: 0 }; else pose.t += dt * (want === 'crash' ? Math.max(slow, .55) : 1);
  const lean = clamp((G.lane * LANE_W - x) / LANE_W, -1, 1), climb = G.grounded && scroll > .001 && y > .01 && y < 2.09 ? Math.atan2(6 * .35, 6) : 0;
  hero.position.set(x, y, 0); pip.root.visible = !(G.alive && G.grace > .15 && mode === 'play' && !(G.race && G.race.done !== null) && Math.sin(G.grace * (CALM ? 16 : 38)) > .35);   // blinks while nothing can hurt Pip
  pip.update(dt, { ...pose, speed: G.speed, vy: G.vy, lean, pitch: y > prevY + 1e-5 ? climb : 0, dash: tail().dash, attack: (G.race?.attack ?? 0) / RACE.attack, side: race?.side, hurt: G.alive && G.hurt > 0 ? 1 : 0 }); prevY = y;
  const tip = blast.update(dt, clock, tail().dash > 0, pip); if (tip && tail().dash > 0 && Math.random() < dt * 45) dust.sparkle(tip.x, tip.y, tip.z, blast.tone[0], 2);
  blast.attack(G.race?.attack > 0 ? 1 - G.race.attack / RACE.attack : -1, race?.side ?? 1);
  auras.update(clock, dt, G.power);
  if (want === 'run' && scroll) { stride += scroll; const len = Math.max(1.5 + G.speed * .04, G.speed / 8.6); if (stride > len) { stride = 0; audio.step(G.speed); dust.dust(x, y, .3, G.hurt > 0 ? 7 : 2, .7 + G.speed * .02); } }
  if (scroll && Math.random() < dt * 40) dust.mote(G.speed);

  // world
  const E = eraAt(dist); if (E.start !== eraNow.start) enterEra(E, true); eraNow = E;
  const [l0, l1] = LAMP[E.id]; lamp.intensity = 26 * lerp(l0, l1, E.u); objects.glow.emissiveIntensity = .3 + .5 * lerp(l0, l1, E.u);
  riftT += dt; const boom = strike.update(dist, dt, clock, world.fog.color); if (boom.cue && mode === 'play') audio.play(boom.cue);
  world.update(dist, E.u, dt, x); objects.draw(G, dist, x, y, clock, E); dust.update(dt, scroll);
  const toRift = dist - (E.start + ERA_LEN); rift.update(toRift, clock);
  if (boom.glow) { world.hemi.intensity += boom.glow * 2.2; world.sun.intensity *= 1 - .6 * boom.glow; }
  if (G.alive) shake = Math.max(shake, boom.shake);
  const leap = Math.exp(-riftT * 4.5), pullIn = mode === 'play' ? Math.max(0, 1 + toRift / 26) ** 2 : 0, soft = CALM ? .35 : 1;
  picture.flash(Math.min(1, Math.max(leap * .95, boom.flash) * soft), CALM ? 0 : Math.min(1, pullIn + leap) * .8, boom.flash > leap ? white : tint);

  if (race) raceFrame(dt, dist, x, y, want, E, scroll);

  shake = Math.max(0, shake - dt * 2.2); hit = Math.max(0, hit - dt * 1.4);
  const fast = eye.update(dt, { G, mode, x, y, lean, shake, clock, modeT, standing: STANDING.has(mode) }); if (eye.zoomed) dust.resize(canvas.height, camera.fov);
  rush += ((mode === 'play' && G.alive && !CALM && tail().dash > 0 ? .035 : 0) - rush) * ease(6, dt); picture.set(rush < .001 ? 0 : rush, hit);      // a little blur at the rim during a boost only: running stays sharp at any speed
  camera.updateMatrixWorld(); world.air(camera); picture.scene(world.wet, world.puddles, sunrays.copy(world.skyU.glow.value).multiplyScalar(.42), world.rays, world.fog.color, world.skyU.mid.value); picture.render();

  if (race) audio.setMusic('run', clamp((G.speed - 13) / 30, 0, 1));
  else if (mode === 'play') { ui.hud({ tail: G.tail, score: Math.floor(G.score), best: save.best, eggs: G.eggs, mult: G.mult, power: G.power, lives: G.lives, speed: G.speed, year: yearAt(E), era: ERAS[E.index].name, eraId: E.id, loop: E.loop }); audio.setMusic(G.alive ? 'run' : 'off', fast); }
}
const sunrays = new THREE.Color();
let lastDist = 0, crashT = 0, prevY = 0;

function resize() {
  const w = innerWidth, h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); picture.resize(w, h, ratio);
  camera.aspect = w / h; camera.updateProjectionMatrix(); dust.resize(canvas.height, camera.fov);
}
let look, probing = null;
const quality = makeQuality({ probe(answer) { probing = { answer, n: 0, at: 0, idle: 1 }; }, lite: LITE, max: ratio, choice: save.quality, apply(q) { look = q; picture.quality(q.lens); world.grass(q.grass); if (q.ratio !== ratio) { ratio = q.ratio; resize(); } } });
addEventListener('resize', resize); resize();
document.addEventListener('visibilitychange', () => { if (document.hidden) on.pause(); });

let last = performance.now(); const frames = { count: 0, gaps: new Float32Array(8192) };       // ms between drawn frames, for test/fps.sh
function tick(now) {
  requestAnimationFrame(tick);
  if (probing) {                                   // three frames without drawing, once, to see how fast the browser itself is
    const p = probing; if (p.n++) p.idle = Math.min(p.idle, (now - p.at) / 1000); p.at = now;
    if (p.n < 3) return; probing = null; p.answer(p.idle);
  }
  if (now - last < 9.3) return;      // an even 60 on 120 Hz screens, rather than a mix of 120 and 60; every frame up to 100 Hz
  const gap = (now - last) / 1000; last = now; frames.gaps[frames.count++ % 8192] = gap * 1000; frame(Math.min(gap, .05));
  if (loaded) quality.frame(gap);
}
/** draws an era with all its hazards and every effect once, so nothing has to be compiled or uploaded in the middle of a run */
function warm(i, all) {
  camera.position.set(0, 0, 0); camera.quaternion.identity(); camera.updateMatrixWorld(); picture.quality(true); world.grass(true);
  world.setEra(i); rift.update(-60, 0); strike.warm(i === 5); if (all) objects.lineUp(i); if (all && !i) rivals.warm(true);
  world.update(i * 40, 0); renderer.setRenderTarget(null); picture.render();
  objects.clear(); strike.warm(false); if (all && !i) rivals.warm(false); picture.quality(look.lens); world.grass(look.grass);
}
pip.root.updateMatrixWorld(true); warm(0); await progress(1);
enterEra(eraAt(0), false); last = performance.now(); ui.quality(save.quality); showMenu(); if (code) { setMode('friends'); showFriends(); ui.show('friends'); } frame(0); requestAnimationFrame(tick);
window.game = { ui, drawn: () => [...objects.live].map(([id, o]) => ({ id, kind: o.kind, x: o.root.position.x, z: o.root.position.z, visible: o.root.visible })), get G() { return G; }, get mode() { return mode; }, get era() { return eraNow; }, world, strike, picture, get ratio() { return ratio; }, quality, frames, renderer, camera, on, scene, frame, simulate, save, net, rivals, choose, get race() { return race; }, get runner() { return pip; } };
window.menuUp = true;

// ---------------------------------------------------------------- the rest, while the menu is already up
{
  const todo = [...Object.keys(DINO).filter(id => id !== save.dino).map(id => loadKit(id)), ...ERAS.map((_, i) => (i ? loadLand(i) : null)).filter(Boolean), load(PTERO)];
  let done = 0; ui.loading(0); for (const p of todo) p.then(() => ui.loading(++done / todo.length * .7));
  await Promise.all(todo); objects.supply(meshOf(eraNodes[3]), (await load(PTERO)).scene);
  // each step ends by drawing the menu again, so nobody sees the other eras go by
  const back = () => { world.setEra(eraNow.index); frame(0); };
  for (let i = 1; i < ERAS.length; i++) { world.add(i, { def: ERAS[i], models: meshOf(eraNodes[i]) }); await progress(.7 + .02 * i); }
  for (let i = 0; i < ERAS.length; i++) { warm(i, true); back(); await progress(.85 + .02 * i); }
  forget(); objects.open(); loaded = true; try { sessionStorage.removeItem('renewed'); } catch { /* private mode */ }
  last = performance.now(); allHere(); if (hurry && mode === 'wait') begin();
}
window.ready = true;
