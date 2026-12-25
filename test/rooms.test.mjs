import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRooms, LIMITS } from '../server/rooms.mjs';
import { VERSION } from '../src/net.js';
import { RACE } from '../src/race.js';

const FINISH = 940;                                  // 20 s at top speed
function world(finish = FINISH) {
  let t = 1000, seed = 7;
  const rooms = makeRooms({ now: () => t, random: () => ((seed = (seed * 48271) % 2147483647) - 1) / 2147483646, finish });
  const pass = secs => { const end = t + secs; while (t < end - 1e-9) { t = Math.min(end, t + .5); rooms.tick(); } };
  function client(addr = 'a') {
    const c = { got: [], dropped: false };
    const s = rooms.connect({ send: m => c.got.push(JSON.parse(JSON.stringify(m))), drop: () => { c.dropped = true; s.close(); } }, addr);
    c.raw = text => s.message(text);
    c.say = m => { pass(.05); s.message(JSON.stringify(m)); };
    c.close = () => s.close();
    c.all = type => c.got.filter(m => m.t === type);
    c.last = type => c.all(type).at(-1);
    c.create = (name = 'Ann', dino = 'trex') => { c.say({ t: 'create', v: VERSION, name, dino }); return c; };
    c.join = (code, name = 'Bob', dino = 'pip') => { c.say({ t: 'join', v: VERSION, code, name, dino }); return c; };
    c.id = () => c.last('joined').you;
    c.code = () => c.last('joined').code;
    c.room = () => c.last('room');
    c.go = () => c.last('go');
    c.state = (dist, { x = 0, speed = 34, attack = 0, side = 1 } = {}) => c.say({ t: 's', r: c.go().race, s: [t, dist, speed, x, 0, 0, 0, 0, 0, attack, side, 0, 3] });
    c.hit = other => c.say({ t: 'hit', r: c.go().race, id: other.id() });
    c.finish = time => c.say({ t: 'finish', r: c.go().race, time });
    return c;
  }
  /** a room of n, started */
  function racing(n = 2) {
    const list = [client().create()];
    for (let i = 1; i < n; i++) list.push(client('b' + i).join(list[0].code(), 'P' + i));
    list[0].say({ t: 'start' });
    return list;
  }
  return { rooms, client, pass, racing, now: () => t, elapsed: c => t - c.go().goAt };
}

test('create and join: codes, seats, names, dinosaurs', () => {
  const w = world(), a = w.client().create('  A very long name indeed ', 'dragon'), code = a.code();
  assert.match(code, /^[A-HJKMNP-Z]{4}$/);
  const b = w.client().join(code.toLowerCase(), 'B\u202eo\u0000b', 'stego');
  assert.deepEqual(b.room().players.map(p => [p.name, p.dino, p.seat, p.on]), [['A very long', 'pip', 0, true], ['Bob', 'stego', 1, true]]);
  assert.equal(b.room().host, a.id());
  assert.equal(JSON.stringify(b.room()).includes(a.last('joined').token), false, 'tokens stay private');
  b.say({ t: 'dino', dino: 'para' });
  assert.equal(a.room().players[1].dino, 'para');
});

test('version, wrong code, and ten wrong codes a minute', () => {
  const w = world(), host = w.client('h').create(), old = w.client();
  old.say({ t: 'create', v: VERSION + 1 });
  assert.equal(old.last('error').why, 'reload');
  const c = w.client('evil');
  for (let i = 0; i < LIMITS.wrongCodes; i++) { c.join('ZZZZ'); assert.equal(c.last('error').why, 'code'); }
  c.join(host.code());
  assert.equal(c.last('error').why, 'busy');
  const d = w.client('evil'); d.join(host.code()); assert.equal(d.last('error').why, 'busy', 'a new socket from the same address is no help');
  w.pass(61);
  const e = w.client('evil'); e.join(host.code()); assert.ok(e.last('joined'));
});

