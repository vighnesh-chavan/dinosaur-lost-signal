// The dinosaurs and the pteros: materials and all of the procedural animation. Models face +Z.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { bend, makeCloth } from './world.js';
import { SPECIES } from './species.js';
import { DASHES, ATTACKS } from './dashes.js';


const { sin, cos, PI, max, min, abs, hypot } = Math;
const clamp = (v, a, b) => min(b, max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ------------------------------------------------------------------ pose as a flat array, so modes can be blended
const BONES = ['hips', 'chest', 'neck', 'head', 'jaw', 'tail1', 'tail2', 'tail3', 'tail4',
  'thighL', 'shinL', 'footL', 'toesL', 'thighR', 'shinR', 'footR', 'toesR', 'armL', 'handL', 'armR', 'handR'];
const N = 0, FK = ['hips', 'chest', 'neck', 'head', 'jaw', 'tail1', 'tail2', 'tail3', 'tail4', 'armL', 'handL', 'armR', 'handR'];
const R = Object.fromEntries(FK.map((n, i) => [n, N + i * 3]));       // euler xyz per bone
const HIP = FK.length * 3;                                            // hips offset xyz
const LEG = [HIP + 3, HIP + 8];                                       // per leg: ball x, y, z, foot angle, toe curl
const SIZE = HIP + 13;
const REST_ANGLE = .727;                                              // ankle->ball, from straight down, forward

function setR(p, bone, x = 0, y = 0, z = 0) { const i = R[bone]; p[i] = x; p[i + 1] = y; p[i + 2] = z; }
function setLeg(p, side, x, y, z, angle = REST_ANGLE, curl = 0) {
  const i = LEG[side]; p[i] = (side ? -1 : 1) * x; p[i + 1] = y; p[i + 2] = z; p[i + 3] = angle; p[i + 4] = curl;
}
function tail(p, pitch, yaw) { for (let i = 0; i < 4; i++) setR(p, 'tail' + (i + 1), pitch(i), yaw(i)); }
function arms(p, pitchL, pitchR, spread = 0, hand = 0) {
  setR(p, 'armL', pitchL, 0, spread); setR(p, 'armR', pitchR, 0, -spread); setR(p, 'handL', hand); setR(p, 'handR', hand);
}

// swing of the foot: [progress, z, y, angle]. Kicks back and up, folds through under the hip, reaches, strikes.
const FRONT = .40, BACK = -.45, GROUND = .07;
const SWING = [[0, BACK, GROUND, .15], [.2, -.66, .29, -.95], [.45, -.22, .30, -.2], [.7, .32, .29, .8], [.88, .52, .20, 1.15], [1, FRONT, GROUND, .9]];
function swingAt(s, out) {
  let i = 0; while (i < SWING.length - 2 && s > SWING[i + 1][0]) i++;
  const a = SWING[max(0, i - 1)], b = SWING[i], c = SWING[i + 1], d = SWING[min(SWING.length - 1, i + 2)];
  const t = (s - b[0]) / (c[0] - b[0]), t2 = t * t, t3 = t2 * t;
  for (let k = 1; k < 4; k++) {
    const m1 = (c[k] - a[k]) / (c[0] - a[0]) * (c[0] - b[0]), m2 = (d[k] - b[k]) / (d[0] - b[0]) * (c[0] - b[0]);
    out[k - 1] = (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * c[k] + (t3 - t2) * m2;
  }
  return out;
}
const tmpSwing = [0, 0, 0];
function runFoot(p, side, phase, duty, lift, width) {
  const u = (phase + side * .5) % 1;
  if (u < duty) {                                        // planted: slides back at exactly ground speed
    const s = u / duty;
    setLeg(p, side, width, GROUND, lerp(FRONT, BACK, s), lerp(.9, .15, s * s), 0);
  } else {
    const [z, y, angle] = swingAt((u - duty) / (1 - duty), tmpSwing);
    const curl = clamp((REST_ANGLE - angle) * .42, -.3, .7) * smooth((y - GROUND) * lift / .2) * min(1, lift * 1.5);
    setLeg(p, side, width, GROUND + max(0, y - GROUND) * lift, z, angle, curl);
  }
}

const POSES = {
  run(p, c) {
    const { ph, duty, fast, time } = c, w = ph * PI * 2;
    const beat = cos((ph - duty / 2) * PI * 4);          // 1 at mid-stance, -1 in mid-flight
    const lag = d => cos((ph - duty / 2 - d) * PI * 4);
    const side = cos((ph - duty / 2) * PI * 2);          // 1 when on the left foot
    p[HIP] = side * .035; p[HIP + 1] = -.035 - beat * .075; p[HIP + 2] = 0;
    const lean = .10 + fast * .14;
    setR(p, 'hips', lean + lag(.06) * .06, -sin(w + .3) * .12, -side * .085);
    setR(p, 'chest', .03 - lag(.1) * .07, sin(w + .3) * .15, side * .07);
    setR(p, 'neck', .06 + lag(.14) * .11 - lean * .4, -sin(w) * .05, 0);
    setR(p, 'head', -.08 - lag(.2) * .13 - lean * .5, sin(w - .5) * .06, side * .035);
    setR(p, 'jaw', .2 + lag(.25) * .09 + fast * .06);
    tail(p, i => -lean * (i ? .1 : .8) + [-.26, -.07, .02, .04][i] + lag(.08 + i * .09) * (.07 + i * .045), i => sin(w - .5 - i * .75) * (.2 + i * .05));
    arms(p, -.1 + sin(w + .4) * .48, -.1 - sin(w + .4) * .48, .14 + beat * .06, -.3 + lag(.2) * .25);
    runFoot(p, 0, ph, duty, 1, .22); runFoot(p, 1, ph, duty, 1, .22);
  },
  duck(p, c) {                                           // low scurry: nose out, tail flat, legs still going
    const { ph, duty } = c, w = ph * PI * 2, beat = cos((ph - duty / 2) * PI * 4), side = cos((ph - duty / 2) * PI * 2);
    p[HIP] = side * .03; p[HIP + 1] = -.43 - beat * .025; p[HIP + 2] = -.06;
    setR(p, 'hips', .2, -sin(w) * .08, -side * .05); setR(p, 'chest', .26, sin(w) * .1, side * .04);
    setR(p, 'neck', .86 + beat * .04); setR(p, 'head', -1.25 - beat * .05); setR(p, 'jaw', .06);
    tail(p, i => [-.2, -.14, -.1, -.08][i] + beat * .02 * i, i => sin(w - i * .8) * .13);
    arms(p, .5 + sin(w) * .2, .5 - sin(w) * .2, .4, -.6);
    runFoot(p, 0, ph, duty, .22, .3); runFoot(p, 1, ph, duty, .22, .3);
  },
  air(p, c) {
    const k = clamp(c.vy / 12, -1, 1), up = smooth(k * .5 + .5), flap = sin(c.time * 17);
    p[HIP] = 0; p[HIP + 1] = .02; p[HIP + 2] = 0;
    setR(p, 'hips', lerp(.24, -.2, up)); setR(p, 'chest', lerp(.08, -.12, up));
    setR(p, 'neck', lerp(.02, -.08, up)); setR(p, 'head', lerp(-.3, .12, up), 0, .05); setR(p, 'jaw', .34);
    tail(p, i => (i ? lerp(.06, -.1, up) : lerp(-.4, -.3, up)) + sin(c.time * 9 - i) * .035, i => sin(c.time * 6 - i * .9) * .09);
    arms(p, lerp(-.55, .35, up) + flap * .2, lerp(-.55, .35, up) - flap * .2, lerp(.6, .4, up), -.2);
    // rising: one knee driven up, the other leg trailing. falling: both reach for the ground.
    setLeg(p, 0, .23, lerp(.12, .38, up), lerp(.36, .30, up), lerp(.95, .5, up), lerp(-.3, .3, up));
    setLeg(p, 1, .23, lerp(.17, .36, up), lerp(.14, -.48, up), lerp(.75, -.85, up), lerp(-.2, .55, up));
  },
  idle(p, c) {
    const t = c.time, breath = sin(t * 2.3), look = sin(t * .47) * sin(t * .23 + 1.3);
    p[HIP] = sin(t * .6) * .015; p[HIP + 1] = -.025 + breath * .012; p[HIP + 2] = 0;
    setR(p, 'hips', .02, 0, sin(t * .6) * .025); setR(p, 'chest', -.02 - breath * .025);
    setR(p, 'neck', -.04 + breath * .02, look * .45); setR(p, 'head', .04, look * .55, sin(t * .9) * .1);
    setR(p, 'jaw', .08 + max(0, sin(t * .8)) ** 8 * .3);
    tail(p, i => (i ? .02 : -.06) + sin(t * 2.3 - i * .7) * .025, i => sin(t * 1.5 - i * .8) * .17);
    arms(p, breath * .06, breath * .06 + max(0, sin(t * .7)) ** 6 * -.5, .08, breath * .1);
    setLeg(p, 0, .25, GROUND, .06); setLeg(p, 1, .25, GROUND, -.03);
  },
  cheer(p, c) {                                          // over the line: bouncing with both arms up
    const a = c.t * 7.5, hop = abs(sin(a)), k = smooth(c.t / .25);
    p[HIP] = sin(a) * .05; p[HIP + 1] = -.06 + hop * .26; p[HIP + 2] = 0;
    setR(p, 'hips', -.10, sin(a) * .16, sin(a) * .07); setR(p, 'chest', -.14); setR(p, 'neck', -.12, sin(a * .5) * .3); setR(p, 'head', -.05, sin(a * .5) * .25, sin(a) * .16); setR(p, 'jaw', .5);
    tail(p, i => .10 + hop * .06 * i, i => sin(a - i * .7) * .28);
    arms(p, -2.1 * k + sin(a * 2) * .2, -2.1 * k - sin(a * 2) * .2, .55, -.3);
    setLeg(p, 0, .25, GROUND + hop * .24, .06, REST_ANGLE - hop * .5, 0); setLeg(p, 1, .25, GROUND + hop * .24, -.03, REST_ANGLE - hop * .5, 0);
  },
  bump(p, c) {                                           // stumbling on, shaking it off
    POSES.run(p, c);
    const k = Math.exp(-c.t * 3.2), s = sin(c.t * 24) * k;
    p[HIP + 1] -= .09 * k; p[HIP] += s * .07;
    p[R.hips + 2] += s * .25; p[R.chest] += .22 * k; p[R.neck] += .25 * k;
    p[R.head + 1] += sin(c.t * 31) * k * .5; p[R.head + 2] += s * .4; p[R.jaw] += .3 * k;
    p[R.armL + 2] += .55 * k; p[R.armR + 2] -= .55 * k; p[R.armL] -= .4 * k; p[R.armR] -= .4 * k;
    for (let i = 1; i <= 4; i++) p[R['tail' + i]] += .07 * k + s * .05;
  },
  crash(p, c) {                                          // bounced off, lands on the rump, sees stars
    const t = c.t, hit = smooth(t / .42), hop = sin(clamp(t / .42, 0, 1) * PI), after = max(0, t - .42);
    const dizzy = min(1, after * 3) * (.45 + .55 * Math.exp(-after * .8)), jolt = after > 0 ? sin(after * 17) * Math.exp(-after * 7) : 0;
    p[HIP] = 0; p[HIP + 1] = lerp(-.05, -.54, hit) + hop * .34 + jolt * .05; p[HIP + 2] = -.34 * smooth(t / .5);
    setR(p, 'hips', lerp(0, -.52, hit), 0, hop * .15);
    setR(p, 'chest', lerp(-.25, .08, hit) + jolt * .2);
    setR(p, 'neck', lerp(-.4, .42, hit) + sin(t * 4.6) * .14 * dizzy, cos(t * 4.6) * .2 * dizzy);
    setR(p, 'head', lerp(-.3, .12, hit) + sin(t * 4.6 + .8) * .2 * dizzy, cos(t * 4.6 + .8) * .28 * dizzy, sin(t * 4.6 + 2) * .3 * dizzy);
    setR(p, 'jaw', lerp(.5, .3, hit));
    tail(p, i => [lerp(0, .30, hit), lerp(0, .02, hit), .02, .06][i] + jolt * .1, i => sin(i * .8 + .5) * .16 * hit);
    arms(p, lerp(-.9, .3, hit), lerp(-.7, .45, hit), lerp(.8, .45, hit), .2);
    setLeg(p, 0, lerp(.24, .36, hit), GROUND + hop * .42, lerp(.1, .36, hit), lerp(REST_ANGLE, 1.45, hit), -.65 * hit);
    setLeg(p, 1, lerp(.24, .34, hit), GROUND + hop * .30, lerp(-.2, .24, hit), lerp(REST_ANGLE, 1.3, hit), -.5 * hit);
  },
};
/** laid over the running, ducking or jumping: doubled up, head hanging, one arm held to the ribs, falling onto one bad leg */
function pain(p, c, k, onFoot) {
  const step = (c.ph - c.duty / 2) * PI * 2, bad = max(0, -cos(step)) ** 2 * onFoot, sob = sin(c.time * 5.2);
  p[HIP + 1] -= (.05 + bad * .13) * k; p[HIP] -= bad * .07 * k; p[HIP + 2] += (bad * .16 - .04) * k;             // pitching forward, and catching it
  p[R.hips] += (.10 + bad * .10) * k; p[R.hips + 2] += (.05 + bad * .26) * k;
  p[R.chest] += (.26 + sob * .05) * k; p[R.chest + 2] += (.05 - bad * .10) * k;
  p[R.neck] += (.42 + bad * .16) * k; p[R.neck + 1] += sin(c.time * 2.3) * .16 * k;
  p[R.head] += (.10 + bad * .12) * k; p[R.head + 1] += sin(c.time * 2.3 + .7) * .22 * k; p[R.head + 2] += (sob * .10 + .16) * k; p[R.jaw] += (.16 + sob * .12) * k;
  p[R.armR] += (-.75 - p[R.armR]) * .85 * k; p[R.armR + 2] += (.25 - p[R.armR + 2]) * .85 * k; p[R.handR] -= .7 * k;       // clutching
  p[R.armL] += (.35 - p[R.armL]) * .7 * k;                                                                               // dangling
  for (let i = 1; i <= 4; i++) { const t = R['tail' + i]; p[t] -= (i === 1 ? .34 : .05) * k; p[t + 1] *= 1 - .65 * k; }     // tail down
  const leg = LEG[1]; p[leg + 1] = max(GROUND, lerp(p[leg + 1], GROUND + (p[leg + 1] - GROUND) * .35, k * onFoot));        // the bad foot hardly leaves the ground
}
const RATE = { run: 14, duck: 24, air: 18, idle: 7, bump: 18, crash: 22, cheer: 10 };

// the stars somebody sees after a knock
function starShape() {
  const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * PI / 5, r = i % 2 ? .045 : .105; s[i ? 'lineTo' : 'moveTo'](sin(a) * r, cos(a) * r); }
  const g = new THREE.ExtrudeGeometry(s, { depth: .03, bevelEnabled: false }); g.translate(0, 0, -.015); return g;
}
let starGeo, starMat;

// ------------------------------------------------------------------ materials
function skinMaterial(uniforms) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uBody, uBelly, uStripe;')
      // mask: r belly, g stripe, b baked shade
      .replace('#include <color_fragment>', 'vec3 skin = mix(mix(uBody, uBelly, clamp(vColor.r, 0.0, 1.0)), uStripe, clamp(vColor.g, 0.0, 1.0));\ndiffuseColor.rgb = skin * vColor.b;')
      // a soft rim so Pip separates from the sand when seen from behind
      .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0) * 0.55;\n#include <opaque_fragment>');
  };
  return tagged(bend(m), 'pip-skin');
}
function gearMaterial(uniforms) {     // tuck: the head spikes sink out of sight under a hat
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float sway, lit;\nattribute vec3 tuck;\nuniform vec3 uSway;\nuniform float uHat;\nvarying float vLit;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = lit; transformed += tuck * uHat;')
      .replace('#include <skinning_vertex>', '#include <skinning_vertex>\ntransformed += uSway * sway;');
    sh.fragmentShader = sh.fragmentShader      // plates that light up during a boost
      .replace('#include <common>', '#include <common>\nuniform float uLit;\nvarying float vLit;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += mix(vColor.rgb, vec3(1.0, 0.42, 0.06), 0.6) * vLit * uLit;');
  };
  return tagged(bend(m), 'pip-gear');
}
/** lets a whole dinosaur be drawn see-through without sorting: a fixed pattern of pixels is left out */
function fading(m, uFade) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = function (sh, renderer) {
    before.call(this, sh, renderer); sh.uniforms.uFade = uFade;
    sh.fragmentShader = 'uniform float uFade;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (uFade < 0.99 && fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) > uFade) discard;');
  };
  m.customProgramCacheKey = () => key + 'fade';
  return m;
}
function tagged(m, tag) {        // bend() wraps onBeforeCompile, so the default cache key can no longer tell materials apart
  const key = m.customProgramCacheKey();
  m.customProgramCacheKey = () => key + tag;
  return m;
}

