// The light show of a tail boost, one kind per dinosaur. Hangs on the runner's own group (which faces -Z, tail at +Z).
import * as THREE from 'three';
import { bend } from './world.js';
import { SPECIES } from './species.js';

const { sin, cos, PI, max, min, exp } = Math, V = () => new THREE.Vector3();
const clamp = (x, a, b) => min(b, max(a, x));
const TONE = { pip: ['#7dfff0', '#ffffff'], raptor: ['#ffb27a', '#fff0d8'], trex: ['#ff8a5c', '#ffd9a0'], trike: ['#8fb4ff', '#ffffff'], stego: ['#ff6a10', '#ffb23a'], para: ['#ffd76a', '#ff9ad0'] };

/** alpha runs along v: strong at 0, gone at 1 */
function light(color, power = 1.5, soft = false) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { color: { value: new THREE.Color(color) }, k: { value: 0 }, power: { value: power }, soft: { value: soft ? 1 : 0 } },
    vertexShader: 'varying vec2 u;\nvoid main(){ u = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.);\n#include <project_vertex>\n}'.replace('vec4 mvPosition = modelViewMatrix * vec4(position, 1.);', 'vec3 transformed = position;'),
    fragmentShader: 'varying vec2 u; uniform vec3 color; uniform float k, power, soft;\nvoid main(){ gl_FragColor = vec4(color * 1.6, pow(clamp(1. - u.y, 0., 1.), power) * smoothstep(0., .08, u.y + .04) * mix(1., pow(clamp(1. - abs(u.x * 2. - 1.), 0., 1.), 1.6), soft) * k); }' });
  return bend(m);
}
const geo = {
  streak: (() => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-PI / 2); g.translate(0, 0, .5); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, g.attributes.position.getZ(i)); return g; })(),
  cone: (() => { const g = new THREE.CylinderGeometry(.16, 1, 1, 24, 1, true); g.translate(0, .5, 0); g.rotateX(-PI / 2); g.scale(1, 1, -1); return g; })(),          // narrow end at 0, opens towards +Z
  flame: (() => { const g = new THREE.ConeGeometry(1, 1, 12, 1, true); g.rotateX(PI / 2); g.translate(0, 0, .5); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, clamp(g.attributes.position.getZ(i), 0, 1)); return g; })(),
  ring: (() => { const g = new THREE.RingGeometry(.72, 1, 48, 1), uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setY(i, (1 - Math.hypot(p.getX(i), p.getY(i))) / .28); return g; })(),   // stands upright, bright at the rim
  blade: (() => { const g = new THREE.CircleGeometry(1, 60), n = g.attributes.uv; for (let i = 0; i < n.count; i++) { const a = Math.atan2(g.attributes.position.getY(i), g.attributes.position.getX(i)); n.setY(i, i ? 1 - .95 * Math.abs(sin(a * 1.5)) ** 4 : .7); } return g; })(),
  arc: (() => { const g = new THREE.TorusGeometry(1, .035, 5, 28, PI * .8), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getX(i)); return g; })(),
};