test('six to a room, sixty rooms, rooms per address', () => {
  const w = world(), a = w.client().create();
  for (let i = 1; i < 6; i++) w.client().join(a.code());
  const seventh = w.client(); seventh.join(a.code()); assert.equal(seventh.last('error').why, 'full');
  const socks = Array.from({ length: LIMITS.roomsPerAddress }, () => w.client('one').create());
  const one = w.client('one').create(); assert.equal(one.last('error').why, 'busy'); assert.equal(socks.at(-1).all('error').length, 0);
  for (let i = w.rooms.size; i < LIMITS.rooms; i++) w.client('x' + i).create();
  const more = w.client('z').create(); assert.equal(more.last('error').why, 'busy'); assert.equal(w.rooms.size, 60);
});

test('messages: 1 KB, 40 a second, long floods are cut off', () => {
  const w = world(), a = w.client().create();
  w.pass(2);
  const n = () => a.all('pong').length;
  a.raw(JSON.stringify({ t: 'ping', c: 1, pad: 'x'.repeat(1100) })); assert.equal(n(), 0);
  for (let i = 0; i < 100; i++) a.raw('{"t":"ping","c":1}');
  assert.equal(n(), 39, 'the big one used one of the forty');
  assert.equal(a.dropped, false, 'a burst is not a crime');
  w.pass(1); a.raw('{"t":"ping","c":1}'); assert.equal(n(), 40);
  for (let i = 0; i < 1000; i++) a.raw('{"t":"ping","c":1}');
  assert.equal(a.dropped, true);
});

test('rubbish in every shape changes nothing and throws nothing', () => {
  const w = world(), [a, b] = w.racing();
  w.pass(1);
  const before = a.got.length + b.got.length, r = a.go().race, s = rest => `{"t":"s","r":${r},"s":[${rest}]}`;
  const junk = ['', '{', 'NaN', 'null', '7', '"x"', '[]', '{}', '{"t":5}', '{"t":"nope"}', '{"t":"constructor"}', '{"t":"__proto__"}', '{"__proto__":{"polluted":1}}',
    '{"t":"create","v":1e999}', '{"t":"ping","c":1e999}', `{"t":"finish","r":${r},"time":{"toString":1}}`, `{"t":"s","r":${r},"s":{"length":13}}`,
    `{"t":"hit","r":${r},"id":"__proto__"}`, `{"t":"hit","r":${r},"id":{}}`,
    s('0,1e999,0,0,0,0,0,0,0,0,1,0,0'), s('0,1e300,0,0,0,0,0,0,0,0,1,0,0'), s('0,5,null,0,0,0,0,0,0,0,1,0,0'), s('0,5,1,0,0,0,0.5,0,0,0,1,0,0'),
    s('0,5,1,0,0,0,0,99,0,0,1,0,0'), s('0,5,1,0,0,0,0,0,0,2,1,0,0'), s('0,5,1,0,0,0,0,0,0,0,0.5,0,0'), s('0,5,1')];
  for (const j of junk) { w.pass(.1); a.raw(j); }
  w.pass(.5);
  assert.equal(a.all('snap').length + b.all('snap').length, 0);
  assert.equal(a.got.length + b.got.length - before, 1, 'only the version complaint');
  assert.equal({}.polluted, undefined);
  const c = w.client('c');
  c.say({ t: 'create', v: VERSION, name: { toString: 1 }, dino: { toString: 1 } });
  assert.deepEqual([c.room().players[0].name, c.room().players[0].dino], ['Player', 'pip']);
  c.say({ t: 'join', v: VERSION, code: { toString: 1 } }); assert.equal(c.last('error').why, 'code');
  c.say({ t: 'resume', v: VERSION, code: ['AAAA'], token: {} }); assert.equal(c.last('error').why, 'code');
});

