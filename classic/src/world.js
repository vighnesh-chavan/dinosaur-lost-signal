// The desert: sky, light, ground, road, scenery and far mesas. The runner stays at z = 0 and the land scrolls past.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const bendUniforms = { bendX: { value: 0 }, bendY: { value: .00045 } };

const bent = new WeakSet();              // not userData: clone() copies that but not the patch
export function bend(material) {
  if (bent.has(material)) return material;
  const before = material.onBeforeCompile, key = material.customProgramCacheKey;
  const prior = before === THREE.Material.prototype.onBeforeCompile ? '' : key.call(material);
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    Object.assign(shader.uniforms, bendUniforms);
    shader.vertexShader = 'uniform float bendX, bendY;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { float far = max(-mvPosition.z - 14.0, 0.0); mvPosition.xy -= vec2(bendX, bendY) * far * far; gl_Position = projectionMatrix * mvPosition; }`);
  };
  material.customProgramCacheKey = () => 'bend|' + prior;
  bent.add(material);
  return material;
}

const CHUNK = 40, COUNT = 12, PERIOD = CHUNK * COUNT;
const TAU = Math.PI * 2, clamp01 = x => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mod = (a, n) => ((a % n) + n) % n;
const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// ---------------------------------------------------------------- noise that repeats every PERIOD along the course
const hash = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };
function noise(x, s, cell, seed = 0) {
  const n = Math.round(PERIOD / cell), u = x / cell + seed * 13.7, v = mod(s, PERIOD) / PERIOD * n;
  const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, a = fu * fu * (3 - 2 * fu), b = fv * fv * (3 - 2 * fv);
  const at = (p, q) => hash(p + seed * 57, mod(q, n));
  return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
}
function height(x, s) {
  const d = Math.abs(x) - 5.4; if (d <= 0) return 0;
  const near = smooth(0, 7, d), far = smooth(12, 60, d);
  const ridge = 1 - Math.abs(noise(x * .8, s + x * .7, 30, 2) * 2 - 1);
  return near * (noise(x, s, 16, 1) * 1.7 + ridge * ridge * 1.3 - .35) + far * (noise(x, s, 48, 3) * 9 + ridge * 3 - 1);
}

// ---------------------------------------------------------------- day cycle
// disc: where the sun or moon is drawn [azimuth, elevation in degrees]; light: where the key light comes from
const KEYS = [
  { t: 0, top: '#3f7fc4', mid: '#9cc4dc', hor: '#ffcf96', glow: '#ffb45a', sun: '#ffd09a', sunI: 3.1, sky: '#a9c6ee', gnd: '#c8885a', hemiI: 1.25,
    disc: [-27, 9], light: [-62, 32], cloud: '#fff0dc', clouds: .8, stars: 0, moon: 0, discSize: 1 },
  { t: .3, top: '#1f6fd0', mid: '#63abe4', hor: '#cfe4e8', glow: '#fff2cc', sun: '#fff3dc', sunI: 3.0, sky: '#bcd8ff', gnd: '#c99a68', hemiI: 1.3,
    disc: [-40, 55], light: [-38, 58], cloud: '#ffffff', clouds: .75, stars: 0, moon: 0, discSize: .8 },
  { t: .5, top: '#33306e', mid: '#c0587a', hor: '#ff9152', glow: '#ff6a2a', sun: '#ff9048', sunI: 3.0, sky: '#9a82c8', gnd: '#b0603f', hemiI: 1.3,
    disc: [7, 4.5], light: [58, 26], cloud: '#ff9a78', clouds: 1, stars: .08, moon: 0, discSize: 1.7 },
  { t: .7, top: '#050a22', mid: '#10214a', hor: '#2b4474', glow: '#38589a', sun: '#9fbcff', sunI: 1.5, sky: '#5a78c0', gnd: '#2e2c4c', hemiI: 1.15,
    disc: [20, 12], light: [40, 48], cloud: '#2c3f6c', clouds: .5, stars: 1, moon: 1, discSize: 1 },
  { t: .9, top: '#232c66', mid: '#7a6aa6', hor: '#ffa294', glow: '#ff8a6a', sun: '#ffaa88', sunI: 1.9, sky: '#90a0dc', gnd: '#85586a', hemiI: 1.3,
    disc: [-7, 3], light: [-60, 27], cloud: '#ffb0a8', clouds: .9, stars: .25, moon: 0, discSize: 1.2 },
];
const COLOURS = ['top', 'mid', 'hor', 'glow', 'sun', 'sky', 'gnd', 'cloud'];
for (const k of KEYS) for (const c of COLOURS) k[c] = new THREE.Color(k[c]);
const dirFrom = ([az, el], out) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };

// ---------------------------------------------------------------- textures and shaders
function noiseTexture() {                      // tiling: R coarse blotches, G fine grain, B pebble cells
  const N = 256, data = new Uint8Array(N * N * 4);
  const tile = (x, y, n, seed) => { const u = x / N * n, v = y / N * n, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, f = a * a * (3 - 2 * a), g = b * b * (3 - 2 * b);
    const at = (p, q) => hash(mod(p, n) + seed * 91, mod(q, n)); return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = (y * N + x) * 4;
    data[o] = 255 * (tile(x, y, 4, 1) * .55 + tile(x, y, 8, 2) * .3 + tile(x, y, 16, 3) * .15);
    data[o + 1] = 255 * (tile(x, y, 64, 4) * .6 + tile(x, y, 128, 5) * .4);
    data[o + 2] = 255 * (tile(x, y, 32, 6) * .75 + tile(x, y, 64, 7) * .25);
    data[o + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

function groundMaterial(tex) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = sh => {
    sh.uniforms.grain = { value: tex };
    sh.vertexShader = 'attribute vec2 course; varying vec2 vCourse;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCourse = course;');
    // every texture repeats a whole number of times in PERIOD (480 m), so there is no jump when the course wraps
    sh.fragmentShader = 'uniform sampler2D grain; varying vec2 vCourse;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        float x = vCourse.x, s = vCourse.y, ax = abs(x);
        vec3 broad = texture2D(grain, vec2(x / 30.0, s / 30.0)).rgb;
        vec3 fine = texture2D(grain, vec2(x / 6.0, s / 6.0)).rgb;
        // wind ripples on the sand
        float rip = sin((s * 0.9 + x * 0.45 + broad.r * 9.0) * 3.14159265 * 1.5);
        float ripFade = 1.0 - smoothstep(0.25, 1.2, fwidth(s * 0.9 + x * 0.45) * 1.6);
        vec3 sand = diffuseColor.rgb * (0.9 + 0.2 * broad.r) * (0.94 + 0.12 * fine.g);
        sand *= 1.0 + 0.07 * rip * ripFade * smoothstep(4.6, 6.5, ax);
        // the road
        float edge = ax + (broad.r - 0.5) * 0.55 + (fine.b - 0.5) * 0.18;
        float road = 1.0 - smoothstep(3.95, 4.25, edge);
        vec3 dirt = mix(vec3(0.235, 0.098, 0.045), vec3(0.34, 0.158, 0.068), smoothstep(0.3, 0.72, broad.r));
        dirt *= 0.88 + 0.24 * fine.g;
        float lane = abs(x - 2.3 * clamp(floor(x / 2.3 + 0.5), -1.0, 1.0));          // distance from the lane centre
        float tread = smoothstep(0.85, 0.15, lane);
        dirt = mix(dirt, vec3(0.44, 0.225, 0.1) * (0.9 + 0.2 * fine.g), tread * 0.55);
        float rut = smoothstep(0.17, 0.02, abs(lane - 0.5 + (broad.r - 0.5) * 0.22));
        dirt *= 1.0 - 0.26 * rut;
        float pebble = smoothstep(0.7, 0.8, fine.b) * (1.0 - tread * 0.75);
        dirt = mix(dirt, vec3(0.5, 0.31, 0.19), pebble * 0.6);
        // lane dividers: rows of pale flagstones
        float dx = abs(ax - 1.15) + (fine.b - 0.5) * 0.09, ds = abs(fract(s / 1.6) - 0.5) * 1.6 + (fine.r - 0.5) * 0.3 + (broad.g - 0.5) * 0.12;
        float fx = fwidth(x) + 0.001, fs = fwidth(s) + 0.001;
        float stone = (1.0 - smoothstep(0.085 - fx, 0.085 + fx, dx)) * (1.0 - smoothstep(0.46 - fs, 0.46 + fs, ds));
        float shade = (1.0 - smoothstep(0.1, 0.24, dx)) * (1.0 - smoothstep(0.46, 0.66, ds));
        dirt *= 1.0 - 0.35 * shade;
        dirt = mix(dirt, vec3(0.72, 0.47, 0.24) * (0.75 + 0.5 * fine.g), stone);
        // packed shoulder and the low berm of loose pale sand beside it
        dirt *= 1.0 - 0.28 * smoothstep(3.3, 4.0, ax);
        sand = mix(sand, sand * 1.22, (1.0 - smoothstep(4.25, 5.1, edge)));
        diffuseColor.rgb = mix(sand, dirt, road);
      }`);
  };
  m.customProgramCacheKey = () => 'ground';
  return bend(m);
}

const skyShader = {
  vertexShader: `varying vec3 vDir;
    void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }`,
  fragmentShader: `
    #include <common>
    uniform vec3 top, mid, glow, discDir, cloudCol, fogColor; uniform sampler2D grain;
    uniform float clouds, stars, moon, discSize, time, drift;
    varying vec3 vDir;
    float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main(){
      vec3 d = normalize(vDir); float up = max(d.y, 0.0);
      vec3 c = mix(mid, top, smoothstep(0.1, 0.6, up));
      float toward = max(dot(d, discDir), 0.0);
      c += glow * (pow(toward, 6.0) * 0.28 + pow(toward, 60.0) * 0.45) * (1.0 - 0.7 * moon);
      // stars on a grid wrapped round the dome
      if (stars > 0.01) {
        vec2 g = vec2(atan(d.x, -d.z) * 55.0, d.y * 62.0); vec2 id = floor(g), f = fract(g) - 0.5;
        float r = h21(id); vec2 off = vec2(h21(id + 7.1), h21(id + 3.7)) - 0.5;
        float star = smoothstep(0.11, 0.01, length(f - off * 0.6)) * step(0.85, r);
        float twinkle = 0.7 + 0.3 * sin(time * (1.0 + r * 3.0) + r * 40.0);
        c += vec3(0.85, 0.9, 1.0) * star * twinkle * stars * (0.45 + 3.5 * pow(h21(id + 1.3), 5.0)) * smoothstep(0.0, 0.12, d.y);
        // a faint milky band
        float band = exp(-pow(dot(d, normalize(vec3(0.5, -0.55, 0.35))) * 4.5, 2.0));
        c += vec3(0.05, 0.065, 0.12) * band * stars * (0.4 + 1.3 * texture2D(grain, d.xz * 1.7 + d.y).r) * smoothstep(0.02, 0.25, d.y);
        // now and then a meteor
        float slot = floor(time / 6.0), ph = fract(time / 6.0) * 6.0;
        if (ph < 0.9 && h21(vec2(slot, 2.0)) > 0.35) {
          vec2 p = vec2(atan(d.x, -d.z), d.y);
          vec2 a = vec2((h21(vec2(slot, 5.0)) - 0.5) * 1.4, 0.24 + h21(vec2(slot, 8.0)) * 0.14);
          vec2 v = normalize(vec2(h21(vec2(slot, 9.0)) > 0.5 ? 1.0 : -1.0, -0.45));
          vec2 head = a + v * ph * 0.45; float back = clamp(dot(head - p, v), 0.0, 0.16);
          float line = smoothstep(0.0035, 0.0, length(p - head + v * back)) * (1.0 - back / 0.16);
          c += vec3(1.3, 1.5, 2.0) * line * sin(ph / 0.9 * 3.14159) * stars;
        }
      }
      // thin streaked clouds
      vec2 q = d.xz / (up + 0.16);
      float n = texture2D(grain, q * vec2(0.11, 0.3) + vec2(drift, 0.0)).r * 0.7 + texture2D(grain, q * vec2(0.33, 0.8) + vec2(drift * 1.6, 0.3)).r * 0.3;
      float cl = smoothstep(0.52, 0.76, n) * smoothstep(0.015, 0.11, d.y) * (1.0 - smoothstep(0.35, 0.75, d.y)) * clouds;
      vec3 lit = cloudCol + glow * pow(toward, 5.0) * 0.6;
      c = mix(c, lit, cl * 0.82);
      // sun or moon
      float ang = acos(clamp(dot(d, discDir), -1.0, 1.0)), rad = 0.026 * discSize;
      float disc = smoothstep(rad, rad - 0.0022, ang);
      if (moon > 0.5) {
        vec3 rt = normalize(cross(discDir, vec3(0.0, 1.0, 0.0))), upv = cross(rt, discDir);
        vec2 p = vec2(dot(d, rt), dot(d, upv)) / rad;
        float crater = smoothstep(0.45, 0.65, texture2D(grain, p * 0.22 + 0.4).r);
        float side = 0.55 + 0.45 * smoothstep(-0.9, 0.6, p.x * 0.8 + p.y * 0.5);
        c = mix(c, vec3(1.25, 1.3, 1.4) * (1.0 - 0.32 * crater) * side, disc);
        c += vec3(0.16, 0.22, 0.38) * exp(-ang * 26.0);
      } else {
        c = mix(c, mix(glow, vec3(1.0, 0.95, 0.8), 0.6) * 3.2, disc * (1.0 - cl * 0.5));
        c += glow * exp(-ang * 30.0 / discSize) * 0.45;
      }
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      // the horizon is exactly the fog colour, in the same order the fogged ground uses
      float haze = 1.0 - smoothstep(0.0, 0.2, d.y);
      vec3 warm = fogColor + glow * pow(toward, 8.0) * 0.12 * smoothstep(-0.01, 0.04, d.y);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, warm, pow(haze, 1.6) * (1.0 - disc));
    }`,
};

// ---------------------------------------------------------------- scenery sources
function prepare(mesh) {
  if (!mesh?.geometry) return null;
  mesh.updateMatrix();
  const m = mesh.matrix.clone().setPosition(0, 0, 0), src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  if (!src.attributes.normal) src.computeVertexNormals();
  const n = src.attributes.position.count, col = src.attributes.color, g = new THREE.BufferGeometry();
  const take = (a) => { const out = new Float32Array(n * 3); if (a) for (let i = 0; i < n; i++) { out[i * 3] = a.getX(i); out[i * 3 + 1] = a.getY(i); out[i * 3 + 2] = a.getZ(i); } else out.fill(.5); return new THREE.BufferAttribute(out, 3); };
  g.setAttribute('position', take(src.attributes.position)); g.setAttribute('normal', take(src.attributes.normal)); g.setAttribute('color', take(col));
  g.applyMatrix4(m);
  const p = g.attributes.position; let r = 0;
  for (let i = 0; i < n; i++) r = Math.max(r, Math.hypot(p.getX(i), p.getZ(i)));
  let low = 1e9, high = -1e9, base = 0;
  for (let i = 0; i < n; i++) { low = Math.min(low, p.getY(i)); high = Math.max(high, p.getY(i)); }
  for (let i = 0; i < n; i++) if (p.getY(i) < low + (high - low) * .12) base = Math.max(base, Math.hypot(p.getX(i), p.getZ(i)));
  g.userData.radius = r; g.userData.base = base; return g;
}
function pebbleGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 0), n = g.attributes.position.count, c = new Float32Array(n * 3), base = new THREE.Color('#b0704a');
  for (let i = 0; i < n; i++) base.toArray(c, i * 3);
  g.deleteAttribute('uv'); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.userData.radius = g.userData.base = 1; return g;
}

export function makeWorld(scene, renderer, scenery, { lite = false } = {}) {
  const models = {};
  for (const [name, mesh] of Object.entries(scenery ?? {})) { const g = prepare(mesh); if (g) models[name] = g; }
  const pebbleGeo = pebbleGeometry(), tex = noiseTexture();
  const fog = scene.fog = new THREE.Fog('#ffcf96', 40, 225);
  const ground = groundMaterial(tex);
  const solid = bend(new THREE.MeshLambertMaterial({ vertexColors: true }));

  // ------------------------------------------------ light
  const sun = new THREE.DirectionalLight('#fff', 3), hemi = new THREE.HemisphereLight('#fff', '#a75', 1.2);
  sun.castShadow = true; const size = lite ? 1024 : 2048; sun.shadow.mapSize.set(size, size);
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .035; sun.shadow.radius = 1.6;
  sun.shadow.camera.up.set(0, 0, 1);            // the scroll then moves along one shadow axis only
  scene.add(sun, sun.target, hemi);

  // ------------------------------------------------ sky
  const skyU = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, discDir: { value: new THREE.Vector3() }, cloudCol: { value: new THREE.Color() },
    grain: { value: tex }, clouds: { value: 1 }, stars: { value: 0 }, moon: { value: 0 }, discSize: { value: 1 }, time: { value: 0 }, drift: { value: 0 }, fogColor: { value: new THREE.Color() }, fogNear: { value: 0 }, fogFar: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ ...skyShader, uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: true }));
  sky.frustumCulled = false; sky.renderOrder = 1; scene.add(sky);   // after the solids, so covered sky costs nothing

  // ------------------------------------------------ far mesas: never bent, hazed by hand
  const haze = { value: .5 };
  const farMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  farMat.onBeforeCompile = sh => {
    sh.uniforms.haze = haze;
    sh.vertexShader = 'attribute float layer; varying float vLayer, vUp;\n' + sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvLayer = layer; vUp = (modelMatrix * vec4(transformed, 1.0)).y;');
    sh.fragmentShader = 'uniform float haze; varying float vLayer, vUp;\n' + sh.fragmentShader.replace('#include <fog_fragment>',
      'gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, clamp(haze + vLayer + 0.55 * (1.0 - smoothstep(-6.0, 34.0, vUp)), 0.0, 1.0));');
  };
  farMat.customProgramCacheKey = () => 'mesa';
  const far = new THREE.Group(); scene.add(far);
  {
    const list = [];
    //        model, azimuth, distance, scale, extra haze
    const spots = [['mesaA', -34, 520, 1.5, -.04], ['mesaB', -16, 700, 1.3, .16], ['mesaC', 25, 560, 1.55, -.04], ['mesaA', 45, 640, 1.8, .1], ['mesaB', -58, 600, 1.7, .08],
      ['mesaC', 1, 850, 1.1, .25], ['mesaB', 72, 520, 1.5, .02], ['mesaA', -88, 560, 1.5, .05], ['mesaC', 118, 500, 1.6, 0], ['mesaA', 158, 620, 1.7, .1], ['mesaB', -150, 540, 1.6, .02], ['mesaC', -118, 650, 1.5, .14], ['mesaB', 13, 760, 1.0, .2]];
    for (const [name, az, r, k, extra] of spots) {
      const src = models[name]; if (!src) continue;
      const a = az * Math.PI / 180, g = src.clone();
      g.scale(k, k, k); g.rotateY(-a); g.translate(Math.sin(a) * r, -5, -Math.cos(a) * r);
      g.setAttribute('layer', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(extra), 1));
      list.push(g);
    }
    if (list.length) { const m = new THREE.Mesh(mergeGeometries(list), farMat); m.frustumCulled = false; far.add(m); list.forEach(g => g.dispose()); }
  }

  // ------------------------------------------------ ground chunks
  const half = [0, 1.3, 2.6, 3.9, 4.6, 5.4, 6.4, 7.6, 9, 10.6, 12.4, 14.5, 17, 20, 23.5, 27.5, 32, 37, 43, 50, 58, 68, 80, 95, 115, 145, 190, 260];
  const XS = [...half.slice(1).reverse().map(v => -v), ...half], RUN = lite ? 20 : 28;
  const tint = { a: new THREE.Color('#e59a55'), b: new THREE.Color('#f0b96e'), c: new THREE.Color('#c96f42'), d: new THREE.Color('#f7d394') };
  function terrain(k) {
    const nx = XS.length, n = nx * (RUN + 1), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), course = new Float32Array(n * 2), index = [];
    const c = new THREE.Color(), v = new THREE.Vector3();
    for (let j = 0; j <= RUN; j++) for (let i = 0; i < nx; i++) {
      const o = j * nx + i, x = XS[i], along = j * CHUNK / RUN, s = k * CHUNK + along, y = height(x, s);
      pos.set([x, y, -along], o * 3); course.set([x, s], o * 2);
      // normals come from the height function, not from the triangles, so neighbouring chunks agree
      v.set(height(x - .6, s) - height(x + .6, s), 1.2, height(x, s + .6) - height(x, s - .6)).normalize().toArray(nor, o * 3);
      c.copy(tint.a).lerp(tint.b, smooth(.35, .65, noise(x, s, 24, 4))).lerp(tint.c, smooth(.55, .8, noise(x, s, 40, 5)) * .8).lerp(tint.d, smooth(.8, 3.5, y) * .7);
      c.multiplyScalar(.9 + .1 * smooth(-.3, .8, y)); c.toArray(col, o * 3);
    }
    for (let j = 0; j < RUN; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, d = a + nx, e = d + 1; index.push(a, b, e, a, e, d); }
    const g = new THREE.BufferGeometry();
    for (const [name, data, w] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['course', course, 2]]) g.setAttribute(name, new THREE.BufferAttribute(data, w));
    g.setIndex(index); return pad(g);
  }
  // bent vertices stray from their boxes, so cull with a generous sphere
  const pad = g => { g.computeBoundingSphere(); g.boundingSphere.radius += 30; return g; };

  // the ground as drawn: the triangles of the coarse grid, not the smooth function behind them
  function groundY(x, s) {
    let i = 0; while (i < XS.length - 2 && XS[i + 1] < x) i++;
    const step = CHUNK / RUN, j = Math.floor(s / step), u = clamp01((x - XS[i]) / (XS[i + 1] - XS[i])), v = s / step - j;
    const at = (di, dj) => height(XS[i + di], (j + dj) * step), a = at(0, 0), e = at(1, 1);
    return u > v ? a + (at(1, 0) - a) * u + (e - at(1, 0)) * v : a + (e - at(0, 1)) * u + (at(0, 1) - a) * v;
  }

  // ------------------------------------------------ scenery chunks
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  function decorate(k, seed) {
    const r = rng(seed * 7919 + k * 104729 + 17), list = [], placed = [];
    const rand = (a, b) => a + r() * (b - a), side = () => r() < .5 ? -1 : 1;
    function put(geo, x, along, scale, yaw, { sink = .05, tilt = 0, sy = 1 } = {}) {
      const s = k * CHUNK + along, rad = geo.userData.radius * scale;
      // sit on the lowest drawn ground under the foot, so nothing floats on a slope
      let y = groundY(x, s); const foot = geo.userData.base * scale;
      for (let i = 0; i < 8; i++) y = Math.min(y, groundY(x + Math.cos(i * TAU / 8) * foot, s + Math.sin(i * TAU / 8) * foot));
      q.setFromEuler(e.set(rand(-tilt, tilt), yaw, rand(-tilt, tilt)));
      m4.compose(p.set(x, y - sink * scale, -along), q, sc.set(scale, scale * sy, scale));
      list.push(geo.clone().applyMatrix4(m4));
    }
    // try to place a model clear of the road and of the other big things
    function scatter(name, count, [x0, x1], [s0, s1], { big = false, both = 0, ...opt } = {}) {
      const geo = models[name]; if (!geo) return;
      const num = Math.floor(count * (lite ? .6 : 1) + r());
      for (let i = 0; i < num; i++) for (let attempt = 0; attempt < 6; attempt++) {
        const scale = rand(s0, s1), rad = geo.userData.radius * scale, x = (both || side()) * (Math.max(x0, 5.3 + rad) + r() * r() * (x1 - x0)), along = rand(0, CHUNK);
        if (placed.some(o => Math.hypot(o.x - x, o.z - along) < (o.r + rad) * .8)) continue;
        if (big) placed.push({ x, z: along, r: rad });
        put(geo, x, along, scale, opt.yaw ?? rand(0, TAU), opt); break;
      }
    }
    // landmarks: each comes round once or twice in the 480 m loop
    function landmark(name, x, along, scale, yaw, opt) {
      const geo = models[name]; if (!geo) return;
      const s = Math.sign(x), safe = s * Math.max(Math.abs(x), 5.4 + geo.userData.radius * scale);
      placed.push({ x: safe, z: along, r: geo.userData.radius * scale }); put(geo, safe, along, scale, yaw, opt);
    }
    if (k === 1) landmark('sign', 5.6, 14, 1.25, -.25, { sink: 0 });
    if (k === 7) landmark('sign', -5.6, 30, 1.25, .3, { sink: 0 });
    if (k === 2) landmark('mast', -13, 18, 1.15, .5);
    if (k === 9) landmark('mast', 17, 8, 1.3, -2.4);
    if (k === 4) landmark('skull', 9, 20, 1.3, -.7, { sink: .12 });
    if (k === 11) landmark('skull', -11, 12, 1.5, .9, { sink: .15 });
    if (k === 6) landmark('dish', 12, 22, 1.2, -.6);
    if (k === 0) landmark('dish', -15, 26, 1.3, .7);
    if (k === 3) landmark('ribcage', -10, 14, 1.4, .5, { sink: .1 });
    if (k === 8) landmark('ribcage', 11, 26, 1.6, -.4, { sink: .1 });
    if (k === 6 && models.arch) { put(models.arch, 0, 20, 1, 0, { sink: 0 }); placed.push({ x: -9, z: 20, r: 4 }, { x: 9, z: 20, r: 4 }); }

    const rocks = ['rockA', 'rockB', 'rockC'];
    scatter(rocks[k % 3], 1, [9, 22], [1.3, 2.3], { big: true, sink: .2 });
    scatter('joshua', 1.7, [8, 34], [.75, 1.3], { big: true });
    scatter('cactusFar', 2, [9, 38], [.8, 1.4], { big: true });
    for (const n of rocks) scatter(n, 2, [5.8, 30], [.25, .9], { sink: .15, tilt: .15 });
    scatter('agave', 3, [5.6, 18], [.6, 1.15]);
    scatter('tuft', 9, [5.4, 9], [.7, 1.35]);
    scatter('tuft', 8, [9, 30], [.9, 1.8]);
    // far silhouettes
    scatter('cactusFar', 2, [36, 90], [1.2, 2], {});
    scatter('joshua', 1.5, [36, 90], [1.2, 1.9], {});
    scatter(rocks[(k + 1) % 3], 2, [34, 110], [2, 4.5], { sink: .25, sy: .8 });
    // pebbles along the shoulders
    for (let i = 0, n = lite ? 26 : 56; i < n; i++) {
      const big = r() < .12, scale = big ? rand(.12, .22) : rand(.035, .1);
      put(pebbleGeo, side() * (rand(3.98, 4.15) + r() * r() * 1.5 + scale), rand(0, CHUNK), scale, rand(0, TAU), { sink: .2, sy: .65, tilt: .5 });
    }
    const g = mergeGeometries(list); list.forEach(a => a.dispose()); return pad(g);
  }

  const chunks = [];
  let seed = 1;
  for (let k = 0; k < COUNT; k++) {
    const floor = new THREE.Mesh(terrain(k), ground), things = new THREE.Mesh(decorate(k, seed), solid);
    floor.receiveShadow = true; things.castShadow = things.receiveShadow = true;
    const group = new THREE.Group(); group.add(floor, things); scene.add(group); chunks.push({ group, things });
  }

  // ------------------------------------------------ per frame
  const now = { disc: new THREE.Vector3(), light: new THREE.Vector3() }, lightA = new THREE.Vector3(), lightB = new THREE.Vector3(), discA = new THREE.Vector3(), discB = new THREE.Vector3();
  const corner = new THREE.Vector3(), centre = new THREE.Vector3(0, 0, -27), inv = new THREE.Matrix4(), UP = new THREE.Vector3(0, 0, 1);
  const lerp = (a, b, t) => a + (b - a) * t;
  let time = 0;

  function paint(dayT) {
    const t = mod(dayT, 1);
    let i = KEYS.length - 1; while (KEYS[i].t > t) i--;
    const a = KEYS[i], b = KEYS[(i + 1) % KEYS.length], u = (t - a.t) / (mod(b.t - a.t, 1) || 1), w = u * u * (3 - 2 * u) * .6 + u * .4;
    const mixC = (out, key) => out.copy(a[key]).lerp(b[key], w);
    mixC(skyU.top.value, 'top'); mixC(skyU.mid.value, 'mid'); mixC(fog.color, 'hor'); mixC(skyU.glow.value, 'glow'); mixC(skyU.cloudCol.value, 'cloud');
    mixC(sun.color, 'sun'); mixC(hemi.color, 'sky'); mixC(hemi.groundColor, 'gnd'); hemi.intensity = lerp(a.hemiI, b.hemiI, w);
    skyU.clouds.value = lerp(a.clouds, b.clouds, w); skyU.stars.value = lerp(a.stars, b.stars, w);
    // the disc changes between sun and moon only while it is below the horizon
    const swap = a.moon !== b.moon;
    const moon = swap ? (w < .5 ? a.moon : b.moon) : a.moon;
    dirFrom(a.disc, discA); dirFrom(b.disc, discB);
    if (swap) { const k = w < .5 ? a : b; dirFrom(k.disc, now.disc); now.disc.y -= Math.sin(Math.min(w, 1 - w) * 2 * Math.PI / 2) * .45; now.disc.normalize(); skyU.discSize.value = k.discSize; }
    else { now.disc.copy(discA).lerp(discB, w).normalize(); skyU.discSize.value = lerp(a.discSize, b.discSize, w); }
    skyU.moon.value = moon; skyU.discDir.value.copy(now.disc);
    // the key light dims to nothing as it crosses from one side of the sky to the other
    const cross = swap && Math.sign(a.light[0]) !== Math.sign(b.light[0]);
    let power = lerp(a.sunI, b.sunI, w);
    if (cross) { dirFrom((w < .5 ? a : b).light, now.light); power *= smooth(0, .3, Math.abs(w - .5)); hemi.intensity += (1 - smooth(0, .3, Math.abs(w - .5))) * 1.0; }
    else now.light.copy(dirFrom(a.light, lightA)).lerp(dirFrom(b.light, lightB), w).normalize();
    sun.intensity = power;
    haze.value = .42 + skyU.stars.value * .08;
  }

  function aimShadow(dist) {
    const cam = sun.shadow.camera;
    sun.position.copy(centre).addScaledVector(now.light, 90); sun.target.position.copy(centre);
    inv.lookAt(sun.position, centre, UP).invert();
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? 11 : -11, i & 2 ? 6 : 0, i & 4 ? 7 : -60).sub(sun.position).applyMatrix4(inv);
      x0 = Math.min(x0, corner.x); x1 = Math.max(x1, corner.x); y0 = Math.min(y0, corner.y); y1 = Math.max(y1, corner.y); z0 = Math.min(z0, corner.z); z1 = Math.max(z1, corner.z);
    }
    cam.left = x0 - 1; cam.right = x1 + 1; cam.bottom = y0 - 1; cam.top = y1 + 1; cam.near = Math.max(1, -z1 - 15); cam.far = -z0 + 5; cam.updateProjectionMatrix();
    // ride along with the ground, one texel at a time, so shadow edges do not swim
    const upZ = Math.abs(corner.set(0, 0, 1).transformDirection(inv).y), step = (cam.top - cam.bottom) / size / Math.max(upZ, .2), shift = mod(dist, step);
    sun.position.z += shift; sun.target.position.z += shift;
  }

  function update(dist, dayT, dt = 0, playerX = 0) {
    time += dt;
    paint(dayT); aimShadow(dist);
    skyU.time.value = time; skyU.drift.value = mod(time * .0016 + dist * .00002, 5);
    bendUniforms.bendX.value = .00034 * Math.sin(dist / 190) * smooth(30, 200, dist);
    for (let k = 0; k < COUNT; k++) {
      const ahead = mod(k * CHUNK - dist + 160, PERIOD) - 160;            // chunk start, metres in front of the runner
      const c = chunks[k]; c.group.position.z = -ahead;
      c.group.visible = ahead < 235;
      c.things.castShadow = ahead < 70 && ahead > -CHUNK - 8;
    }
    // slow drift of the far mesas; they never wrap, so nothing can pop
    far.position.set(playerX * .5, 0, 45 * (1 - Math.cos(dist / 700)));
    far.rotation.y = .05 * Math.sin(dist / 900);
  }

  function setSeed(next) {
    next = Math.floor(next) | 0; if (next === seed) return; seed = next;
    for (let k = 0; k < COUNT; k++) { chunks[k].things.geometry.dispose(); chunks[k].things.geometry = decorate(k, seed); }
  }

  update(0, 0, 0, 0);
  return { update, sun, setSeed };
}
