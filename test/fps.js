// Page code for fps.sh: one expression (shoot.mjs wraps it in brackets), so no final semicolon and no comment at the end.
(async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms)), F = game.frames, size = F.gaps.length;
  const of = gaps => {
    const a = [...gaps].sort((x, y) => x - y), n = a.length, sum = a.reduce((s, g) => s + g, 0), at = p => (n ? a[Math.ceil(p * n) - 1] : NaN);       // nearest rank
    return { fps: sum ? n / sum * 1000 : 0, p50: at(.5), p95: at(.95), p99: at(.99), worst: at(1), slow: a.filter(g => g > 20).length, n };
  };
  const line = (name, s) => `${name.padEnd(22)} fps ${s.fps.toFixed(1)}  p50 ${s.p50.toFixed(1)}  p95 ${s.p95.toFixed(1)}  p99 ${s.p99.toFixed(1)}  worst ${s.worst.toFixed(1)}  slow ${s.slow}`;
  const all = [];
  const run = async name => {
    const from = F.count; await wait(3000);
    const end = F.count; for (let i = 0; i < 100 && F.count === end; i++) await wait(10);      // one more frame, so a stall at the end counts
    const gaps = []; for (let i = from; i < F.count; i++) gaps.push(F.gaps[i % size]);
    all.push(...gaps); console.log(line(name(), of(gaps)));
  };
  const to = d => { let n = 0; while (n++ < 9000 && game.G.alive && game.G.dist < d) game.G.power.shield = 1, game.simulate(1 / 60); };
  game.quality.set('high');       // automatic quality would hide a slowdown
  for (let i = 0; i < 300 && game.mode !== 'play'; i++) await wait(100);
  for (let e = 0; e < 7; e++) {
    to(e * 600 + 260); await wait(500); const id = game.era.id; await run(() => `${id} mid`);
    to(e * 600 + 555); await wait(150); await run(() => `${id} rift -> ${game.era.id}`);
  }
  const t = of(all); console.log(line('TOTAL', t) + `  (${t.n} frames)`);
  console.log(`ratio ${game.ratio}  quality step ${game.quality.step}  alive ${game.G.alive}`);
  if (game.G.alive && t.p95 <= 18 && t.fps >= 58) return 'PASS';
  console.error(`FAIL: total p95 ${t.p95.toFixed(2)} ms (limit 18), drawn fps ${t.fps.toFixed(2)} (at least 58), alive ${game.G.alive}`); return 'FAIL';
})()