test('start: host only, two needed, 4.5 s ahead, then snapshots of the others only', () => {
  const w = world(), a = w.client().create();
  a.say({ t: 'start' }); assert.equal(a.last('error').why, 'other');
  const b = w.client().join(a.code());
  b.say({ t: 'start' }); assert.equal(a.go(), undefined);
  a.say({ t: 'start' });
  assert.ok(Math.abs(a.go().goAt - w.now() - 4.5) < .06);
  assert.equal(a.go().seed, b.go().seed);
  assert.equal(a.room().racing, true);
  b.state(12, { attack: .4, side: -1 }); w.pass(.5);
  const [got] = a.last('snap').p;
  assert.deepEqual([got[0], got[2], got[10], got[11]], [b.id(), 12, .4, -1]);
  assert.equal(b.all('snap').length, 0);
  const sent = a.all('snap').length; w.pass(1); assert.equal(a.all('snap').length, sent, 'nothing new, nothing sent');
});

// ---- attacks
/** three runners past the line, a and c beside b */
function brawl() {
  const w = world(), [a, b, c] = w.racing(3);
  w.pass(5);
  const put = (p, dist, more) => p.state(dist, { speed: 0, ...more });
  put(a, 100, { x: -2.3 }); put(b, 102); put(c, 100, { x: 2.3 });
  const hits = () => b.all('hit').length;
  return { w, a, b, c, put, hits };
}

test('an attack that adds up is told to everybody', () => {
  const { a, b, c } = brawl();
  a.hit(b);
  for (const p of [a, b, c]) assert.deepEqual([p.last('hit').by, p.last('hit').to], [a.id(), b.id()]);
});

test('attack refused: before the start, on oneself, on a stranger, for another race', () => {
  const w = world(), [a, b] = w.racing();
  a.state(1); b.state(1); a.hit(b); assert.equal(a.last('hit'), undefined, 'countdown');
  w.pass(5); a.state(1); b.state(1);
  a.hit(a); a.say({ t: 'hit', r: a.go().race, id: 9999 }); a.say({ t: 'hit', r: a.go().race + 1, id: b.id() });
  assert.equal(a.last('hit'), undefined);
  a.hit(b); assert.ok(a.last('hit'));
});

test('attack refused within the cooldown, and on somebody just hit', () => {
  const { w, a, b, c, hits } = brawl();
  a.hit(b); assert.equal(hits(), 1);
  w.pass(RACE.cool - .5); a.hit(c); assert.equal(hits(), 1, 'attacker still cooling');
  w.pass(.2); c.hit(b); assert.equal(hits(), 1, 'victim still safe: ' + RACE.safe);
  w.pass(RACE.safe - .3 - RACE.cool + .3); c.hit(b); assert.equal(hits(), 2);
  a.hit(c); assert.equal(hits(), 3, 'a has cooled down');
});

test('attack refused out of reach along or across, allowing for lag and movement', () => {
  const along = gap => { const { a, b, put, hits } = brawl(); put(b, 100 + gap, { x: -2.3 }); a.hit(b); return hits(); };
  assert.equal(along(RACE.reach + 3.9), 1); assert.equal(along(RACE.reach + 4.2), 0);
  const across = x => { const { a, b, put, hits } = brawl(); put(a, 100, { x: -4 }); put(b, 100, { x }); a.hit(b); return hits(); };
  assert.equal(across(0), 1);                     // x heads for lane 0 as time passes
  const { w, a, b, put, hits } = brawl();
  put(a, 100, { speed: 40 }); put(b, 118, { speed: 0 }); w.pass(.3); a.hit(b);
  assert.equal(hits(), 1, 'carried forward to now, a has closed the gap');
  const far = brawl();
  far.a.say({ t: 's', r: far.a.go().race, s: [far.w.now() + .2, 100, 0, -4, 0, 0, -1, 0, 0, 0, 1, 0, 3] });
  far.b.say({ t: 's', r: far.a.go().race, s: [far.w.now() + .2, 100, 0, 4, 0, 0, 1, 0, 0, 0, 1, 0, 3] });
  far.a.hit(far.b); assert.equal(far.hits(), 0, 'too far across');
});

