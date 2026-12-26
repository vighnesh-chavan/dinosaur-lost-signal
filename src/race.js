// Race rules on top of the solo simulation: tail boosts ("dash"), streaks, catching up, being knocked out for a moment.
// Pure numbers. Speeds are factors on the solo speed; together they never pass TOP, which the race course is spaced for.
import { LOOP_LEN } from './timeline.js';
import { hardness } from './course.js';
// a race is one full loop through time: the last rift, back to the dinosaurs, is the finish line
export const RACE = { finish: LOOP_LEN, dash: 3, down: 3, top: 1.36,
  attack: .55, cool: 2.2, safe: 2.5, reach: 3.4, side: 3.0 };     // reach: metres ahead or behind, side: metres across
const STREAK = .08, STREAK_EGGS = 40, CHASE = .06, CHASE_FAR = 160, DASH = .24, PER_EGG = .034, PER_PICKUP = .4, SOLO_DASH = .3;

export const newRace = () => ({ finish: RACE.finish, meter: 0, dash: 0, down: 0, slow: 0, gap: 0, done: null, attack: 0, cool: 0, safe: 0 });

/** where each seat lines up: six abreast to look at, in the nearest lane for the rules */
export const gridX = seat => (seat - 2.5) * 1.3;
export const startLane = seat => (seat < 2 ? -1 : seat < 4 ? 0 : 1);

/** the same tail boost in solo. Nothing there is spaced for the extra speed, so while it lasts the runner smashes through. */
export const newTail = () => ({ meter: 0, dash: 0, surge: 0 });

const down = (t, dt) => (t > dt ? t - dt : 0);
const say = (G, type, more) => G.events.push({ type, ...more });

/** the speed wanted now, as a factor on solo speed */
export function factor(G) {
  const r = G.race;
  const plus = STREAK * Math.min(1, G.combo / STREAK_EGGS) + CHASE * Math.min(1, Math.max(0, r.gap / CHASE_FAR)) + (r.dash > 0 ? DASH : 0);
  return Math.min(RACE.top, 1 + plus) * (1 - .45 * r.slow);
}

export function charge(G, kind) {
  const r = G.race ?? G.tail, was = r.meter;
  r.meter = Math.min(1, r.meter + (kind === 'egg' ? PER_EGG : PER_PICKUP) * (G.race ? 1 : 1 - .5 * hardness(G.dist)));      // solo: the bar fills more slowly further on, or boosts would carry anybody through
  if (r.meter > .999) r.meter = 1;
  if (was < 1 && r.meter === 1) say(G, 'dashready');
}

/** solo, once per step: returns the factor on the speed */
export function tailStep(G, input, dt) {
  const t = G.tail;
  if (t.dash > 0) { t.dash = down(t.dash, dt); if (!t.dash) { G.grace = Math.max(G.grace, .9); say(G, 'dashend'); } }
  if (input.dash && t.meter >= 1) { t.meter = 0; t.dash = RACE.dash; say(G, 'dash'); }
  t.surge += ((t.dash > 0 ? 1 : 0) - t.surge) * (1 - Math.exp(-5 * dt)); if (!t.dash && t.surge < .002) t.surge = 0;
  return 1 + SOLO_DASH * t.surge;
}

/** a hit costs speed and ends a dash */
export function stagger(G, much = 1) {
  const r = G.race; r.slow = Math.max(r.slow, much);
  if (r.dash > 0) { r.dash = 0; say(G, 'dashend', { hit: true }); }
}

/** out of lives: sit out for a moment instead of losing */
export function knockout(G, kind, lives) {
  stagger(G); G.race.down = RACE.down; G.lives = lives; G.grace = 0; G.speed = 0; say(G, 'downed', { kind });
}

/** who an attack would reach: the closest of others ({ id, dist, x, y, ... }), or null */
export function target(me, others) {
  let best = null, near = 9;
  for (const o of others) {
    if (o.left || o.away || o.done || o.mode === 'crash') continue;
    const along = Math.abs(o.dist - me.dist), across = Math.abs(o.x - me.x);
    if (along > RACE.reach || across > RACE.side || Math.abs(o.y - me.y) > 1.8) continue;
    if (along + across * .5 < near) { near = along + across * .5; best = o; }
  }
  return best;
}
/** somebody's attack landed on this runner: a stumble, never a life. Returns false when it had no effect. */
export function struck(G, by) {
  const r = G.race;
  if (r.done !== null || r.down > 0 || r.safe > 0 || G.grace > 0) return false;
  r.safe = RACE.safe;
  if (G.power.shield > 0) { G.power.shield = 0; say(G, 'shieldbreak', { by }); return true; }
  stagger(G, .85); G.combo = 0; G.bump = .55; G.grace = 1.1;      // nothing else can hurt during the stumble
  say(G, 'struck', { by }); return true;
}

/** once per step, before moving. Returns false while the runner is sitting out. */
export function raceStep(G, input, dt) {
  const r = G.race;
  if (r.down > 0) {
    r.down = down(r.down, dt);
    if (r.down > 0) return false;
    G.grace = 2.5; r.slow = .8;
    for (const it of G.course.items) if (it.s > G.dist - 4 && it.s < G.dist + 45 && it.kind !== 'slab') it.taken = true;
    say(G, 'back');
  }
  r.slow = down(r.slow, dt / 1.3); r.attack = down(r.attack, dt); r.cool = down(r.cool, dt); r.safe = down(r.safe, dt);
  if (input.attack && !r.cool && r.done === null) { r.attack = RACE.attack; r.cool = RACE.cool; say(G, 'attack'); }
  if (r.dash > 0) { r.dash = down(r.dash, dt); if (!r.dash) say(G, 'dashend'); }
  if (input.dash && r.meter >= 1 && r.done === null) { r.meter = 0; r.dash = RACE.dash; say(G, 'dash'); }
  return true;
}

/** speed eases, so a dash surges instead of jumping; after the line everybody jogs to a stop */
export function raceSpeed(G, base, dt) {
  const want = G.race.done === null ? base * factor(G) : Math.max(0, 1 - (G.t - G.race.done) / 2.6) * base * .8;
  const v = G.speed + (want - G.speed) * (1 - Math.exp(-(want > G.speed ? 5 : 7) * dt));
  return Math.min(v, base * RACE.top);
}

export function crossLine(G) {
  const r = G.race;
  if (r.done !== null || G.dist < r.finish) return;
  r.done = G.t; r.dash = 0; r.slow = 0; G.grace = 99; say(G, 'finish', { time: G.t });
}
