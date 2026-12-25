// The endless desert course: rows of hazards, eggs and pickups, generated from a seed.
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
};

export const JUMP_V = 4 * 2.3 / .65, GRAVITY = 8 * 2.3 / (.65 * .65);

export function speedAt(dist) {
  const u = Math.min(1, Math.max(0, dist / 2500));
  return 13 + 21 * u * (2 - u);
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

const JUMPS = ['barrel', 'prickly'], WALLS = ['saguaro', 'boulder', 'wagon'], POWERS = ['magnet', 'shield', 'boost'];

export function makeCourse(seed) {
  const rand = rng(seed), items = [];
  const pick = list => list[Math.floor(rand() * list.length)];
  const shuffled = () => { const l = [-1, 0, 1]; for (let i = 2; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  let id = 1, cursor = 75, last = 60, nextPower = 190 + rand() * 90;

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

  /** builds one row at s and returns how far it stretches */
  function row(s) {
    const [a, b, c] = shuffled(), roll = rand();
    if (s > 250 && roll < .13) return slabRun(s);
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

  function extend(toS) {
    while (cursor < toS) {
      const s = cursor;
      // eggs and pickups live in the clear road before the row
      const from = last + 3, to = s - 9;        // stop short of any egg arc
      const at = (last + s) / 2;                 // mid-gap: never bait right in front of a wall
      if (at >= nextPower) {
        add(pick(POWERS), pick([-1, 0, 1]), at, .9);
        nextPower = at + 255 + rand() * 60;
      } else if (rand() < .3 && to - from > 9) eggLine(pick([-1, 0, 1]), from, Math.min(6, Math.floor((to - from) / 2.2)));
      const len = row(s);
      last = s + len;
      // gaps are measured in seconds: room to cross two lanes, jump, and recover
      const hard = Math.min(1, s / 2500);
      cursor = last + speedAt(last) * (1.3 - .25 * hard + rand() * .35);
    }
  }

  function prune(beforeS) {
    let n = 0;
    for (const it of items) if (it.s + it.len >= beforeS) items[n++] = it;
    items.length = n;
  }

  return { items, extend, prune };
}
