// Lost Signal: ties the simulation, world, characters, interface and sound together.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import creatureBytes from '../assets/creatures.glb';
import propBytes from '../assets/props.glb';
import sceneryBytes from '../assets/scenery.glb';
import { LANE_W, KINDS } from './course.js';
import { DT, newGame, step, autopilot } from './physics.js';
import { bend, makeWorld } from './world.js';
import { SKINS, makePip, makePtero } from './pip.js';
import { makeParticles, makeAuras, makePicture } from './fx.js';
import { makeUI } from './ui.js';
import { makeInput } from './input.js';
import { makeAudio } from './audio.js';

const query = new URLSearchParams(location.search), AUTO = query.has('auto');
const LITE = matchMedia('(hover: none) and (pointer: coarse)').matches, CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const PTERO = 1.2, VIEW = 200, TAKE = new Set(Object.keys(KINDS).filter(k => KINDS[k].act === 'take'));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ease = (rate, dt) => 1 - Math.exp(-rate * dt);

// ---------------------------------------------------------------- saves
const KEY = 'lost-signal', save = { best: 0, bank: 0, owned: [SKINS[0].id], skin: SKINS[0].id };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* private mode: play without saves */ }
if (!SKINS.some(s => s.id === save.skin)) save.skin = SKINS[0].id;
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
const [creatures, props, scenery] = await Promise.all([creatureBytes, propBytes, sceneryBytes].map(parse));
const byName = g => Object.fromEntries(g.scene.children.map(c => [c.name, c.isMesh ? c : c.getObjectByProperty('isMesh', true)]));

const world = makeWorld(scene, renderer, byName(scenery), { lite: LITE });
const pip = makePip(creatures.scene), hero = new THREE.Group(); pip.root.rotation.y = Math.PI; hero.add(pip.root); scene.add(hero);
const auras = makeAuras(hero); pip.setSkin(save.skin);
const lamp = new THREE.PointLight('#ffbe7a', 0, 22, 1.4); lamp.position.set(0, 3, -3.5); hero.add(lamp);

// ---------------------------------------------------------------- course objects, recycled per kind
const solid = bend(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: THREE.DoubleSide }));
const glow = bend(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .3, metalness: .25, emissive: '#ff9a1f', emissiveIntensity: .32 }));
const models = byName(props), spare = new Map(), live = new Map();
function borrow(kind) {
  const free = spare.get(kind); if (free?.length) { const o = free.pop(); o.root.visible = true; return o; }
  let o;
  if (kind === 'ptero') { o = makePtero(creatures.scene); o.root.traverse(m => { if (m.isMesh) { m.castShadow = true; m.material.emissive?.set('#ff4a30'); m.material.emissiveIntensity = .3; } }); o.root.scale.setScalar(PTERO); }
  else { const m = new THREE.Mesh(models[kind].geometry, TAKE.has(kind) ? glow : solid); m.castShadow = true; m.receiveShadow = !TAKE.has(kind); o = { root: m }; }
  o.root.traverse(m => { m.frustumCulled = false; }); o.kind = kind; scene.add(o.root); return o;     // bending moves things outside their boxes
}
function giveBack(id) { const o = live.get(id); o.root.visible = false; (spare.get(o.kind) ?? spare.set(o.kind, []).get(o.kind)).push(o); live.delete(id); }
for (const k of Object.keys(KINDS)) { live.set('warm' + k, borrow(k)); }       // build shaders now rather than mid-run
const clearCourse = () => { for (const id of [...live.keys()]) giveBack(id); };   // ids restart with every course
function drawCourse(dist, x, y, t, dt) {
  const seen = new Set();
  for (const it of G.course.items) {
    const z = dist - it.s; if (z > 12 + (it.len || 0) || z < -VIEW || it.taken) continue;
    seen.add(it.id); let o = live.get(it.id); if (!o) { o = borrow(it.kind); live.set(it.id, o); o.root.position.set(it.lane * LANE_W, it.y, z); }
    const p = o.root.position; p.z = z;
    if (TAKE.has(it.kind)) {
      const pull = it.kind === 'egg' && G.power.magnet > 0 ? clamp((z + 12) / 10.8, 0, 1) ** 2 : 0;
      p.x = lerp(it.lane * LANE_W, x, pull); p.y = lerp(it.y + Math.sin(t * 3 + it.s) * .08, y + .9, pull); o.root.rotation.y = t * 2.4 + it.s * .3;
    } else { p.x = it.lane * LANE_W; p.y = it.y; if (o.update) o.update(t + it.id * .37); }
  }
  for (const id of live.keys()) if (!seen.has(id)) giveBack(id);
}

