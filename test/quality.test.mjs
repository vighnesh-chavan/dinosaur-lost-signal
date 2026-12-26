// The graphics chooser's logic: the steps, lowering on slow frames, and careful recovery between runs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHOICES, choiceOf, makeQuality } from '../src/quality.js';

const FAST = 1 / 60, SLOW = .03, MIDDLING = .018;
function rig(opts = {}) {
  const log = [], q = makeQuality({ lite: false, max: 1.5, choice: 'auto', apply: a => log.push(a), ...opts });
  return { q, log };
}
const run = (q, gap, n) => { for (let i = 0; i < n; i++) q.frame(gap); };
const settle = q => run(q, FAST, 60);
// frames enough for exactly one block, counting the ones skipped after a step change
const block = (q, gap) => { const at = q.step; for (let i = 0; i < 100; i++) { q.frame(gap); if (q.step !== at) return; } };
const slow = q => block(q, SLOW);
const goodFor = (q, secs) => run(q, FAST, Math.ceil(secs / (90 * FAST)) * 90 + 10);
const brief = q => q.steps.map(s => `${s.lens ? 'L' : '-'}${s.grass ? 'G' : '-'}${+s.ratio.toFixed(3)}`);

test('desktop steps', () => {
  assert.deepEqual(brief(rig().q), ['LG1.5', '-G1.5', '--1.5', '--1.23', '--1.009', '--0.827', '--0.75']);
  assert.deepEqual(brief(rig({ max: 1 }).q), ['LG1', '-G1', '--1', '--0.82', '--0.75']);
  assert.deepEqual(brief(rig({ max: .75 }).q), ['LG0.75', '-G0.75', '--0.75']);
});

test('lite steps only change the ratio', () => {
  assert.deepEqual(brief(rig({ lite: true }).q), ['--1.5', '--1.23', '--1.009', '--0.827', '--0.75']);
  assert.deepEqual(brief(rig({ lite: true, max: 1 }).q), ['--1', '--0.82', '--0.75']);
  assert.deepEqual(brief(rig({ lite: true, max: .75 }).q), ['--0.75']);
  assert.deepEqual(brief(rig({ lite: true, max: .6 }).q), ['--0.6']);
});

test('no step is above max or repeated, for any max', () => {
  for (const lite of [false, true]) for (let max = .5; max <= 1.5; max += .001) {
    const { q } = rig({ lite, max }), b = q.steps.map(s => `${s.lens}${s.grass}${s.ratio.toFixed(6)}`);
    assert.equal(new Set(b).size, b.length, `max ${max}`);
    assert.ok(q.steps.every(s => s.ratio <= max && s.ratio >= Math.min(max, .75)), `max ${max}`);
  }
});

test('applied once at creation', () => {
  const { log } = rig();
  assert.deepEqual(log, [{ lens: true, grass: true, ratio: 1.5 }]);
});

test('invalid stored choices become auto', () => {
  assert.deepEqual(CHOICES, ['auto', 'low', 'medium', 'high']);
  for (const bad of [undefined, null, '', 'ultra', 'High', 3, {}]) { assert.equal(choiceOf(bad), 'auto'); assert.equal(rig({ choice: bad }).q.choice, 'auto'); }
  assert.equal(choiceOf('low'), 'low');
});

test('slow blocks lower one step at a time, down to the last and no further', () => {
  const { q, log } = rig(); settle(q);
  run(q, SLOW, 89); assert.equal(q.step, 0);
  run(q, SLOW, 1); assert.equal(q.step, 1);
  run(q, SLOW, 99); assert.equal(q.step, 1, 'ten frames are skipped after a change');
  run(q, SLOW, 1); assert.equal(q.step, 2);
  run(q, SLOW, 5000);
  assert.equal(q.step, q.steps.length - 1); assert.equal(log.length, q.steps.length);
});

test('the first 60 frames and long gaps are ignored', () => {
  const { q } = rig();
  run(q, SLOW, 60 + 89); assert.equal(q.step, 0);
  run(q, .5, 500); run(q, .2, 500); assert.equal(q.step, 0);
  run(q, SLOW, 1); assert.equal(q.step, 1);
});

test('the median decides, so a few hitches do not', () => {
  const { q } = rig(); settle(q);
  for (let i = 0; i < 20; i++) { run(q, FAST, 50); run(q, .1, 40); }
  assert.equal(q.step, 0);
});

test('nothing goes up during a run, only through between(), one step at a time', () => {
  const { q, log } = rig(); settle(q); slow(q); slow(q); slow(q); assert.equal(q.step, 3);
  goodFor(q, 100); assert.equal(q.step, 3); assert.equal(log.length, 4);
  q.between(); assert.equal(q.step, 2);
  q.between(); assert.equal(q.step, 2, 'good time was spent');
  goodFor(q, 25); q.between(); assert.equal(q.step, 1);
});

test('the wait is 20 s of good time; a slow block resets it, middling ones add nothing', () => {
  const { q } = rig(); settle(q); slow(q);
  goodFor(q, 17); q.between(); assert.equal(q.step, 1);
  run(q, MIDDLING, 90 * 20); q.between(); assert.equal(q.step, 1);
  run(q, SLOW, 90); assert.equal(q.step, 2);
  goodFor(q, 17); q.between(); assert.equal(q.step, 2);
  goodFor(q, 3); q.between(); assert.equal(q.step, 1);
});