// ------------------------------------------------------------------ helpers that read the model
function points(mesh, keep) {                            // rest-pose vertices in model space
  const pos = mesh.geometry.attributes.position, col = mesh.geometry.attributes.color, out = [], v = V();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    if (keep(v, col, i)) out.push(v.clone());
  }
  return out;
}

/** Everything that is done once per species: reads the model, cleans up its weights, marks what sways, tucks away or glows. */
export function makeKit(id, gltfScene, outfitScene) {
  const model = cloneSkinned(gltfScene);
  model.getObjectByName('ptero')?.removeFromParent();
  model.updateMatrixWorld(true);
  const meshes = []; model.traverse(o => { if (o.isMesh) meshes.push(o); });
  const isGear = o => { for (let n = o; n; n = n.parent) if (/^(pip)?gear/i.test(n.name)) return true; return false; };
  for (const o of meshes) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; }

  // the feet must not be dragged about by the trunk: drop any such stray skin weights near the ground
  for (const o of meshes) {
    o.geometry = o.geometry.clone();
    const { position, skinIndex, skinWeight } = o.geometry.attributes, v = V();
    for (let i = 0; i < position.count; i++) {
      if (v.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld).y > .32) continue;
      const w = [0, 1, 2, 3].map(j => /^(thigh|shin|foot|toes)/.test(o.skeleton.bones[skinIndex.getComponent(i, j)].name) ? skinWeight.getComponent(i, j) : 0);
      const sum = w[0] + w[1] + w[2] + w[3];
      if (sum > 0) skinWeight.setXYZW(i, w[0] / sum, w[1] / sum, w[2] / sum, w[3] / sum);
    }
  }

  // pipgear: antenna sway weights, the tip, and eyelids
  const gearMeshes = meshes.filter(isGear), bodyMeshes = meshes.filter(o => !isGear(o));
  for (const o of bodyMeshes) {
    // no pale belly on the outer tail: from the game camera it points at you and reads as a ring
    const { position, color } = o.geometry.attributes, v = V();
    for (let i = 0; i < position.count; i++) {
      const z = v.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld).z;
      color.setX(i, color.getX(i) * min(1, max(0, (z + .75) / .45)));
    }
  }
  for (const o of gearMeshes) o.userData.gear = true;
  let tip = V(0, 1.9, -.35), ballR = .06;
  const behind = gearMeshes.flatMap(o => points(o, v => v.z < .1));
  if (id === 'pip' && behind.length) {
    const top = behind.reduce((a, b) => (b.y > a.y ? b : a));
    const ball = behind.filter(v => v.distanceTo(top) < .12);
    tip = ball.reduce((a, b) => a.add(b), V()).divideScalar(ball.length);
    ballR = clamp(top.y - tip.y, .02, .12);
  }
  const SPAN = .55;
  for (const o of gearMeshes) {
    const pos = o.geometry.attributes.position, w = new Float32Array(pos.count), v = V();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      const near = 1 - smooth((hypot(v.x - tip.x, v.z - tip.z) - .16) / .1);
      if (id === 'pip') w[i] = clamp((v.y - (tip.y - SPAN)) / (SPAN - ballR), 0, 1) ** 2 * near;     // the whole ball moves as one
    }
    o.geometry.setAttribute('sway', new THREE.BufferAttribute(w, 1));
  }
  // head spikes (the orange vertices on the crown): how far each must move to hide inside the skull
  for (const o of gearMeshes) {
    const pos = o.geometry.attributes.position, col = o.geometry.attributes.color, tuck = new Float32Array(pos.count * 3), v = V(), inside = V();
    const toLocal = o.matrixWorld.clone().invert();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      if (id !== 'pip' || !(v.y > 1.6 && abs(v.x) < .07 && col.getX(i) > .5 && col.getZ(i) < .25 && col.getY(i) < .7)) continue;
      inside.set(0, 1.55, v.z - .02).applyMatrix4(toLocal).sub(v.fromBufferAttribute(pos, i)).toArray(tuck, i * 3);
    }
    o.geometry.setAttribute('tuck', new THREE.BufferAttribute(tuck, 3));
  }

  for (const o of gearMeshes) {                          // the stegosaurus' plates and tail spikes can glow
    const n = o.geometry.attributes.position.count, col = o.geometry.attributes.color, lit = new Float32Array(n);
    if (id === 'stego') for (let i = 0; i < n; i++) lit[i] = isPlate(col.getX(i), col.getY(i), col.getZ(i));
    o.geometry.setAttribute('lit', new THREE.BufferAttribute(lit, 1));
  }
  // eyes, for the lids: Pip's are found by looking for white, the others say where theirs are
  const eyes = [];
  for (const side of [1, -1]) {
    const mark = model.getObjectByName('mark_eye' + (side > 0 ? 'L' : 'R'));
    if (mark) { eyes.push({ c: mark.getWorldPosition(V()), h: V(abs(mark.scale.x), abs(mark.scale.y), abs(mark.scale.z)) }); continue; }
    const white = gearMeshes.flatMap(o => points(o, (v, col, i) =>
      v.z > .4 && v.y > 1.15 && v.x * side > .03 && col && min(col.getX(i), col.getY(i), col.getZ(i)) > .55));
    if (white.length < 6) continue;
    const box = new THREE.Box3().setFromPoints(white), c = box.getCenter(V()), h = box.getSize(V()).multiplyScalar(.5);
    if (max(h.x, h.y, h.z) <= .2) eyes.push({ c, h });
  }
  const at = n => model.getObjectByName(n)?.getWorldPosition(V());
  return { id, model, outfitScene, eyes, tip, tailEnd: at('mark_tail') ?? V(0, 1.085, -1.43), look: SPECIES.find(s => s.id === id) };
}
const isPlate = (r, g, b) => (r > .45 && b < .25 && r > g * 1.5 ? 1 : 0);        // the only orange on it

