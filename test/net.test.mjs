import { test } from 'node:test';
import assert from 'node:assert/strict';
import { connect as tcp } from 'node:net';
import { request } from 'node:http';
import { gunzipSync } from 'node:zlib';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { makeNet } from '../src/net.js';
import { makeRooms } from '../server/rooms.mjs';
import { startServer } from '../server/app.mjs';
import { GRAVITY, JUMP_V } from '../src/course.js';

// ---- a pretend internet: every message takes 150 ms +/- 50 each way, in order, on a clock we turn by hand
function sim({ finish = 3300, lag = () => .1 } = {}) {
  let T = 0, order = 0, seed = 12345, tickAt = 0;
  const rand = () => ((seed = (seed * 48271) % 2147483647) - 1) / 2147483646;
  const queue = [], timers = new Set(), clients = [];
  const later = (at, fn) => { queue.push({ at, n: order++, fn }); };
  const rooms = makeRooms({ now: () => T + 500, random: rand, finish });
  const net = { up: true };

  function client(origin) {
    const c = { events: [], sent: 0, states: 0, deaf: false, sock: null };
    const open = () => {
      let up = 0, down = 0, session = null, cut = false;
      const delay = () => lag() + rand() * .1;
      const sock = {
        readyState: 0, onopen: null, onmessage: null, onclose: null, onerror: null,
        send(text) {
          if (text.startsWith('{"t":"s"')) c.states++;
          if (cut || c.deaf) return;
          later(up = Math.max(up, T + delay()), () => session?.message(text));
        },
        close() { this.readyState = 3; later(up = Math.max(up, T + delay()), () => session?.close()); },
        /** the connection breaks and both ends learn of it */
        sever() { cut = true; this.readyState = 3; session?.close(); session = null; later(T + .05, () => sock.onclose?.()); },
      };
      c.sock = sock;
      later(T + delay(), () => {
        if (!net.up) { sock.readyState = 3; return sock.onclose?.(); }
        session = rooms.connect({
          send(msg) { const text = JSON.stringify(msg); if (!c.deaf && !cut) later(down = Math.max(down, T + delay()), () => { if (sock.readyState === 1) sock.onmessage?.({ data: text }); }); },
          drop: () => sock.sever(),
        }, 'ip' + origin);
        sock.readyState = 1; sock.onopen?.();
      });
      return sock;
    };
    c.net = makeNet({
      url: 'x', open, now: () => T + origin,
      every: (fn, ms) => { const h = { fn, gap: ms / 1000, at: T + ms / 1000 }; timers.add(h); return h; }, stop: h => timers.delete(h),
      on: (kind, data) => c.events.push({ kind, data, at: T }),
    });
    c.last = kind => c.events.filter(e => e.kind === kind).at(-1)?.data;
    c.count = kind => c.events.filter(e => e.kind === kind).length;
    clients.push(c);
    return c;
  }

  /** turns the clock; frame() runs 60 times a second */
  function run(secs, frame) {
    const end = T + secs;
    let next = T;
    while (T < end) {
      T += 1 / 600;
      for (;;) {
        let best = -1;
        for (let i = 0; i < queue.length; i++) if (queue[i].at <= T && (best < 0 || queue[i].at < queue[best].at || (queue[i].at === queue[best].at && queue[i].n < queue[best].n))) best = i;
        if (best < 0) break;
        queue.splice(best, 1)[0].fn();
      }
      for (const h of timers) if (T >= h.at) { h.at += h.gap; h.fn(); }
      if (T >= tickAt) { tickAt += 1 / 30; rooms.tick(); }
      if (frame && T >= next) { next += 1 / 60; frame(); }
    }
  }

  function pair() {
    const a = client(1000), b = client(-40);
    a.net.create({ name: 'Ann', dino: 'trex' });
    run(1);
    b.net.join({ code: a.net.room.code.toLowerCase(), name: 'Bob', dino: 'trike' });
    run(4);
    a.net.start();
    run(.6);
    return [a, b];
  }
  return { client, run, pair, net, timers, rooms, get T() { return T; }, server: () => T + 500 };
}

const state = (o = {}) => ({ dist: 0, speed: 0, x: 0, y: 0, vy: 0, lane: 0, mode: 'run', dash: 0, attack: 0, side: 1, grace: 0, lives: 3, ...o });

