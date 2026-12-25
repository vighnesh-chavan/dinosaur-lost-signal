// Solo play must stay exactly as it was before races were added: same courses, same running, same scores.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { makeCourse } from '../src/course.js';
import { DT, newGame, step, autopilot } from '../src/physics.js';

export function fingerprint() {
  const h = createHash('sha256'), n = x => (typeof x === 'number' ? x.toFixed(6) : String(x));
  for (let seed = 1; seed <= 20; seed++) {
    const c = makeCourse(seed); c.extend(6000);
    for (const i of c.items) h.update([i.id, i.kind, i.lane, i.s, i.y, i.len].map(n).join());
    const G = newGame(seed);
    for (let k = 0; k < 150 / DT && G.alive; k++) {
      step(G, autopilot(G), DT);
      for (const e of G.events) h.update(e.type); G.events.length = 0;
      if (k % 60 === 0) h.update([G.dist, G.x, G.y, G.vy, G.speed, G.score, G.eggs, G.lives, G.power.boost].map(n).join());
    }
  }
  return h.digest('hex');
}
test('solo courses and runs are unchanged', () => assert.equal(fingerprint(), '9796af7165f3454dff492f3303b432518ed11778689a3afe5ef3500e9718c985'));