export function makeBoost(parent, id) {
  const [a, b] = TONE[id], group = new THREE.Group(), parts = []; parent.add(group); group.visible = false;
  const part = (g, color, power) => { const m = new THREE.Mesh(g, light(color, power, g === geo.streak)); m.frustumCulled = false; m.renderOrder = 4; group.add(m); parts.push(m); return m; };
  const show = (m, k) => { m.material.uniforms.k.value = k; m.visible = k > .004; };
  const streaks = [-1, 1, -1, 1].map((side, i) => { const m = part(geo.streak, i < 2 ? a : b, 1.2); m.position.set(side * (.34 + (i >> 1) * .22), .12 + (i >> 1) * .75, .1); return m; });
  const n = { pip: 2, raptor: 2, trex: 2, trike: 2, stego: 4, para: 5 }[id];
  const kindOf = { pip: 'blade', raptor: 'arc', trex: 'ring', trike: 'cone', stego: 'flame', para: 'ring' }[id];
  const own = Array.from({ length: n }, (_, i) => part(geo[kindOf], i % 2 ? b : a, id === 'stego' ? .9 : 1.3));
  const swipes = [0, 1, 2].map(i => { const m = part(geo[id === 'para' ? 'ring' : 'arc'], i % 2 ? b : a, 1); parent.add(m); m.visible = false; return m; });     // attacks show without a boost
  const tail = V(), inner = V(); let k = 0;
  /** u: 0..1 through an attack, or -1. side: +1 towards +X */
  function attack(u, side) {
    swipes.forEach((m, i) => {
      const q = u < 0 ? -1 : (u - .3 - i * .08) / .45; if (q <= 0 || q >= 1) { m.visible = false; return; }
      if (id === 'para') { m.position.set(side * (.6 + q * 2.0), 1.45, -.5); m.rotation.set(0, PI / 2, 0); m.scale.setScalar(.2 + q * .8); }
      else { m.position.set(side * (.45 + q * .5), .75 + i * .28, -.25); m.rotation.set(PI / 2 + (i - 1) * .25, 0, side > 0 ? -1.3 + q * 1.6 : PI - 1.3 - q * 1.6 + 1.0); m.scale.set(1.15 + i * .12, 1.15 + i * .12, 2.2); }
      show(m, Math.sin(q * PI) * .95);
    });
  }

  /** on: boosting now. t: seconds since it began. runner: from makeRunner. calm: fewer flashes. Tells main where sparks belong. */
  function update(dt, clock, on, runner) {
    k += ((on ? 1 : 0) - k) * (1 - exp(-(on ? 16 : 7) * dt)); group.visible = k > .01; if (!group.visible) return null;
    const t = runner.dashTime;
    runner.tailTip.getWorldPosition(tail); inner.copy(tail); parent.worldToLocal(inner);
    streaks.forEach((m, i) => { const f = .7 + .3 * sin(clock * 37 + i * 2.1); m.scale.set(.13 + .04 * (i % 2), 1, 2.6 + f * 1.3); show(m, k * f * .55); });
    if (id === 'pip') own.forEach((m, i) => { m.position.set(0, inner.y * .4 + .45, 1.02 + i * .12); m.scale.setScalar(.62 + i * .1); m.rotation.z = -clock * (31 + i * 9); show(m, k * .5); });
    if (id === 'raptor') own.forEach((m, i) => { const s = sin(clock * 27 - 3.4); m.position.set(inner.x * .5, .85, 1.0 + i * .5); m.scale.set(.62 + i * .3, .3, .6); m.rotation.set(PI / 2, 0, (s > 0 ? 0 : PI) + i * .3); show(m, k * (.35 + .65 * Math.abs(s)) * .8); });
    if (id === 'trex') own.forEach((m, i) => { const u = clamp(((t % 1) - .38 - i * .07) / .42, 0, 1); m.rotation.x = -PI / 2; m.position.set(0, .06, 1.15 + u * 2.2); m.scale.setScalar(.3 + u * 2.3); show(m, u > 0 && u < 1 ? k * (1 - u) : 0); });
    if (id === 'trike') own.forEach((m, i) => { const f = .9 + .1 * sin(clock * 44 + i * 2); m.position.set(0, .8, -1.5 - i * .15); m.scale.set((.62 + i * .18) * f, (.42 + i * .14) * f, 2.0 + i * .7); show(m, k * (.17 - i * .05)); });
    if (id === 'stego') own.forEach((m, i) => { const f = .75 + .25 * sin(clock * (53 + i * 7) + i * 2); m.position.copy(inner); m.position.x += (i % 2 ? 1 : -1) * .14; m.position.y += (i > 1 ? .10 : -.04); m.position.z -= .05; m.scale.set(.09 + .02 * f, .09 + .02 * f, 1.5 * f); show(m, k * .7); });
    if (id === 'para') own.forEach((m, i) => {
      if (i < 3) { const u = (t - i * .14) / .5; m.rotation.x = .5; m.position.set(0, 1.75 + u * .5, -.5 - u * 2.6); m.scale.setScalar(.16 + max(0, u) * .95); show(m, u > 0 && u < 1 ? k * (1 - u) : 0); }
      else { const u = clamp(((t % .75) / .75 - .42 - (i - 3) * .12) / .45, 0, 1); m.rotation.x = 0; m.position.set(0, .8, .9 + u * 1.8); m.scale.setScalar(.28 + u * .4); show(m, u > 0 && u < 1 ? k * (1 - u) * .9 : 0); }
    });
    return tail;
  }
  return { update, attack, warm(on) { group.visible = on; for (const m of parts) { m.visible = true; m.material.uniforms.k.value = on ? .5 : 0; } if (!on) k = 0; }, tone: TONE[id] };
}
/** a boost pickup: a fat lightning bolt */
export function boltShape() {
  const s = new THREE.Shape([[.10, .50], [-.30, -.06], [-.04, -.06], [-.12, -.50], [.30, .10], [.04, .10], [.22, .50]].map(p => new THREE.Vector2(...p)));
  const g = new THREE.ExtrudeGeometry(s, { depth: .12, bevelEnabled: true, bevelThickness: .06, bevelSize: .055, bevelSegments: 3 }); g.translate(0, 0, -.06);
  const n = g.attributes.position.count, c = new Float32Array(n * 3), lo = new THREE.Color('#1287ff'), hi = new THREE.Color('#9bfff2'), at = new THREE.Color();
  for (let i = 0; i < n; i++) at.copy(lo).lerp(hi, clamp(g.attributes.position.getY(i) + .5, 0, 1)).toArray(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
export const ALL = SPECIES.map(s => s.id);