test('a rival is drawn where it really is: within 1 m 95% of the time, and smoothly', () => {
  const s = sim(), [a, b] = s.pair(), goAt = a.last('go').goAt;
  assert.ok(Math.abs(b.net.time() - s.server()) < .03, `clock ${b.net.time() - s.server()}`);
  let dist = 0, last = null, frames = 0, close = 0, worst = 0, jerk = 0, before = s.server();
  s.run(40, () => {
    const now = s.server(), dt = now - before, t = now - goAt; before = now;
    const speed = t <= 0 ? 0 : Math.min(34, 13 + t * 4);          // away from the start, then steady
    dist += speed * dt;
    a.net.send(state({ dist, speed }));
    const [r] = b.net.rivals();
    if (t < 8) return;
    const err = Math.abs(r.dist - dist);
    frames++; if (err < 1) close++; worst = Math.max(worst, err);
    if (last !== null) jerk = Math.max(jerk, Math.abs(r.dist - last - speed * dt));
    last = r.dist;
  });
  assert.ok(close / frames > .95, `${close}/${frames}, worst ${worst}`);
  assert.ok(worst < 2, `worst ${worst}`);
  assert.ok(jerk < .15, `a frame moved ${jerk} m more or less than it should`);
  assert.ok(a.states <= 40 * 15 + 20 && a.states > 40 * 13, `${a.states} states sent`);
});

test('lane changes, jumps, ledges and moves are carried forward sensibly; the list is reused', () => {
  const s = sim(), [a, b] = s.pair();
  s.run(5);
  const list = b.net.rivals(), r = list[0];
  let y = 0, vy = 0, x = 0, t = 0, low = 9, high = 0, step = 0, was = 0, struck = 0;
  s.run(3, () => {
    t += 1 / 60;
    const lane = t > .5 ? 1 : 0;
    x += Math.max(-2.3 / .18 / 60, Math.min(2.3 / .18 / 60, lane * 2.3 - x));
    if (t > 1 && t < 1.02) vy = JUMP_V;
    if (vy || y) { y += vy / 60; vy -= GRAVITY / 60; if (y <= 0) y = vy = 0; }
    a.net.send(state({ x, y, vy, lane, mode: y ? 'air' : 'run', attack: t > 2 && t < 2.55 ? 2.55 - t : 0, side: -1 }));
    assert.equal(b.net.rivals(), list); assert.equal(list[0], r);
    low = Math.min(low, r.y); high = Math.max(high, r.y); step = Math.max(step, Math.abs(r.x - was)); was = r.x;
    if (r.attack > 0) struck++;
  });
  assert.equal(low, 0); assert.ok(high > 1.8 && high < 2.7, `${high}`);
  assert.ok(Math.abs(r.x - 2.3) < .01); assert.ok(step < .6, `${step}`);
  assert.ok(struck > 20 && struck < 45, `the attack showed for ${struck} frames`); assert.equal(r.side, -1); assert.equal(r.attack, 0);
  s.run(1, () => a.net.send(state({ y: 2.1, x: 2.3, lane: 1 })));
  assert.equal(b.net.rivals()[0].y, 2.1, 'on a ledge they stay up');
  s.run(1);
  assert.ok(b.net.rivals()[0].y === 2.1 && b.net.rivals()[0].dist === 0);
});

test('out-of-range numbers are clamped on the way out, so a finisher still moves', () => {
  const s = sim(), [a, b] = s.pair();
  s.run(6, () => a.net.send(state({ dist: 10 })));
  s.run(1, () => a.net.send(state({ dist: 80, mode: 'cheer', grace: 99, attack: 7, speed: 1e9 })));
  const [r] = b.net.rivals();
  assert.deepEqual([r.mode, r.grace], ['cheer', 10]); assert.ok(r.dist >= 80);
  s.run(1, () => a.net.send(state({ dist: 81, mode: 'hurt' }))); assert.equal(b.net.rivals()[0].mode, 'hurt', 'others see a limp');
});

