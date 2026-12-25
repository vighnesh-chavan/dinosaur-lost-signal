// How each dinosaur boosts. Every move is laid over whatever the runner is doing (running, jumping, ducking).
// p is the pose array of pip.js; h has its helpers. t: seconds since the boost began. Tail pitch + is up.
const { sin, cos, PI, max, min, exp } = Math;
const smooth = t => { t = min(1, max(0, t)); return t * t * (3 - 2 * t); };
const add = (h, p, bone, x = 0, y = 0, z = 0) => { const i = h.R[bone]; p[i] += x; p[i + 1] += y; p[i + 2] += z; };

export const DASHES = {
  // the tail lifts up behind and spins like a propeller, and nearly carries Pip off the ground
  pip(p, h, t, time) {
    const a = time * 34, wind = smooth(t / .25);
    p[h.HIP + 1] += .10 * wind + sin(time * 9) * .03;
    add(h, p, 'hips', .16); add(h, p, 'neck', -.12); add(h, p, 'head', -.10);
    h.setR(p, 'tail1', .30 * wind + sin(a) * .16, cos(a) * .16);
    for (let i = 2; i <= 4; i++) h.setR(p, 'tail' + i, sin(a) * (.30 + i * .07) * wind, cos(a) * (.30 + i * .07) * wind);
    h.arms(p, 1.0 + sin(time * 20) * .06, 1.0 - sin(time * 20) * .06, .55, .1);
  },
  // drops low and long, arms swept back, tail whipping from side to side
  raptor(p, h, t, time) {
    const low = smooth(t / .2), w = time * 27;
    p[h.HIP + 1] -= .17 * low; p[h.HIP + 2] += .05;
    add(h, p, 'hips', .26 * low, sin(w) * .06); add(h, p, 'chest', .10 * low, -sin(w) * .05); add(h, p, 'neck', .34 * low); add(h, p, 'head', -.62 * low);
    for (let i = 1; i <= 4; i++) h.setR(p, 'tail' + i, i === 1 ? -.24 : -.02, sin(w - i * .85) * (.16 + i * .13));
    h.arms(p, 1.25, 1.25, .35, .3);
  },
  // lifts the whole tail, slams it on the road, and is thrown forward; again and again
  trex(p, h, t) {
    const c = (t % 1) / 1, up = smooth(c / .30) * (1 - smooth((c - .32) / .08)), after = max(0, c - .38), hop = c > .38 ? sin(min(1, after / .5) * PI) : 0, thud = c > .38 ? exp(-after * 11) : 0;
    p[h.HIP + 1] += hop * .24 - thud * .10 - up * .05;
    add(h, p, 'hips', up * -.10 + hop * .16); add(h, p, 'chest', up * -.08 + thud * .12); add(h, p, 'neck', -up * .1 + thud * .2); add(h, p, 'head', up * .1 - thud * .15);
    p[h.R.jaw] += .28 * max(up, hop);
    for (let i = 1; i <= 4; i++) h.setR(p, 'tail' + i, up * [.55, .34, .28, .25][i - 1] + (1 - up) * [-.42, -.16, .06, .12][i - 1] + hop * .08 * i, 0);
    h.arms(p, -.5 - up * .7, -.5 - up * .7, .35 + hop * .4, -.3);
  },
  // head down, horns first, galloping; the tail kicks up dust with every bound
  trike(p, h, t, time) {
    const low = smooth(t / .22), g = sin(time * 15), kick = max(0, sin(time * 15 - .9));
    p[h.HIP + 1] += -.09 * low + max(0, g) * .11;
    add(h, p, 'hips', .16 * low + g * .13); add(h, p, 'chest', .16 * low - g * .05); add(h, p, 'neck', .46 * low); add(h, p, 'head', -.18 * low - g * .05);
    for (let i = 1; i <= 4; i++) h.setR(p, 'tail' + i, kick * (.42 - i * .05) - .24 + i * .05, sin(time * 7.5) * .08 * i);
    h.arms(p, .9 + g * .2, .9 + g * .2, .3, .2);
  },
  // the tail locks straight out like a rocket and shakes with thrust
  stego(p, h, t, time) {
    const on = smooth(t / .18), kickback = exp(-t * 6), shake = sin(time * 61) * .028 * on;
    p[h.HIP + 1] += .05 * on + shake * .4; p[h.HIP + 2] += .14 * kickback;
    add(h, p, 'hips', .20 * on - kickback * .3, 0, shake); add(h, p, 'chest', .05 * on); add(h, p, 'neck', -.05 + kickback * .3); add(h, p, 'head', -.14 * on);
    for (let i = 1; i <= 4; i++) h.setR(p, 'tail' + i, (i === 1 ? -.30 : -.09) * on + shake * i, sin(time * 47 + i) * .022 * i);
    h.arms(p, -1.35 * on, -1.35 * on, .22, -.2);
  },
  // the tail winds up like a spring and lets go; the first one comes with a blast on the horn
  para(p, h, t) {
    const c = (t % .75) / .75, coil = smooth(c / .34) * (1 - smooth((c - .36) / .09)), after = max(0, c - .42), fly = c > .42 ? sin(min(1, after / .55) * PI) : 0;
    const honk = smooth(t / .08) * (1 - smooth((t - .5) / .2)), boing = c > .42 ? sin(after * 40) * exp(-after * 9) : 0;
    p[h.HIP + 1] += fly * .27 - coil * .15;
    add(h, p, 'hips', coil * -.06 + fly * .18); add(h, p, 'neck', honk * -.38); add(h, p, 'head', honk * -.28); p[h.R.jaw] += .55 * honk + .1 * fly;
    for (let i = 1; i <= 4; i++) h.setR(p, 'tail' + i, coil * [.35, .85, .95, .95][i - 1] + (1 - coil) * (i === 1 ? -.3 : -.04) + boing * .16 * i, coil * .12 * i);
    h.arms(p, .4 - fly * 1.1, .4 - fly * 1.1, .5, 0);
  },
};