// ---------------------------------------------------------------- game state
let G = newGame(1), mode = 'menu', modeT = 0, clock = 0, acc = 0, prev = { dist: 0, x: 0, y: 0 }, day = .04, shake = 0, hit = 0, slow = 1, stride = 0, pose = { mode: 'idle', t: 0 }, blink = 0;
const audio = makeAudio(), input = makeInput(canvas, act => {
  if (act === 'mute') return on.mute();
  if (act === 'pause') return mode === 'play' ? on.pause() : mode === 'pause' ? on.resume() : undefined;
  if (act === 'confirm') { if (mode === 'menu') on.play(); else if (mode === 'pause') on.resume(); else if (mode === 'over' && modeT > .5) on.restart(); }
});
const on = {
  play() { begin(); }, restart() { begin(); },
  pause() { if (mode !== 'play') return; setMode('pause'); ui.show('pause'); audio.setMusic('off', 0); },
  resume() { if (mode !== 'pause') return; input.clear(); setMode('play'); ui.show('play'); audio.unlock(); },
  home() { clearCourse(); G = newGame(1); prev = { dist: 0, x: 0, y: 0 }; setMode('menu'); showMenu(); audio.play('click'); audio.setMusic('menu', .3); },
  mute() { audio.unlock(); ui.muted(audio.toggle()); },
  skin(id) {
    const s = SKINS.find(k => k.id === id); audio.unlock();
    if (!save.owned.includes(id)) { if (save.bank < s.cost) { ui.toast(`${s.cost - save.bank} more eggs to unlock ${s.name}`); return; } save.bank -= s.cost; save.owned.push(id); audio.play('power', 'boost'); } else audio.play('click');
    save.skin = id; pip.setSkin(id); store(); showMenu();
  },
};
const ui = makeUI(on);
const setMode = m => { mode = m; modeT = 0; };
function showMenu() { ui.menu({ best: save.best, bank: save.bank, skins: SKINS, owned: save.owned, skin: save.skin }); ui.show('menu'); }
function begin() {
  const seed = +(query.get('seed') ?? (Math.random() * 1e9 | 0)); clearCourse(); G = newGame(seed); world.setSeed(seed); prev = { dist: 0, x: 0, y: 0 };
  acc = 0; slow = 1; hit = 0; shake = 0; input.clear(); setMode('play'); ui.show('play'); audio.unlock(); audio.play('start');
}
function finish() {
  const score = Math.floor(G.score), isBest = score > save.best; save.best = Math.max(save.best, score); save.bank += G.eggs; store();
  setMode('over'); ui.over({ score, best: save.best, eggs: G.eggs, dist: Math.floor(G.dist), isBest, cause: G.crash }); ui.show('over'); audio.setMusic('menu', .15);
}
function react(e) {
  audio.play(e.type, e);
  if (e.type === 'jump') dust.dust(G.x, G.y, .2, 7, 1.2);
  if (e.type === 'land') { dust.dust(G.x, G.y, 0, 13, 1.7); shake = Math.max(shake, .1); }
  if (e.type === 'egg') dust.sparkle(G.x, G.y + 1, -.6, '#ffd34a', 9);
  if (e.type === 'power') { dust.sparkle(G.x, G.y + 1, -.6, '#5ff5dc', 26); ui.toast({ magnet: 'Egg magnet', shield: 'Shield up', boost: 'Double score' }[e.kind] ?? 'Power up'); }
  if (e.type === 'bump') { shake = .45; hit = .6; dust.dust(G.x, G.y + .6, -.4, 12, 1.6); }
  if (e.type === 'shieldbreak') { shake = .5; ui.flash(); dust.sparkle(G.x, G.y + 1, -.5, '#5ff5dc', 40); }
  if (e.type === 'milestone') ui.toast(`${e.score ?? Math.floor(G.score / 500) * 500} points`);
  if (e.type === 'crash') { shake = 1; hit = 1; slow = .3; dust.burst(G.x, G.y, -.5); ui.flash(); }
}

