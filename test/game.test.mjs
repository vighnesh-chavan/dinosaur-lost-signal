import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LANE_W, KINDS, makeCourse, speedAt } from '../src/course.js';
import { DT, newGame, step, autopilot } from '../src/physics.js';
import { ERA_LEN, ERA_IDS, LOOP_LEN, STRIKE_ERA, STRIKE_LEN, eraAt } from '../src/timeline.js';

const NONE = { left: false, right: false, jump: false, duck: false, duckHeld: false };
const press = o => ({ ...NONE, ...o });
let uid = 1;
const item = (kind, lane, s, y, len = 0) => ({ id: uid++, kind, lane, s, y: y ?? (kind === 'ptero' ? 1.6 : KINDS[kind].act === 'take' ? .9 : 0), len: len || (kind === 'slab' ? 26 : 0), taken: false });
/** a game on a hand-built course that never grows */
function scene(items = [], set = {}) {
  const G = newGame(1);
  G.course = { items, extend() {}, prune() {} }; G.lives = 1;      // one life, so the first hit ends the run
  return Object.assign(G, set);
}
/** steps until `until(G)` or `secs` pass; collects events */
function run(G, secs, input = () => NONE, until = () => false) {
  const events = [];
  for (let i = 0; i < secs / DT && G.alive && !until(G); i++) { step(G, input(G, i), DT); events.push(...G.events); G.events.length = 0; }
  return events;
}
const types = ev => ev.map(e => e.type);
const hazard = it => KINDS[it.kind].act !== 'take';

test('speed starts at 13 and never stops rising, without jumps', () => {
  assert.equal(speedAt(0), 13);
  for (let d = 0; d < 100000; d += 10) { const more = speedAt(d + 10) - speedAt(d); assert.ok(more > 0 && more < .2, `${more} at ${d}`); }
  for (const [d, v] of [[2000, 33], [LOOP_LEN, 39], [10000, 50], [20000, 62]]) assert.ok(Math.abs(speedAt(d) - v) < 1, `${speedAt(d)} at ${d}`);
  assert.ok(speedAt(LOOP_LEN) - speedAt(LOOP_LEN - 1000) > 2.5, 'still clearly rising at the end of a race');
  assert.ok(speedAt(50000) * 1.3 * DT < 1.1, 'far out and boosting, one step is still shorter than the thinnest hazard');
});

// ---- time rifts
/** how far Pip really gets in `secs` from `from`, speeding up as he goes */
function travel(from, secs) { let d = from; for (let t = 0; t < secs - 1e-9; t += DT) d += speedAt(d) * DT; return d - from; }
const endsStrike = R => eraAt(R - 1).index === STRIKE_ERA;
/** half depth of the models (a bit more than the hit boxes) */
const halfDepth = k => ({ wagon: 1.7, boulder: 1, ptero: .6 }[k] ?? KINDS[k].d / 2);
const edges = it => (it.kind === 'slab' ? [it.s, it.s + it.len] : [it.s - halfDepth(it.kind), it.s + halfDepth(it.kind)]);
const isPower = it => ['magnet', 'shield', 'boost'].includes(it.kind);

test('rifts are clear: nothing solid from 14 m before to 1.9 s after, no slab across one, a quiet strike', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const c = makeCourse(seed); c.extend(6 * LOOP_LEN);
    const solid = c.items.filter(hazard);
    for (let R = ERA_LEN; R < 6 * LOOP_LEN; R += ERA_LEN) {
      const strike = endsStrike(R), lo = R - (strike ? STRIKE_LEN : 14), hi = R + travel(R, 1.9);
      for (const it of solid) { const [a, b] = edges(it); assert.ok(b <= lo || a >= hi, `seed ${seed} rift ${R}: ${it.kind} at ${a.toFixed(1)}..${b.toFixed(1)} in ${lo}..${hi.toFixed(1)}`); }
      if (!strike) continue;
      const inside = c.items.filter(i => i.s >= R - STRIKE_LEN && i.s < R);
      const eggs = inside.filter(i => i.kind === 'egg');
      assert.ok(eggs.length >= 20 && eggs.length <= 36, `seed ${seed} rift ${R}: ${eggs.length} eggs in the strike`);
      assert.equal(new Set(eggs.map(e => e.lane)).size, 3, 'egg lines use every lane');
      assert.ok(inside.filter(isPower).length <= 1);
      assert.ok(inside.every(i => i.kind === 'egg' || isPower(i)));
    }
  }
});

