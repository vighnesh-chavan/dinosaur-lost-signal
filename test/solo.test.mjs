// Solo play must not change by accident: same courses, same running, same scores. After a change on purpose, put the new fingerprint below.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { makeCourse, speedAt } from '../src/course.js';
import { DT, newGame, step, autopilot } from '../src/physics.js';

export function fingerprint() {
  const h = createHash('sha256'), n = x => (typeof x === 'number' ? x.toFixed(6) : String(x));
  for (let seed = 1; seed <= 20; seed++) {
    const c = makeCourse(seed); c.extend(6000);
    for (const i of c.items) h.update([i.id, i.kind, i.lane, i.s, i.y, i.len].map(n).join());
    const G = newGame(seed);
    for (let k = 0; k < 150 / DT && G.alive; k++) {
      step(G, autopilot(G), DT);
      for (const e of G.events) if (e.type !== 'dashready') h.update(e.type);      // the boost bar fills, but this runner never uses it
      G.events.length = 0;
      if (k % 60 === 0) h.update([G.dist, G.x, G.y, G.vy, G.speed, G.score, G.eggs, G.lives, G.power.boost].map(n).join());
    }
  }
  return h.digest('hex');
}
test('solo courses and runs are unchanged', () => assert.equal(fingerprint(), '0e7203347ff57522cbbd93d060dde26297aed17f9fe53eaf84d0e14c8599a479'));

test('the solo tail boost: needs a full bar, is faster, smashes through hazards, and leaves a moment of peace', () => {
  const NONE = { left: false, right: false, jump: false, duck: false, duckHeld: false }, G = newGame(3), ev = [];
  const run = (secs, input = NONE) => { for (let k = 0; k < secs / DT; k++) { step(G, input, DT); ev.push(...G.events.map(e => e.type)); G.events.length = 0; } };
  const put = s => ({ id: 1e6 + s, kind: 'boulder', lane: 0, s, y: 0, len: 0, taken: false });
  G.course = { items: [], extend() {}, prune() {} };
  run(.1, { ...NONE, dash: true }); assert.equal(G.tail.dash, 0, 'an empty bar does nothing');
  G.tail.meter = 1; const v = G.speed; G.course.items = [put(G.dist + 25)];
  run(.02, { ...NONE, dash: true }); run(2); assert.ok(G.speed > v * 1.25); assert.ok(ev.includes('smash')); assert.equal(G.lives, 3);
  run(1.1); assert.ok(ev.includes('dashend')); assert.ok(G.grace > 0); run(2);
  G.course.items = [put(G.dist + 10)]; run(1.5); assert.equal(G.lives, 2, 'without a boost it hurts as before');
  assert.ok(G.speed < speedAt(G.dist) * .8, 'and slows down a little'); run(5); assert.equal(G.limp, 0); assert.ok(Math.abs(G.speed - speedAt(G.dist)) < .01, 'then the old speed again');
  G.course.items = [put(G.dist + 10)]; G.tail.meter = 1; run(.02, { ...NONE, dash: true }); run(1); assert.equal(G.limp, 0, 'smashing through does not');
});
