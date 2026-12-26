// The race connection, for the browser and for Node. No DOM, nothing imported that needs either.
// Each device runs its own dinosaur; this sends it 15 times a second and keeps the others looking alive.
import { LANE_W, GRAVITY } from './course.js';

export const VERSION = 1;
export const MODES = ['run', 'air', 'duck', 'bump', 'crash', 'cheer', 'dash', 'idle', 'hurt'];
// [min, max] of each number in a state on the wire: stamp, dist, speed, x, y, vy, lane, mode, dash, attack, side, grace, lives.
// The sender clamps to these, the server refuses anything outside them.
export const RANGE = [[0, 1e9], [-5, 1e5], [0, 60], [-4, 4], [-2, 15], [-60, 60], [-1, 1], [0, MODES.length - 1], [0, 10], [0, 1], [-1, 1], [0, 10], [0, 9]];

/** the score card a racer sends: eggs, boosts, hits landed, hits taken, knockouts, top speed in km/h; and the most each may be */
export const CARD = [2000, 200, 200, 200, 200, 250];

const SEND_GAP = 1 / 15, CARRY = .5, BLEND = .05, BLEND_X = .07, SLEW = .02, LANE_SPEED = LANE_W / .18, GIVE_UP = 12, SILENT = 4;
const clamp = (n, lo, hi) => (n < lo ? lo : n > hi ? hi : n);
const r2 = n => Math.round((Number(n) || 0) * 100) / 100;