test('attack refused once either has finished or left', () => {
  const one = brawl(); one.w.pass(25); one.b.finish(one.w.elapsed(one.b)); one.a.hit(one.b); one.b.hit(one.c); assert.equal(one.a.all('hit').length, 0);
  const two = brawl(); two.b.say({ t: 'leave' }); two.a.say({ t: 'hit', r: two.a.go().race, id: 2 }); assert.equal(two.a.all('hit').length, 0);
});

test('two people finish: claims checked against the server clock', () => {
  const w = world(), [a, b] = w.racing();
  a.finish(19); assert.equal(a.last('finished'), undefined, 'before anyone could be there');
  w.pass(4.5 + 25 - .1);
  a.finish(24.2);
  assert.deepEqual([a.last('finished').time, a.last('finished').place], [24.2, 1], 'within 1.5 s: believed');
  assert.equal(b.last('finished').id, a.id());
  a.finish(21); assert.equal(a.last('finished').time, 24.2, 'a repeat changes nothing');
  w.pass(2);
  b.finish(2);                                       // nonsense: the server's own time is used
  const board = b.last('over').board;
  assert.deepEqual(board.map(r => [r.place, r.id, r.dist, r.left]), [[1, a.id(), FINISH, false], [2, b.id(), FINISH, false]]);
  assert.ok(Math.abs(board[1].time - w.elapsed(b)) < .01);
  assert.equal(a.room().racing, false);
  a.say({ t: 'start' }); assert.notEqual(a.go().race, a.all('go')[0].race, 'again');
});

test('an earlier time arriving later corrects the places', () => {
  const w = world(), [a, b, c] = w.racing(3);
  w.pass(30);
  a.finish(w.elapsed(a));
  b.finish(w.elapsed(b) - 1);                        // a second faster, reported after
  assert.deepEqual(c.all('finished').map(m => [m.id, m.place]), [[a.id(), 1], [b.id(), 1], [a.id(), 2]]);
});

test('45 s after the first finisher the race is over', () => {
  const w = world(), [a, b] = w.racing();
  w.pass(30); b.state(500); a.finish(w.elapsed(a));
  w.pass(44); assert.equal(a.last('over'), undefined);
  w.pass(1.5);
  assert.deepEqual(a.last('over').board[1], { id: b.id(), name: 'P1', dino: 'pip', seat: 1, place: 2, time: null, card: null, dist: 500, left: false });
});

test('the score card: a racer\'s own counts reach everybody, and nonsense is dropped', () => {
  const w = world(), [a, b] = w.racing(), card = v => ({ t: 'card', r: a.go().race, a: v });
  a.say(card([40, 3, 2, 1, 0, 130])); b.say(card([12, 1, 0, 2, 1, 118]));
  for (const bad of [[1], [1, 2, 3, 4, 5, 1e9], [-1, 0, 0, 0, 0, 0], [1.5, 0, 0, 0, 0, 0], ['9', 0, 0, 0, 0, 0], 'x', null]) b.say(card(bad));
  w.pass(30); a.finish(w.elapsed(a)); assert.deepEqual(b.last('finished').card, [40, 3, 2, 1, 0, 130]);
  b.finish(w.elapsed(b)); assert.deepEqual(a.last('over').board.map(p => p.card), [[40, 3, 2, 1, 0, 130], [12, 1, 0, 2, 1, 118]]);
});

test('a race nobody finishes still ends', () => {
  const w = world(), [a] = w.racing();
  w.pass(4.5 + FINISH / 13 * 2 + 61);
  assert.ok(a.last('over'));
});

test('host leaves the lobby and the next one takes over', () => {
  const w = world(), a = w.client().create(), b = w.client().join(a.code()), c = w.client().join(a.code());
  a.say({ t: 'leave' });
  assert.equal(c.room().host, b.id()); assert.equal(c.room().players.length, 2);
  b.say({ t: 'start' }); assert.ok(c.go());
});

