// Race rules on top of the solo simulation: tail boosts ("dash"), streaks, catching up, being knocked out for a moment.
// Pure numbers. Speeds are factors on the solo speed; together they never pass TOP, which the race course is spaced for.
export const RACE = { finish: 3300, dash: 3, down: 3, top: 1.36 };
const STREAK = .08, STREAK_EGGS = 40, CHASE = .06, CHASE_FAR = 160, DASH = .24, PER_EGG = .034, PER_PICKUP = .4;

export const newRace = () => ({ finish: RACE.finish, meter: 0, dash: 0, down: 0, slow: 0, gap: 0, done: null });

const down = (t, dt) => (t > dt ? t - dt : 0);
const say = (G, type, more) => G.events.push({ type, ...more });

/** the speed wanted now, as a factor on solo speed */
export function factor(G) {
  const r = G.race;
  const plus = STREAK * Math.min(1, G.combo / STREAK_EGGS) + CHASE * Math.min(1, Math.max(0, r.gap / CHASE_FAR)) + (r.dash > 0 ? DASH : 0);
  return Math.min(RACE.top, 1 + plus) * (1 - .45 * r.slow);
}

export function charge(G, kind) {
  const r = G.race, was = r.meter;
  r.meter = Math.min(1, r.meter + (kind === 'egg' ? PER_EGG : PER_PICKUP));
  if (r.meter > .999) r.meter = 1;
  if (was < 1 && r.meter === 1) say(G, 'dashready');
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
  r.slow = down(r.slow, dt / 1.3);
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
