// Computer players for trying out races:  node test/bots.mjs <ws url> <n> [code] [--start] [--wait=seconds] [--max=seconds]
// With a code they join that room and wait for its host. Without one, the first bot makes a room and prints the code;
// with --start it starts as soon as all the bots are in (after --wait seconds, for people to join), otherwise it waits
// for a person to join and gives them 8 seconds. They leave when the race is over. --max (default 600) ends it anyway.
import { makeNet } from '../src/net.js';
import { LANE_W } from '../src/course.js';
import { DT, newGame, step, autopilot } from '../src/physics.js';
import { RACE, target, struck, startLane } from '../src/race.js';
import { SPECIES } from '../src/species.js';

const args = process.argv.slice(2), flag = name => args.find(a => a === `--${name}` || a.startsWith(`--${name}=`));
const value = (name, fallback) => Number(flag(name)?.split('=')[1] ?? fallback);
const [url, count, joinCode] = args.filter(a => !a.startsWith('--'));
const n = Number(count);
if (!url || !(n >= 1 && n <= 6)) { console.error('usage: node test/bots.mjs <ws url> <1-6> [code] [--start] [--wait=s] [--max=s]'); process.exit(1); }

const IDLE = { left: false, right: false, jump: false, duck: false, duckHeld: false };
const bots = [];
let code = joinCode, personSince = null, ended = false;

function finishUp(problem) {
  if (ended) return;
  ended = true;
  clearInterval(loop); clearTimeout(limit);
  if (problem) { console.error(problem); process.exitCode = 1; }
  for (const b of bots) b.net.leave();
  setTimeout(() => process.exit(), 1000).unref();      // only if a socket will not close
}

function add(i) {
  const bot = { i, G: null, goAt: 0, side: 1, daze: 0, in: 0, out: 0, raced: 0, over: false, hits: 0 };
  const name = `Bot ${i + 1}`, dino = SPECIES[(i + 1) % SPECIES.length].id;
  bot.net = makeNet({
    url,
    open(u) {
      const ws = new WebSocket(u), send = ws.send.bind(ws);
      ws.send = text => { if (bot.G) bot.out += text.length; send(text); };
      ws.addEventListener('message', e => { if (bot.G) bot.in += e.data.length; });
      return ws;
    },
    on(kind, data) {
      if (kind === 'room') {
        if (!code) { code = data.code; console.log(`room ${code}`); }
        if (i === bots.length - 1 && bots.length < n) add(bots.length);
      } else if (kind === 'go') {
        bot.G = newGame(data.seed, { race: true }); bot.goAt = data.goAt; bot.card = [0, 0, 0, 0, 0, 0];
        bot.G.lane = startLane(data.players.find(p => p.id === bot.net.room.you)?.seat ?? 0); bot.G.x = bot.G.lane * LANE_W;
        if (i === 0) console.log(`race: ${data.players.map(p => p.name).join(', ')}`);
      } else if (kind === 'hit') {
        if (data.to === bot.net.room.you && bot.G && struck(bot.G, data.by)) bot.hits++;
      } else if (kind === 'finished') {
        if (i === 0) console.log(`finished: #${data.id} in ${data.time.toFixed(2)} s (place ${data.place})`);
      } else if (kind === 'over') {
        bot.over = true;
        if (bots.some(b => b.G && !b.over)) return;
        console.log('\nplace  name          dino    time / distance   hit  down/up kB/s');
        for (const r of data.board) {
          const b = bots.find(x => x.net.room?.you === r.id);
          console.log(`${String(r.place).padEnd(7)}${r.name.padEnd(14)}${r.dino.padEnd(8)}${(r.time === null ? `${r.dist} m${r.left ? ' (left)' : ''}` : `${r.time.toFixed(2)} s`).padEnd(18)}`
            + (b?.raced ? `${String(b.hits).padEnd(5)}${(b.in / b.raced / 1000).toFixed(1)}/${(b.out / b.raced / 1000).toFixed(1)}` : ''));
        }
        finishUp();
      } else if (kind === 'error') finishUp(`${name}: ${data.text}`);
      else if (kind === 'closed') finishUp(`${name}: ${data.text}`);
    },
  });
  bots.push(bot);
  if (code) bot.net.join({ code, name, dino }); else bot.net.create({ name, dino });
}

function play(bot, now) {
  const { G, net } = bot, clock = net.time() - bot.goAt;
  if (!G || bot.over || clock < 0) return;
  const rivals = net.rivals();
  let leader = G.dist;
  for (const r of rivals) if (!r.left) leader = Math.max(leader, r.dist);
  G.race.gap = leader - G.dist;
  // all but the first lose concentration now and then, so they do not run as one
  if (bot.i && now > bot.daze + 2 && Math.random() < bot.i / 600) bot.daze = now + .15 + Math.random() * .25;
  while (G.t + DT <= clock) {
    const input = now < bot.daze ? { ...IDLE } : autopilot(G);
    const mark = !G.race.cool && G.race.done === null && G.race.down <= 0 ? target(G, rivals) : null;
    if (mark) { input.attack = true; bot.side = mark.x < G.x ? -1 : 1; }
    step(G, input, DT); (bot.card ??= [0, 0, 0, 0, 0, 0])[5] = Math.max(bot.card[5], Math.round(G.speed * 3.6));
    for (const e of G.events) {
      if (e.type === 'attack' && mark) net.attack(mark.id);
      const c = bot.card ??= [0, 0, 0, 0, 0, 0]; if (e.type === 'dash') c[1]++; if (e.type === 'struck' || e.type === 'lifelost') c[3]++; if (e.type === 'downed') { c[3]++; c[4]++; }
      if (e.type === 'finish') { c[0] = G.eggs; net.card(c); net.finish(G.race.done); }
    }
    G.events.length = 0;
  }
  const r = G.race;
  if (r.done === null) bot.raced = G.t;
  else bot.raced = Math.max(bot.raced, r.done);
  net.send({ dist: G.dist, speed: r.down > 0 ? 0 : G.speed, x: G.x, y: G.y, vy: G.vy, lane: G.lane, dash: r.dash, attack: r.attack, side: bot.side, grace: G.grace, lives: G.lives,
    mode: r.done !== null ? 'cheer' : r.down > 0 ? 'crash' : r.dash > 0 ? 'dash' : G.bump > 0 ? 'bump' : G.duck > 0 ? 'duck' : !G.grounded ? 'air' : G.hurt > 0 ? 'hurt' : 'run' });
}

const loop = setInterval(() => {
  const now = performance.now() / 1000;
  for (const bot of bots) play(bot, now);
  const host = bots[0], room = host.net.room;
  if (joinCode || !room || room.racing || host.G || room.host !== room.you || bots.length < n) return;
  const ours = new Set(bots.map(b => b.net.room?.you));
  if (ours.has(undefined)) return;
  const people = room.players.some(p => p.on && !ours.has(p.id));
  if (room.players.length < 2) return;
  if (flag('start') || people) {
    personSince ??= now;
    if (now - personSince >= value('wait', flag('start') ? 0 : 8)) { host.net.start(); personSince = now - value('wait', 8) + 1; }
  } else personSince = null;
}, 1000 / 60);
const limit = setTimeout(() => finishUp('Gave up waiting.'), value('max', 600) * 1000);
add(0);
