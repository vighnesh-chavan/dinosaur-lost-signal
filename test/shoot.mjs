// Drives a built page in headless Chrome and saves pictures. No server needed.
//   node test/shoot.mjs <page.html[?query] or http address> <out dir> <step>...
// steps: wait:<ms>  key:<Code>  down:<Code>  up:<Code>  js:<expression>  pic:<name>  swipe:<left|right|up|down>
//        click:<selector or button text>  tap:<same>  reload:
// env: W, H, DPR, PHONE=1, CHROME (path to the program), SOFT=1 (draw without a graphics card), CHROME_ARGS, KBPS (a slow connection), READY (expression to wait for before the first step; default window.ready). Exits 1 if the page threw or logged an error.
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const [page, out, ...steps] = process.argv.slice(2), [file, query] = page.split('?');
const W = +(process.env.W ?? 1280), H = +(process.env.H ?? 720), phone = !!process.env.PHONE;
const sleep = ms => new Promise(r => setTimeout(r, ms)); mkdirSync(out, { recursive: true });
// one headless Chrome at a time on this machine; a lock left by a dead process is ignored
const lock = join(tmpdir(), 'lost-signal-chrome.lock');
for (;;) {
  try { writeFileSync(lock, String(process.pid), { flag: 'wx' }); break; } catch {
    let alive = true; try { process.kill(+readFileSync(lock, 'utf8') || -999999, 0); } catch (e) { alive = e.code === 'EPERM'; }
    if (!alive) rmSync(lock, { force: true }); else await sleep(250);
  }
}
process.on('exit', () => rmSync(lock, { force: true }));
const profile = mkdtempSync(join(tmpdir(), 'signal-'));
const chrome = spawn(process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--no-first-run', ...(process.env.SOFT ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] : ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']), '--mute-audio', ...(process.env.CHROME_ARGS?.split(' ') ?? []), 'about:blank'], { stdio: 'ignore' });
let bad = 0;
const limit = setTimeout(() => { console.log('TIMED OUT'); chrome.kill('SIGKILL'); rmSync(lock, { force: true }); process.exit(1); }, +(process.env.LIMIT ?? 75) * 1000); limit.unref();   // never hang
try {
  const pf = join(profile, 'DevToolsActivePort'); for (let i = 0; i < 100 && !existsSync(pf); i++) await sleep(100);
  await sleep(150); const port = readFileSync(pf, 'utf8').split('\n')[0];
  const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
  const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; });
  let id = 0; const pending = new Map();
  ws.onmessage = ({ data }) => { const m = JSON.parse(data);
    if (m.id) { pending.get(m.id)(m); pending.delete(m.id); }
    if (m.method === 'Inspector.targetCrashed') { console.log('PAGE CRASHED'); bad = 1; }
    if (m.method === 'Runtime.exceptionThrown') { bad = 1; const d = m.params.exceptionDetails; console.log('EXCEPTION', d.exception?.description ?? d.text); }
    if (m.method === 'Runtime.consoleAPICalled') { if (m.params.type === 'error') bad = 1; console.log(m.params.type, m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 1500)); } };
  const cdp = (method, params = {}) => new Promise(r => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async e => { const r = (await cdp('Runtime.evaluate', { expression: `(async()=>(${e}))()`, awaitPromise: true, returnByValue: true })).result;
    if (r.exceptionDetails) { bad = 1; return 'ERR ' + r.exceptionDetails.exception?.description; } return r.result.value; };
  const key = (type, code) => cdp('Input.dispatchKeyEvent', { ...(code === 'Enter' ? { windowsVirtualKeyCode: 13, ...(type === 'keyUp' ? {} : { text: '\r' }) } : {}), type: code === 'Enter' && type !== 'keyUp' ? 'keyDown' : type, code, key: code === 'Space' ? ' ' : code.replace(/^Key/, '').replace(/^(?!Arrow|Enter|Esc)(.)$/, c => c.toLowerCase()) });
  await cdp('Runtime.enable'); await cdp('Inspector.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: +(process.env.DPR ?? 1), mobile: phone });
  if (phone) await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  if (process.env.KBPS) { await cdp('Network.enable'); await cdp('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: process.env.KBPS * 125, uploadThroughput: process.env.KBPS * 125 }); }
  await cdp('Page.navigate', { url: (/^https?:/.test(file) ? file : pathToFileURL(resolve(file)).href) + (query ? '?' + query : '') });
  for (let i = 0; i < (process.env.KBPS || process.env.SOFT ? 4000 : 400) && !await js(`!!(${process.env.READY ?? 'window.ready'})`); i++) await sleep(process.env.KBPS ? 20 : 100);     // pages set window.ready = true
  for (const s of steps) {
    const i = s.indexOf(':'), verb = s.slice(0, i), arg = s.slice(i + 1);
    if (verb === 'wait') await sleep(+arg);
    else if (verb === 'key') { await key('rawKeyDown', arg); await sleep(40); await key('keyUp', arg); }
    else if (verb === 'down') await key('rawKeyDown', arg);
    else if (verb === 'up') await key('keyUp', arg);
    else if (verb === 'js') console.log(JSON.stringify(await js(arg)));
    else if (verb === 'reload') { await cdp('Page.reload'); await sleep(400); for (let i = 0; i < 400 && !await js('!!window.ready'); i++) await sleep(100); }
    else if (verb === 'click' || verb === 'tap') {
      const p = await js(`(()=>{const q=${JSON.stringify(arg)};let e=[...document.querySelectorAll('button')].find(b=>b.offsetParent&&(b.textContent+' '+(b.getAttribute('aria-label')??'')).toLowerCase().includes(q.toLowerCase()));if(!e)try{e=document.querySelector(q)}catch{};if(!e)return null;const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
      if (!p) { bad = 1; console.log('NO SUCH TARGET', arg); continue; }
      if (verb === 'click') for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', { type, ...p, button: 'left', clickCount: 1 });
      else { await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await sleep(50); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', ...p, button: 'left', clickCount: 1 }); await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', ...p, button: 'left', clickCount: 1 }); } }
    else if (verb === 'swipe') { const [dx, dy] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[arg];
      const at = k => [{ x: W / 2 + dx * k, y: H / 2 + dy * k }];
      await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) }); await cdp('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(60) });
      await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    else if (verb === 'pic') { const r = await cdp('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(out, arg + '.png'), Buffer.from(r.result.data, 'base64')); console.log('saved', arg); }
  }
} catch (e) { bad = 1; console.log('FAILED', e); }
const gone = new Promise(r => chrome.once('exit', r)); chrome.kill(); await Promise.race([gone, sleep(3000)]);
rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); process.exit(bad);