test('an attack reaches everybody', () => {
  const s = sim(), [a, b] = s.pair();
  s.run(6, () => { a.net.send(state({ dist: 50 })); b.net.send(state({ dist: 51 })); });
  a.net.attack(b.net.rivals()[0].id);                       // that is Ann: nobody attacks herself
  a.net.attack(a.net.rivals()[0].id);
  s.run(1);
  assert.equal(a.count('hit'), 1); assert.deepEqual(b.last('hit'), a.last('hit'));
  assert.deepEqual(b.last('hit'), { by: a.net.room.you, to: b.net.room.you });
});

test('a whole race: go, finishes, board, and again', () => {
  const s = sim({ finish: 94 }), [a, b] = s.pair();
  assert.equal(a.last('go').seed, b.last('go').seed);
  assert.equal(a.last('go').players.length, 2);
  assert.deepEqual(b.net.rivals().map(r => [r.name, r.dino, r.seat, r.mode]), [['Ann', 'trex', 0, 'idle']]);
  s.run(7.5);
  a.net.finish(s.server() - a.last('go').goAt);
  s.run(1);
  assert.equal(b.last('finished').place, 1); assert.ok(b.net.rivals()[0].done > 2);
  a.net.finish(99); s.run(3);
  assert.equal(a.count('finished'), 1, 'one finish, told once');
  b.net.finish(s.server() - b.last('go').goAt);
  s.run(1);
  assert.equal(a.last('over').board.length, 2); assert.equal(a.count('over'), 1); assert.equal(b.count('finished'), 2); assert.equal(a.count('finished'), 2);
  a.net.start(); s.run(1);
  assert.equal(b.count('go'), 2); assert.equal(b.net.rivals()[0].done, null);
});

test('a broken connection comes back by itself, once; a finish made meanwhile arrives', () => {
  const s = sim({ finish: 94 }), [a, b] = s.pair();
  s.run(7);
  a.sock.sever();
  s.run(.3);
  assert.deepEqual(a.last('lost'), { trying: true });
  a.net.finish(s.server() - a.last('go').goAt);
  assert.equal(b.net.rivals()[0].away, true);
  s.run(3);
  assert.equal(a.count('back'), 1); assert.equal(a.count('go'), 1); assert.equal(b.net.rivals()[0].away, false);
  assert.equal(b.last('finished').id, a.net.room.you);
});

test('silence is noticed; if the server stays away for 12 s it is over', () => {
  const s = sim(), [a, b] = s.pair();
  a.deaf = true;                                             // no close event, just nothing
  s.run(5.5);
  assert.equal(a.count('lost'), 1);
  a.deaf = false;
  s.run(3);
  assert.equal(a.count('back'), 1); assert.equal(a.count('closed'), 0);
  s.net.up = false; b.sock.sever();
  s.run(11.5);
  assert.equal(b.count('closed'), 0);
  s.run(2);
  assert.equal(b.count('closed'), 1); assert.equal(b.net.room, null); assert.deepEqual(b.net.rivals(), []);
  a.net.leave();
  assert.equal(s.timers.size, 0);
});

test('a missed start is made up on return; past the hold the seat is gone', () => {
  const s = sim(), a = s.client(0), b = s.client(5);
  a.net.create({ name: 'A', dino: 'pip' }); s.run(1);
  b.net.join({ code: a.net.room.code, name: 'B', dino: 'pip' }); s.run(1);
  b.deaf = true;                                             // the go never arrives
  a.net.start(); s.run(1);
  b.deaf = false; b.sock.sever();
  s.run(3);
  assert.equal(b.count('go'), 1);
  s.net.up = false; b.sock.sever(); s.run(5);
  assert.equal(a.net.room.players[1].on, false);
  s.run(12); s.net.up = true;
  assert.equal(a.net.room.players.length, 1); assert.equal(b.count('closed'), 1);
});

test('a changed place is announced, the same one is not repeated, also to oneself', () => {
  const s = sim({ finish: 94 }), [a, b] = s.pair();
  s.run(9);
  a.net.finish(s.server() - a.last('go').goAt); s.run(.5);
  b.net.finish(s.server() - b.last('go').goAt - 1); s.run(1);
  assert.deepEqual(a.events.filter(e => e.kind === 'finished').map(e => [e.data.id, e.data.place]), [[a.net.room.you, 1], [b.net.room.you, 1], [a.net.room.you, 2]]);
});

