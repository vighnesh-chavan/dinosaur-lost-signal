// Everything that stands on the course: hazards, eggs, power-ups. Recycled per kind, so a run creates nothing new.
import * as THREE from 'three';
import { LANE_W, KINDS } from './course.js';
import { bend, makeSolid, makeCloth } from './world.js';
import { makePtero } from './pip.js';
import { boltShape } from './boost.js';
import { ERA_LEN } from './timeline.js';

const BIG = 1.12, VIEW = 200, TAKE = new Set(Object.keys(KINDS).filter(k => KINDS[k].act === 'take')), HAZARDS = Object.keys(KINDS).filter(k => !TAKE.has(k));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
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
function flyer(node) {                         // wings flap, rotors spin
  const wings = ['L', 'R'].map(s => node.getObjectByName('wing' + s)), rotors = ['A', 'B', 'C', 'D'].map(s => node.getObjectByName('rotor' + s)).filter(Boolean), base = node.position.y;
  return t => { const f = Math.sin(t * 10.5); if (wings[0]) wings[0].rotation.z = f * .55 + .1; if (wings[1]) wings[1].rotation.z = -f * .55 - .1; for (const r of rotors) r.rotation.y = t * 38; node.position.y = base - (wings[0] ? f * .07 : Math.sin(t * 3) * .05); };
}

/** eraNodes[era][kind]: the hazards' models, filled in as they arrive */
export function makeObjects(scene, eraNodes) {
  const solid = makeSolid(), cloth = makeCloth(), models = { life: { geometry: heartShape(), material: ruby }, dash: { geometry: boltShape(), material: null } }, spare = new Map(), live = new Map();
  let creatures = null, ready = false;
  function borrow(kind, era) {
    const key = TAKE.has(kind) ? kind : era + kind, free = spare.get(key); if (free?.length) { const o = free.pop(); o.root.visible = true; return o; }
    let o;
    if (TAKE.has(kind)) { const m = new THREE.Mesh(models[kind].geometry, kind === 'life' ? ruby : kind === 'dash' ? volt : glow); m.castShadow = true; o = { root: m }; }
    else if (kind === 'ptero' && !eraNodes[era].ptero) { o = makePtero(creatures); o.root.traverse(m => { if (m.isMesh) { m.castShadow = true; m.material.emissive?.set('#ff4a30'); m.material.emissiveIntensity = .3; } }); o.root.scale.setScalar(BIG); }
    else { const node = eraNodes[era][kind].clone(true), root = new THREE.Group(); node.position.set(0, 0, 0); root.add(node); root.traverse(m => { if (m.isMesh) { m.material = kind === 'ptero' ? cloth : solid; m.castShadow = m.receiveShadow = true; } }); o = { root }; if (kind === 'ptero') { o.update = flyer(node); root.scale.setScalar(BIG); } }
    o.root.traverse(m => { m.frustumCulled = false; }); o.kind = kind; o.key = key; scene.add(o.root); return o;     // bending moves things outside their boxes
  }
  function giveBack(id) { const o = live.get(id); o.root.visible = false; (spare.get(o.key) ?? spare.set(o.key, []).get(o.key)).push(o); live.delete(id); }
  const clear = () => { for (const id of [...live.keys()]) giveBack(id); };   // ids restart with every course
  const seen = new Set();
  function draw(G, dist, x, y, t, now) {
    if (!ready) return; seen.clear(); const from = now.start, to = now.start + ERA_LEN;                   // what lies past the rift stays unseen until Pip is through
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
  return {
    draw, clear, glow, live,
    /** pickups: meshes by name. pteroScene: holds the old pterosaur */
    supply(pickups, pteroScene) { Object.assign(models, { ...pickups, ...models }); creatures = pteroScene; },
    /** two of everything in this era, in front of the camera, to be drawn once and cleared */
    lineUp(era) { for (const k of [...HAZARDS, ...(era ? [] : TAKE)]) [borrow(k, era), borrow(k, era)].forEach((o, n) => { o.root.position.set(0, 0, -20); live.set(`warm${k}${n}`, o); }); },
    /** nothing is drawn on the road before this */
    open() { ready = true; },
  };
}