test('host leaves during a race: it goes on, and the board says they left', () => {
  const w = world(), [a, b, c] = w.racing(3);
  w.pass(30); a.state(100); a.say({ t: 'leave' });
  assert.equal(b.room().host, b.id()); assert.equal(b.room().racing, true);
  b.finish(w.elapsed(b)); c.finish(w.elapsed(c));
  assert.deepEqual(c.last('over').board.map(r => [r.id, r.left]), [[b.id(), false], [c.id(), false], [a.id(), true]]);
});

test('everybody left: the room is gone', () => {
  const w = world(), [a, b] = w.racing();
  a.say({ t: 'leave' }); b.say({ t: 'leave' });
  assert.equal(w.rooms.size, 0);
});

test('drop and return within 15 s keeps the seat; the old socket closing late does no harm', () => {
  const w = world(), [a, b] = w.racing();
  const { code, token, you } = a.last('joined');
  a.close();
  assert.equal(b.room().players[0].on, false); assert.equal(b.room().host, you);
  w.pass(14);
  const a2 = w.client(); a2.say({ t: 'resume', v: VERSION, code, token });
  assert.equal(a2.id(), you); assert.equal(a2.go().race, b.go().race); assert.equal(b.room().players[0].on, true);
  const a3 = w.client(); a3.say({ t: 'resume', v: VERSION, code, token });         // before a2 is known to be dead
  assert.equal(a2.dropped, true);
  a2.close(); w.pass(20);
  assert.equal(b.room().players.length, 2); assert.equal(b.room().players[0].on, true);
});

test('gone for more than 15 s: the seat is free, the host hands over, the token is dead', () => {
  const w = world(), [a, b, c] = w.racing(3);
  const { code, token } = a.last('joined');
  a.close(); w.pass(15.6);
  assert.equal(b.room().players.length, 2); assert.equal(b.room().host, b.id());
  const a2 = w.client(); a2.say({ t: 'resume', v: VERSION, code, token });
  assert.equal(a2.last('error').why, 'code');
  w.pass(30); b.finish(w.elapsed(b)); c.finish(w.elapsed(c));
  assert.equal(b.last('over').board.at(-1).left, true);
});

test('a finisher who missed the end is told when back', () => {
  const w = world(), [a, b] = w.racing();
  const { code, token } = a.last('joined');
  w.pass(30); a.finish(w.elapsed(a)); a.close(); b.finish(w.elapsed(b));
  const a2 = w.client(); a2.say({ t: 'resume', v: VERSION, code, token });
  assert.equal(a2.last('over').board.length, 2);
});

test('joining during a race means waiting; they do not hold it up or appear in it', () => {
  const w = world(), [a, b] = w.racing();
  const c = w.client().join(a.code());
  assert.equal(c.room().racing, true); assert.equal(c.go(), undefined);
  w.pass(30); a.state(3); c.say({ t: 's', r: a.go().race, s: [w.now(), 1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 3] }); w.pass(.5);
  assert.equal(c.all('snap').length, 0); assert.equal(b.last('snap').p.length, 1);
  a.finish(w.elapsed(a)); b.finish(w.elapsed(b));
  assert.equal(a.last('over').board.length, 2);
  assert.equal(c.last('over'), undefined); assert.equal(c.room().racing, false);
});

test('a quiet room closes after 10 minutes, pings or not', () => {
  const w = world(), a = w.client().create();
  for (let i = 0; i < 59; i++) { w.pass(10); a.say({ t: 'ping', c: 1 }); }
  assert.equal(w.rooms.size, 1);
  w.pass(12);
  assert.equal(w.rooms.size, 0); assert.ok(a.last('closed').text);
});

test('a socket that never joins is dropped', () => {
  const w = world(), a = w.client();
  w.pass(31); assert.equal(a.dropped, true);
});