// Attacks on a runner beside you. u: 0..1 through the move, s: which side (+1 is the dinosaur's own left, +X of the model).
const swing = (u, a, b) => smooth((u - a) / (b - a)), pulse = (u, a, b) => sin(PI * min(1, max(0, (u - a) / (b - a))));
export const ATTACKS = {
  pip(p, h, u, s) {                                        // a whole turn, and the tail lands like a wet towel
    add(h, p, 'hips', 0, swing(u, .05, .8) * PI * 2 * -s); p[h.HIP + 1] += pulse(u, .05, .8) * .22;
    for (let i = 1; i <= 4; i++) h.setR(p, 'tail' + i, -.05, pulse(u, .05, .9) * s * .28);
    h.arms(p, .2, .2, 1.1 * pulse(u, 0, .9), 0);
  },
  raptor(p, h, u, s) {                                     // leaps sideways, both claws raking across
    const wind = pulse(u, 0, .35), hit = pulse(u, .25, .8);
    p[h.HIP] += s * hit * .42; p[h.HIP + 1] += hit * .34;
    add(h, p, 'hips', -.2 * hit, s * hit * .75, -s * hit * .25); add(h, p, 'chest', 0, s * hit * .35); add(h, p, 'head', 0, s * hit * .3); p[h.R.jaw] += .5 * hit;
    h.arms(p, -1.5 * wind - 1.0 * hit, -1.5 * wind - 1.0 * hit, .7 * wind - .3 * hit, -.8 * hit);
    for (let i = 1; i <= 4; i++) add(h, p, 'tail' + i, .05, -s * hit * .28);
  },
  trex(p, h, u, s) {                                       // rears back, then one enormous chomp
    const wind = pulse(u, 0, .45), hit = pulse(u, .3, .95), snap = smooth((u - .52) / .06);
    p[h.HIP] += s * hit * .22; add(h, p, 'hips', 0, s * hit * .35); add(h, p, 'chest', -.15 * wind + .1 * hit, s * hit * .3);
    add(h, p, 'neck', -.4 * wind + .35 * hit, s * hit * .55); add(h, p, 'head', -.2 * wind, s * hit * .5, s * hit * .3); p[h.R.jaw] = max(p[h.R.jaw], .95 * max(wind, hit) * (1 - snap));
    for (let i = 1; i <= 4; i++) add(h, p, 'tail' + i, .1 * hit, -s * hit * .2);
  },
  trike(p, h, u, s) {                                      // dips the horns under and tosses up and out
    const dip = pulse(u, 0, .5), toss = pulse(u, .35, 1);
    p[h.HIP] += s * toss * .3; add(h, p, 'hips', .1 * dip - .15 * toss, s * (dip * .3 + toss * .45)); add(h, p, 'neck', .6 * dip - .55 * toss, s * (.45 * dip + .4 * toss)); add(h, p, 'head', .35 * dip - .4 * toss, s * .35 * toss, -s * .5 * toss);
  },
  stego(p, h, u, s) {                                      // swings the spiked tail round to the side
    const wind = pulse(u, 0, .4), hit = pulse(u, .25, .95);
    add(h, p, 'hips', 0, s * (.25 * wind - .75 * hit)); add(h, p, 'chest', 0, s * .35 * hit); add(h, p, 'head', 0, s * .4 * hit);
    for (let i = 1; i <= 4; i++) h.setR(p, 'tail' + i, i === 1 ? -.2 : 0, s * (.2 * wind - .52 * hit));
  },
  para(p, h, u, s) {                                       // deep breath, then a blast right into the neighbour's ear
    const breath = pulse(u, 0, .4), blast = pulse(u, .28, 1), shake = sin(u * 95) * .05 * blast;
    add(h, p, 'chest', -.2 * breath, s * .25 * blast); add(h, p, 'neck', -.35 * breath + .1 * blast, s * .6 * blast + shake); add(h, p, 'head', -.25 * breath, s * .6 * blast, shake); p[h.R.jaw] = max(p[h.R.jaw], .9 * blast);
    h.arms(p, .5 * blast, .5 * blast, .9 * blast, 0);
  },
};
