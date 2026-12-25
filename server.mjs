// Serves the built game, and nothing else in this repo, on Coditas Lab. No dependencies.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';

const page = readFileSync(new URL('lost-signal.html', import.meta.url)), zipped = gzipSync(page);     // 23 MB travels as about 7
const etag = `W/"${createHash('sha256').update(page).digest('hex').slice(0, 20)}"`;
const port = Number(process.env.PORT) || 3000;

createServer((req, res) => {
  const path = req.url.split('?')[0], send = (code, headers, body) => { res.writeHead(code, { 'x-content-type-options': 'nosniff', ...headers }); res.end(req.method === 'HEAD' ? undefined : body); };
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, { allow: 'GET, HEAD' });
  if (path === '/health') return send(200, { 'content-type': 'application/json' }, '{"ok":true}');
  if (path !== '/' && path !== '/lost-signal.html') return send(404, { 'content-type': 'text/plain' }, 'Not found');
  const headers = { etag, vary: 'accept-encoding', 'cache-control': 'no-cache' };                      // keep a copy, but ask if it is still current
  if (req.headers['if-none-match']?.includes(etag)) return send(304, headers);
  const small = /\bgzip\b/.test(req.headers['accept-encoding'] ?? ''), body = small ? zipped : page;
  send(200, { ...headers, 'content-type': 'text/html; charset=utf-8', 'content-length': body.length, ...(small && { 'content-encoding': 'gzip' }) }, body);
}).listen(port, () => console.log(`Lost Signal on port ${port}`));