test('nothing appears close in front of Pip: all of the course is laid at least 200 m ahead', () => {
  for (let seed = 1; seed <= 3; seed++) {
    const G = newGame(seed);
    let top = Math.max(...G.course.items.map(i => i.id));
    while (G.dist < 2 * LOOP_LEN) {
      step(G, autopilot(G), DT); G.events.length = 0;
      for (let i = G.course.items.length - 1; i >= 0 && G.course.items[i].id > top; i--) assert.ok(G.course.items[i].s - G.dist >= 200, `seed ${seed}: ${G.course.items[i].kind} appeared ${(G.course.items[i].s - G.dist).toFixed(1)} m ahead`);
      top = Math.max(top, G.course.items.at(-1)?.id ?? 0);
    }
  }
});

test('G.era follows Pip and an era event marks every rift crossed', () => {
  const G = scene();
  assert.deepEqual(G.era, eraAt(0));
  const crossed = [];
  let held = G.era;
  while (G.dist < LOOP_LEN + 2 * ERA_LEN + 20) {
    const before = G.dist;
    step(G, NONE, DT);
    assert.deepEqual(G.era, eraAt(G.dist));
    const ev = G.events.filter(e => e.type === 'era'); G.events.length = 0;
    if (Math.floor(G.dist / ERA_LEN) === Math.floor(before / ERA_LEN)) { assert.equal(ev.length, 0); assert.equal(G.era, held, 'same object between rifts'); }
    else { assert.equal(ev.length, 1); crossed.push(ev[0]); held = G.era; }
  }
  assert.deepEqual(crossed, [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => ({ type: 'era', index: n % ERA_IDS.length, loop: Math.floor(n / ERA_IDS.length), id: ERA_IDS[n % ERA_IDS.length] })));
});

test('starting part way through time is silent', () => {
  const G = newGame(4); G.dist = 3 * ERA_LEN + 5;
  step(G, NONE, DT);
  assert.ok(!types(G.events).includes('era'));
  assert.deepEqual(G.era, eraAt(G.dist));
});

test('jump height and duration', () => {
  const G = scene();
  let apex = 0, steps = 0;
  step(G, press({ jump: true }), DT);
  assert.deepEqual(types(G.events), ['jump']);
  while (!G.grounded) { apex = Math.max(apex, G.y); step(G, NONE, DT); steps++; assert.ok(steps < 200); }
  assert.ok(Math.abs(apex - 2.3) < .03, `apex ${apex}`);
  assert.ok(Math.abs((steps + 1) * DT - .65) < .03, `air ${(steps + 1) * DT}`);
});

test('duck lasts 0.65 s, longer while held; air duck drops fast into a duck', () => {
  let G = scene();
  step(G, press({ duck: true, duckHeld: true }), DT);
  run(G, .55); assert.ok(G.duck > 0); run(G, .15); assert.equal(G.duck, 0);
  G = scene();
  step(G, press({ duck: true, duckHeld: true }), DT);
  run(G, 1.5, () => press({ duckHeld: true })); assert.ok(G.duck > 0);
  G = scene();
  step(G, press({ jump: true }), DT); run(G, .2);
  step(G, press({ duck: true }), DT);
  run(G, .14); assert.ok(G.grounded); assert.ok(G.duck > 0);
});

test('input buffer 0.12 s and coyote 0.08 s', () => {
  const late = before => { const G = scene(); step(G, press({ jump: true }), DT); run(G, .65 - before); step(G, press({ jump: true }), DT); return types(run(G, .3)).includes('jump'); };
  assert.ok(late(.07));
  assert.ok(!late(.25));
  const off = after => { const G = scene([item('slab', 0, 0, 0)], { dist: 25.9, y: 2.1 }); run(G, 1, () => NONE, g => !g.grounded); run(G, after); step(G, press({ jump: true }), DT); return types(G.events).includes('jump'); };
  assert.ok(off(.05));
  assert.ok(!off(.11));
});

