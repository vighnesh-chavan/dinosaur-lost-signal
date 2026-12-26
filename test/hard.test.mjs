// It gets harder with distance, up to where only the best get through, yet there is always a way. Players and search: players.mjs, fair.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, makeCourse, speedAt, hardness } from '../src/course.js';
import { LOOP_LEN } from '../src/timeline.js';
import { newGame } from '../src/physics.js';
import { charge } from '../src/race.js';
import { stuck } from './fair.mjs';
import { PLAYERS, play } from './players.mjs';

/** per 600 m around `at`: seconds of road between rows, and eggs */
function around(at) {
  let secs = 0, n = 0, eggs = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const c = makeCourse(seed); c.extend(at + 600); let end = null;
    for (const i of c.items.filter(i => i.s > at - 300 && i.s < at + 300).sort((a, b) => a.s - b.s)) {
      if (i.kind === 'egg') { eggs++; continue; } if (KINDS[i.kind].act === 'take') continue;
      const t = end === null ? 0 : (i.s - end) / speedAt(end); if (t > .1 && t < 1.8) { secs += t; n++; }      // longer ones are time rifts
      end = Math.max(end ?? 0, i.s + i.len);
    }
  }
  return { secs: secs / n, eggs: eggs / 40 };
}
test('less and less time between rows, and fewer eggs', () => {
  const [a, b, c, d] = [900, 2700, LOOP_LEN + 900, 2 * LOOP_LEN - 1500].map(around);
  assert.ok(a.secs > 1.2 && b.secs < a.secs * .85 && c.secs < b.secs * .75 && d.secs < c.secs * .9, [a, b, c, d].map(x => x.secs.toFixed(2)).join());
  assert.ok(a.eggs > b.eggs && b.eggs > c.eggs && d.eggs < a.eggs * .4, [a, b, c, d].map(x => x.eggs.toFixed(0)).join());
  for (let s = 0; s < 40000; s += 100) assert.ok(hardness(s + 100) >= hardness(s) && hardness(s) <= 1);
});
test('the solo boost fills more slowly further on; in a race it does not', () => {
  const after = (dist, race) => { const G = newGame(1, { race }); G.dist = dist; charge(G, 'egg'); return (G.race ?? G.tail).meter; };
  assert.ok(after(8400) < after(0) * .6); assert.equal(after(4000, true), after(0, true));
});
for (const [name, from, to, race, seeds] of [['loop 2 begins', 4200, 5400, false, 3], ['loop 2 ends', 7300, 8600, false, 3], ['30 km out', 30000, 31000, false, 3], ['a race, flat out', 2400, 4100, true, 2]])
  test(`never impossible: ${name}`, () => { for (let i = 1; i <= seeds; i++) assert.equal(stuck(i * 7919, from, to, race), null, `seed ${i * 7919}`); });
test('simulated players: loop 1 is for everybody, hardly any normal player finishes loop 2, a pro does', () => {
  const past = (who, n, at) => { let k = 0; for (let i = 0; i < n; i++) if (play(i * 7919 + 1, PLAYERS[who], at) >= at) k++; return k / n; };
  assert.ok(past('normal', 30, LOOP_LEN) > .8); assert.ok(past('normal', 30, 2 * LOOP_LEN) < .1); assert.ok(past('pro', 15, 2 * LOOP_LEN) > .8);
});
