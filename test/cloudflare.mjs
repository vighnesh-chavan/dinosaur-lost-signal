// Is a Cloudflare copy of the game healthy?   node test/cloudflare.mjs http://localhost:8787   (or the live address, with --live)
// The page, its models and headers, strangers refused, and two players who can see each other in a race. About 10 seconds.
import assert from 'node:assert/strict';
import { makeNet } from '../src/net.js';

const base = new URL(process.argv[2]).origin, live = process.argv.includes('--live'), url = `${base.replace(/^http/, 'ws')}/ws`;
const wait = async (what, name, ms = 15000) => { const end = Date.now() + ms; while (!what()) { assert.ok(Date.now() < end, `timed out: ${name}`); await new Promise(r => setTimeout(r, 20)); } };

assert.deepEqual(await (await fetch(`${base}/health`)).json(), { ok: true });
const page = await fetch(`${base}/`), html = await page.text(), script = html.match(/src="(\/assets\/main-[^"]+\.js)"/)[1];
assert.equal(page.status, 200); assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
const js = await (await fetch(base + script)).text(), models = [...new Set(js.match(/\/assets\/[\w-]+\.glb/g))];
assert.ok(models.length >= 15, `${models.length} models`);
await Promise.all(models.map(async m => {
  const r = await fetch(base + m, { headers: { 'accept-encoding': 'gzip, br' } }), body = Buffer.from(await r.arrayBuffer());
  assert.equal(r.status, 200, m); assert.equal(body.subarray(0, 4).toString(), 'glTF', m);
  assert.equal(r.headers.get('cache-control'), 'public, max-age=31536000, immutable', m);
  if (live) assert.ok(r.headers.get('content-encoding'), `${m} is not compressed: the game would load twice as slowly`);
}));
for (const path of ['/worker.mjs', '/_headers', '/assets/nothing.glb']) assert.equal((await fetch(base + path)).status, 404, path);
assert.equal((await fetch(`${base}/ws`)).status, 426);

const nets = [], player = () => { const p = { got: {} }; p.net = makeNet({ url, on: (k, d) => { p.got[k] = d; } }); nets.push(p.net); return p; };
try {
  const a = player(), b = player();
  a.net.create({ name: 'A', dino: 'pip' });
  await wait(() => a.net.room, 'a room');
  b.net.join({ code: a.net.room.code, name: 'B', dino: 'stego' });
  await wait(() => b.net.room?.players.length === 2 && a.net.room.players.length === 2, 'two players');
  a.net.start();
  await wait(() => a.got.go && b.got.go, 'the start');
  await wait(() => a.net.time() > a.got.go.goAt + .3, 'the countdown');
  a.net.send({ dist: 12, speed: 20, x: 0, y: 0, vy: 0, lane: 0, mode: 'run', dash: 0, attack: 0, side: 1, grace: 0, lives: 3 });
  await wait(() => b.net.rivals()[0].dist >= 12, 'seeing the other player');
} finally { for (const n of nets) n.leave(); }
console.log(`ok: page, ${models.length} models, and a two-player race at ${base}`);
