// How good the picture is: the Graphics chooser and, on Auto, lowering and careful recovery. Pure logic: no DOM, no three.js.
export const CHOICES = ['auto', 'low', 'medium', 'high'];
export const choiceOf = any => (CHOICES.includes(any) ? any : 'auto');

const FLOOR = .75, BLOCK = 90, SLOW = .019, GOOD = .0175, SETTLE = 60, SKIP = 10, WAIT = 20, MAX_WAIT = 320, PROVEN = 60;
const byValue = (a, b) => a - b;

// best first: lens effects go, then the grass, then resolution. A phone has neither lens nor grass, so only resolution varies.
function stepsFor(lite, max) {
  const ratios = [max];
  for (let r = max; r > FLOOR + 1e-9;) { r *= .82; if (r < FLOOR + 1e-9) r = FLOOR; ratios.push(r); }
  if (lite) return ratios.map(ratio => ({ lens: false, grass: false, ratio }));
  return [{ lens: true, grass: true, ratio: max }, { lens: false, grass: true, ratio: max }, ...ratios.map(ratio => ({ lens: false, grass: false, ratio }))];
}

/** apply({ lens, grass, ratio }) runs once here, then only when the step changes.
    probe(answer), optional: finds out how far apart the browser's frames are with nothing drawn, and calls answer(seconds). Browsers
    hold every page to 30 a second on a low battery; a plainer picture would not be any faster then, so it stays as it is. */
export function makeQuality({ lite, max, choice, apply, probe }) {
  const steps = stepsFor(lite, max), last = steps.length - 1, block = [];
  let chosen, step = -1, settled, skip, good, wait, trials, survived, fresh, asking = 0, limit = 0;      // fresh: the latest step up is still holding; limit: seconds per frame the browser allows, when that is what is slow

  function go(to) {
    if (to === step) return;
    step = to; skip = SKIP; block.length = 0; apply({ ...steps[to] });
  }
  function fixed(name) {
    if (name === 'high') return 0;
    if (name === 'medium') return Math.min(1, last);
    for (let i = lite ? 2 : 3; i < last; i++) if (steps[i].ratio <= 1.01) return i;
    return last;
  }
  function set(any) {
    chosen = choiceOf(any);
    settled = 0; good = 0; wait = WAIT; trials = 0; survived = 0; fresh = false; block.length = 0; asking = 0; limit = 0;
    go(chosen === 'auto' ? 0 : fixed(chosen));
    skip = 0;                                        // the settling frames cover this change
  }
  function lower() {
    if (trials) { trials--; survived = 0; fresh = false; wait = Math.min(MAX_WAIT, wait * 2); }     // a step up that did not hold
    go(step + 1);
  }
  // called for every drawn frame
  function frame(gap) {
    if (chosen !== 'auto' || asking || !(gap < .2) || ++settled <= SETTLE) return;
    if (skip > 0) { skip--; return; }
    block.push(gap);
    if (block.length < BLOCK) return;
    let secs = 0; for (let i = 0; i < BLOCK; i++) secs += block[i];
    const mid = block.sort(byValue)[BLOCK >> 1]; block.length = 0;
    if (mid > SLOW) {
      good = 0;
      if (step === last || mid < limit * 1.15) return;
      if (!probe || limit) { lower(); return; }
      const mine = asking = {};
      probe(idle => { if (asking !== mine) return; asking = 0; skip = SKIP; if (idle > SLOW) limit = idle; if (!(mid < limit * 1.15)) lower(); });
    } else if (mid <= GOOD) {
      good += secs;
      if (trials && (survived += secs) >= PROVEN) { trials = 0; if (fresh) wait = WAIT; }          // only the latest step up may clear the backoff
    }
  }
  // Only between runs, so the picture never changes for the better mid-run. Frame times sit at 16.7 ms however idle the
  // machine is, so they cannot show spare power: a trial one step up is the only way to find out.
  function between() {
    limit = 0;                                       // the charger may be in by now: ask again
    if (chosen !== 'auto' || step === 0 || good < wait) return;
    good = 0; survived = 0; trials++; fresh = true;
    go(step - 1);
  }

  set(choice);
  return { get choice() { return chosen; }, get step() { return step; }, get steps() { return steps; }, set, frame, between };
}
