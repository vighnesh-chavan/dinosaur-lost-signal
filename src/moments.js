// The two big set pieces: the rift between eras, and the missile that ends the future.
import * as THREE from 'three';
import { bend } from './world.js';
import { STRIKE_ERA, STRIKE_LEN, ERA_LEN, eraAt } from './timeline.js';

const clamp01 = x => Math.min(1, Math.max(0, x)), smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const NOISE = `float h31(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y), mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

export function makeRift(scene) {
  const u = { t: { value: 0 }, a: { value: new THREE.Color('#5ff5dc') }, b: { value: new THREE.Color('#ffb45a') }, near: { value: 0 } }, R = 7.2;
  const vert = `varying vec2 p; void main(){ p = position.xy / ${R.toFixed(1)}; vec3 transformed = position;\n#include <project_vertex>\n }`;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(R, 72), bend(new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: vert, fragmentShader: `varying vec2 p; uniform float t, near; uniform vec3 a, b; ${NOISE}
    void main(){ float r = length(p), th = atan(p.y, p.x); float w = th + 3.2 * (1. - r) + t * 1.1; vec2 q = vec2(cos(w), sin(w)) * (r + .15);
      float n = n3(vec3(q * 3.2, t * .6)) * .6 + n3(vec3(q * 7.5, t * 1.1 + 4.)) * .4; float arms = .5 + .5 * sin(w * 3. + n * 5. - r * 9.);
      vec3 c = mix(a, b, smoothstep(.15, .95, r + n * .35)) * (.25 + 1.1 * pow(n * .6 + arms * .5, 2.2)); c += mix(b, vec3(1.), .5) * (.028 / (r * r + .03)) * (.5 + near); c += a * smoothstep(.8, .98, r) * 1.6;
      float al = smoothstep(1., .955, r) * mix(.93, 1., near); gl_FragColor = vec4(c, al); }` })));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R, .16, 10, 96), bend(new THREE.MeshBasicMaterial({ color: '#c8fff4', toneMapped: false })));
  rim.material.color.multiplyScalar(2.2);
  const shards = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.3, 0), bend(new THREE.MeshBasicMaterial({ color: '#ffffff' })), 28), m = new THREE.Object3D();
  const root = new THREE.Group(); root.add(disc, rim, shards); root.visible = false; scene.add(root);
  for (const o of root.children) { o.frustumCulled = false; o.renderOrder = 3; }
  return {
    root, colours(from, to) { u.a.value.set(from); u.b.value.set(to); rim.material.color.set(from).lerp(new THREE.Color('#fff'), .45).multiplyScalar(1.9); shards.material.color.set(to).multiplyScalar(1.7); },
    /** z of the rift ahead of the runner (negative = ahead) */
    update(z, t) {
      root.visible = z > -230 && z < 1; if (!root.visible) return; root.position.set(0, 3.1, z); u.t.value = t; u.near.value = smooth(-40, 0, z);
      for (let i = 0; i < 28; i++) { const a = i / 28 * 6.283 + t * (.35 + (i % 3) * .12), r = R + .5 + (i * 7 % 5) * .28 + Math.sin(t * 2 + i) * .2; m.position.set(Math.cos(a) * r, Math.sin(a) * r, Math.sin(t * 1.3 + i * 2) * .8); m.rotation.set(t + i, t * 1.3 + i, 0); m.scale.set(.5, .9 + (i % 4) * .35, .5); m.updateMatrix(); shards.setMatrixAt(i, m.matrix); }
      shards.instanceMatrix.needsUpdate = true;
    },
  };
}

// Everything below runs off how far Pip is into the last STRIKE_LEN metres, so it always meets the rift on time.
export function makeStrike(scene, lite) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const GX = 95, GZ = -430, start = new THREE.Vector3(-300, 172, -520), hit = new THREE.Vector3(GX, 4, GZ), at = new THREE.Vector3(), dir = new THREE.Vector3();
  const missile = new THREE.Group(), steel = new THREE.MeshBasicMaterial({ color: '#2b2f3a', fog: false }), hot = new THREE.MeshBasicMaterial({ color: '#fff0c0', fog: false }); hot.color.multiplyScalar(5);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(2.2, 15, 6, 14), steel), flame = new THREE.Mesh(new THREE.ConeGeometry(2, 13, 14), hot); body.rotation.x = Math.PI / 2; flame.rotation.x = -Math.PI / 2; flame.position.z = -15; missile.add(body, flame);
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(.5, 4.5, 4), steel); f.position.set(Math.sin(i * Math.PI / 2) * 2.8, Math.cos(i * Math.PI / 2) * 2.8, -7); f.rotation.z = -i * Math.PI / 2; missile.add(f); }
  root.add(missile);
  const streakU = { k: { value: 0 }, fade: { value: 1 } }, L = start.distanceTo(hit);
  const streak = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: streakU, vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 q; uniform float k, fade; ${NOISE} void main(){ if (q.x > k) discard; float age = (k - q.x) * 3., w = abs(q.y - .5) * 2. / (.12 + age * .7); float n = n3(vec3(q.x * 90., q.y * 6., 2.)); float a = smoothstep(1., .2, w + n * .5) * exp(-age * 1.1) * fade; gl_FragColor = vec4(mix(vec3(.95, .8, .74), vec3(3., 1.7, .7), exp(-age * 14.)), a); }` }));
  streak.position.copy(start).add(hit).multiplyScalar(.5); { const x = hit.clone().sub(start).normalize(), z = streak.position.clone().negate().normalize(), y = z.clone().cross(x).normalize(); z.crossVectors(x, y); streak.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); streak.scale.set(L, 26, 1); }
  root.add(streak);
  const N = 46, cloudU = { heat: { value: 1 }, t: { value: 0 }, haze: { value: new THREE.Color() }, dim: { value: 0 } };
  const cloud = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, lite ? 8 : 12), new THREE.ShaderMaterial({ uniforms: cloudU,
    vertexShader: `uniform float t; varying vec3 n, w; varying float up; ${NOISE} float f(vec3 p){ return n3(p * 1.7) * .6 + n3(p * 3.9) * .28 + n3(p * 8.) * .12; }
      void main(){ vec3 d = normalize(position), id = instanceMatrix[3].xyz * .05 + vec3(0., -t * .7, 0.); float e = .05, c = f(d + id); vec3 tx = normalize(cross(d, vec3(.31, .9, .2))), ty = cross(d, tx);
        vec3 g = tx * (f(d + tx * e + id) - c) + ty * (f(d + ty * e + id) - c); n = normalize(mat3(instanceMatrix) * (d - g * 9.)); vec4 p = instanceMatrix * vec4(d * (.72 + .55 * c), 1.); w = d + id; up = p.y; gl_Position = projectionMatrix * modelViewMatrix * p; }`,
    fragmentShader: `uniform float heat, dim; uniform vec3 haze; varying vec3 n, w; varying float up; ${NOISE} void main(){ float l = .5 + .5 * dot(normalize(n), normalize(vec3(-.5, .75, .45))); float m = n3(w * 5.);
        vec3 smoke = mix(vec3(.05, .025, .035), vec3(.62, .31, .2), l * l); float under = .5 - .5 * normalize(n).y; float f = clamp(heat * (.55 + under * .9) + (m - .55) * .9 * step(.02, heat), 0., 1.); vec3 fire = mix(vec3(.75, .09, .015), vec3(2.6, 1.0, .2), f * f);
        vec3 c = mix(smoke, fire, smoothstep(.15, .85, f) * (.45 + .55 * heat)); c = mix(c, haze, .08 + .4 * smoothstep(40., 0., up)); gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }` }), N);
  cloud.position.set(GX, -8, GZ); cloud.scale.setScalar(1.45); root.add(cloud);
  const seeds = Array.from({ length: N }, (_, i) => ({ a: i * 2.39996, r: ((i * 0.618) % 1), k: ((i * 0.377) % 1) })), o = new THREE.Object3D();
  const ringU = { k: { value: 0 }, haze: cloudU.haze };
  const wave = new THREE.Mesh(new THREE.TorusGeometry(1, .06, 14, 120), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: ringU, vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 p; uniform float k; uniform vec3 haze; ${NOISE} void main(){ float n = n3(vec3(p.xy * 26., k * 9.)) * .6 + n3(vec3(p.xy * 60., k * 14.)) * .4; vec3 c = mix(vec3(1.6, .75, .32), haze * .9, smoothstep(.1, .8, k)); gl_FragColor = vec4(c * (.6 + n), smoothstep(.28, .7, n + .25) * .85); }` })); wave.rotation.x = -Math.PI / 2; root.add(wave);
  for (const m of [cloud, wave, streak, body, flame]) m.frustumCulled = false;
  const state = { p: -1, flash: 0, shake: 0, glow: 0, cue: '' };
  const FALL = .5;
  return { state, root,
    warm(on) { root.visible = on; },
    update(dist, dt, t, haze) {
      const E = eraAt(dist), into = (E.u * ERA_LEN - (ERA_LEN - STRIKE_LEN)) / STRIKE_LEN, p = E.index === STRIKE_ERA ? into : -1; state.cue = '';
      if (E.index === STRIKE_ERA && p > -.45 && state.p <= -.45) state.cue = 'siren';
      if (p >= 0 && state.p < 0) state.cue = 'missile'; if (p >= FALL && state.p < FALL && state.p >= 0) state.cue = 'boom';
      state.p = p; root.visible = p >= 0; state.flash = state.shake = state.glow = 0; if (p < 0) return state;
      const k = p / FALL, falling = k < 1; cloudU.haze.value.copy(haze); missile.visible = falling; streakU.k.value = Math.min(1, k ** 1.5); streakU.fade.value = falling ? 1 : Math.max(0, 1 - (k - 1) * 1.5); streak.visible = streakU.fade.value > 0;
      if (falling) { at.lerpVectors(start, hit, k ** 1.5); missile.position.copy(at); missile.lookAt(dir.copy(hit)); missile.scale.setScalar(3); flame.scale.y = 1 + .25 * Math.sin(t * 60); }
      cloud.visible = wave.visible = !falling; if (falling) return state;
      const b = (p - FALL) / (1 - FALL), rise = 1 - (1 - Math.min(1, b)) ** 2.2, H = 16 + 72 * rise, cap = 13 + 34 * rise; cloudU.heat.value = Math.max(0, 1 - b * 1.25); cloudU.t.value = b * 3;
      for (let i = 0; i < N; i++) { const s = seeds[i];
        if (i < 24) { const ring = Math.sqrt(s.r), roll = b * 2 + s.k; o.position.set(Math.cos(s.a) * ring * cap, H + (1 - ring * ring) * cap * .5 + Math.sin(roll * 3) * 3, Math.sin(s.a) * ring * cap); o.scale.setScalar(cap * (.5 - ring * .12 + s.k * .12)); }
        else if (i < 36) { const h = (i - 24) / 12, w = 8 + 9 * Math.abs(h - .45); o.position.set(Math.cos(s.a) * 4, h * H, Math.sin(s.a) * 4); o.scale.setScalar(w * (.75 + rise * .5)); }
        else { const w = 22 + 62 * rise; o.position.set(Math.cos(s.a) * w, 3, Math.sin(s.a) * w * .6); o.scale.setScalar(9 + 13 * rise * (.6 + s.k)); }
        o.rotation.set(s.a, s.k * 6, 0); o.updateMatrix(); cloud.setMatrixAt(i, o.matrix); }
      cloud.instanceMatrix.needsUpdate = true;
      ringU.k.value = b; wave.position.set(GX * (1 - b), -2, GZ); wave.scale.set(30 + b * 420, 30 + b * 420, 60 + 90 * b);
      state.flash = Math.exp(-b * 9); state.glow = Math.exp(-b * 2.2); state.shake = .75 * Math.exp(-b * 4) + .55 * smooth(.6, 1, b); return state;
    } };
}