/** One dinosaur on screen. Cheap to make: shape and weights are shared through the kit. */
export function makeRunner(kit, { fades = false } = {}) {
  const model = cloneSkinned(kit.model), { tip, look, outfitScene } = kit;
  model.updateMatrixWorld(true);
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body); body.add(model);
  const uniforms = { uBody: { value: new THREE.Color(look.body) }, uBelly: { value: new THREE.Color(look.belly) }, uStripe: { value: new THREE.Color(look.stripe) } };
  const swayU = { uSway: { value: V() }, uHat: { value: 0 }, uLit: { value: 0 } };
  const uFade = { value: 1 }, soft = m => (fades ? fading(m, uFade) : m);
  const skin = soft(skinMaterial(uniforms)), gear = soft(gearMaterial(swayU));
  model.traverse(o => { if (o.isMesh) { o.material = o.userData.gear ? gear : skin; o.frustumCulled = false; } });

  // skeleton at rest
  const bones = {}, rest = {};
  for (const n of BONES) {
    const b = model.getObjectByName(n);
    if (!b) throw new Error('pip: missing bone ' + n);
    bones[n] = b;
    rest[n] = { p: b.getWorldPosition(V()), q: b.getWorldQuaternion(new THREE.Quaternion()) };
  }
  const armature = bones.hips.parent;
  const toArmature = armature.matrixWorld.clone().invert(), armQ = armature.getWorldQuaternion(new THREE.Quaternion());
  const parentName = {};
  for (const n of BONES) parentName[n] = BONES.includes(bones[n].parent.name) ? bones[n].parent.name : null;
  const order = [...BONES].sort((a, b) => depth(a) - depth(b));
  function depth(n) { let d = 0; while ((n = parentName[n])) d++; return d; }

  const legs = ['L', 'R'].map(s => {
    const [h, k, a, t] = ['thigh', 'shin', 'foot', 'toes'].map(n => rest[n + s].p);
    const d1 = k.clone().sub(h), d2 = a.clone().sub(k), d3 = t.clone().sub(a);
    return { s, side: s === 'L' ? 1 : -1, a: d1.length(), b: d2.length(), c: d3.length(), d1: d1.normalize(), d2: d2.normalize(),
      rest: Math.atan2(d3.z, -d3.y), ball: t.clone() };
  });

  const antennaTip = new THREE.Object3D();
  const tipRest = tip.clone().sub(rest.chest.p).applyQuaternion(rest.chest.q.clone().invert());
  antennaTip.position.copy(tipRest); bones.chest.add(antennaTip);

  const tailTip = new THREE.Object3D(); tailTip.position.copy(kit.tailEnd).sub(rest.tail4.p).applyQuaternion(rest.tail4.q.clone().invert()); bones.tail4.add(tailTip);

  const lidMat = soft(tagged(bend(new THREE.MeshStandardMaterial({ roughness: .7, color: new THREE.Color(look.body).multiplyScalar(.85) })), 'pip-lid'));
  const lids = [], lidGeo = new THREE.SphereGeometry(1, 18, 12);
  const lashGeo = new THREE.TorusGeometry(.97, .08, 6, 20, PI), lashMat = soft(tagged(bend(new THREE.MeshStandardMaterial({ color: '#0b2226', roughness: .8 })), 'pip-lash'));
  for (const { c, h } of kit.eyes) {
    const r = max(h.y, h.z), pivot = new THREE.Group(), lid = new THREE.Mesh(lidGeo, lidMat);
    // lid hangs from the top of the eye, in model axes, then rides the head bone
    const holder = new THREE.Group(), inv = rest.head.q.clone().invert();
    holder.position.copy(c).add(V(0, r * 1.12, 0)).sub(rest.head.p).applyQuaternion(inv); holder.quaternion.copy(inv);
    lid.position.y = -r * 1.12; lid.scale.set(h.x * 1.12 + .01, r * 1.1, r * 1.1);
    const lash = new THREE.Mesh(lashGeo, lashMat); lash.position.y = -.3; lash.rotation.x = PI / 2; lash.frustumCulled = false; lid.add(lash);
    lid.frustumCulled = false; pivot.add(lid); holder.add(pivot); bones.head.add(holder); pivot.visible = false;
    lids.push(pivot);
  }


  // ---------------------------------------------------------------- outfits: rigid pieces handed to the bones while at rest
  const wardrobe = {}, capes = {};
  if (outfitScene) {
    const cloth = soft(makeCloth());
    model.updateMatrixWorld(true);
    for (const source of [...outfitScene.children].sort((a, b) => a.name.localeCompare(b.name))) {
      const [era, part] = source.name.split('_'), link = /^cape(\d)$/.exec(part ?? ''), bone = bones[link ? 'chest' : part];
      if (!bone) continue;
      const node = source.clone(true);
      node.traverse(o => { if (o.isMesh) { o.material = cloth; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } });
      model.add(node); node.updateMatrixWorld(true);
      const chain = link ? (capes[era] ??= []) : null;
      (chain?.length ? chain[chain.length - 1].node : bone).attach(node);
      chain?.push({ node });
      (wardrobe[era] ??= []).push(node);
    }
  }
  const chestBack = rest.chest.q.clone().invert(), capeQ = new THREE.Quaternion(), capeE = new THREE.Euler();
  let cape = null, capeLift = 0;
  // Everything stays visible until the first call, so the loading warm-up compiles and uploads it all.
  function setOutfit(id) {
    for (const era in wardrobe) for (const node of wardrobe[era]) node.visible = era === id;
    swayU.uHat.value = wardrobe[id] && id !== 'future' ? 1 : 0;
    cape = capes[id] ?? null;
  }
  function flutter(dt, mode, fast, vy, moving) {
    // trails out behind at speed; stays level when the chest tips, so it never digs into the back
    const chest = euler.setFromQuaternion(abs_.chest, 'YXZ').x;
    const want = mode === 'idle' ? -.12 : mode === 'crash' ? .35 : mode === 'air' ? clamp(.06 - vy * .012, -.04, .18) : mode === 'duck' ? .04 : -.04 + fast * .05;
    capeLift += (want - capeLift) * ease(9, dt);
    for (let i = 0; i < cape.length; i++) {
      const wave = sin(time * (11 + fast * 7) - i * 1.25) * (moving ? .05 + i * .035 : .012 + i * .008);
      capeE.set((i ? capeLift * .3 : capeLift - chest * .75) + wave, -sway.x * (.3 + i * .25) + lean * .08, sin(time * 8 - i) * .02 * moving - lean * .05);
      capeQ.setFromEuler(capeE);
      if (!i) capeQ.premultiply(chestBack);
      cape[i].node.quaternion.copy(capeQ);
    }
  }

  // ---------------------------------------------------------------- animation state
  const weight = { idle: 1 }, clock = {}, tmp = new Float32Array(SIZE), out = new Float32Array(SIZE);
  const dashPose = new Float32Array(SIZE), help = { R, HIP, LEG, setR, arms }; let dashK = 0, dashT = 0, hurtK = 0;
  starGeo ??= starShape(); starMat ??= tagged(bend(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, .72, .04) })), 'star');
  const stars = new THREE.Group(), crown = V(); for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(starGeo, starMat); m.frustumCulled = false; stars.add(m); } root.add(stars);
  let phase = 0, time = 0, lean = 0, leanV = 0, pitch = 0, squash = 0, squashV = 0, lastMode = 'idle', airVy = 0, nextBlink = 1.6, lidShut = 0;
  const sway = { x: 0, z: 0, vx: 0, vz: 0, y: .86, vy: 0 };
  const abs_ = Object.fromEntries(BONES.map(n => [n, new THREE.Quaternion()]));
  const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, 'YXZ'), identity = new THREE.Quaternion();
  const hipsPos = V(), H = V(), T = V(), K = V(), dir = V(), pole = V(), X = V(1, 0, 0);

  function place(n, absolute) {          // absolute: model-space rotation away from rest
    const par = parentName[n];
    abs_[n].copy(absolute);
    q2.copy(par ? abs_[par] : identity).multiply(par ? rest[par].q : armQ).invert();
    bones[n].quaternion.copy(q2).multiply(absolute).multiply(rest[n].q);
  }

  function solveLeg(leg, p) {
    const i = LEG[leg.side > 0 ? 0 : 1], { s } = leg;
    const angle = p[i + 3], footA = leg.rest - angle;
    T.set(p[i], p[i + 1], p[i + 2]);                                     // ball of the foot
    T.y -= cos(angle) * -leg.c; T.z -= sin(angle) * leg.c;              // -> ankle
    H.copy(rest['thigh' + s].p).sub(rest.hips.p).applyQuaternion(abs_.hips).add(hipsPos);
    dir.copy(T).sub(H);
    const d = clamp(dir.length(), .24, leg.a + leg.b - .001); dir.normalize();   // never folded flat: the thigh would flip
    const along = (leg.a * leg.a - leg.b * leg.b + d * d) / (2 * d), off = Math.sqrt(max(0, leg.a * leg.a - along * along));
    pole.set(leg.side * .28, .15, 1); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    K.copy(H).addScaledVector(dir, along).addScaledVector(pole, off);
    T.copy(H).addScaledVector(dir, d);
    place('thigh' + s, q.setFromUnitVectors(leg.d1, dir.copy(K).sub(H).normalize()));
    place('shin' + s, q.setFromUnitVectors(leg.d2, dir.copy(T).sub(K).normalize()));
    place('foot' + s, q.setFromAxisAngle(X, footA));
    place('toes' + s, q.setFromAxisAngle(X, p[i + 4]));
  }

  function update(dt, pose) {
    dt = min(max(dt || 0, 0), .1);
    const mode = POSES[pose.mode] ? pose.mode : 'run', speed = pose.speed ?? 13;
    time += dt;

    // stride matches the footsteps: one step is 1.5 + .04 v metres (capped so it never blurs)
    const moving = mode === 'idle' || mode === 'crash' || mode === 'cheer' ? 0 : 1;
    const freq = min(speed / (2 * (1.5 + speed * .04)), 4.3);
    const duty = clamp((FRONT - BACK) * freq / max(speed, 1), .08, .4);
    // a limp is uneven: off the bad foot at once, long on the good one
    if (moving) phase = (phase + freq * dt * (1 - .5 * hurtK * cos((phase - duty / 2) * PI * 2))) % 1;

    if (mode === 'air') airVy = pose.vy ?? 0;
    if (dt > 0 && mode !== lastMode) {
      if (lastMode === 'air' && mode !== 'crash') squashV -= clamp(1.2 - airVy * .12, 1.4, 3.2);
      if (mode === 'air') squashV += 1.5;
      lastMode = mode;
    }

    // blend towards the current mode
    let total = 0;
    for (const m in POSES) {
      weight[m] = (weight[m] ?? 0) + ((m === mode ? 1 : 0) - (weight[m] ?? 0)) * ease(RATE[mode], dt);
      if (weight[m] < .002 && m !== mode) weight[m] = 0;
      total += weight[m];
    }
    const ctx = { ph: phase, duty, fast: clamp((speed - 13) / 21, 0, 1), time, vy: airVy, t: 0 };
    out.fill(0);
    for (const m in POSES) clock[m] = m === mode ? pose.t ?? 0 : (clock[m] ?? 0) + dt;   // a fading pose keeps its own time
    for (const m in POSES) {
      const w = weight[m] / (total || 1);
      if (!w) continue;
      ctx.t = clock[m]; tmp.fill(0); POSES[m](tmp, ctx);
      for (let i = 0; i < SIZE; i++) out[i] += tmp[i] * w;
    }

    // pain after losing a life
    const sore = pose.hurt > 0 && mode !== 'crash' && mode !== 'cheer' && mode !== 'idle'; hurtK += ((sore ? 1 : 0) - hurtK) * ease(sore ? 10 : 5, dt); if (hurtK < .004) hurtK = 0;
    if (hurtK) { ctx.t = 0; pain(out, ctx, hurtK * (mode === 'duck' ? .3 : 1), mode === 'air' ? 0 : 1); }

    // the boost move, over whatever else is going on
    const dashing = pose.dash > 0 && mode !== 'crash' && mode !== 'cheer';
    if (dashing && dashK < .01) dashT = 0;
    dashT += dt; dashK += ((dashing ? 1 : 0) - dashK) * ease(dashing ? 14 : 9, dt); if (dashK < .004) dashK = 0;
    if (dashK) {
      dashPose.set(out); DASHES[kit.id](dashPose, help, dashT, time);
      const k = dashK * (mode === 'duck' ? .35 : 1);     // a boosting runner still has to fit under things
      for (let i = 0; i < SIZE; i++) out[i] += (dashPose[i] - out[i]) * k;
    }
    // an attack: pose.attack runs 1 -> 0, pose.side is +1 towards world +X, which is model -X
    if (pose.attack > 0 && mode !== 'crash') {
      const u = 1 - pose.attack, k = smooth(u / .1) * smooth((1 - u) / .12);
      dashPose.set(out); ATTACKS[kit.id](dashPose, help, u, -(pose.side || 1));
      const turn = kit.id === 'pip' ? R.hips + 1 : -1;     // Pip's full turn must not be unwound while blending out
      for (let i = 0; i < SIZE; i++) out[i] += (dashPose[i] - out[i]) * (i === turn ? 1 : k);
    }
    swayU.uLit.value = dashK * (.5 + sin(time * 31) * .16);

    // springs: lane lean, slope, squash, tail and antenna follow-through
    const wantLean = mode === 'crash' || mode === 'idle' || mode === 'cheer' ? 0 : clamp(pose.lean ?? 0, -1, 1);
    pitch += ((mode === 'crash' ? 0 : pose.pitch ?? 0) - pitch) * ease(12, dt);
    const hipY = rest.hips.p.y + out[HIP + 1] + (mode === 'air' ? clamp((pose.vy ?? 0) * .02, -.25, .25) : 0);
    for (let left = dt; left > 1e-6; left -= 1 / 120) {
      const h = min(left, 1 / 120);
      leanV += ((wantLean - lean) * 260 - leanV * 24) * h; lean += leanV * h;
      const stretch = mode === 'air' ? min(abs(pose.vy ?? 0) * .006, .075) : 0;
      squashV += ((stretch - squash) * 240 - squashV * 15) * h; squash += squashV * h;
      sway.vy += ((hipY - sway.y) * 150 - sway.vy * 11) * h; sway.y += sway.vy * h;
      const backX = -lean * .12 + sin(phase * PI * 2) * .025 * moving, backZ = moving ? -.05 - ctx.fast * .06 : sin(time * 1.7) * .012;
      sway.vx += ((backX - sway.x) * 190 - sway.vx * 7) * h; sway.x += sway.vx * h;
      sway.vz += ((backZ - sway.z) * 190 - sway.vz * 7) * h; sway.z += sway.vz * h;
    }
    const drag = clamp(sway.y - hipY, -.12, .12);                        // where the loose ends lag behind
    for (let i = 0; i < 4; i++) out[R['tail' + (i + 1)]] += drag * (.3 + i * .3) * -1.1 + squash * (.3 + i * .25);
    out[R.neck] -= squash * .9; out[R.head] += squash * .5;

    // lean into lane changes. lean > 0 is world +X, which is model -X
    out[HIP] -= lean * .05;
    out[R.hips + 1] -= lean * .22; out[R.hips + 2] += lean * .2;
    out[R.chest + 2] += lean * .1; out[R.neck + 1] -= lean * .12; out[R.head + 2] -= lean * .22;
    for (let i = 0; i < 4; i++) out[R['tail' + (i + 1)] + 1] -= lean * (.14 - i * .01);

    // apply
    body.rotation.x = -pitch;
    body.scale.set(1 - squash * .5, 1 + squash, 1 - squash * .5);
    hipsPos.copy(rest.hips.p); hipsPos.x += out[HIP]; hipsPos.y += out[HIP + 1]; hipsPos.z += out[HIP + 2];
    bones.hips.position.copy(hipsPos).applyMatrix4(toArmature);
    let legsDone = false;
    for (const n of order) {
      const i = R[n];
      if (i === undefined) {                       // legs, once the hips are posed
        if (!legsDone) { solveLeg(legs[0], out); solveLeg(legs[1], out); legsDone = true; }
        continue;
      }
      euler.set(out[i], out[i + 1], out[i + 2]);
      const par = parentName[n];
      place(n, q.copy(par ? abs_[par] : identity).multiply(q2.setFromEuler(euler)));
    }

    stars.visible = hurtK > .03;
    if (stars.visible) {
      root.worldToLocal(bones.head.getWorldPosition(crown)); stars.position.set(crown.x, crown.y + .62, crown.z);
      stars.children.forEach((m, i) => { const a = time * 5 + i * PI / 2; m.position.set(cos(a) * .5, sin(a * 2) * .05, sin(a) * .5); m.rotation.y = sin(time * 4 + i) * .7; m.scale.setScalar(1.5 * min(1, hurtK * 1.4)); });
    }

    // antenna: lags behind, and lies back under low things
    const low = (weight.duck || 0) / (total || 1);
    swayU.uSway.value.set(sway.x, -abs(sway.x) * .3 - abs(sway.z) * .2 - low * .5, sway.z - low * .56);
    antennaTip.position.copy(tipRest).add(dir.copy(swayU.uSway.value).applyQuaternion(q.copy(abs_.chest).multiply(rest.chest.q).invert()));

    if (cape) flutter(dt, mode, ctx.fast, pose.vy ?? 0, moving);

    // blinking; knocked-out Pip keeps them mostly shut
    if (time > nextBlink) nextBlink = time + 1.8 + abs(sin(time * 12.9)) * 3;
    const blink = sin(clamp((time - nextBlink + .16) / .16, 0, 1) * PI);
    const want = mode === 'crash' && (pose.t ?? 0) > .1 ? .8 : max(blink, hurtK * .55);
    lidShut += (want - lidShut) * ease(45, dt);
    for (const l of lids) { l.visible = lidShut > .04; l.scale.y = lidShut; }
  }

  update(0, { mode: 'idle', t: 0 });
  const dress = () => { for (const era in wardrobe) for (const node of wardrobe[era]) node.visible = true; stars.visible = true; stars.children.forEach(m => m.scale.setScalar(1)); };     // everything at once, for the loading warm-up
  return { id: kit.id, root, update, setOutfit, dress, fade(k) { uFade.value = k; }, antennaTip, tailTip, get dashTime() { return dashT; } };
}

