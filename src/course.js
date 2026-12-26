// The endless course through time: rows of hazards, eggs and pickups, generated from a seed.
import { ERA_LEN, STRIKE_ERA, STRIKE_LEN, eraAt } from './timeline.js';

export const LANE_W = 2.3;

// Hit boxes, a bit smaller than the models so near misses feel fair. y0 is measured from item.y.
const kind = (act, w, h, d, y0 = 0, wide = false) => ({ act, wide, w, h, y0, d });
export const KINDS = {
  barrel: kind('jump', 1.36, .78, .7),
  prickly: kind('jump', 1.44, .86, .7),
  log: kind('jump', 7.6, .7, .6, 0, true),
  ribs: kind('duck', 7.8, 1.2, .5, 1.3, true),
  ptero: kind('duck', 1.5, .66, .7, -.33),        // item.y is the body centre
  saguaro: kind('dodge', 1.2, 3, .7),
  boulder: kind('dodge', 1.7, 2.5, 1.5),
  wagon: kind('dodge', 1.6, 2.5, 2.8),
  slab: kind('climb', 2.1, 2.1, 26),              // item.s is the front edge; see slabHeight
  egg: kind('take', .7, .7, .7),
  magnet: kind('take', .8, .8, .8),
  shield: kind('take', .8, .8, .8),
  boost: kind('take', .8, .8, .8),
  life: kind('take', .8, .8, .8),
  dash: kind('take', .9, .9, .9),                 // races only: charges the tail boost
};

export const JUMP_V = 4 * 2.3 / .65, GRAVITY = 8 * 2.3 / (.65 * .65);

/** Never stops rising. A quick start from 13 to 33 m/s over the first 2 km, then 3 m/s more per km, easing off very slowly:
    39 after one loop (where a race ends), 50 at 10 km, 62 at 20 km. */
const GAIN = .003, SPREAD = 25, TURN = 2500 * (1 - GAIN * 2500 / 42), CRUISE = 13 + 21 * (TURN / 2500) * (2 - TURN / 2500);      // TURN: where the start has slowed to GAIN
export function speedAt(dist) {
  if (dist >= TURN) return CRUISE + SPREAD * Math.log1p((dist - TURN) * GAIN / SPREAD);
  const u = Math.max(0, dist / 2500); return 13 + 21 * u * (2 - u);
}

// Time rifts: nothing solid from RIFT_BEFORE metres ahead of one until RIFT_AFTER seconds past it,
// nor in the last STRIKE_LEN of the strike era, while the missile falls.
const RIFT_BEFORE = 14, RIFT_AFTER = 1.9;
const HALF_DEPTH = 1.7;      // the longest model (the wagon) reaches this far from item.s
const SLAB_ROOM = 28;        // a slab run, neighbours and all, ends this far past its start

/** the first clear stretch that something at s or further on could run into */
function clearZone(s, pace) {
  let rift = Math.max(1, Math.floor(s / ERA_LEN)) * ERA_LEN, hi;
  // Pip is still speeding up as he leaves a rift, so measure with his speed a little further on
  while ((hi = rift + RIFT_AFTER * pace * speedAt(rift + 80)) <= s - HALF_DEPTH) rift += ERA_LEN;
  const strike = eraAt(rift - 1).index === STRIKE_ERA;
  return { rift, strike, lo: rift - (strike ? STRIKE_LEN : RIFT_BEFORE), hi };
}