test('lane change takes about 0.18 s, works in the air, stops at the edges', () => {
  const G = scene();
  step(G, press({ right: true }), DT); run(G, .08); assert.ok(G.x > .3 && G.x < 2);
  run(G, .11); assert.equal(G.x, LANE_W);
  step(G, press({ right: true }), DT); assert.equal(G.lane, 1);
  step(G, press({ jump: true }), DT); step(G, press({ left: true }), DT); run(G, .2); assert.equal(G.x, 0); assert.ok(!G.grounded);
});

test('each hazard is deadly head on, and its action beats it', () => {
  const at = (kind, lane, input) => { const G = scene([item(kind, lane, 10)]); run(G, 1.2, input); return G; };
  const when = (t, o) => g => (10 - g.dist) / g.speed <= t && (10 - g.dist) > 0 ? press(o) : NONE;
  for (const [kind, k] of Object.entries(KINDS)) {
    if (k.act === 'take' || k.act === 'climb') continue;
    const G = at(kind, 0); assert.equal(G.crash, kind); assert.equal(G.alive, false);
    if (k.act === 'jump') assert.ok(at(kind, 0, when(.33, { jump: true })).alive, kind);
    if (k.act === 'duck') assert.ok(at(kind, 0, when(.2, { duck: true })).alive, kind);
    if (k.act === 'dodge') assert.ok(!at(kind, 0, when(.33, { jump: true })).alive, kind + ' must not be jumpable');
  }
  for (const y of [1.4, 1.8]) { const still = scene([item('ptero', 0, 10, y)]); run(still, 1.2); assert.equal(still.crash, 'ptero'); const G = scene([item('ptero', 0, 10, y)]); run(G, 1.2, when(.2, { duck: true })); assert.ok(G.alive); }
});

test('slab: ramp up, run the top, drop off the end', () => {
  const G = scene([item('slab', 0, 5)]);
  run(G, 2, () => NONE, g => g.dist > 8); assert.ok(Math.abs(G.y - 2.1 * (G.dist - 5) / 6) < .05); assert.ok(G.grounded);
  run(G, 2, () => NONE, g => g.dist > 20); assert.equal(G.y, 2.1);
  step(G, press({ jump: true }), DT); run(G, .7); assert.equal(G.y, 2.1);
  run(G, 2, () => NONE, g => g.dist > 40); assert.equal(G.y, 0); assert.ok(G.alive);
});

test('slab side: bump back, a second bump within 5 s crashes, later one does not', () => {
  const slabs = () => [item('slab', 1, 0, 0, 26), item('slab', 1, 26, 0, 26), item('slab', 1, 52, 0, 26), item('slab', 1, 78, 0, 26)];
  const G = scene(slabs(), { dist: 10 });
  step(G, press({ right: true }), DT);
  let ev = [...G.events, ...run(G, .5)];
  assert.equal(types(ev).filter(t => t === 'bump').length, 1);
  assert.equal(G.lane, 0); assert.equal(G.x, 0); assert.ok(G.alive);
  step(G, press({ right: true }), DT); ev = [...G.events, ...run(G, .5)];
  assert.equal(G.crash, 'slab'); assert.ok(types(ev).includes('crash'));
  const H = scene(slabs().concat([item('slab', 1, 104), item('slab', 1, 130)]), { dist: 10 });
  step(H, press({ right: true }), DT); run(H, 5.2); step(H, press({ right: true }), DT); run(H, .5); assert.ok(H.alive);
});

test('slab flank cannot be crossed by a double tap, from either side', () => {
  for (const side of [-1, 1]) {
    const G = scene([item('slab', 0, 0)], { dist: 10, lane: side, x: side * LANE_W });
    const key = side < 0 ? { right: true } : { left: true };
    step(G, press(key), DT); step(G, press(key), DT);
    const ev = [...G.events, ...run(G, .6)];
    assert.equal(types(ev).filter(t => t === 'bump').length, 1);
    assert.equal(G.lane, side); assert.equal(G.x, side * LANE_W); assert.ok(G.alive);
  }
});

test('no pickup is bait: at least 0.4 s of road before the next hazard in its lane', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const c = makeCourse(seed); c.extend(14000);
    for (const p of c.items.filter(i => ['magnet', 'shield', 'boost'].includes(i.kind)))
      for (const h of c.items.filter(i => hazard(i) && i.kind !== 'slab' && (KINDS[i.kind].wide || i.lane === p.lane) && i.s > p.s))
        assert.ok(h.s - p.s >= .4 * speedAt(p.s), `seed ${seed} ${p.kind} ${(h.s - p.s).toFixed(1)} m before ${h.kind}`);
  }
});

