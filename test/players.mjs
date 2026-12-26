// How far would people get? Simulated players on the real game:  node test/players.mjs [runs]
// Each looks at one row at a time, needs a moment to decide, remembers only a row or two ahead, presses a little early or
// late, and now and then simply gets it wrong. A model for comparing courses, not a promise about real people.
import { pathToFileURL } from 'node:url';
import { LANE_W, KINDS } from '../src/course.js';
import { DT, newGame, step } from '../src/physics.js';

// think: seconds to read a row and choose; key: more for every key it needs; ahead: rows held in mind beyond the current one; shaky: spread of the timing, s; slip: share of rows misread with time to spare, up to three times that in a hurry
export const PLAYERS = {
  casual: { think: .60, key: .16, ahead: 1, shaky: .07, slip: .06 },
  normal: { think: .48, key: .13, ahead: 1, shaky: .05, slip: .035 },
  good:   { think: .40, key: .10, ahead: 2, shaky: .04, slip: .018 },
  pro:    { think: .30, key: .06, ahead: 2, shaky: .025, slip: .006 },
};
function dice(seed) { let a = seed >>> 0; return () => { a = (a + 0x9e3779b9) >>> 0; let t = Math.imul(a ^ (a >>> 16), 0x21f0aaad); t = Math.imul(t ^ (t >>> 15), 0x735a2d97); return ((t ^ (t >>> 15)) >>> 0) / 4294967296; }; }
const hazard = it => KINDS[it.kind].act !== 'take', reach = it => KINDS[it.kind].d / 2 + .3;

/** plays one run until it ends or passes `goal`; returns the distance */
export function play(seed, who, goal = 20000, { race = false, on } = {}) {
  const G = newGame(seed, { race }), rand = dice(seed * 31 + 7), normal = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  const rows = []; let seen = 0, now = 0, thought = 0, busy = 0;         // rows[now]: the one coming up; rows[thought]: the next to think about
  const input = { left: false, right: false, jump: false, duck: false, duckHeld: false, dash: false };
  const lanePlan = () => (thought > now ? rows[thought - 1].lane : G.lane);
  function look() {
    for (const it of G.course.items) {
      if (it.id <= seen || !hazard(it)) continue;
      const r = rows.at(-1);
      if (r && it.s < r.end + 3) { r.items.push(it); r.end = Math.max(r.end, it.s + it.len); }
      else rows.push({ items: [it], s: it.s, end: it.s + it.len, lane: null });
    }
    seen = Math.max(seen, G.course.items.at(-1)?.id ?? 0);
  }
  function choose(row, from, hurry) {
    let best = from, cost = Infinity;
    for (const lane of [-1, 0, 1]) {
      let c = Math.abs(lane - from) * 1.2 + rand() * .3;
      for (const it of row.items) if (KINDS[it.kind].wide || it.lane === lane) c += { dodge: 100, jump: 1, duck: 1.2, climb: .5 }[KINDS[it.kind].act];
      if (Math.abs(lane - from) === 2 && row.items.some(i => i.lane === 0 && i.kind === 'slab')) c += 3;
      if (c < cost) { cost = c; best = lane; }
    }
    row.keys = (best !== from ? 1 : 0) + (row.items.some(it => (KINDS[it.kind].wide || it.lane === best) && ['jump', 'duck'].includes(KINDS[it.kind].act)) ? 1 : 0);
    return rand() < who.slip * (1 + 2 * hurry) ? Math.floor(rand() * 3) - 1 : best;
  }
  while (G.alive && G.dist < goal && !(race && G.race.done !== null)) {
    look();
    while (now < rows.length && G.dist > rows[now].end + (rows[now].items[0].kind === 'slab' ? 0 : reach(rows[now].items[0]))) { now++; if (thought < now) { thought = now; busy = 0; } }
    input.left = input.right = input.jump = input.duck = input.dash = false;
    if (thought < rows.length && thought - now <= who.ahead && rows[thought].s - G.dist < 200) {
      busy += DT;
      if (!rows[thought].think) rows[thought].think = who.think * Math.exp(.25 * normal());
      if (busy >= rows[thought].think) { const r = rows[thought], left = (r.s - G.dist) / Math.max(G.speed, 8); r.lane = choose(r, lanePlan(), Math.min(1, Math.max(0, 1.2 - left) / .8)); r.at = r.items.map(() => who.shaky * normal()); thought++; busy = -who.key * r.keys; }
    }
    const row = rows[now];
    if (row && row.lane !== null) {
      if (G.lane !== row.lane && G.moved >= .5) input[row.lane > G.lane ? 'right' : 'left'] = true;
      let next = null, off = 0;
      row.items.forEach((it, i) => { if (it.s + reach(it) > G.dist && !it.taken && (KINDS[it.kind].wide || it.lane === row.lane) && KINDS[it.kind].act !== 'climb' && (!next || it.s < next.s)) { next = it; off = row.at[i]; } });
      if (next) {
        const time = (next.s - G.dist) / Math.max(G.speed, 8), act = KINDS[next.kind].act;
        if (act === 'jump' && G.grounded && time < .32 + off) input.jump = true;
        if (act === 'jump' && !G.grounded && !G.diving && time < .4 && time > .12 && G.y < 2 && G.vy < 0) input.duck = true;       // get down in time to jump again
        if (act === 'duck' && time < .26 + off && G.duck <= .1 && !G.diving) input.duck = true;
      }
    }
    if ((G.tail ?? G.race).meter >= 1) input.dash = true;
    step(G, input, DT); if (on) for (const e of G.events) on(e, G); G.events.length = 0;
  }
  return race ? { time: G.race.done, dist: G.dist, lives: G.lives } : G.dist;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const runs = Number(process.argv[2] ?? 200), LOOP = 4200;
  // what 100 runs meet per km, with lives that never run out
  for (const [name, who] of Object.entries(PLAYERS)) {
    const bands = Array.from({ length: 6 }, () => ({}));
    for (let i = 0; i < 40; i++) play(i * 7919 + 1, who, 12600, { on(e, G) { const b = bands[Math.floor(G.dist / 2100)]; if (!b) return; if (e.type === 'lifelost') G.lives = 3; const k = e.type === 'power' ? e.kind : e.type; b[k] = (b[k] ?? 0) + 1; } });
    console.log(name, 'each km, half loop by half loop:', ['lifelost', 'shieldbreak', 'smash', 'dash', 'life', 'shield'].map(k => `${k} ${bands.map(b => ((b[k] ?? 0) / 40 / 2.1).toFixed(2)).join(' ')}`).join(' | '));
  }
  console.log('share of runs that get past:   1 km  2 km  3 km  loop 1  1.25   1.5  1.75  loop 2  2.5  | middle run');
  for (const [name, who] of Object.entries(PLAYERS)) {
    const d = Array.from({ length: runs }, (_, i) => play(i * 7919 + 1, who)).sort((a, b) => a - b);
    console.log(name.padEnd(28), [1000, 2000, 3000, LOOP, LOOP * 1.25, LOOP * 1.5, LOOP * 1.75, LOOP * 2, LOOP * 2.5].map(x => `${Math.round(d.filter(v => v >= x).length / runs * 100)}%`.padStart(6)).join(''), ` | ${(d[runs >> 1] / 1000).toFixed(1)} km`);
  }
}