/** ground height of a slab, ds metres past its front edge */
export function slabHeight(item, ds) {
  if (ds < 0 || ds > item.len) return 0;
  return KINDS.slab.h * Math.min(1, ds / 6);
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const JUMPS = ['barrel', 'prickly'], WALLS = ['saguaro', 'boulder', 'wagon'], POWERS = ['magnet', 'shield', 'boost'], RACE_POWERS = ['dash', 'magnet', 'dash', 'shield', 'dash'];

/** pace: space everything for running this much faster than solo; end: no more course past here; race: boosters instead of double score */
export function makeCourse(seed, { pace = 1, end = Infinity, race = false } = {}) {
  const rand = rng(seed), items = [], every = race ? .55 : 1;
  const pick = list => list[Math.floor(rand() * list.length)];
  let turn = 0; const nextKind = () => (race ? RACE_POWERS[turn++ % RACE_POWERS.length] : pick(POWERS));     // races: boosters at a steady rate, not by luck
  const shuffled = () => { const l = [-1, 0, 1]; for (let i = 2; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  let id = 1, cursor = 75, last = 60, nextPower = 190 + rand() * 90, nextLife = 400 + rand() * 150;

  const add = (kind, lane, s, y = 0, len = 0) => items.push({ id: id++, kind, lane, s, y, len, taken: false });
  const ptero = (lane, s) => add('ptero', lane, s, 1.4 + rand() * .4);
  const eggLine = (lane, s, n, y = .8) => { for (let i = 0; i < n; i++) add('egg', lane, s + i * 2.2, y); };
  /** eggs along the path of a jump taken over an obstacle at s */
  const eggArc = (lane, s) => {
    const v = speedAt(s);
    for (let i = -2; i <= 2; i++) {
      const t = .325 + i * .11;
      add('egg', lane, s + i * .11 * v, .8 + JUMP_V * t - GRAVITY * t * t / 2);
    }
  };
  const jumper = (lane, s, eggs) => { add(pick(JUMPS), lane, s); if (eggs) eggArc(lane, s); };

  function slabRun(s) {
    const [a, b, c] = shuffled(), len = 26;
    add('slab', a, s, 0, len);
    for (let i = 0; i < 8; i++) { const ds = 3 + i * 2.6; add('egg', a, s + ds, slabHeight({ len }, ds) + .8); }
    // Neighbours only ever hold things you can jump or duck, so nobody has to swerve into the slab's side.
    const roll = rand();
    if (roll < .35) jumper(b, s + 14, rand() < .5);
    else if (roll < .55 && s > 300) ptero(b, s + 15);
    else if (roll < .72) add('slab', b, s, 0, len);
    if (rand() < .3) jumper(c, s + 19);
    return len;
  }

  /** builds one row at s, with `room` metres before the next clear zone, and returns how far it stretches */
  function row(s, room) {
    const [a, b, c] = shuffled(), roll = rand();
    if (s > 250 && roll < .13 && room >= SLAB_ROOM) return slabRun(s);
    if (s > 150 && roll < .26) {
      if (rand() < .5) { add('log', 0, s); if (rand() < .5) eggArc(a, s); }
      else add('ribs', 0, s, 0);
    } else if (s > 300 && roll < .40) {
      ptero(a, s);
      if (rand() < .6) add(pick(WALLS), b, s);
      if (s > 800 && rand() < .5) jumper(c, s);
    } else if (roll < .60) {                         // two lanes walled off
      add(pick(WALLS), a, s); add(pick(WALLS), b, s);
      const third = rand();
      if (third < .3) jumper(c, s, true);
    } else if (roll < .76 && s > 120) {              // all three busy, one can be jumped
      jumper(a, s, rand() < .4); add(pick(WALLS), b, s);
      if (s > 300 && rand() < .5) ptero(c, s); else add(pick(rand() < .5 ? JUMPS : WALLS), c, s);
    } else {                                         // one thing, plus an egg line beside it
      if (rand() < .55) jumper(a, s, rand() < .65);
      else add(pick(WALLS), a, s);
      if (rand() < .5) eggLine(b, s - 4, 5);
    }
    return 0;
  }

  /** lays a whole clear zone: only eggs, and a pickup if one is due */
  function quiet({ rift, strike, hi }) {
    const v = speedAt(hi) * pace, from = last + 12;
    let power = null;
    const due = Math.max(nextPower, from);
    if (due <= hi - .45 * v) {                       // never bait right in front of the next row
      power = { lane: pick([-1, 0, 1]), s: due };
      add(nextKind(), power.lane, due, .9);
      nextPower = due + (255 + rand() * 60) * every;
    }
    const egg = (lane, s) => { if (!power || power.lane !== lane || Math.abs(power.s - s) > 3) add('egg', lane, s, .8); };
    if (strike) {                                    // short lines weaving across the road under the falling missile
      const [a, b, c] = shuffled();
      [a, b, c, b, a, b].forEach((lane, n) => { for (let i = 0; i < 5; i++) egg(lane, rift - STRIKE_LEN + 12 + n * 27 + i * 2.2); });
    } else {                                         // a few eggs leading into the rift
      for (let s = Math.max(from, rift - 17); s <= rift - 4; s += 2.2) egg(0, s);
    }
    last = hi;
    cursor = hi + v * (.9 + rand() * .3);
  }

  // Lays the course until everything before toS is down. Looping on `last`, not `cursor`, means the eggs
  // in a long gap are there well before Pip can see them.
  function extend(toS) {
    toS = Math.min(toS, end);
    while (last < toS) {
      if (cursor > end) { last = Infinity; return; }
      const s = cursor, zone = clearZone(s, pace);
      if (s + HALF_DEPTH > zone.lo) { quiet(zone); continue; }
      // eggs and pickups live in the clear road before the row
      const from = last + 3, to = s - Math.max(9, .22 * speedAt(s) + 1);        // stop short of any egg arc
      const at = (last + s) / 2;                 // mid-gap: never bait right in front of a wall
      if (at >= nextPower) {
        add(nextKind(), pick([-1, 0, 1]), at, .9);
        nextPower = at + (255 + rand() * 60) * every;
      } else if (at >= nextLife) {
        add('life', pick([-1, 0, 1]), at, .9);
        nextLife = at + 620 + rand() * 180;
      } else if (rand() < (race ? .75 : .3) && to - from > 9) eggLine(pick([-1, 0, 1]), from, Math.min(race ? 9 : 6, Math.floor((to - from) / 2.2)));
      const len = row(s, zone.lo - s);
      last = s + len;
      // gaps are measured in seconds: room to cross two lanes, jump, and recover
      const hard = Math.min(1, s / 2500);
      cursor = last + speedAt(last) * pace * (1.3 - .25 * hard + rand() * .35);
    }
  }

  function prune(beforeS) {
    let n = 0;
    for (const it of items) if (it.s + it.len >= beforeS) items[n++] = it;
    items.length = n;
  }

  return { items, extend, prune };
}
