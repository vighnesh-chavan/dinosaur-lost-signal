// The web server: the built game and /health over HTTP, race rooms over /ws.
import { createServer, ServerResponse } from 'node:http';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createHash, randomInt } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { extname } from 'node:path';
import { WebSocketServer } from 'ws';
import { makeRooms, LIMITS } from './rooms.mjs';

const MAX_SOCKETS = 800, SLOW = 8 * 1024, STUCK = 256 * 1024;

// Proxies in front of us connect from private addresses, each appending who it heard from to X-Forwarded-For:
// the last public address in it is the person. (A direct visitor's header is not believed.)
const PRIVATE = /^(::ffff:)?(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)|^::1$|^f[cd]/i;
export function addressOf(req) {
  const direct = req.socket.remoteAddress ?? '', via = req.headers['x-forwarded-for'];
  if (!via || !PRIVATE.test(direct)) return direct;
  return String(via).split(',').map(a => a.trim().slice(0, 64)).findLast(a => a && !PRIVATE.test(a)) ?? direct;
}

/** this computer's address on the home or office network, for phones: 'localhost' would mean the phone itself */
const nearby = () => Object.values(networkInterfaces()).flat().find(a => a && !a.internal && a.family === 'IPv4' && !a.address.startsWith('169.254.'))?.address;
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

export function sameHost(req) {
  const origin = req.headers.origin;
  if (origin === undefined) return true;                   // not a browser
  let host;
  try { host = new URL(origin).host; } catch { return false; }
  return !!host && [req.headers.host, req.headers['x-forwarded-host']?.split(',')[0]].some(h => h?.trim().toLowerCase() === host);
}

const TYPES = { '.js': 'text/javascript; charset=utf-8', '.glb': 'model/gltf-binary' };

/** a file held in memory, compressed once: nothing is read or squeezed while people wait */
const load = url => { const body = readFileSync(url); return { body, zipped: gzipSync(body) }; };
const loadPage = url => { const file = load(url); return { ...file, etag: `W/"${createHash('sha256').update(file.body).digest('hex').slice(0, 20)}"` }; };

/** the web edition in dist/, or null if it was not built. Its assets are listed here, once: a request only looks a name up. */
function loadWeb(webDir) {
  const dir = new URL(webDir);
  if (!dir.pathname.endsWith('/')) dir.pathname += '/';
  const index = new URL('index.html', dir);
  if (!existsSync(index)) return null;
  const folder = new URL('assets/', dir), assets = new Map();
  for (const f of readdirSync(folder, { withFileTypes: true }))
    if (f.isFile()) assets.set(f.name, { ...load(new URL(encodeURIComponent(f.name), folder)), type: TYPES[extname(f.name)] ?? 'application/octet-stream' });
  return { page: loadPage(index), assets };
}