export function makeNet({ url, on, open = u => new WebSocket(u), now = () => performance.now() / 1000,
  every = (fn, ms) => setInterval(fn, ms), stop = id => clearInterval(id) }) {
  let ws = null, timer = null, room = null, hello = null, seat = null;       // seat: { code, token } once we have one
  let lost = null, triedAt = 0, heard = 0, ticked = 0, pingAt = 0, burst = 0;
  let offset = 0, target = 0, slewed = 0, pings = [];
  let race = 0, goAt = 0, live = false, over = 0, finishing = null, finishAt = 0, nextSend = -Infinity, you = 0;
  const rivals = new Map(), list = [], told = new Map();      // told: id -> the finish already announced

  /** the server's clock; a better reading is eased in, so nobody jumps */
  const time = () => {
    const t = now(), most = SLEW * Math.max(0, t - slewed);
    slewed = t;
    offset += clamp(target - offset, -most, most);
    return t + offset;
  };
  const put = msg => { if (ws?.readyState === 1) ws.send(JSON.stringify(msg)); };

  function detach() {
    if (!ws) return;
    const old = ws; ws = null;
    old.onopen = old.onmessage = old.onclose = null;
    old.onerror = () => {};                                  // closing a socket that never opened reports an error
    try { old.close(); } catch { /* already gone */ }
  }

  function reset() {
    detach();
    if (timer !== null) { stop(timer); timer = null; }
    room = hello = seat = lost = finishing = null;
    live = false; race = over = 0; pings = []; offset = target = 0;
    rivals.clear(); list.length = 0; told.clear();
  }

  function connect() {
    detach();
    triedAt = heard = now();
    try { ws = open(url); } catch { ws = null; return dead(); }
    const me = ws;
    me.onopen = () => {
      if (ws !== me) return;
      heard = now(); burst = 6;
      ping();
      put(seat ? { t: 'resume', v: VERSION, ...seat } : hello);
    };
    me.onmessage = e => {
      if (ws !== me) return;
      heard = now();
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m) receive(m);
    };
    me.onclose = () => { if (ws === me) dead(); };
    me.onerror = () => {};                                   // onclose follows
  }

  /** the socket failed or fell silent */
  function dead(since = now()) {
    detach();
    if (!seat) { reset(); on('error', { why: 'offline', text: 'Cannot reach the race server.' }); return; }
    if (lost === null) { lost = since + GIVE_UP; triedAt = 0; on('lost', { trying: true }); }
  }

  function ping() { pingAt = now(); put({ t: 'ping', c: pingAt }); }

  function tick() {
    const t = now();
    if (t - ticked > 1) heard = t;                           // we stalled, not the network: give queued messages a turn
    ticked = t;
    if (lost !== null) {
      if (t > lost) { reset(); on('closed', { text: 'Lost the connection to the race.' }); return; }
      if (!ws ? t - triedAt >= 1 : t - triedAt >= 4) connect();
      return;
    }
    if (!ws) return;
    if (!seat) { if (t - triedAt > 8) dead(); }
    else if (t - heard > SILENT) return dead(heard);
    if (ws?.readyState !== 1) return;
    if (t - pingAt >= (burst > 0 ? .1 : 1) - 1e-6) { burst--; ping(); }
    if (finishing && t - finishAt >= 2) { finishAt = t; put(finishing); }
  }

  function clock(m) {
    const t = now(), rtt = t - m.c;
    if (!(rtt >= 0 && rtt < 10) || !Number.isFinite(m.s)) return;
    pings.push({ rtt, off: m.s + rtt / 2 - t });
    if (pings.length > 20) pings.shift();
    let best = pings[0];
    for (const p of pings) if (p.rtt < best.rtt) best = p;
    target = best.off;
    if (pings.length <= 6 || Math.abs(target - offset) > .25) offset = target;
  }

  // ---- rivals
  function addRival(p) {
    const out = { id: p.id, name: p.name, dino: p.dino, seat: p.seat, dist: 0, speed: 0, x: 0, y: 0, vy: 0, lane: 0, mode: 'idle', dash: 0, attack: 0, side: 1, grace: 0, lives: 3, away: false, left: false, done: null };
    const r = { out, k: 0, d: 0, v: 0, x: 0, y: 0, vy: 0, lane: 0, mode: 'idle', attack: 0, ed: 0, ex: 0, ey: 0, at: 0 };
    rivals.set(p.id, r);
    list.push(out);
  }

  /** where a rival is at server time t, from the last thing it told us, plus what is left of the last correction */
  function place(r, t) {
    const o = r.out, age = clamp(t - Math.max(r.k, goAt), 0, CARRY), since = Math.max(0, t - r.at), fade = Math.exp(-since / BLEND);
    const reach = LANE_SPEED * age;
    let y = r.y, vy = r.vy;
    if (r.mode === 'air' || r.vy !== 0) {                    // otherwise they are on the ground or on a ledge
      y = r.y + r.vy * age - GRAVITY * age * age / 2;
      vy = r.vy - GRAVITY * age;
      const floor = Math.min(0, r.y);
      if (y <= floor) { y = floor; vy = 0; }
    }
    o.dist = r.d + r.v * age + r.ed * fade;
    o.x = r.x + clamp(r.lane * LANE_W - r.x, -reach, reach) + r.ex * Math.exp(-since / BLEND_X);
    o.y = Math.max(Math.min(0, r.y), y + r.ey * fade);
    o.vy = vy;
    o.speed = r.v;
    o.lane = r.lane;
    o.mode = r.mode;
    o.attack = Math.max(0, r.attack - since);                // counted from arrival, so the whole move is seen
  }

  function sample(a) {
    const r = rivals.get(a[0]);
    if (!r || a[1] < r.k) return;
    const t = time(), o = r.out, first = r.k === 0;
    place(r, t);
    const { dist, x, y } = o;
    r.k = a[1]; r.d = a[2]; r.v = a[3]; r.x = a[4]; r.y = a[5]; r.vy = a[6]; r.lane = a[7]; r.mode = MODES[a[8]] ?? 'run';
    o.dash = a[9]; r.attack = a[10]; o.side = a[11] < 0 ? -1 : 1; o.grace = a[12]; o.lives = a[13];
    r.ed = r.ex = r.ey = 0;
    r.at = t;
    place(r, t);
    const ed = dist - o.dist, ex = x - o.x, ey = y - o.y;
    if (!first && Math.abs(ed) < 8 && Math.abs(ex) < 5 && Math.abs(ey) < 1.6) { r.ed = ed; r.ex = ex; r.ey = ey; place(r, t); }
  }

  function presence() {
    if (!room) return;
    for (const r of rivals.values()) {
      const p = room.players.find(q => q.id === r.out.id);
      r.out.left = !p;
      r.out.away = !!p && !p.on;
    }
  }

  function receive(m) {
    switch (m.t) {
      case 'pong': clock(m); break;
      case 'joined': {
        const again = lost !== null;
        seat = { code: m.code, token: m.token }; you = m.you; lost = null;
        if (again) on('back', {});
        break;
      }
      case 'room':
        room = { code: m.code, you, host: m.host, racing: m.racing, players: m.players };
        presence();
        on('room', room);
        break;
      case 'go':
        if (m.race === race) break;                          // told again after a reconnect
        race = m.race; goAt = m.goAt; live = true; finishing = null; nextSend = -Infinity;
        rivals.clear(); list.length = 0; told.clear();
        for (const p of m.players) if (p.id !== you) addRival(p);
        presence();
        on('go', { seed: m.seed, goAt: m.goAt, players: m.players });
        break;
      case 'snap':
        if (m.r === race) for (const a of m.p) sample(a);
        break;
      case 'hit':
        if (m.r === race) on('hit', { by: m.by, to: m.to });
        break;
      case 'finished': {
        if (m.race !== race) break;
        if (m.id === you) finishing = null;
        const r = rivals.get(m.id);
        if (r) r.out.done = m.time;
        const news = `${m.time} ${m.place}`;
        if (told.get(m.id) === news) break;                  // the same again; a changed place is told
        told.set(m.id, news);
        on('finished', { id: m.id, time: m.time, place: m.place, card: m.card });
        break;
      }
      case 'over':
        if (m.race === over) break;
        over = m.race; live = false; finishing = null;
        on('over', { board: m.board });
        break;
      case 'error':
        if (!room || lost !== null) {                        // refused at the door: give up on this socket
          const was = seat !== null;
          reset();
          if (was) on('closed', { text: m.text }); else on('error', { why: m.why, text: m.text });
        } else on('error', { why: m.why, text: m.text });
        break;
      case 'closed': reset(); on('closed', { text: m.text }); break;
    }
  }

  function enter(msg) {
    if (ws) put({ t: 'leave' });
    reset();
    hello = msg;
    ticked = now();
    timer = every(tick, 50);
    connect();
  }

  return {
    create: ({ name, dino }) => enter({ t: 'create', v: VERSION, name, dino }),
    join: ({ code, name, dino }) => enter({ t: 'join', v: VERSION, code: String(code).trim().toUpperCase(), name, dino }),
    leave() { put({ t: 'leave' }); reset(); },
    start: () => put({ t: 'start' }),
    dino: id => put({ t: 'dino', dino: id }),
    attack(id) { if (live && lost === null) put({ t: 'hit', r: race, id }); },
    time,
    send(s) {
      if (!live || lost !== null || ws?.readyState !== 1) return;
      const t = now();
      if (t < nextSend - .004) return;
      nextSend = Math.max(nextSend + SEND_GAP, t + SEND_GAP / 2);
      const a = [0, r2(s.dist), r2(s.speed), r2(s.x), r2(s.y), r2(s.vy), Math.round(Number(s.lane) || 0), Math.max(0, MODES.indexOf(s.mode)),
        r2(s.dash), r2(s.attack), s.side < 0 ? -1 : 1, r2(s.grace), r2(s.lives)];
      for (let i = 1; i < a.length; i++) a[i] = clamp(a[i], RANGE[i][0], RANGE[i][1]);
      a[0] = Math.round(time() * 1000) / 1000;
      put({ t: 's', r: race, s: a });
    },
    card(a) { if (live && lost === null) put({ t: 'card', r: race, a: CARD.map((most, i) => clamp(Math.round(Number(a[i]) || 0), 0, most)) }); },
    finish(seconds) {
      if (!live || finishing) return;
      finishing = { t: 'finish', r: race, time: seconds };
      finishAt = now();
      put(finishing);
    },
    rivals() {
      const t = time();
      for (const r of rivals.values()) place(r, t);
      return list;
    },
    get room() { return room; },
  };
}