// ---------------------------------------------------------------- loop
const eye = new THREE.Vector3(2.6, 1.7, -4.6), aim = new THREE.Vector3(0, 1.1, 0), wantEye = new THREE.Vector3(), wantAim = new THREE.Vector3();
let camY = 0;
function simulate(dt) {
  if (mode !== 'play' || !G.alive) return;
  acc = Math.min(acc + dt, .1);
  while (acc >= DT && G.alive) {
    prev = { dist: G.dist, x: G.x, y: G.y }; step(G, AUTO ? autopilot(G) : input.take(), DT); acc -= DT;
    for (const e of G.events) react(e); G.events.length = 0;
  }
  G.course.prune?.(G.dist - 40);
}
function frame(dt) {
  clock += dt; modeT += dt;
  const still = mode === 'pause'; if (still) dt = 0;
  slow += (1 - slow) * ease(1.6, dt); const wasDist = lastDist; simulate(dt * (G.alive ? 1 : slow));
  const k = G.alive && mode !== 'menu' ? acc / DT : 1, dist = lerp(prev.dist, G.dist, k), x = lerp(prev.x, G.x, k), y = lerp(prev.y, G.y, k);
  const scroll = Math.max(0, dist - wasDist); lastDist = dist;
  if (mode === 'play' && !G.alive && !crashT) crashT = clock; if (G.alive) crashT = 0;
  if (crashT && mode === 'play' && clock - crashT > 1.25) finish();

  // Pip
  const want = mode === 'menu' ? 'idle' : !G.alive ? 'crash' : G.bump > 0 ? 'bump' : G.duck > 0 && G.grounded ? 'duck' : !G.grounded ? 'air' : 'run';
  if (want !== pose.mode) pose = { mode: want, t: 0 }; else pose.t += dt * (want === 'crash' ? Math.max(slow, .55) : 1);
  const lean = clamp((G.lane * LANE_W - x) / LANE_W, -1, 1), climb = G.grounded && scroll > .001 && y > .01 && y < 2.09 ? Math.atan2(6 * .35, 6) : 0;
  hero.position.set(x, y, 0);
  pip.update(dt, { ...pose, speed: G.speed, vy: G.vy, lean, pitch: y > prevY + 1e-5 ? climb : 0 }); prevY = y;
  auras.update(clock, dt, G.power);
  if (want === 'run' && scroll) { stride += scroll; const len = Math.max(1.5 + G.speed * .04, G.speed / 8.6); if (stride > len) { stride = 0; audio.step(G.speed); dust.dust(x, y, .3, 2, .7 + G.speed * .02); } }
  if (scroll && Math.random() < dt * 40) dust.mote(G.speed);

  // world
  day = query.has('day') ? +query.get('day') : (day + dt / 130) % 1; const night = clamp(1 - Math.abs(day - .74) / .17, 0, 1); lamp.intensity = 26 * Math.min(1, night * 2);
  glow.emissiveIntensity = .3 + night * .5;
  world.update(dist, day, dt, x); drawCourse(dist, x, y, clock, dt); dust.update(dt, scroll);

  // camera
  const wide = camera.aspect < 1 ? 1.45 : 1, fast = clamp((G.speed - 13) / 21, 0, 1);
  if (mode === 'menu') { const a = Math.sin(clock * .25) * .35 + .55; wantEye.set(Math.sin(a) * 4.7 * wide, 1.75, -Math.cos(a) * 4.7 * wide); wantAim.set(0, camera.aspect < 1 ? .75 : .95, 0); }
  else {
    camY += (y * (G.grounded ? .85 : .4) - camY) * ease(6, dt);
    wantEye.set(x * .72, 3.55 + camY + (wide - 1) * 1.8, (6.1 + fast * .5) * wide); wantAim.set(x * .8, 1.35 + camY * .9, -7);
    if (!G.alive) { wantEye.set(x * .8 + 2.4, 2.3 + y, 4.6 * wide); wantAim.set(x, .8 + y, -.4); }
  }
  const rate = mode === 'menu' ? 2.2 : modeT < 1.3 && G.dist < 40 ? 4.5 : G.alive ? 11 : 3.2;
  eye.lerp(wantEye, ease(rate, dt)); aim.lerp(wantAim, ease(rate, dt)); camera.position.copy(eye);
  shake = Math.max(0, shake - dt * 2.2); hit = Math.max(0, hit - dt * 1.4);
  if (!CALM) { const s = shake * shake * .35; camera.position.x += Math.sin(clock * 71) * s; camera.position.y += Math.sin(clock * 93) * s; }
  camera.lookAt(aim); if (!CALM && G.alive && mode === 'play') camera.rotateZ(-lean * .035);
  const fov = (camera.aspect < 1 ? 66 : 58) + (mode === 'play' && G.alive ? fast * 15 : 0);
  if (Math.abs(fov - camera.fov) > .02) { camera.fov += (fov - camera.fov) * ease(3, dt); camera.updateProjectionMatrix(); dust.resize(canvas.height, camera.fov); }
  picture.set(mode === 'play' && G.alive && !CALM ? .02 + fast * .06 : 0, hit); picture.render();

  if (mode === 'play') { ui.hud({ score: Math.floor(G.score), best: save.best, eggs: G.eggs, mult: G.mult, power: G.power, speed: G.speed }); audio.setMusic(G.alive ? 'run' : 'off', fast); }
}
let lastDist = 0, crashT = 0, prevY = 0;

function resize() {
  const w = innerWidth, h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); picture.resize(w, h, ratio);
  camera.aspect = w / h; camera.updateProjectionMatrix(); dust.resize(canvas.height, camera.fov);
}
addEventListener('resize', resize); resize();
document.addEventListener('visibilitychange', () => { if (document.hidden) on.pause(); });

let last = performance.now(), costs = [], settled = 0;
function tick(now) {
  requestAnimationFrame(tick); const gap = (now - last) / 1000; last = now; frame(Math.min(gap, .05));
  if (gap < .2 && ++settled > 60) costs.push(gap);                 // drop resolution if this machine struggles
  if (costs.length === 90) { const mid = costs.sort((a, b) => a - b)[45]; costs = []; if (mid > .019 && ratio > .75) { ratio = Math.max(.75, ratio * .82); resize(); } }
}
renderer.compile(scene, camera); showMenu(); frame(0); requestAnimationFrame(tick);
window.game = { drawn: () => [...live].map(([id, o]) => ({ id, kind: o.kind, x: o.root.position.x, z: o.root.position.z, visible: o.root.visible })), get G() { return G; }, get mode() { return mode; }, get day() { return day; }, get ratio() { return ratio; }, renderer, camera, on, scene, frame, save };
window.ready = true;