test('slab: jumping across onto the top is fine; leaving it sideways is fine', () => {
  const G = scene([item('slab', 1, 0)], { dist: 8 });
  step(G, press({ jump: true }), DT); run(G, .12);
  step(G, press({ right: true }), DT);
  const ev = run(G, .6);
  assert.ok(!types(ev).includes('bump')); assert.equal(G.lane, 1); assert.equal(G.y, 2.1);
  step(G, press({ left: true }), DT); const e2 = run(G, .6);
  assert.ok(!types(e2).includes('bump')); assert.equal(G.y, 0);
});

test('shield absorbs one crash with a short grace', () => {
  const G = scene([item('shield', 0, 4), item('saguaro', 0, 12), item('saguaro', 0, 20), item('saguaro', 0, 50)]);
  let ev = run(G, 2, () => NONE, g => g.dist > 14);
  assert.deepEqual(types(ev).filter(t => t !== 'egg'), ['power', 'shieldbreak']); assert.equal(ev[0].kind, 'shield');
  assert.equal(G.power.shield, 0);
  run(G, 1, () => NONE, g => g.dist > 24); assert.ok(G.alive);
  run(G, 4); assert.equal(G.crash, 'saguaro');
});

test('three lives: a hit costs one, clears the way and gives 2 s of safety; the last one ends the run', () => {
  assert.equal(newGame(1).lives, 3);
  const walls = [10, 20, 60, 110].map(s => item('saguaro', 0, s)), G = scene(walls, { lives: 3 });
  const ev = run(G, 1.5, () => NONE, g => g.dist > 24);
  assert.deepEqual(types(ev), ['lifelost']); assert.equal(ev[0].left, 2); assert.equal(ev[0].kind, 'saguaro');
  assert.ok(walls[0].taken && !walls[1].taken); assert.equal(G.lives, 2);
  const rest = run(G, 12); assert.deepEqual(types(rest), ['lifelost', 'crash']);
  assert.equal(G.lives, 0); assert.equal(G.alive, false); assert.equal(G.crash, 'saguaro');
});

test('a shield is spent before a life', () => {
  const G = scene([item('saguaro', 0, 10)], { lives: 3 }); G.power.shield = 1;
  assert.deepEqual(types(run(G, 1.5)), ['shieldbreak']); assert.equal(G.lives, 3);
});

test('clipping a ledge twice costs one life, then the count starts over', () => {
  const G = scene([item('slab', 0, 0, 0, 400)], { dist: 10, lane: -1, x: -LANE_W, lives: 3 });
  const clip = () => { step(G, press({ right: true }), DT); const e = types(G.events); G.events.length = 0; return [...e, ...types(run(G, .6))].filter(t => t !== 'lane'); };
  assert.deepEqual(clip(), ['bump']); assert.deepEqual(clip(), ['bump', 'lifelost']); assert.equal(G.lives, 2);
  run(G, 2); assert.deepEqual(clip(), ['bump']); assert.equal(G.lives, 2);
});

test('hearts add a life up to five; a spare one pays 250 points', () => {
  const G = scene([4, 8, 12].map(s => item('life', 0, s)), { lives: 3 });
  const ev = run(G, 2); assert.deepEqual(ev.map(e => [e.type, e.kind, e.full]), [['power', 'life', false], ['power', 'life', false], ['power', 'life', true]]);
  assert.equal(G.lives, 5); assert.ok(Math.abs(G.score - G.dist - 250) < 1);
});