// ------------------------------------------------------------------ pterosaurs
let pteroMat;
export function makePtero(gltfScene) {
  const source = gltfScene.getObjectByName('ptero');
  pteroMat ??= tagged(bend(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .68 })), 'ptero');
  const node = source.clone(true), root = new THREE.Group(), body = new THREE.Group();
  node.position.set(0, 0, 0); body.add(node); root.add(body);
  node.traverse(o => { if (o.isMesh) { o.material = pteroMat; o.castShadow = true; o.frustumCulled = false; } });
  const wings = ['L', 'R'].map(s => ({ side: s === 'L' ? 1 : -1, wing: node.getObjectByName('wing' + s), tip: node.getObjectByName('tip' + s) }))
    .filter(w => w.wing).map(w => ({ ...w, q: w.wing.quaternion.clone(), tq: w.tip?.quaternion.clone() }));
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  function update(t) {
    const a = t * PI * 2 * 1.7, flap = sin(a + sin(a) * .35);      // quicker down than up
    for (const w of wings) {
      w.wing.quaternion.copy(q.setFromEuler(e.set(0, w.side * cos(a) * .12, w.side * (flap * .62 + .08)))).multiply(w.q);
      w.tip?.quaternion.copy(q.setFromEuler(e.set(0, 0, w.side * (sin(a - 1.1) * .5 - .05)))).multiply(w.tq);
    }
    body.position.y = -flap * .08;
    body.rotation.set(.04 + cos(a) * .07, 0, sin(t * 1.9) * .07);
  }
  update(0);
  return { root, update };
}