// fails a trial and returns the good seconds needed for the next one
function failThenMeasure(q) {
  slow(q);
  let secs = 0; const at = q.step;
  while (q.step === at && secs < 1000) { run(q, FAST, 90); secs += 90 * FAST; q.between(); }
  return secs;
}

test('each failed trial doubles the wait, up to 320 s, so there is little flapping', () => {
  const { q, log } = rig(); settle(q); slow(q);
  goodFor(q, 20); q.between(); assert.equal(q.step, 0);
  for (const want of [40, 80, 160, 320, 320]) {
    const got = failThenMeasure(q);
    assert.ok(got >= want && got < want + 3.1, `waited ${got}, wanted ${want}`);
  }
  assert.ok(log.length <= 13);
});

test('an hour on a machine that only just fails one step up barely flaps', () => {
  const { q, log } = rig(); settle(q); slow(q);
  for (let t = 0; t < 3600;) {
    for (let i = 0; i < 1800; i++) q.frame(q.step === 0 ? SLOW : FAST);
    t += 1800 * FAST; q.between();
  }
  assert.ok(log.length <= 2 + 2 * 15, `${log.length} changes`);
});

test('a trial that survives 60 s of good time resets the wait', () => {
  const { q } = rig(); settle(q); slow(q); slow(q);
  goodFor(q, 20); q.between(); slow(q); assert.equal(q.step, 2);        // failed: the wait is now 40 s
  goodFor(q, 41); q.between(); assert.equal(q.step, 1);
  goodFor(q, 61);
  slow(q); assert.equal(q.step, 2);                                     // long proven, so this is not a failed trial
  goodFor(q, 21); q.between(); assert.equal(q.step, 1);
});

test('two unproven steps up that both fail double the wait twice', () => {
  const { q } = rig(); settle(q); slow(q); slow(q);
  goodFor(q, 20); q.between(); goodFor(q, 20); q.between(); assert.equal(q.step, 0);
  slow(q); slow(q); assert.equal(q.step, 2);
  goodFor(q, 75); q.between(); assert.equal(q.step, 2);
  goodFor(q, 6); q.between(); assert.equal(q.step, 1);
});

test('an older step up that holds does not forgive a newer one that failed', () => {
  const { q } = rig(); settle(q); slow(q); slow(q);
  goodFor(q, 20); q.between(); goodFor(q, 20); q.between(); slow(q); assert.equal(q.step, 1);
  goodFor(q, 41); q.between(); assert.equal(q.step, 0); slow(q); assert.equal(q.step, 1);      // the wait is now 80 s
  goodFor(q, 61); q.between(); assert.equal(q.step, 1);
  goodFor(q, 21); q.between(); assert.equal(q.step, 0);
});

test('fixed choices pick their step and never move', () => {
  for (const [opts, want] of [[{}, { high: 0, medium: 1, low: 4 }], [{ max: 1 }, { high: 0, medium: 1, low: 3 }], [{ max: .75 }, { high: 0, medium: 1, low: 2 }],
    [{ lite: true }, { high: 0, medium: 1, low: 2 }], [{ lite: true, max: 1 }, { high: 0, medium: 1, low: 2 }], [{ lite: true, max: .75 }, { high: 0, medium: 0, low: 0 }]]) {
    for (const choice in want) {
      const { q, log } = rig({ ...opts, choice });
      assert.equal(q.step, want[choice], `${choice} ${JSON.stringify(opts)}`); assert.equal(q.choice, choice);
      run(q, SLOW, 2000); run(q, FAST, 3000); q.between();
      assert.equal(q.step, want[choice]); assert.equal(log.length, 1);
    }
  }
});

test('set() applies only real changes, and auto starts again from the best with fresh counters', () => {
  const { q, log } = rig();
  q.set('high'); assert.equal(log.length, 1);
  q.set('low'); assert.equal(q.step, 4); assert.equal(log.length, 2);
  q.set('low'); assert.equal(log.length, 2);
  q.set('auto'); assert.equal(q.step, 0); assert.equal(log.length, 3);
  run(q, SLOW, 60 + 89); assert.equal(q.step, 0);
  run(q, SLOW, 1); assert.equal(q.step, 1);
  goodFor(q, 20); q.between(); slow(q);                                 // wait doubled to 40 s
  q.set('auto'); settle(q); slow(q); goodFor(q, 20); q.between();
  assert.equal(q.step, 0, 'the wait is 20 s again');
});

test('a browser that only allows 30 frames a second never costs quality; a machine that is slow itself still does', () => {
  let asked = 0; const CAP = 1 / 30, at = idle => rig({ probe: answer => { asked++; answer(idle); } });
  const capped = at(CAP); run(capped.q, CAP, 5000); assert.equal(capped.q.step, 0); assert.equal(asked, 1, 'asks once, not over and over');
  capped.q.between(); run(capped.q, CAP, 500); assert.equal(asked, 2, 'and again after a run'); assert.equal(capped.q.step, 0);
  run(capped.q, 1 / 15, 200); assert.ok(capped.q.step > 0, 'slower than the browser allows: that is the machine');
  const busy = at(FAST); run(busy.q, CAP, 5000); assert.equal(busy.q.step, busy.q.steps.length - 1);
});
test('an answer that comes after the choice changed is ignored', () => {
  let late; const { q } = rig({ probe: answer => { late = answer; } }); settle(q); run(q, SLOW, 500); assert.equal(q.step, 0, 'waits for the answer');
  q.set('high'); late(FAST); assert.equal(q.step, 0);
});
