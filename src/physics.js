// Pip's movement, collisions, scoring and the demo autopilot. Pure and deterministic.
import { LANE_W, KINDS, JUMP_V, GRAVITY, makeCourse, speedAt, slabHeight } from './course.js';
import { ERA_LEN, eraAt } from './timeline.js';
import { RACE, newRace, newTail, tailStep, charge, stagger, knockout, raceStep, raceSpeed, crossLine } from './race.js';

export const DT = 1 / 120, LIVES = 3, MAX_LIVES = 5;
const LANE_TIME = .18, DUCK_TIME = .65, BUFFER = .12, COYOTE = .08, FAST_FALL = 18;
const HALF_W = .4, HALF_D = .3, STAND = 1.6, CROUCH = .95;
const HURT = 2.4, LIMP = .25;                       // a lost life: seconds of limping, and the share of the speed it costs (about 23 m on the others)
const STEP_UP = .45, SUPPORT = LANE_W / 2, AHEAD = 240, BEHIND = 40;

/** race: true for the shared-course rules in race.js (G.race); without it, solo */
export function newGame(seed, { race = false } = {}) {
  const course = makeCourse(seed, race ? { pace: RACE.top, race: true, end: RACE.finish - 25 } : undefined);
  course.extend(AHEAD);
  const G = {
    dist: 0, speed: speedAt(0), x: 0, y: 0, vy: 0, lane: 0, grounded: true, duck: 0, coyote: 0, alive: true, crash: null, lives: LIVES,
    score: 0, eggs: 0, combo: 0, mult: 1, t: 0, power: { magnet: 0, shield: 0, boost: 0 }, bump: 0, course, events: [],
    era: eraAt(0), fromX: 0, moved: 1, buffer: 0, diving: false, bumpMemory: 0, grace: 0, hurt: 0, limp: 0,
  };
  if (race) G.race = newRace(); else G.tail = newTail();
  return G;
}

const down = (t, dt) => (t > dt ? t - dt : 0);
const emit = (G, type, more) => G.events.push({ type, ...more });

function hurt(G, kind, it) {
  if (G.tail?.dash > 0) {                          // a solo boost goes straight through
    if (it) { it.taken = true; G.score += 25 * G.mult; emit(G, 'smash', { kind, item: it }); }
    return;
  }
  if (G.grace > 0) return;
  G.combo = 0;
  if (G.power.shield > 0) { G.power.shield = 0; G.grace = 1.2; emit(G, 'shieldbreak', { kind }); return; }
  G.lives--;
  if (G.race) { if (it) it.taken = true; if (G.lives <= 0) { G.hurt = 0; knockout(G, kind, LIVES); return; } stagger(G, 0); }
  if (G.lives > 0) {                               // smash through whatever it was and carry on
    G.grace = 2; G.bump = .4; G.hurt = HURT; if (it) it.taken = true;
    emit(G, 'lifelost', { kind, left: G.lives }); return;
  }
  G.alive = false; G.crash = kind; emit(G, 'crash', { kind });
}

/** keeps G.era equal to eraAt(G.dist), allocating only when the era changes, and announces rifts crossed */
function keepTime(G, from) {
  const crossed = Math.floor(G.dist / ERA_LEN) !== Math.floor(from / ERA_LEN);
  if (crossed || G.dist < G.era.start || G.dist >= G.era.start + ERA_LEN) G.era = eraAt(G.dist);
  else G.era.u = G.dist / ERA_LEN - G.era.start / ERA_LEN;
  if (crossed) emit(G, 'era', { index: G.era.index, loop: G.era.loop, id: G.era.id });
}

function startDuck(G) { G.duck = DUCK_TIME; emit(G, 'duck'); }

function controls(G, input) {
  const side = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const lane = Math.max(-1, Math.min(1, G.lane + side));
  if (lane !== G.lane) {
    G.fromX = G.x; G.lane = lane; G.moved = 0;
    emit(G, 'lane', { dir: side });
  }
  if (input.jump) { G.buffer = BUFFER; G.diving = false; }
  if (input.duck) {
    G.buffer = 0;
    if (G.grounded) startDuck(G);
    else { G.diving = true; G.vy = Math.min(G.vy, -FAST_FALL); }
  }
  if (input.duckHeld && G.duck > 0) G.duck = Math.max(G.duck, .1);
}

