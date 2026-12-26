import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, makeCourse, speedAt } from '../src/course.js';
import { DT, LIVES, newGame, step, autopilot } from '../src/physics.js';
import { RACE, target, struck } from '../src/race.js';
import { ERA_LEN, ERA_IDS, eraAt } from '../src/timeline.js';

const NONE = { left: false, right: false, jump: false, duck: false, duckHeld: false, dash: false };
let uid = 1;
const item = (kind, lane, s, y = 0) => ({ id: uid++, kind, lane, s, y, len: 0, taken: false });
function scene(items = [], set = {}) { const G = newGame(1, { race: true }); G.course = { items, extend() {}, prune() {} }; return Object.assign(G, set); }
function run(G, secs, input = () => NONE, until = () => false) {
  const ev = []; for (let i = 0; i < secs / DT && !until(G); i++) { step(G, input(G, i), DT); ev.push(...G.events); G.events.length = 0; } return ev;
}
const has = (ev, t) => ev.filter(e => e.type === t).length;

test('the same seed is the same race; it differs from solo and never holds double score', () => {
  const lay = o => { const c = makeCourse(9, o); c.extend(5000); return c.items; }, race = { pace: RACE.top, race: true, end: RACE.finish - 25 };
  assert.deepEqual(lay(race), lay(race)); assert.notDeepEqual(lay(race), lay());
  const items = lay(race); assert.ok(!items.some(i => i.kind === 'boost')); assert.ok(items.filter(i => i.kind === 'dash').length > 6);
  assert.ok(!lay().some(i => i.kind === 'dash'));
  assert.ok(items.every(i => i.s + i.len < RACE.finish), 'the finish straight is clear');
});
test('a race is one full loop through time; solo is endless', () => {
  assert.equal(RACE.finish, ERA_LEN * ERA_IDS.length, 'one loop through every era');
  assert.deepEqual([...new Set(Array.from({ length: RACE.finish / 10 }, (_, i) => eraAt(i * 10).id))], ERA_IDS);
  const solo = makeCourse(9); solo.extend(RACE.finish * 3); assert.ok(solo.items.some(i => i.s > RACE.finish * 2.9), 'solo never ends');
});
test('every course can be run clean, at a normal pace and flat out the whole way', () => {
  for (const flat of [false, true]) for (let seed = 1; seed <= 60; seed++) {
    const G = newGame(seed * 7919, { race: true });
    for (let k = 0; k < 200 / DT && G.race.done === null; k++) {
      const i = autopilot(G); if (flat) { G.race.dash = 1; G.combo = 99; G.race.gap = 999; }
      step(G, i, DT); assert.ok(!G.events.some(e => ['lifelost', 'downed'].includes(e.type)), `seed ${seed} flat ${flat} at ${G.dist}`); G.events.length = 0;
      assert.ok(G.speed <= speedAt(G.dist) * RACE.top + 1e-9);
    }
    assert.ok(G.race.done > 100 && G.race.done < 165, `time ${G.race.done}`);
  }
});
test('eggs charge the boost; it needs a full bar, lasts 3 s and is faster', () => {
  const G = scene(Array.from({ length: 40 }, (_, i) => item('egg', 0, 5 + i, .8)));
  assert.equal(has(run(G, .3, () => ({ ...NONE, dash: true })), 'dash'), 0);
  assert.equal(has(run(G, 6, undefined, g => g.race.meter === 1), 'dashready'), 1);
  const v = G.speed, ev = run(G, 1, (_, i) => ({ ...NONE, dash: i === 0 }));
  assert.equal(has(ev, 'dash'), 1); assert.equal(G.race.meter < .5, true); assert.ok(G.speed > v * 1.15);
  assert.equal(has(run(G, 2.2), 'dashend'), 1); assert.equal(G.race.dash, 0);
});
test('a hit ends the boost, slows you, and costs a life', () => {
  const G = scene([item('boulder', 0, 14)]); G.race.meter = 1;
  const ev = run(G, 3, (_, i) => ({ ...NONE, dash: i === 0 }), g => g.lives < LIVES);
  assert.equal(G.lives, LIVES - 1); assert.equal(G.race.dash, 0); assert.equal(has(ev, 'lifelost'), 1);
  const v = G.speed; run(G, .4); assert.ok(G.speed < v * .75);
});
test('a lost life means limping for a few seconds, then the old speed; a shield or an attack does not', () => {
  const G = scene([item('boulder', 0, 30)]); run(G, 3, undefined, g => g.lives < LIVES); const free = d => speedAt(d);
  run(G, 1.2); assert.ok(G.hurt > 0); assert.ok(G.speed < free(G.dist) * .8, 'slower while it hurts'); assert.ok(G.speed > free(G.dist) * .74, 'but not by much');
  run(G, 2.6); assert.equal(G.hurt, 0); assert.ok(G.speed > free(G.dist) * .97, 'back to speed');
  const S = scene([item('boulder', 0, 30)]); S.power.shield = 1; run(S, 5); assert.equal(S.lives, LIVES); assert.equal(S.limp, 0);
  const A = scene([]); run(A, 1); struck(A, 'x'); run(A, .3); assert.equal(A.limp, 0);
});
test('out of lives: three seconds out, then back with full lives and a clear road, never game over', () => {
  const G = scene([item('boulder', 0, 14), item('boulder', 0, 40)], { lives: 1 });
  let ev = run(G, 3, undefined, g => g.race.down > 0); assert.equal(has(ev, 'downed'), 1); assert.ok(G.alive);
  const at = G.dist; ev = run(G, 2.9); assert.equal(G.dist, at); assert.equal(has(ev, 'back'), 0);
  ev = run(G, 3); assert.equal(has(ev, 'back'), 1); assert.equal(G.lives, LIVES); assert.ok(G.dist > at + 10 && G.alive);
});
test('knocked out in the air, a runner still comes down', () => { const G = scene([], { y: 2, grounded: false }); G.race.down = 3; run(G, 1); assert.equal(G.y, 0); });
test('being behind helps a little, being ahead does not', () => {
  const go = gap => { const G = scene(); G.race.gap = gap; run(G, 5); return G.dist; };
  assert.ok(go(200) > go(0) * 1.03 && go(200) < go(0) * 1.07); assert.equal(go(-50), go(0));
});
test('over the line: one finish, nothing hurts, and the runner stops', () => {
  const G = scene([item('boulder', 0, RACE.finish + 8)], { dist: RACE.finish - 5 });
  const ev = run(G, 6); assert.equal(has(ev, 'finish'), 1); assert.equal(has(ev, 'lifelost'), 0); assert.ok(G.speed < .5);
  const at = G.dist; run(G, 2); assert.ok(G.dist - at < .5);
});
test('attack: one move at a time, then a wait', () => {
  const G = scene(); const ev = run(G, 3, () => ({ ...NONE, attack: true })); assert.equal(has(ev, 'attack'), 2);
});
test('an attack reaches the closest runner beside you, and nobody far, finished or knocked out', () => {
  const me = { dist: 100, x: 0, y: 0 }, o = (id, dist, x, more) => ({ id, dist, x, y: 0, mode: 'run', ...more });
  assert.equal(target(me, [o('a', 103, 2.3), o('b', 101, -2.3)]).id, 'b');
  for (const far of [o('a', 104, 0), o('a', 100, 4.6), o('a', 100, 2.3, { y: 2.1 }), o('a', 100, 2.3, { done: 90 }), o('a', 100, 2.3, { left: true }), o('a', 100, 2.3, { mode: 'crash' })]) assert.equal(target(me, [far]), null);
});
test('being hit: slower, boost gone, no life lost, then a moment of peace; a shield takes it', () => {
  const G = scene(); run(G, 2); G.race.dash = 2; G.combo = 9; const v = G.speed;
  assert.equal(struck(G, 'x'), true); assert.equal(struck(G, 'x'), false); assert.equal(G.lives, LIVES); assert.equal(G.race.dash, 0); assert.equal(G.combo, 0);
  run(G, .4); assert.ok(G.speed < v * .8); run(G, 1.5); assert.equal(struck(G, 'x'), false); run(G, 1); assert.equal(struck(G, 'x'), true);
  const S = scene(); S.power.shield = 1; assert.equal(struck(S, 'x'), true); assert.equal(S.power.shield, 0); assert.equal(S.race.slow, 0);
});