test('hearts lie on the road every 600 to 1200 m, never as bait or on top of something', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const c = makeCourse(seed); c.extend(14000);
    const l = c.items.filter(i => i.kind === 'life');
    assert.ok(l[0].s >= 350 && l[0].s <= 900, `first heart ${l[0].s}`);
    for (let i = 1; i < l.length; i++) assert.ok(l[i].s - l[i - 1].s >= 600 && l[i].s - l[i - 1].s <= 1200, `seed ${seed} gap ${l[i].s - l[i - 1].s}`);
    for (const p of l) for (const h of c.items) {
      if (h === p) continue;
      const shares = KINDS[h.kind].wide || h.lane === p.lane;
      if (shares && hazard(h) && h.kind !== 'slab' && h.s > p.s) assert.ok(h.s - p.s >= .4 * speedAt(p.s), `seed ${seed} bait ${h.kind}`);
      if (h.lane === p.lane && h.kind === 'slab') assert.ok(p.s < h.s - 1 || p.s > h.s + h.len + 1);
      if (h.lane === p.lane && !hazard(h)) assert.ok(Math.abs(h.s - p.s) > 1.5, `seed ${seed} ${h.kind} on a heart`);
    }
  }
});

test('magnet pulls eggs from all lanes; boost doubles score', () => {
  const eggs = [-1, 0, 1].map(l => item('egg', l, 30));
  const G = scene([item('magnet', 0, 5), ...eggs]);
  run(G, 4); assert.equal(G.eggs, 3); assert.equal(G.power.magnet > 4, true);
  run(G, 5); assert.equal(G.power.magnet, 0);
  const P = scene(eggs.map(e => ({ ...e, taken: false }))); run(P, 4); assert.equal(P.eggs, 1);
  assert.ok(Math.abs(P.score - (P.dist + 10)) < 1, `${P.score} ${P.dist}`);
  const B = scene([item('boost', 0, 1)]); run(B, .2); assert.equal(B.mult, 2);
  const s = B.score, d = B.dist; run(B, 1); assert.ok(Math.abs((B.score - s) - 2 * (B.dist - d)) < .5);
  run(B, 10); assert.equal(B.mult, 1); assert.equal(B.power.boost, 0);
});

test('milestone every 500 points', () => {
  const G = scene(); const ev = run(G, 80, () => NONE, g => g.score > 1100).filter(e => e.type === 'milestone');
  assert.deepEqual(ev.map(e => e.score), [500, 1000]);
});

test('course content: start distances, pickups, every kind, unique ids', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 20; seed++) {
    const c = makeCourse(seed); c.extend(14000);
    const ids = new Set();
    for (const it of c.items) {
      seen.add(it.kind); ids.add(it.id);
      assert.ok(it.s >= 60, 'first 60 m empty');
      const k = KINDS[it.kind];
      if (k.wide) { assert.equal(it.lane, 0); assert.ok(it.s >= 150); }
      if (it.kind === 'ptero') { assert.ok(it.s >= 300); assert.ok(it.y >= 1.35 && it.y <= 2); }
      if (it.kind === 'slab') { assert.ok(it.s >= 250); assert.equal(it.len, 26); }
    }
    assert.equal(ids.size, c.items.length);
    const p = c.items.filter(i => ['magnet', 'shield', 'boost'].includes(i.kind)).map(i => i.s).sort((a, b) => a - b);
    for (let i = 1; i < p.length; i++) assert.ok(p[i] - p[i - 1] >= 250 && p[i] - p[i - 1] <= 440, `pickup gap ${p[i] - p[i - 1]}`);
    assert.ok(p.length >= 34);
  }
  assert.deepEqual([...seen].sort(), Object.keys(KINDS).filter(k => k !== 'dash').sort(), 'lightning bolts are for races');
});