test('refusals: no server, wrong code', () => {
  const s = sim(), a = s.client(0);
  s.net.up = false;
  a.net.create({ name: 'A', dino: 'pip' }); s.run(1);
  assert.equal(a.last('error').why, 'offline'); assert.equal(a.count('lost'), 0); assert.equal(s.timers.size, 0);
  s.net.up = true;
  a.net.join({ code: 'qqqq', name: 'A', dino: 'pip' }); s.run(1);
  assert.equal(a.last('error').why, 'code'); assert.equal(a.net.room, null); assert.equal(s.timers.size, 0);
});

// ---- a real server on a real port
const wait = async (what, ms = 8000) => { const end = Date.now() + ms; while (!what()) { assert.ok(Date.now() < end, 'timed out'); await new Promise(r => setTimeout(r, 10)); } };
const get = (port, path, { method = 'GET', headers = {} } = {}) => new Promise((done, fail) => {
  request({ port, path, method, headers, agent: false }, res => { const got = []; res.on('data', d => got.push(d)); res.on('end', () => done({ code: res.statusCode, headers: res.headers, body: Buffer.concat(got) })); }).on('error', fail).end();
});
const upgrade = (port, headers, path = '/ws') => new Promise((done, fail) => {
  const sock = tcp(port, '127.0.0.1', () => sock.write(`GET ${path} HTTP/1.1\r\nHost: localhost:${port}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n${headers}\r\n`));
  sock.once('data', d => { sock.destroy(); done(Number(d.toString().split(' ')[1])); });
  sock.on('error', fail);
});

test('real server: the page as before, origins, oversize, a two-player race, clean close', async () => {
  const webDir = new URL('./no-such-folder/', import.meta.url);       // no web edition: '/' is the offline file
  const srv = await startServer({ port: 0, finish: 20, countdown: .6, webDir }), { port } = srv, url = `ws://localhost:${port}/ws`;
  const nets = [];
  try {
    const page = readFileSync(new URL('../lost-signal.html', import.meta.url));
    const plain = await get(port, '/');
    assert.equal(plain.code, 200); assert.ok(plain.body.equals(page)); assert.equal(plain.headers['x-content-type-options'], 'nosniff'); assert.equal(plain.headers['cache-control'], 'no-cache');
    const zipped = await get(port, '/lost-signal.html?x', { headers: { 'accept-encoding': 'gzip' } });
    assert.equal(zipped.headers['content-encoding'], 'gzip'); assert.ok(gunzipSync(zipped.body).equals(page));
    assert.equal((await get(port, '/', { headers: { 'if-none-match': plain.headers.etag } })).code, 304);
    const head = await get(port, '/', { method: 'HEAD' });
    assert.equal(head.body.length, 0); assert.equal(Number(head.headers['content-length']), page.length);
    assert.equal((await get(port, '/health')).body.toString(), '{"ok":true}');
    for (const path of ['/server.mjs', '/ws', '/../package.json']) assert.equal((await get(port, path)).code, 404, path);
    assert.equal((await get(port, '/', { method: 'POST' })).code, 405);

    assert.equal(await upgrade(port, ''), 101);
    assert.equal(await upgrade(port, `Origin: http://localhost:${port}\r\n`), 101);
    assert.equal(await upgrade(port, 'Origin: https://game.example\r\nX-Forwarded-Host: game.example\r\n'), 101);
    assert.equal(await upgrade(port, 'Origin: https://evil.example\r\n'), 403);
    assert.equal(await upgrade(port, 'Origin: null\r\n'), 403);
    assert.equal(await upgrade(port, '', '/other'), 404);

    for (const bad of ['x'.repeat(5000), new Uint8Array(10)]) {
      const ws = new WebSocket(url);
      await new Promise(r => { ws.onopen = r; });
      ws.send(bad);
      if (typeof bad === 'string') await new Promise(r => { ws.onclose = r; }); else ws.close();
    }

    const player = () => { const p = { got: {} }; p.net = makeNet({ url, on: (k, d) => { p.got[k] = d; } }); nets.push(p.net); return p; };
    const a = player(), b = player();
    a.net.create({ name: 'A', dino: 'pip' });
    await wait(() => a.net.room);
    b.net.join({ code: a.net.room.code, name: 'B', dino: 'stego' });
    await wait(() => b.net.room?.players.length === 2 && a.net.room.players.length === 2);
    a.net.start();
    await wait(() => a.got.go && b.got.go);
    await wait(() => a.net.time() > a.got.go.goAt + .5);
    a.net.send(state({ dist: 12, speed: 20 }));
    await wait(() => b.net.rivals()[0].dist >= 12);
    for (const p of [a, b]) p.net.finish(p.net.time() - p.got.go.goAt);
    await wait(() => a.got.over && b.got.over);
    assert.equal(a.got.over.board.length, 2);
    await srv.close();
    await wait(() => a.got.closed && b.got.closed);
  } finally {
    for (const n of nets) n.leave();
    await srv.close();
  }
});

