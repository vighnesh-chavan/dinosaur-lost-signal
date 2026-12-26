// The race rooms on Cloudflare: the same rules as server/rooms.mjs, inside one Durable Object that holds every room.
// One object, so a 4-letter code always finds its room; running all day it still fits the free plan's daily hours.
import { DurableObject } from 'cloudflare:workers';
import { makeRooms, LIMITS } from '../server/rooms.mjs';
import { RACE } from '../src/race.js';

const MAX_SOCKETS = 800, SILENT = 75;       // a page pings every second, but a hidden tab may be slowed to once a minute
const text = (status, body) => new Response(body, { status, headers: { 'content-type': 'text/plain', 'x-content-type-options': 'nosniff' } });

export default {
  fetch(req, env) {
    const url = new URL(req.url), origin = req.headers.get('origin');
    if (url.pathname === '/health') return Response.json({ ok: true });
    if (url.pathname === '/lost-signal.html') return Response.redirect(`${url.origin}/${url.search}`, 302);   // the offline file is too big to host here
    if (url.pathname !== '/ws') return text(404, 'Not found');
    if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return text(426, 'WebSocket only');
    if (origin !== null && URL.parse(origin)?.host !== url.host) return text(403, 'Forbidden');               // other sites may not use our rooms
    return env.ROOMS.get(env.ROOMS.idFromName('all'), { locationHint: 'apac' }).fetch(req);                   // the place is chosen once, for good
  },
};

export class Rooms extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const began = Date.now();                // counted from here: here performance.now() can be the date, too big for a stamp
    this.now = () => (Date.now() - began) / 1000;
    this.rooms = makeRooms({ now: this.now, random: () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32, finish: RACE.finish });
    this.sockets = new Map();                // socket -> { heard, end }
    this.timer = null;
  }

  fetch(req) {
    if (this.sockets.size >= MAX_SOCKETS) return text(503, 'Busy');
    const [client, ws] = Object.values(new WebSocketPair());
    ws.accept();
    const me = { heard: this.now(), end: null };
    const session = this.rooms.connect({ send: msg => ws.send(JSON.stringify(msg)), drop: () => me.end(1000) }, req.headers.get('cf-connecting-ip') ?? '');
    me.end = code => {
      if (!this.sockets.delete(ws)) return;
      session.close();
      try { ws.close(code); } catch { /* already closed */ }
    };
    this.sockets.set(ws, me);
    ws.addEventListener('message', ({ data }) => {
      if (!this.sockets.has(ws)) return;
      me.heard = this.now();
      if (typeof data !== 'string') return;
      if (data.length > LIMITS.bytes) return me.end(1009);
      session.message(data);
    });
    ws.addEventListener('close', () => me.end(1000));
    ws.addEventListener('error', () => me.end(1011));
    this.timer ??= setInterval(() => this.tick(), 1000 / 30);
    return new Response(null, { status: 101, webSocket: client });
  }

  tick() {
    try { this.rooms.tick(); } catch (err) { console.error('tick failed:', err?.stack); }
    const t = this.now();
    for (const me of [...this.sockets.values()]) if (t - me.heard > SILENT) me.end(1001);
    if (!this.sockets.size && !this.rooms.size) { clearInterval(this.timer); this.timer = null; }              // nobody here: stop using the free hours
  }
}