test('every row is survivable at 34 to 54 m/s, from every lane you can be in', () => {
  let rowsChecked = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const c = makeCourse(seed); c.extend(14100);
    const rows = [];
    for (const it of c.items.filter(i => hazard(i) && i.s > 2600 && i.s < 14000).sort((a, b) => a.s - b.s)) {
      const r = rows.at(-1);
      if (r && it.s < r.end + 3) { r.items.push(it); r.end = Math.max(r.end, it.s + it.len); }
      else rows.push({ items: [it], s: it.s, end: it.s + it.len });
    }
    let lanes = [-1, 0, 1], from = rows[0].s - 40;
    for (const row of rows) {
      const next = new Set();
      for (const lane of lanes) {
        let ok = false;
        for (const target of [-1, 0, 1]) for (const act of ['none', 'jump', 'duck']) {
          const G = scene(row.items, { dist: from, lane, x: lane * LANE_W });
          let done = false;
          const ev = run(G, 4, g => {
            const near = row.items.filter(i => i.kind !== 'slab' && (i.lane === target || KINDS[i.kind].wide));
            const ahead = near.length && (near[0].s - g.dist) / g.speed;
            const go = !done && near.length && ahead <= (act === 'jump' ? .32 : .2);
            if (go) done = true;
            return press({ left: g.lane > target, right: g.lane < target, jump: go && act === 'jump', duck: go && act === 'duck' });
          }, g => g.dist > row.end + 2 && g.grounded);
          if (G.alive && !types(ev).includes('bump')) { ok = true; next.add(G.lane); }
        }
        assert.ok(ok, `seed ${seed} row at ${row.s.toFixed(0)} from lane ${lane}: ${row.items.map(i => i.kind + i.lane)}`);
      }
      lanes = [...next]; from = row.end + 3 + (row.items.some(i => i.kind === 'slab') ? 9 : 0); rowsChecked++;
      const following = rows[rows.indexOf(row) + 1];
      if (following) assert.ok(following.s - row.end > speedAt(row.end) * .9, `rows too close at ${row.end}`);
    }
  }
  assert.ok(rowsChecked > 1500, `${rowsChecked}`);
});

test('autopilot runs 4000 m on 150 seeds (60 of them on to 14000 m) without crash, bump or lost shield; item list stays small', () => {
  const tally = {};
  for (let seed = 1; seed <= 150; seed++) {
    const G = newGame(seed * 7919);
    let max = 0;
    const goal = seed <= 60 ? 14000 : 4000;
    while (G.alive && G.dist < goal) {
      step(G, autopilot(G), DT);
      for (const e of G.events) { tally[e.type] = (tally[e.type] ?? 0) + 1; assert.ok(!['bump', 'shieldbreak', 'lifelost'].includes(e.type), `seed ${seed} ${e.type} at ${G.dist}`); }
      G.events.length = 0; max = Math.max(max, G.course.items.length);
    }
    assert.ok(G.alive, `seed ${seed} hit ${G.crash} at ${G.dist.toFixed(1)}`);
    assert.ok(max < 160, `items ${max}`);
  }
  for (const t of ['jump', 'land', 'duck', 'lane', 'egg', 'power', 'milestone', 'era']) assert.ok(tally[t] > 0, t);
});

test('far out it is fast but still fair: the autopilot runs to 40 km, at over 75 m/s', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const G = newGame(seed * 104729);
    while (G.alive && G.dist < 40000) { step(G, autopilot(G), DT); for (const e of G.events) assert.ok(!['bump', 'shieldbreak', 'lifelost'].includes(e.type), `seed ${seed} ${e.type} at ${G.dist}`); G.events.length = 0; }
    assert.ok(G.speed > 75);
  }
});

test('autopilot does not change the game', () => {
  const G = newGame(3); run(G, 30, g => autopilot(g));
  const snap = JSON.stringify(G); autopilot(G); assert.equal(JSON.stringify(G), snap);
});

test('a do-nothing player dies early on every seed', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const G = newGame(seed); G.lives = 1; run(G, 120);
    assert.equal(G.alive, false); assert.ok(G.dist < 1500, `seed ${seed} lived ${G.dist}`);
    const d = G.dist; step(G, press({ jump: true }), DT); assert.equal(G.dist, d);
  }
});

test('determinism: same seed, same run; chunked extend matches one big extend', () => {
  const play = () => { const G = newGame(99); run(G, 60, g => autopilot(g)); return JSON.stringify(G); };
  assert.equal(play(), play());
  const a = makeCourse(5), b = makeCourse(5); a.extend(3000); for (let s = 0; s <= 3000; s += 7) b.extend(s); b.extend(3000);
  assert.deepEqual(a.items, b.items);
  const c = makeCourse(6); c.extend(3000);
  const d = makeCourse(5), e = makeCourse(5); d.extend(9000); for (let s = 0; s <= 9000; s += 3) e.extend(s); assert.deepEqual(d.items, e.items); assert.notDeepEqual(a.items, c.items);
});

test('prune drops what is behind and keeps the same array', () => {
  const c = makeCourse(2); c.extend(2000); const arr = c.items; c.prune(1000);
  assert.equal(c.items, arr); assert.ok(arr.every(i => i.s + i.len >= 1000)); assert.ok(arr.length > 0);
});