export function startServer({ port, finish, pageUrl = new URL('../lost-signal.html', import.meta.url), webDir = new URL('../dist/', import.meta.url), countdown, heartbeat = 10000, log = () => {} }) {
  const offline = loadPage(pageUrl);                                // the whole game in one file: 29 MB travels as about 10
  const web = loadWeb(webDir), front = web?.page ?? offline;       // '/' is the small web page when there is one

  const serve = (req, res) => {
    const path = req.url.split('?')[0], send = (code, headers, body) => { res.writeHead(code, { 'x-content-type-options': 'nosniff', ...headers }); res.end(req.method === 'HEAD' ? undefined : body); };
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, { allow: 'GET, HEAD' });
    if (path === '/health') return send(200, { 'content-type': 'application/json' }, '{"ok":true}');
    if (path === '/address') {                                       // only told to a page opened on this very computer
      const mine = LOCAL.test(req.headers.host ?? '') && !req.headers['x-forwarded-for'] && nearby();
      return mine ? send(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }, JSON.stringify({ origin: `http://${mine}:${server.address().port}` })) : send(404, { 'content-type': 'text/plain' }, 'Not found');
    }
    const sendFile = (file, headers) => {
      const small = /\bgzip\b/.test(req.headers['accept-encoding'] ?? ''), body = small ? file.zipped : file.body;
      send(200, { ...headers, 'content-length': body.length, ...(small && { 'content-encoding': 'gzip' }) }, body);
    };
    const asset = path.startsWith('/assets/') && web?.assets.get(path.slice('/assets/'.length));   // the name as sent: never a disk path
    if (asset) return sendFile(asset, { 'content-type': asset.type, vary: 'accept-encoding', 'cache-control': 'public, max-age=31536000, immutable' });   // a new build, a new name
    if (path !== '/' && path !== '/lost-signal.html') return send(404, { 'content-type': 'text/plain' }, 'Not found');
    const page = path === '/' ? front : offline, { etag } = page;
    const headers = { etag, vary: 'accept-encoding', 'cache-control': 'no-cache' };                      // keep a copy, but ask if it is still current
    if (req.headers['if-none-match']?.includes(etag)) return send(304, headers);
    sendFile(page, { ...headers, 'content-type': 'text/html; charset=utf-8' });
  };

  const rooms = makeRooms({ now: () => performance.now() / 1000, random: () => randomInt(2 ** 32) / 2 ** 32, finish, countdown });
  const server = createServer(serve);
  const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: LIMITS.bytes, clientTracking: true });

  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy());
    if (req.headers.upgrade?.toLowerCase() !== 'websocket') {          // some other upgrade offer: answer as plain HTTP
      const res = new ServerResponse(req);
      res.shouldKeepAlive = false;
      res.assignSocket(socket);
      res.on('finish', () => socket.end());
      return serve(req, res);
    }
    const refuse = status => socket.end(`HTTP/1.1 ${status}\r\nconnection: close\r\ncontent-length: 0\r\n\r\n`);
    if (req.url.split('?')[0] !== '/ws') return refuse('404 Not Found');
    if (!sameHost(req)) return refuse('403 Forbidden');
    if (wss.clients.size >= MAX_SOCKETS) return refuse('503 Service Unavailable');
    wss.handleUpgrade(req, socket, head, ws => accept(ws, req));
  });

  function accept(ws, req) {
    const session = rooms.connect({
      send(msg, droppable) {
        if (ws.readyState !== ws.OPEN) return;
        if (ws.bufferedAmount > STUCK) return ws.terminate();
        if (droppable && ws.bufferedAmount > SLOW) return;            // a slow receiver misses a snapshot
        ws.send(JSON.stringify(msg));
      },
      drop: () => ws.terminate(),
    }, addressOf(req));
    ws.alive = true;
    ws.on('pong', () => { ws.alive = true; });
    ws.on('message', (data, binary) => { if (!binary) session.message(data.toString()); });
    ws.on('error', () => ws.terminate());                             // without this an oversized message kills the process
    ws.on('close', () => session.close());
  }

  const ticking = setInterval(() => { try { rooms.tick(); } catch (err) { log(`tick failed: ${err.stack}`); } }, 1000 / 30);
  const beating = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) { ws.terminate(); continue; }
      ws.alive = false;
      ws.ping();
    }
  }, heartbeat);

  let closing = null;
  function close() {
    return closing ??= new Promise(done => {
      clearInterval(ticking); clearInterval(beating);
      rooms.shutdown();
      for (const ws of wss.clients) ws.close(1001);
      const hard = setTimeout(() => { for (const ws of wss.clients) ws.terminate(); server.closeAllConnections(); }, 500);
      let waiting = 2;
      const one = () => { if (!--waiting) { clearTimeout(hard); done(); } };
      wss.close(one);
      server.close(one);
      server.closeIdleConnections();
    });
  }

  return new Promise((resolve, reject) => {
    server.once('error', err => { clearInterval(ticking); clearInterval(beating); reject(err); });
    server.listen(port, () => resolve({ server, rooms, close, port: server.address().port }));
  });
}