test('the web edition: a small page at /, assets kept for good, nothing else reachable', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lost-signal-web-'));
  let srv;
  try {
    const page = Buffer.from('<!doctype html><script type="module" src="/assets/main-AAAA.js"></script>');
    const files = { 'main-AAAA.js': ['text/javascript; charset=utf-8', Buffer.from('console.log(1);'.repeat(200))], 'era-BBBB.glb': ['model/gltf-binary', Buffer.from(Array.from({ length: 4096 }, (_, i) => i % 251))] };
    mkdirSync(join(dir, 'assets'));
    writeFileSync(join(dir, 'index.html'), page);
    for (const [name, [, bytes]] of Object.entries(files)) writeFileSync(join(dir, 'assets', name), bytes);
    srv = await startServer({ port: 0, finish: 20, webDir: pathToFileURL(dir + '/') });
    const { port } = srv, offline = readFileSync(new URL('../lost-signal.html', import.meta.url));

    const front = await get(port, '/');
    assert.equal(front.code, 200); assert.ok(front.body.equals(page)); assert.equal(front.headers['cache-control'], 'no-cache'); assert.equal(front.headers['content-type'], 'text/html; charset=utf-8');
    assert.equal((await get(port, '/', { headers: { 'if-none-match': front.headers.etag } })).code, 304);
    assert.ok(gunzipSync((await get(port, '/', { headers: { 'accept-encoding': 'gzip' } })).body).equals(page));
    const single = await get(port, '/lost-signal.html');
    assert.ok(single.body.equals(offline)); assert.equal(single.headers['cache-control'], 'no-cache'); assert.notEqual(single.headers.etag, front.headers.etag);
    assert.equal((await get(port, '/lost-signal.html', { headers: { 'if-none-match': front.headers.etag } })).code, 200, 'one page is not the other');

    for (const [name, [type, bytes]] of Object.entries(files)) {
      const path = `/assets/${name}`, plain = await get(port, path);
      assert.equal(plain.code, 200); assert.ok(plain.body.equals(bytes)); assert.equal(plain.headers['content-type'], type);
      assert.equal(plain.headers['cache-control'], 'public, max-age=31536000, immutable');
      assert.equal(plain.headers.vary, 'accept-encoding'); assert.equal(plain.headers['x-content-type-options'], 'nosniff');
      assert.equal(Number(plain.headers['content-length']), bytes.length); assert.equal(plain.headers['content-encoding'], undefined);
      const zipped = await get(port, path, { headers: { 'accept-encoding': 'br, gzip' } });
      assert.equal(zipped.headers['content-encoding'], 'gzip'); assert.equal(Number(zipped.headers['content-length']), zipped.body.length); assert.ok(gunzipSync(zipped.body).equals(bytes));
      const head = await get(port, path, { method: 'HEAD' });
      assert.equal(head.code, 200); assert.equal(head.body.length, 0); assert.equal(Number(head.headers['content-length']), bytes.length);
      assert.equal((await get(port, path, { method: 'POST' })).code, 405);
    }

    // sent exactly as written (a browser or fetch would tidy the dots away first)
    for (const path of ['/assets/nope.glb', '/assets/', '/assets', '/assets/../index.html', '/assets/%2e%2e/package.json', '/assets/..%2findex.html', '/assets/%6dain-AAAA.js', '/assets/__proto__', '/index.html', '/main-AAAA.js']) {
      const got = await get(port, path);
      assert.equal(got.code, 404, path); assert.equal(got.headers['cache-control'], undefined, path);
    }
  } finally {
    await srv?.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
