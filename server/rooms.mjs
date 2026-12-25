// Rooms, seats and races. Pure: no sockets and no timers. A connection is anything with send(obj, droppable)
// and drop(); the clock (seconds) and randomness are passed in; the owner calls tick() about 30 times a second.
// Everything that arrives from a client is treated as hostile.
import { speciesId } from '../src/species.js';
import { VERSION, RANGE, CARD } from '../src/net.js';
import { RACE } from '../src/race.js';
import { LANE_W } from '../src/course.js';

export const LIMITS = {
  rooms: 60, seats: 6, name: 12, bytes: 1024, perSecond: 40, floodDrops: 200, wrongCodes: 10, roomsPerAddress: 20,
  idle: 600, hold: 15, countdown: 4.5, afterFirst: 45, topSpeed: 47, slack: 1.5, unjoined: 30,
};
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';

// An attack is judged on old news, so the server is generous: this much more than the game itself allows.
const LAG = { reach: 4, side: 2.5, time: .3 };

const cleanName = s => (typeof s === 'string'
  ? [...s.slice(0, 200).replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Co}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, LIMITS.name).join('').trim()
  : '') || 'Player';
const round = (n, k) => Math.round(n * k) / k;

export function makeRooms({ now, random, finish, countdown = LIMITS.countdown }) {
  if (!(finish > 0)) throw new Error('rooms need the finish distance');
  const rooms = new Map(), sessions = new Set(), wrong = new Map();
  let nextId = 1, nextRace = 1;

  const pick = (from, n) => Array.from({ length: n }, () => from[Math.floor(random() * from.length)]).join('');
  const send = (s, msg, droppable) => { try { s.conn.send(msg, droppable); } catch { /* a broken socket closes by itself */ } };
  const tell = (p, msg, droppable) => { if (p.session) send(p.session, msg, droppable); };
  const toRoom = (room, msg) => { for (const p of room.players) tell(p, msg); };
  const toRacers = (room, race, msg) => { for (const p of room.players) if (race.racers.has(p.id)) tell(p, msg); };
  const fail = (s, why, text) => send(s, { t: 'error', why, text });

  const roomMsg = room => ({
    t: 'room', code: room.code, host: room.host, racing: !!room.race,
    players: room.players.map(p => ({ id: p.id, name: p.name, dino: p.dino, seat: p.seat, on: !!p.session })),
  });
  const update = room => toRoom(room, roomMsg(room));

  const goMsg = race => ({
    t: 'go', race: race.id, seed: race.seed, goAt: race.goAt,
    players: [...race.racers.values()].map(r => ({ id: r.id, name: r.name, dino: r.dino, seat: r.seat })),
  });
  const times = race => [...race.racers.values()].filter(r => r.time !== null).sort((a, b) => a.time - b.time);
  const finishedMsg = (race, r) => ({ t: 'finished', race: race.id, id: r.id, time: r.time, place: times(race).indexOf(r) + 1, card: r.card });

  function endRace(room) {
    const race = room.race, rest = [...race.racers.values()].filter(r => r.time === null).sort((a, b) => a.left - b.left || b.dist - a.dist);
    const board = [...times(race), ...rest].map((r, i) => ({
      id: r.id, name: r.name, dino: r.dino, seat: r.seat, place: i + 1, time: r.time, card: r.card,
      dist: r.time === null ? round(Math.max(0, Math.min(finish, r.dist)), 10) : finish, left: r.left,
    }));
    room.race = null;
    room.last = { race: race.id, ids: new Set(race.racers.keys()), msg: { t: 'over', race: race.id, board } };
    room.active = now();
    toRacers(room, race, room.last.msg);
    update(room);
  }
  function checkOver(room) {
    const race = room.race;
    if (race && [...race.racers.values()].every(r => r.left || r.time !== null)) endRace(room);
  }

  function remove(room, p) {
    const i = room.players.indexOf(p);
    if (i < 0) return;
    room.players.splice(i, 1);
    if (p.session) { p.session.player = p.session.room = null; p.session.since = now(); }
    p.session = null;
    const racer = room.race?.racers.get(p.id);
    if (racer) racer.left = true;
    if (!room.players.length) { rooms.delete(room.code); return; }
    if (room.host === p.id) room.host = (room.players.find(q => q.session) ?? room.players[0]).id;
    room.active = now();
    update(room);
    checkOver(room);
  }
  const leave = s => { if (s.player) remove(s.room, s.player); };

  function seat(s, room, name, dino) {
    let n = 0;
    while (room.players.some(p => p.seat === n)) n++;
    const p = { id: nextId++, token: pick(LETTERS, 24), name: cleanName(name), dino: speciesId(dino), seat: n, session: s, goneAt: 0 };
    room.players.push(p);
    room.players.sort((a, b) => a.seat - b.seat);
    room.host ||= p.id;
    room.active = now();
    s.player = p; s.room = room;
    send(s, { t: 'joined', you: p.id, code: room.code, token: p.token });
    update(room);
  }

  function limited(s) {
    const w = wrong.get(s.addr);
    return !!w && now() < w.until && w.n >= LIMITS.wrongCodes;
  }
  function missed(s) {
    let w = wrong.get(s.addr);
    if (!w || now() >= w.until) wrong.set(s.addr, w = { n: 0, until: now() + 60 });
    w.n++;
  }
  const tooMany = s => fail(s, 'busy', 'Too many wrong codes. Wait a minute.');

  function create(s, m) {
    leave(s);
    let mine = 0;
    for (const r of rooms.values()) if (r.addr === s.addr) mine++;
    if (rooms.size >= LIMITS.rooms || mine >= LIMITS.roomsPerAddress) return fail(s, 'busy', 'No free rooms. Try again soon.');
    let code;
    do code = pick(LETTERS, 4); while (rooms.has(code));
    const room = { code, addr: s.addr, players: [], host: 0, race: null, last: null, active: now() };
    rooms.set(code, room);
    seat(s, room, m.name, m.dino);
  }

  function join(s, m) {
    leave(s);
    if (limited(s)) return tooMany(s);
    const room = typeof m.code === 'string' ? rooms.get(m.code.toUpperCase()) : undefined;
    if (!room) { missed(s); return fail(s, 'code', 'No room has that code.'); }
    if (room.players.length >= LIMITS.seats) return fail(s, 'full', 'That room is full.');
    seat(s, room, m.name, m.dino);
  }

  function resume(s, m) {
    const room = typeof m.code === 'string' ? rooms.get(m.code) : undefined;
    const p = typeof m.token === 'string' ? room?.players.find(q => q.token === m.token) : undefined;
    if (!p) {
      if (limited(s)) return tooMany(s);
      missed(s);
      return fail(s, 'code', 'Your seat is gone.');
    }
    if (p.session !== s) leave(s);
    const old = p.session;
    p.session = s; s.player = p; s.room = room; p.goneAt = 0;
    if (old && old !== s) { old.player = old.room = null; old.conn.drop(); }
    send(s, { t: 'joined', you: p.id, code: room.code, token: p.token });
    update(room);
    const race = room.race;
    if (race?.racers.has(p.id)) {
      send(s, goMsg(race));
      for (const r of times(race)) send(s, finishedMsg(race, r));
      for (const r of race.racers.values()) if (r.state) r.fresh = true;
    } else if (room.last?.ids.has(p.id)) send(s, room.last.msg);
  }

  function start(s) {
    const { room, player } = s;
    if (room.host !== player.id || room.race) return;
    if (room.players.filter(p => p.session).length < 2) return fail(s, 'other', 'It takes two to race.');
    const racers = new Map(room.players.map(p => [p.id, { id: p.id, name: p.name, dino: p.dino, seat: p.seat, time: null, dist: 0, left: false, card: null, state: null, fresh: false, attacked: -1e9, hit: -1e9 }]));
    room.race = { id: nextRace++, seed: Math.floor(random() * 2 ** 31), goAt: now() + countdown, racers, first: 0 };
    room.active = now();
    toRacers(room, room.race, goMsg(room.race));
    update(room);
  }

  function state(s, m) {
    const race = s.room.race, r = race?.racers.get(s.player.id), a = m.s;
    if (!r || m.r !== race.id || !Array.isArray(a) || a.length !== RANGE.length) return;
    for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i]) || a[i] < RANGE[i][0] || a[i] > RANGE[i][1]) return;
    if (!Number.isInteger(a[6]) || !Number.isInteger(a[7]) || !Number.isInteger(a[10])) return;
    const t = now(), stamp = Math.min(t + .25, Math.max(t - 1, a[0]));
    r.state = [r.id, round(stamp, 1000), ...a.slice(1).map(n => round(n, 100))];
    r.fresh = true;
    r.dist = a[1];
    s.room.active = t;
  }

  /** the racer's own count for the score card: shown to friends, never used to decide anything */
  function card(s, m) {
    const race = s.room.race, r = race?.racers.get(s.player.id), a = m.a;
    if (!r || m.r !== race.id || !Array.isArray(a) || a.length !== CARD.length || !a.every((n, i) => Number.isInteger(n) && n >= 0 && n <= CARD[i])) return;
    r.card = a.slice();
  }

  /** where a racer's last report puts them now: [along, across] */
  function reckon(r, t) {
    const [, stamp, dist, speed, x, , , lane] = r.state, age = Math.max(0, Math.min(.5, t - stamp)), moved = LANE_W / .18 * age;
    return [dist + speed * age, x + Math.max(-moved, Math.min(moved, lane * LANE_W - x))];
  }

  /** an attack that does not add up is dropped without a word */
  function attack(s, m) {
    const race = s.room.race, a = race?.racers.get(s.player.id), b = race?.racers.get(m.id);
    if (!a || !b || a === b || m.r !== race.id) return;
    const t = now();
    if (t < race.goAt || a.time !== null || b.time !== null || a.left || b.left || !a.state || !b.state) return;
    if (t - a.attacked < RACE.cool - LAG.time || t - b.hit < RACE.safe - LAG.time) return;
    const [ad, ax] = reckon(a, t), [bd, bx] = reckon(b, t);
    if (Math.abs(ad - bd) > RACE.reach + LAG.reach || Math.abs(ax - bx) > RACE.side + LAG.side) return;
    a.attacked = b.hit = t;
    s.room.active = t;
    toRacers(s.room, race, { t: 'hit', r: race.id, by: a.id, to: b.id });
  }

  function claim(s, m) {
    const race = s.room.race, r = race?.racers.get(s.player.id);
    if (!r || m.r !== race.id) return;
    if (r.time !== null) return send(s, finishedMsg(race, r));                     // a repeat: just answer it again
    const t = now(), elapsed = t - race.goAt, least = finish / LIMITS.topSpeed;
    if (elapsed < least || !Number.isFinite(m.time)) return;
    const before = times(race), places = before.map(q => q.id);
    r.time = round(m.time >= least && Math.abs(m.time - elapsed) <= LIMITS.slack ? m.time : elapsed, 1000);
    race.first ||= t;
    s.room.active = t;
    // tell of this finish, and of anyone an earlier time has just pushed down
    times(race).forEach((q, i) => { if (q === r || places[i] !== q.id) toRacers(s.room, race, finishedMsg(race, q)); });
    checkOver(s.room);
  }

  function handle(s, text) {
    if (typeof text !== 'string' || text.length > LIMITS.bytes) return;
    let m;
    try { m = JSON.parse(text); } catch { return; }
    if (!m || typeof m !== 'object' || Array.isArray(m)) return;
    if (m.t === 'create' || m.t === 'join' || m.t === 'resume') {
      if (m.v !== VERSION) return fail(s, 'reload', 'The game has been updated. Reload the page.');
      return (m.t === 'create' ? create : m.t === 'join' ? join : resume)(s, m);
    }
    if (m.t === 'ping') { if (Number.isFinite(m.c)) send(s, { t: 'pong', c: m.c, s: now() }); return; }
    if (!s.player) return;
    switch (m.t) {
      case 's': state(s, m); break;
      case 'card': card(s, m); break;
      case 'finish': claim(s, m); break;
      case 'hit': attack(s, m); break;
      case 'start': start(s); break;
      case 'leave': leave(s); break;
      case 'dino': s.player.dino = speciesId(m.dino); s.room.active = now(); update(s.room); break;
    }
  }

  function connect(conn, addr = '') {
    const s = { conn, addr, player: null, room: null, tokens: LIMITS.perSecond, filled: now(), dropped: 0, since: now(), windowAt: now(), shut: false };
    sessions.add(s);
    return {
      message(text) {
        if (s.shut) return;
        const t = now();
        s.tokens = Math.min(LIMITS.perSecond, s.tokens + Math.max(0, t - s.filled) * LIMITS.perSecond);
        s.filled = t;
        if (t - s.windowAt > 10) { s.windowAt = t; s.dropped = 0; }
        if (s.tokens < 1) {                                       // over the limit: ignored; a long flood is cut off
          if (++s.dropped > LIMITS.floodDrops) { s.shut = true; s.conn.drop(); }
          return;
        }
        s.tokens--;
        try { handle(s, text); } catch (err) { console.error('message failed:', err?.message); }
      },
      /** the socket is gone; the seat is held for a while */
      close() {
        sessions.delete(s);
        const { player: p, room } = s;
        s.player = s.room = null; s.shut = true;
        if (!p || p.session !== s) return;                        // an old socket, already replaced
        p.session = null; p.goneAt = now();
        update(room);
      },
    };
  }

  function tick() {
    const t = now();
    for (const s of sessions) if (!s.player && !s.shut && t - s.since > LIMITS.unjoined) { s.shut = true; s.conn.drop(); }
    for (const [addr, w] of wrong) if (t >= w.until) wrong.delete(addr);
    for (const room of [...rooms.values()]) {
      for (const p of [...room.players]) if (!p.session && t - p.goneAt > LIMITS.hold) remove(room, p);
      if (!rooms.has(room.code)) continue;
      if (t - room.active > LIMITS.idle) { close(room, 'The room closed after 10 quiet minutes.'); continue; }
      const race = room.race;
      if (!race) continue;
      // the second rule stops a room being stuck for ever behind someone who never finishes
      if ((race.first && t - race.first >= LIMITS.afterFirst) || t - race.goAt > finish / 13 * 2 + 60) { endRace(room); continue; }
      const fresh = [...race.racers.values()].filter(r => r.fresh);
      if (!fresh.length) continue;
      for (const p of room.players) {
        if (!p.session || !race.racers.has(p.id)) continue;
        const list = fresh.filter(r => r.id !== p.id).map(r => r.state);
        if (list.length) tell(p, { t: 'snap', r: race.id, p: list }, true);
      }
      for (const r of fresh) r.fresh = false;
    }
  }

  function close(room, text) {
    for (const p of room.players) if (p.session) { send(p.session, { t: 'closed', text }); p.session.player = p.session.room = null; p.session.since = now(); }
    rooms.delete(room.code);
  }

  return {
    connect, tick,
    shutdown() { for (const room of [...rooms.values()]) close(room, 'The server is restarting. Make a new room in a moment.'); },
    get size() { return rooms.size; },
  };
}
