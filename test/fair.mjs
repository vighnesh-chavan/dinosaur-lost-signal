// Can it be done at all? Searches for a clean way through a stretch of course with the real game rules, carrying everything over from
// row to row (where Pip is, how high, how fast, ducking or not). Keys can be pressed 20 times a second. No boosts, shields or eggs.
import { KINDS, makeCourse } from '../src/course.js';
import { DT, newGame, step } from '../src/physics.js';
import { RACE } from '../src/race.js';

const NONE = { left: false, right: false, jump: false, duck: false, duckHeld: false }, MOVES = [NONE, ...['left', 'right', 'jump', 'duck'].map(k => ({ ...NONE, [k]: true }))];
const key = G => `${G.lane},${Math.round(G.x * 3)},${Math.round(G.y * 4)},${G.grounded ? 'g' : Math.round(G.vy / 4)},${Math.ceil(G.duck * 6)},${G.buffer > 0 ? 1 : 0},${G.diving ? 1 : 0}`;
const copy = G => ({ ...G, power: { ...G.power }, tail: G.tail && { ...G.tail }, race: G.race && { ...G.race }, era: { ...G.era }, events: [] });

/** returns null when there is a way from `from` to `to`, otherwise the distance where every way ends. race: flat out, all the way */
export function stuck(seed, from, to, race = false) {
  const c = makeCourse(seed, race ? { pace: RACE.top, race: true, end: RACE.finish - 25 } : undefined); c.extend(to + 100);
  const solid = c.items.filter(i => KINDS[i.kind].act !== 'take'); let first = 0;
  const near = { items: [], extend() {}, prune() {} };
  const start = newGame(1, { race }); Object.assign(start, { dist: from, course: near, lives: 1 });
  while (solid.some(i => i.s < start.dist + 30 && i.s + i.len > start.dist - 5)) start.dist += 5;
  let live = new Map([[key(start), start]]);
  while (true) {
    const at = live.values().next().value.dist; if (at >= to) return null;
    while (first < solid.length && solid[first].s + 30 < at) first++;
    near.items = []; for (let i = first; i < solid.length && solid[i].s < at + 12; i++) near.items.push(solid[i]);
    const next = new Map();
    for (const G of live.values()) for (const m of MOVES) {
      if ((m.left && G.lane < 0) || (m.right && G.lane > 0) || (m.duck && G.duck > .2)) continue;
      const g = copy(G); if (race) { g.race.dash = 1; g.combo = 99; g.race.gap = 999; }
      for (let n = 0; n < 6 && g.alive; n++) step(g, n ? NONE : m, DT);
      if (!g.alive || g.events.some(e => ['bump', 'lifelost', 'downed'].includes(e.type))) continue;
      if (race && g.lives < 1) continue;
      g.lives = 1; g.score = 0; const k = key(g); if (!next.has(k)) next.set(k, g);
    }
    if (!next.size) return at;
    live = next;
  }
}