function move(G, dt) {
  if (G.moved < 1) {
    G.moved = Math.min(1, G.moved + dt / LANE_TIME);
    const k = G.moved * G.moved * (3 - 2 * G.moved);
    G.x = G.moved === 1 ? G.lane * LANE_W : G.fromX + (G.lane * LANE_W - G.fromX) * k;
  }

  let ground = 0;
  for (const it of G.course.items) {
    if (it.kind !== 'slab') continue;
    const ds = G.dist - it.s;
    if (ds < 0 || ds > it.len) continue;
    const off = Math.abs(G.x - it.lane * LANE_W), h = slabHeight(it, ds);
    if (h - G.y > STEP_UP) {
      // too tall to step onto: running into its flank throws Pip back where he came from
      const toward = it.lane * LANE_W - G.x;
      if (off < KINDS.slab.w / 2 + HALF_W && Math.sign(G.lane * LANE_W - G.x) === Math.sign(toward)) {
        G.lane = it.lane - Math.sign(toward); G.fromX = G.x; G.moved = 0; G.bump = .4;
        emit(G, 'bump', { item: it });
        if (G.race) stagger(G, .5);
        if (G.bumpMemory > 0) hurt(G, 'slab');
        G.bumpMemory = G.grace > 0 ? 0 : 5; G.combo = 0;
      }
    } else if (off < SUPPORT) ground = Math.max(ground, h);
  }

  if (G.buffer > 0 && (G.grounded || G.coyote > 0)) {
    G.vy = JUMP_V; G.grounded = false; G.coyote = 0; G.buffer = 0; G.duck = 0; G.diving = false;
    emit(G, 'jump');
  }
  if (G.grounded) {
    if (ground < G.y - .12) { G.grounded = false; G.coyote = COYOTE; G.vy = 0; }
    else G.y = ground;
  }
  if (!G.grounded) {
    G.y += G.vy * dt - GRAVITY * dt * dt / 2;
    G.vy -= GRAVITY * dt;
    if (G.y <= ground) {
      G.y = ground;
      if (G.vy <= 0) {
        G.vy = 0; G.grounded = true; G.coyote = 0;
        emit(G, 'land');
        if (G.diving) { G.diving = false; startDuck(G); }
      }
    }
  }
}

function take(G, it) {
  it.taken = true;
  if (it.kind === 'egg') {
    G.eggs++; G.combo++; G.score += 10 * G.mult;
    charge(G, 'egg');
    emit(G, 'egg', { item: it });
    return;
  }
  if (it.kind === 'life') {
    const full = G.lives >= MAX_LIVES;
    if (full) G.score += 250 * G.mult; else G.lives++;
    emit(G, 'power', { kind: 'life', full });
    return;
  }
  if (it.kind === 'dash') { charge(G, 'dash'); emit(G, 'power', { kind: 'dash' }); return; }
  if (G.tail) charge(G, it.kind);
  G.power[it.kind] = { magnet: 8, shield: 1, boost: 10 }[it.kind];
  G.mult = G.power.boost > 0 ? 2 : 1;
  emit(G, 'power', { kind: it.kind });
}

function collide(G) {
  const height = G.duck > 0 ? CROUCH : STAND;
  for (const it of G.course.items) {
    const k = KINDS[it.kind];
    if (it.taken || k.act === 'climb') continue;
    const ds = Math.abs(G.dist - it.s);
    if (ds > 2.5) continue;
    const dx = Math.abs(G.x - it.lane * LANE_W);
    if (k.act === 'take') {
      const pulled = it.kind === 'egg' && G.power.magnet > 0 && ds < 1.2;
      const touched = ds < k.d / 2 + HALF_D + .2 && dx < k.w / 2 + HALF_W && it.y > G.y - .45 && it.y < G.y + height + .45;
      if (pulled || touched) take(G, it);
    } else if (ds < k.d / 2 + HALF_D && dx < k.w / 2 + HALF_W) {
      const bottom = it.y + k.y0;
      if (G.y < bottom + k.h && G.y + height > bottom) { hurt(G, it.kind, it); if (!G.alive) return; }
    }
  }
}

/** into a limp, and gently out of it, back to the speed there was. A boost shakes it off. Returns the factor on the speed. */
function limping(G, dt) {
  if ((G.race ?? G.tail).dash > 0 || (G.race && G.race.done !== null)) G.hurt = 0;
  G.hurt = down(G.hurt, dt);
  G.limp += ((G.hurt > 0 ? 1 : 0) - G.limp) * (1 - Math.exp(-(G.hurt > 0 ? 7 : 2.5) * dt)); if (!G.hurt && G.limp < .002) G.limp = 0;
  return 1 - LIMP * G.limp;
}

export function step(G, input, dt) {
  if (!G.alive) return;
  G.t += dt;
  G.duck = down(G.duck, dt); G.bump = down(G.bump, dt); G.buffer = down(G.buffer, dt);
  G.coyote = down(G.coyote, dt); G.grace = down(G.grace, dt); G.bumpMemory = down(G.bumpMemory, dt);
  G.power.magnet = down(G.power.magnet, dt); G.power.boost = down(G.power.boost, dt);
  G.mult = G.power.boost > 0 ? 2 : 1;

  const before = G.score;
  if (G.race && !raceStep(G, input, dt)) { G.buffer = 0; move(G, dt); return; }
  controls(G, input);
  const pace = speedAt(G.dist);
  G.speed = G.race ? raceSpeed(G, pace * limping(G, dt), dt) : pace * tailStep(G, input, dt) * limping(G, dt);
  const from = G.dist;
  G.dist += G.speed * dt;
  keepTime(G, from);
  G.score += G.speed * dt * G.mult;
  G.course.extend(G.dist + AHEAD);
  G.course.prune(G.dist - BEHIND);
  move(G, dt);
  if (G.alive) collide(G);
  if (G.race) { crossLine(G); return; }
  const reached = Math.floor(G.score / 500);
  if (reached > Math.floor(before / 500)) emit(G, 'milestone', { score: reached * 500 });
}

/** Plays well from what is visible in G. Does not change G. */
export function autopilot(G) {
  const input = { left: false, right: false, jump: false, duck: false, duckHeld: false };
  if (G.race) input.dash = G.race.meter >= 1;
  const v = Math.max(G.speed, 8), horizon = v * 2.4;
  const ahead = G.course.items.filter(it => !it.taken && it.s + it.len > G.dist - 2 && it.s - G.dist < horizon);
  const inLane = (it, lane) => KINDS[it.kind].wide || it.lane === lane;
  const reach = it => KINDS[it.kind].d / 2 + HALF_D;
  // Once up on a slab, stay: its lane is clear to the end, and dropping off beside things is risky.
  const riding = ahead.some(it => it.kind === 'slab' && it.lane === G.lane && G.dist >= it.s && G.dist <= it.s + it.len);
  // a slab whose flank is (or is about to be) beside us and too tall to step onto (in the air, assume we will be low)
  const feet = G.grounded ? G.y : 0;
  const flank = (lane, time) => ahead.some(it => it.kind === 'slab' && it.lane === lane
    && G.dist + v * time > it.s && G.dist < it.s + it.len && slabHeight(it, Math.min(it.len, G.dist + v * time - it.s)) - feet > STEP_UP - .1);

  // metres of road before something that cannot be jumped or ducked
  const clear = lane => {
    let free = horizon;
    for (const it of ahead) {
      if (KINDS[it.kind].act !== 'dodge' || !inLane(it, lane) || it.s + reach(it) < G.dist) continue;
      free = Math.min(free, Math.max(0, it.s - reach(it) - G.dist));
    }
    return free;
  };
  // can we get there without clipping anything on the way?
  const path = lane => {
    const dir = Math.sign(lane - G.lane);
    let time = 0;
    for (let l = G.lane + dir; dir && l !== lane + dir; l += dir) {
      time += LANE_TIME;
      if (flank(l, time + .05)) return false;
      for (const it of ahead) {
        const k = KINDS[it.kind];
        if (k.act === 'take' || k.act === 'climb' || k.wide || it.lane !== l) continue;
        const near = it.s - reach(it) - G.dist, far = it.s + reach(it) - G.dist;
        // room to get past a lane on the way through, or to take off where we are going
        // (a wall on the way through needs lots of room, so we are never left standing in front of it)
        const spare = l === lane ? (k.act === 'jump' ? .16 : .06) : (k.act === 'dodge' ? .45 : .16);
        if (far > 0 && near < v * (time + spare)) return false;
      }
    }
    return true;
  };
  const worth = lane => {
    let w = clear(lane) * 10;
    for (const it of ahead) {
      const k = KINDS[it.kind];
      if (it.lane !== lane && !k.wide) continue;
      if (k.act === 'take' && it.s > G.dist && it.s - G.dist < v) w += it.kind === 'egg' ? .4 : 4;
      else if (k.act === 'jump' || k.act === 'duck') w -= .5;
    }
    return w - Math.abs(lane - G.lane) * .3;
  };

  let best = G.lane, bestWorth = worth(G.lane);
  for (const lane of [-1, 0, 1]) {
    if (riding || lane === G.lane || !path(lane)) continue;
    const w = worth(lane);
    if (w > bestWorth) { best = lane; bestWorth = w; }
  }
  if (best !== G.lane && G.moved >= 1) input[best > G.lane ? 'right' : 'left'] = true;
  const lane = input.left ? G.lane - 1 : input.right ? G.lane + 1 : G.lane;

  for (const it of ahead) {
    const k = KINDS[it.kind];
    if (!inLane(it, lane) || it.s + reach(it) < G.dist) continue;
    const time = (it.s - G.dist) / v;
    if (k.act === 'jump' && time < .32 && G.grounded) input.jump = true;
    if (k.act === 'duck' && time < .26) {
      input.duckHeld = true;
      if (G.duck <= .1 && !G.diving) input.duck = true;
    }
  }
  return input;
}
