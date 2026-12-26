// The land, sky and light of whichever era is on. The runner stays at z = 0 and the land scrolls past.
// Only one era is drawn at a time; scenery is instanced, so an era costs a few dozen draw calls and little memory.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const bendUniforms = { bendX: { value: 0 }, bendY: { value: .00045 } };

const bent = new WeakSet();              // not userData: clone() copies that but not the patch
// the haze lights up towards the sun, as real air does. airSun: towards it, in view space
export const airUniforms = { airSun: { value: new THREE.Vector3(0, 0, -1) }, airGlow: { value: new THREE.Color(0) } };
const AIR = `#ifdef USE_FOG
  { float fogFactor = smoothstep(fogNear, fogFar, vFogDepth), into = max(dot(normalize(-vViewPosition), airSun), 0.0);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor + airGlow * (pow(into, 8.0) * 0.12 + pow(into, 40.0) * 0.1), fogFactor);
    gl_FragColor.rgb += airGlow * pow(into, 5.0) * 0.16 * smoothstep(6.0, 90.0, vFogDepth) * (1.0 - fogFactor); }
#endif`;
export function bend(material) {
  if (bent.has(material)) return material;
  const before = material.onBeforeCompile, key = material.customProgramCacheKey;
  const prior = before === THREE.Material.prototype.onBeforeCompile ? '' : key.call(material);
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    Object.assign(shader.uniforms, bendUniforms, airUniforms);
    shader.vertexShader = 'uniform float bendX, bendY;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { float far = max(-mvPosition.z - 14.0, 0.0); mvPosition.xy -= vec2(bendX, bendY) * far * far; gl_Position = projectionMatrix * mvPosition; }`);
    if (this.fog && (this.isMeshLambertMaterial || this.isMeshStandardMaterial)) shader.fragmentShader = 'uniform vec3 airSun, airGlow;\n' + shader.fragmentShader.replace('#include <fog_fragment>', AIR);
  };
  material.customProgramCacheKey = () => 'bend|' + prior;
  bent.add(material);
  return material;
}

export const CHUNK = 40, COUNT = 12, PERIOD = CHUNK * COUNT;
const TAU = Math.PI * 2, clamp01 = x => Math.min(1, Math.max(0, x)), lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mod = (a, n) => ((a % n) + n) % n;
const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// noise 0..1 that repeats every PERIOD along the course
const hash = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };
export function noise(x, s, cell, seed = 0) {
  const n = Math.round(PERIOD / cell), u = x / cell + seed * 13.7, v = mod(s, PERIOD) / PERIOD * n;
  const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, a = fu * fu * (3 - 2 * fu), b = fv * fv * (3 - 2 * fv);
  const at = (p, q) => hash(p + seed * 57, mod(q, n));
  return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
}
const dirFrom = ([az, el], out) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };

/** adds the glow channel: vertex colour alpha 1 = plain, 0 = fully lit from within */
export const glowUniform = { value: 1 };
export function glowing(m) {
  const before = m.onBeforeCompile;
  m.onBeforeCompile = function (sh, r) {
    before.call(this, sh, r); sh.uniforms.glowPower = glowUniform;
    sh.fragmentShader = 'uniform float glowPower;\n' + sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb;').replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vColor.rgb * (1.0 - vColor.a) * glowPower;');
  };
  m.customProgramCacheKey = () => 'glowing';
  return m;
}
/** fine grain and bumps on everything built or grown, sunlight through leaves, and a breath of sky on edges.
 *  Placed by where a thing stands on the course, so it must not be used on anything that runs. */
export const detailUniforms = { grain: { value: null }, travel: { value: 0 } };
const BUMP = `vec3 bumped(vec3 n, float h, float k){ vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition), a = cross(py, n), b = cross(n, px); float det = dot(px, a);
    vec3 g = sign(det) * (dFdx(h) * a + dFdy(h) * b); return normalize(abs(det) * n + g * k); }\n`;
function detailed(m) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = function (sh, r) {
    before.call(this, sh, r); Object.assign(sh.uniforms, detailUniforms);
    sh.vertexShader = 'uniform float travel; varying vec3 vOn;\n' + sh.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
      { vec4 w = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        w = instanceMatrix * w;
      #endif
        w = modelMatrix * w; vOn = vec3(w.x, w.y, w.z - travel); }`);
    sh.fragmentShader = 'uniform sampler2D grain; varying vec3 vOn;\n' + sh.fragmentShader.replace('void main() {', BUMP + 'void main() {')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      float leaf = smoothstep(0.0, 0.05, vColor.g - max(vColor.r, vColor.b));
      { vec3 fn = abs(cross(dFdx(vOn), dFdy(vOn))); vec2 q = fn.y > max(fn.x, fn.z) ? vOn.xz : fn.x > fn.z ? vOn.zy : vOn.xy;
        vec3 t = texture2D(grain, q / 5.0).rgb, t2 = texture2D(grain, q / 1.25).rgb; float near = 1.0 - smoothstep(10.0, 46.0, vViewPosition.z), h = t.g * 0.35 + t2.r * 0.4 + t2.b * 0.35;
        diffuseColor.rgb *= 1.0 + ((t.r - 0.5) * 0.34 + (h - 0.55) * 0.55 * near) * vColor.a;
        normal = bumped(normal, h, 0.05 * near * (1.0 - 0.6 * leaf) * vColor.a); }`)
      .replace('#include <opaque_fragment>', `{ vec3 toEye = normalize(vViewPosition); float edge = pow(1.0 - saturate(abs(dot(normal, toEye))), 4.0);
        outgoingLight += diffuseColor.rgb * airGlow * leaf * (0.10 + 0.75 * pow(max(dot(-toEye, airSun), 0.0), 3.0));      // leaves against the light
        outgoingLight += fogColor * edge * 0.10; }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => key + 'detailed';
  return m;
}
const plainSolid = () => glowing(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
export const makeSolid = () => bend(detailed(plainSolid()));
export const makeCloth = () => bend(plainSolid());          // for what moves: no grain sliding over it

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


// Road styles: 0 dirt, 1 big stone slabs, 2 cobbles, 3 asphalt, 4 metal panels. Marks: 0 flagstones, 1 painted dashes, 2 glowing strips, 3 none (ruts only).
function groundMaterial(tex) {
  const u = { grain: { value: tex }, roadA: { value: new THREE.Color() }, roadB: { value: new THREE.Color() }, tread: { value: new THREE.Color() }, mark: { value: new THREE.Color() }, berm: { value: new THREE.Color() },
    style: { value: 0 }, marks: { value: 0 }, skyTop: { value: new THREE.Color() }, shine: { value: 0 }, ripple: { value: 1 }, verge: { value: 0 }, glowPower: glowUniform };
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'attribute vec2 course; varying vec2 vCourse;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCourse = course;');
    // every pattern repeats a whole number of times in PERIOD (480 m), so there is no jump when the course wraps
    sh.fragmentShader = `uniform sampler2D grain; uniform vec3 roadA, roadB, tread, mark, berm; uniform float style, marks, ripple, verge, glowPower; varying vec2 vCourse;
      float cell(vec2 p){ return fract(sin(dot(mod(p, 480.0), vec2(127.1, 311.7))) * 43758.5453); }
      vec3 lit = vec3(0.0); float relief = 0.0, polish = 0.0; uniform vec3 skyTop; uniform float shine;\n` + sh.fragmentShader.replace('void main() {', BUMP + 'void main() {').replace('#include <color_fragment>', `#include <color_fragment>
      {
        float x = vCourse.x, s = vCourse.y, ax = abs(x), fx = fwidth(x) + 0.001, fs = fwidth(s) + 0.001;
        vec3 broad = texture2D(grain, vec2(x / 30.0, s / 30.0)).rgb;
        vec3 fine = texture2D(grain, vec2(x / 6.0, s / 6.0)).rgb;
        float rip = sin((s * 0.9 + x * 0.45 + broad.r * 9.0) * 3.14159265 * 1.5);
        float ripFade = 1.0 - smoothstep(0.25, 1.2, fwidth(s * 0.9 + x * 0.45) * 1.6);
        vec3 land = diffuseColor.rgb * (0.9 + 0.2 * broad.r) * (0.94 + 0.12 * fine.g);
        land *= 1.0 + 0.07 * rip * ripFade * ripple * smoothstep(4.6, 6.5, ax);
        land *= 1.0 + (1.0 - ripple) * 0.34 * (fine.b - 0.5) * smoothstep(1.2, 0.2, fs);          // clumpy growth where there is no sand
        float rough = style > 2.5 ? 0.0 : 1.0;                                                     // made roads have clean edges
        float edge = ax + ((broad.r - 0.5) * 0.55 + (fine.b - 0.5) * 0.18) * rough;
        float road = 1.0 - smoothstep(3.95, 3.98 + 0.27 * rough + fx, edge);
        float lane = abs(x - 2.3 * clamp(floor(x / 2.3 + 0.5), -1.0, 1.0)), worn = smoothstep(0.85, 0.15, lane);
        vec3 c = mix(roadA, roadB, smoothstep(0.3, 0.72, broad.r)) * (0.88 + 0.24 * fine.g);
        if (style < 0.5) {
          c = mix(c, tread * (0.9 + 0.2 * fine.g), worn * 0.55);
          c *= 1.0 - 0.26 * smoothstep(0.17, 0.02, abs(lane - 0.5 + (broad.r - 0.5) * 0.22));
          c = mix(c, tread * 1.2, smoothstep(0.7, 0.8, fine.b) * (1.0 - worn * 0.75) * 0.5);
        } else if (style < 2.5) {                       // laid stone
          vec2 size = style < 1.5 ? vec2(1.15, 2.0) : vec2(0.46, 0.5);
          vec2 g = vec2(x / size.x, s / size.y); g.x += 0.5 * mod(floor(g.y), 2.0); vec2 id = floor(g), f = abs(fract(g) - 0.5);
          vec2 gap = (0.5 - f) * size - (fine.b - 0.5) * 0.05; float w = style < 1.5 ? 0.045 : 0.05;
          float joint = 1.0 - smoothstep(w, w + 0.03 + fs, gap.y) * smoothstep(w, w + 0.03 + fx, gap.x), seen = smoothstep(1.4, 0.3, fs / size.y);
          c *= mix(1.0, 0.78 + 0.44 * cell(id), seen); c = mix(c, c * 0.42, joint * seen * 0.9); c = mix(c, tread, worn * 0.3);
        } else if (style < 3.5) {
          c = mix(c, tread, worn * 0.35); c *= 0.93 + 0.14 * fine.r;
          c *= 1.0 - 0.45 * smoothstep(0.03 + fx, 0.0, abs(fine.r - 0.5) * 0.35 + abs(broad.g - 0.52) * 2.0 - 0.01);   // hairline cracks
        } else {
          vec2 g = vec2(x / 2.3 + 0.5, s / 4.0), f = abs(fract(g) - 0.5); float seam = max(smoothstep(0.49 - fx * 0.4, 0.497, f.x), smoothstep(0.49 - fs * 0.25, 0.497, f.y));
          c *= 0.9 + 0.2 * cell(floor(g)); c = mix(c, tread, worn * 0.3); c *= 1.0 - 0.5 * seam;
        }
        float dx = abs(ax - 1.15), m = 0.0;
        if (marks < 0.5) {
          dx += (fine.b - 0.5) * 0.09; float ds = abs(fract(s / 1.6) - 0.5) * 1.6 + (fine.r - 0.5) * 0.3 + (broad.g - 0.5) * 0.12;
          m = (1.0 - smoothstep(0.085 - fx, 0.085 + fx, dx)) * (1.0 - smoothstep(0.46 - fs, 0.46 + fs, ds));
          c *= 1.0 - 0.35 * (1.0 - smoothstep(0.1, 0.24, dx)) * (1.0 - smoothstep(0.46, 0.66, ds));
          c = mix(c, mark * (0.75 + 0.5 * fine.g), m);
        } else if (marks < 1.5) {
          float ds = abs(fract(s / 6.0) - 0.5) * 6.0;
          m = (1.0 - smoothstep(0.07 - fx, 0.07 + fx, dx)) * (1.0 - smoothstep(1.5 - fs, 1.5 + fs, ds));
          m = max(m, (1.0 - smoothstep(0.06 - fx, 0.06 + fx, abs(ax - 3.62)))); c = mix(c, mark, m * (0.72 + 0.28 * smoothstep(0.25, 0.4, fine.g)));
        } else if (marks < 2.5) {
          m = 1.0 - smoothstep(0.035 - fx * 0.5, 0.035 + fx, dx); m = max(m, 1.0 - smoothstep(0.05 - fx * 0.5, 0.05 + fx, abs(ax - 3.75)));
          float pulse = 0.55 + 0.45 * smoothstep(0.6, 1.0, fract(s / 24.0)); lit += mark * (m * pulse + 0.10 * smoothstep(0.5, 0.0, min(dx, abs(ax - 3.75)))) * road * glowPower;
          c = mix(c, mark * 0.4, m);
        }
        c *= 1.0 - 0.28 * smoothstep(3.3, 4.0, ax) * rough;
        land = mix(land, berm * (0.85 + 0.3 * fine.g), (1.0 - smoothstep(4.25 + verge, 5.1 + verge * 1.02, edge)) * (rough > 0.5 ? 0.6 : 1.0));
        vec3 close = texture2D(grain, vec2(x / 1.5, s / 1.5)).rgb; float nearby = 1.0 - smoothstep(0.02, 0.16, fs);        // grit and clods up close
        relief = (fine.g * 0.35 + fine.b * 0.3 + close.r * 0.35 + close.b * 0.3) * nearby; float grit = (close.b * 0.5 + close.g * 0.5 - 0.5) * nearby;
        c *= 1.0 + grit * (style > 2.5 ? 0.16 : 0.42); land *= 1.0 + grit * 0.5;
        polish = road * (style < 0.5 ? 0.10 : style < 2.5 ? 0.28 : 0.55 + 0.45 * smoothstep(0.45, 0.7, broad.r)) * (0.75 + 0.5 * fine.r);
        relief *= mix(1.0, style > 2.5 ? 0.25 : 0.8, road);
        diffuseColor.rgb = mix(land, c, road);
      }`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += lit;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = bumped(normal, relief, 0.055);')
      .replace('#include <opaque_fragment>', `{ vec3 toEye = normalize(vViewPosition), r = reflect(-toEye, normal), up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        float graze = 0.05 + 0.95 * pow(1.0 - saturate(dot(normal, toEye)), 4.0), h = saturate(dot(r, up));
        vec3 seen = mix(fogColor + airGlow * pow(max(dot(r, airSun), 0.0), 10.0) * 0.8, skyTop, smoothstep(0.0, 0.45, h));      // the sky, mirrored in the road
        outgoingLight = mix(outgoingLight, seen, graze * polish * shine);
        outgoingLight += reflectedLight.directDiffuse * pow(max(dot(r, airSun), 0.0), 60.0) * polish * 3.0; }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'ground3';
  bend(m); m.userData.u = u; return m;
}

const skyShader = {
  vertexShader: `varying vec3 vDir;
    void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }`,
  fragmentShader: `
    #include <common>
    uniform vec3 top, mid, glow, discDir, cloudCol, fogColor; uniform sampler2D grain;
    uniform float clouds, stars, moon, discSize, time, drift; uniform vec4 disc2; uniform vec3 disc2Col;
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
      if (disc2.w > 0.0) {                      // a second moon or planet, w = angular radius
        float a2 = acos(clamp(dot(d, disc2.xyz), -1.0, 1.0)), in2 = smoothstep(disc2.w, disc2.w - 0.003, a2);
        vec3 r2 = normalize(cross(disc2.xyz, vec3(0.0, 1.0, 0.0))), u2 = cross(r2, disc2.xyz);
        vec2 p2 = vec2(dot(d, r2), dot(d, u2)) / disc2.w;
        float lit2 = 0.2 + 0.8 * smoothstep(-0.7, 0.7, p2.x * 0.7 + p2.y * 0.6);
        c = mix(c, disc2Col * lit2 * (0.8 + 0.4 * texture2D(grain, p2 * vec2(0.12, 0.35) + 0.2).r), in2 * 0.85 * smoothstep(0.0, 0.12, d.y));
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


// ---------------------------------------------------------------- models
/** makes one GLB mesh ready for instancing: transform baked in, 4-part colour, size noted */
export function prepare(mesh) {
  mesh.updateMatrixWorld(true);
  const src = mesh.geometry, g = new THREE.BufferGeometry(), n = src.attributes.position.count, col = src.attributes.color, c = new Float32Array(n * 4).fill(1);
  if (col) for (let i = 0; i < n; i++) { c[i * 4] = col.getX(i); c[i * 4 + 1] = col.getY(i); c[i * 4 + 2] = col.getZ(i); if (col.itemSize === 4) c[i * 4 + 3] = col.getW(i); }
  g.setAttribute('position', src.attributes.position.clone()); g.setAttribute('normal', src.attributes.normal.clone()); g.setAttribute('color', new THREE.BufferAttribute(c, 4));
  if (src.index) g.setIndex(src.index.clone());
  g.applyMatrix4(mesh.matrixWorld); const p = g.attributes.position; let r = 0, low = 1e9, high = -1e9, base = 0;
  for (let i = 0; i < n; i++) { r = Math.max(r, Math.hypot(p.getX(i), p.getZ(i))); low = Math.min(low, p.getY(i)); high = Math.max(high, p.getY(i)); }
  for (let i = 0; i < n; i++) if (p.getY(i) < low + (high - low) * .12) base = Math.max(base, Math.hypot(p.getX(i), p.getZ(i)));
  g.computeBoundingBox(); Object.assign(g.userData, { radius: r, base, half: [Math.max(-g.boundingBox.min.x, g.boundingBox.max.x), Math.max(-g.boundingBox.min.z, g.boundingBox.max.z)] }); return g;
}
function pebbleGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 0), n = g.attributes.position.count; g.deleteAttribute('uv');
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4).fill(1), 4)); g.userData = { radius: 1, base: 1, half: [1, 1] }; return g;
}
const windUniform = { value: 0 };
function tuftGeometry() {                      // five bent blades
  const pos = [], nor = [], index = [];
  for (let b = 0; b < 5; b++) {
    const a = b * 2.4, r = .05 + b * .022, cx = Math.cos(a) * r, cz = Math.sin(a) * r, dx = Math.cos(a + 1.3), dz = Math.sin(a + 1.3), lean = .16 + b * .06, h = 1 - b * .1, o = pos.length / 3;
    for (const [w, y] of [[.045, 0], [.036, .5], [0, 1]]) for (const s of w ? [-1, 1] : [0]) { pos.push(cx + dx * w * s + Math.cos(a) * lean * y * y, y * h, cz + dz * w * s + Math.sin(a) * lean * y * y); nor.push(Math.cos(a) * .3, 1, Math.sin(a) * .3); }
    index.push(o, o + 1, o + 3, o, o + 3, o + 2, o + 2, o + 3, o + 4);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(index); return g;
}
function lawnMaterial() {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    sh.uniforms.wind = windUniform;
    sh.vertexShader = 'attribute vec4 spot, look; uniform float wind; varying vec3 vTone;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
      float cs = cos(spot.w), sn = sin(spot.w), gone = 1.0 - smoothstep(40.0, 58.0, -(modelMatrix * vec4(0.0, 0.0, spot.z, 1.0)).z);
      vec3 transformed = vec3(position.x * cs - position.z * sn, position.y, position.x * sn + position.z * cs) * vec3(look.w * 1.6, look.w * gone, look.w * 1.6);
      float gust = sin(wind * 2.1 + spot.x * 0.5 + spot.z * 0.35) * 0.6 + sin(wind * 5.3 + spot.w * 6.0) * 0.25; transformed.xz += vec2(0.55, 0.2) * gust * position.y * position.y * look.w * 0.5;
      transformed += spot.xyz; vTone = look.rgb * (0.38 + 0.8 * position.y);`);
    sh.fragmentShader = 'varying vec3 vTone;\n' + sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= vTone;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);')
      .replace('#include <opaque_fragment>', 'outgoingLight += vTone * airGlow * (0.05 + 0.7 * pow(max(dot(normalize(-vViewPosition), airSun), 0.0), 4.0));\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'lawn'; return bend(m);
}
const COLOURS = ['top', 'mid', 'hor', 'glow', 'sun', 'sky', 'gnd', 'cloud', 'disc2Col'];
const SKY = { cloud: '#ffffff', clouds: .7, stars: 0, moon: 0, discSize: 1, sunI: 3, hemiI: 1.3, haze: .42, glowPower: 1, disc2: null, disc2Col: '#ffffff' };

export function makeWorld(scene, renderer, eras /* [{ def, models: {name: Mesh} }] */, { lite = false } = {}) {
  const tex = noiseTexture(), fog = scene.fog = new THREE.Fog('#ffcf96', 40, 225), ground = groundMaterial(tex), solid = makeSolid(), cloth = makeCloth(), pebble = pebbleGeometry(), tuft = tuftGeometry(), lawnMat = lawnMaterial();

  detailUniforms.grain.value = tex;
  const sun = new THREE.DirectionalLight('#fff', 3), hemi = new THREE.HemisphereLight('#fff', '#a75', 1.2);
  sun.castShadow = true; const size = lite ? 1024 : 2048; sun.shadow.mapSize.set(size, size);
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .035; sun.shadow.radius = 1.6;
  sun.shadow.camera.up.set(0, 0, 1);            // the scroll then moves along one shadow axis only
  scene.add(sun, sun.target, hemi);

  const colour = () => ({ value: new THREE.Color() });
  const skyU = { top: colour(), mid: colour(), glow: colour(), discDir: { value: new THREE.Vector3() }, cloudCol: colour(), grain: { value: tex }, clouds: { value: 1 }, stars: { value: 0 }, moon: { value: 0 }, discSize: { value: 1 },
    time: { value: 0 }, drift: { value: 0 }, disc2: { value: new THREE.Vector4() }, disc2Col: colour(), fogColor: colour(), fogNear: { value: 0 }, fogFar: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ ...skyShader, uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: true }));
  sky.frustumCulled = false; sky.renderOrder = 1; scene.add(sky);   // after the solids, so covered sky costs nothing

  // far silhouettes: never bent, hazed by hand
  const haze = { value: .5 }, farMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  farMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, airUniforms, { haze, glowPower: glowUniform });
    sh.vertexShader = 'attribute float layer; varying float vLayer, vUp;\n' + sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvLayer = layer; vUp = (modelMatrix * vec4(transformed, 1.0)).y;');
    sh.fragmentShader = 'uniform vec3 airSun, airGlow; uniform float haze, glowPower; varying float vLayer, vUp;\n' + sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * (1.0 - vColor.a) * glowPower;')
      .replace('#include <fog_fragment>', 'float into = max(dot(normalize(-vViewPosition), airSun), 0.0); gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor + airGlow * (pow(into, 8.0) * 0.12 + pow(into, 40.0) * 0.1), clamp(haze + vLayer + 0.55 * (1.0 - smoothstep(-6.0, 34.0, vUp)), 0.0, 1.0));');
  };
  farMat.customProgramCacheKey = () => 'far3';

  const half = [0, 1.3, 2.6, 3.9, 4.6, 5.4, 6.4, 7.6, 9, 10.6, 12.4, 14.5, 17, 20, 23.5, 27.5, 32, 37, 43, 50, 58, 68, 80, 95, 115, 145, 190, 260];
  const XS = [...half.slice(1).reverse().map(v => -v), ...half], RUN = lite ? 16 : 24;
  const pad = g => { g.computeBoundingSphere(); g.boundingSphere.radius += 30; return g; };     // bent vertices stray from their boxes
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), white = new THREE.Color('#fff');

  function makeEra({ def, models: raw }) {
    const group = new THREE.Group(); group.visible = false; scene.add(group);
    const models = { pebble }; for (const [n, mesh] of Object.entries(raw)) if (mesh?.geometry) models[n] = prepare(mesh);
    const land = def.land, height = (x, s) => Math.abs(x) <= 5.4 ? 0 : land.height(x, s, noise), tint = land.tint.map(c => new THREE.Color(c));
    const keys = def.sky.map(k => { const o = { ...SKY, ...k }; for (const c of COLOURS) o[c] = new THREE.Color(o[c]); return o; });
    const road = Object.fromEntries(['a', 'b', 'tread', 'mark', 'berm'].map(k => [k, new THREE.Color(land.road[k])]));

    // ---- ground
    const step = CHUNK / RUN, nx = XS.length, floors = [];
    const grid = new Float32Array(nx * RUN * COUNT); for (let j = 0; j < RUN * COUNT; j++) for (let i = 0; i < nx; i++) grid[j * nx + i] = height(XS[i], j * step);
    const at = (i, j) => grid[mod(j, RUN * COUNT) * nx + Math.min(nx - 1, Math.max(0, i))];
    const v = new THREE.Vector3(), c = new THREE.Color();
    for (let k = 0; k < COUNT; k++) {
      const n = nx * (RUN + 1), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), course = new Float32Array(n * 2), index = [];
      for (let j = 0; j <= RUN; j++) for (let i = 0; i < nx; i++) {
        const o = j * nx + i, x = XS[i], J = k * RUN + j, s = k * CHUNK + j * step, y = at(i, J);
        pos.set([x, y, -j * step], o * 3); course.set([x, s], o * 2);
        const x0 = XS[Math.max(0, i - 1)], x1 = XS[Math.min(nx - 1, i + 1)];
        v.set(-(at(i + 1, J) - at(i - 1, J)) / (x1 - x0), 1, (at(i, J + 1) - at(i, J - 1)) / (2 * step)).normalize().toArray(nor, o * 3);
        c.copy(tint[0]).lerp(tint[1], smooth(.35, .65, noise(x, s, 24, 4))).lerp(tint[2], smooth(.55, .8, noise(x, s, 40, 5)) * .8).lerp(tint[3], smooth(.8, 3.5, y) * .7);
        c.multiplyScalar(.9 + .1 * smooth(-.3, .8, y)).toArray(col, o * 3);
      }
      for (let j = 0; j < RUN; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, d = a + nx, f = d + 1; index.push(a, b, f, a, f, d); }
      const g = new THREE.BufferGeometry(); g.setIndex(index);
      for (const [name, data, w] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['course', course, 2]]) g.setAttribute(name, new THREE.BufferAttribute(data, w));
      const floor = new THREE.Mesh(pad(g), ground); floor.receiveShadow = true; group.add(floor); floors.push(floor);
    }
    // the ground as drawn: the triangles of the grid, not the smooth function behind them
    function groundY(x, s) {
      let i = 0; while (i < nx - 2 && XS[i + 1] < x) i++;
      const j = Math.floor(s / step), u = clamp01((x - XS[i]) / (XS[i + 1] - XS[i])), w = s / step - j, a = at(i, j), f = at(i + 1, j + 1);
      return u > w ? a + (at(i + 1, j) - a) * u + (f - at(i + 1, j)) * w : a + (f - at(i, j + 1)) * u + (at(i, j + 1) - a) * w;
    }

    // ---- grass: thousands of blades that lean with the wind, one patch per chunk, drawn only near by
    const lawns = [];
    if (land.grass && !lite) for (let k = 0; k < COUNT; k++) {
      const G = land.grass, r = rng(k * 6151 + 5), n = Math.round(G.count ?? 2600), spot = new Float32Array(n * 4), look = new Float32Array(n * 4), hue = G.colours.map(x => new THREE.Color(x)); let m = 0;
      for (let i = 0; i < n; i++) {
        const side = r() < .5 ? -1 : 1, x = side * ((G.from ?? 4.5) + r() ** 1.7 * (G.wide ?? 9)), along = r() * CHUNK, s = k * CHUNK + along;
        if (noise(x, s, 5, 11) < (G.bare ?? .3)) continue;                       // it grows in patches
        const tall = (.6 + r() * .8) * (G.tall ?? .32) * smooth(4.2, 6.2, Math.abs(x) + .6); c.copy(hue[Math.floor(r() * hue.length)]).multiplyScalar(.75 + r() * .5);
        spot.set([x, groundY(x, s) - .02, -along, r() * TAU], m * 4); look.set([c.r, c.g, c.b, tall], m * 4); m++;
      }
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', tuft.attributes.position); g.setAttribute('normal', tuft.attributes.normal); g.setIndex(tuft.index);
      g.setAttribute('spot', new THREE.InstancedBufferAttribute(spot.slice(0, m * 4), 4)); g.setAttribute('look', new THREE.InstancedBufferAttribute(look.slice(0, m * 4), 4)); g.instanceCount = m;
      const lawn = new THREE.Mesh(g, lawnMat); lawn.receiveShadow = true; lawn.frustumCulled = false; group.add(lawn); lawns.push(lawn);
    }

    // ---- far ring
    const far = new THREE.Group(); group.add(far);
    {
      const list = [];
      for (const [name, az, r, k, extra = 0, up = -5] of def.far ?? []) {
        const src = models[name]; if (!src) continue; const a = az * Math.PI / 180, g = src.index ? src.toNonIndexed() : src.clone();
        g.scale(k, k, k); g.rotateY(-a); g.translate(Math.sin(a) * r, up, -Math.cos(a) * r);
        g.setAttribute('layer', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(extra), 1)); list.push(g);
      }
      if (list.length) { const m = new THREE.Mesh(mergeGeometries(list), farMat); m.frustumCulled = false; far.add(m); list.forEach(g => g.dispose()); }
    }

    // ---- scenery: lists of placed copies, drawn as instances
    const sets = new Map();                         // name -> { items, near, away }
    function place(seed) {
      const spots = new Map();
      for (let k = 0; k < COUNT; k++) {
        const r = rng(seed * 7919 + k * 104729 + 17), placed = [], rand = (a, b) => a + r() * (b - a), side = () => (r() < .5 ? -1 : 1);
        function put(name, x, along, scale = 1, yaw = 0, { sink = .05, tilt = 0, sy = 1, y, tint: t } = {}) {
          const geo = models[name]; if (!geo) return; const s = k * CHUNK + along;
          if (y === undefined) { y = groundY(x, s); const foot = geo.userData.base * scale; for (let i = 0; i < 8; i++) y = Math.min(y, groundY(x + Math.cos(i * TAU / 8) * foot, s + Math.sin(i * TAU / 8) * foot)); }
          q.setFromEuler(e.set(rand(-tilt, tilt), yaw, rand(-tilt, tilt)));
          m4.compose(p.set(x, y - sink * scale, 0), q, sc.set(scale, scale * sy, scale));
          (spots.get(name) ?? spots.set(name, []).get(name)).push({ s: mod(s, PERIOD), m: m4.elements.slice(), c: new THREE.Color(Array.isArray(t) ? t[Math.floor(r() * t.length)] : t ?? white) });
        }
        function scatter(names, count, [x0, x1], [s0, s1], { big = false, ...opt } = {}) {
          const num = Math.floor(count * (lite ? .6 : 1) + r());
          for (let i = 0; i < num; i++) { const name = Array.isArray(names) ? names[Math.floor(r() * names.length)] : names, geo = models[name]; if (!geo) continue;
            for (let attempt = 0; attempt < 6; attempt++) {
              const scale = rand(s0, s1), rad = geo.userData.radius * scale, x = side() * (Math.max(x0, 5.3 + rad) + r() * r() * (x1 - x0)), along = rand(0, CHUNK);
              if (placed.some(o => Math.hypot(o.x - x, o.z - along) < (o.r + rad) * .8)) continue;
              if (big) placed.push({ x, z: along, r: rad }); put(name, x, along, scale, opt.yaw ?? rand(0, TAU), opt); break;
            } }
        }
        function landmark(name, x, along, scale, yaw, opt) {
          const geo = models[name]; if (!geo) return; const safe = Math.sign(x) * Math.max(Math.abs(x), 5.4 + geo.userData.radius * scale);
          placed.push({ x: safe, z: along, r: geo.userData.radius * scale }); put(name, safe, along, scale, yaw, opt);
        }
        def.layout(k, { rand, side, put, scatter, landmark, models, lite, block: (x, z, r) => placed.push({ x, z, r }) });
        if (land.pebbles) for (let i = 0, n = lite ? 22 : 46; i < n; i++) { const scale = r() < .12 ? rand(.12, .22) : rand(.035, .1);
          put('pebble', side() * (rand(3.98, 4.15) + r() * r() * 1.5 + scale), rand(0, CHUNK), scale, rand(0, TAU), { sink: .2, sy: .65, tilt: .5, tint: land.pebbles }); }
      }
      for (const [name, items] of spots) {
        let set = sets.get(name);
        if (!set || set.room < items.length) {
          if (set) { group.remove(set.near, set.away); set.near.dispose(); set.away.dispose(); }
          const room = Math.ceil(items.length * 1.3) + 4, make = cast => { const im = new THREE.InstancedMesh(models[name], solid, room); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            im.setColorAt(0, white); im.instanceColor.setUsage(THREE.DynamicDrawUsage); im.castShadow = cast; im.receiveShadow = cast; im.frustumCulled = false; im.count = 0; group.add(im); return im; };
          sets.set(name, set = { room, near: make(name !== 'pebble'), away: make(false), pad: models[name].userData.radius * 2 });
        }
        set.items = items;
      }
      for (const [name, set] of sets) if (!spots.has(name)) set.items = [];
    }
    place(1);
    function scroll(dist) {
      floors.forEach((f, k) => { const ahead = mod(k * CHUNK - dist + 160, PERIOD) - 160; f.position.z = -ahead; f.visible = ahead < 235 && ahead > -CHUNK - 14; });
      lawns.forEach((f, k) => { const ahead = mod(k * CHUNK - dist + 160, PERIOD) - 160; f.position.z = -ahead; f.visible = grassOn && ahead < 62 && ahead > -CHUNK - 8; });
      for (const set of sets.values()) {
        let a = 0, b = 0; const A = set.near.instanceMatrix.array, B = set.away.instanceMatrix.array, CA = set.near.instanceColor.array, CB = set.away.instanceColor.array;
        for (const it of set.items) {
          const ahead = mod(it.s - dist + 160, PERIOD) - 160; if (ahead > 236 || ahead < -32) continue;
          const near = ahead < 72, to = near ? A : B, cols = near ? CA : CB, o = near ? a++ : b++; to.set(it.m, o * 16); to[o * 16 + 14] = -ahead; cols[o * 3] = it.c.r; cols[o * 3 + 1] = it.c.g; cols[o * 3 + 2] = it.c.b;
        }
        for (const [im, n] of [[set.near, a], [set.away, b]]) { im.count = n; im.visible = n > 0; if (!n) continue;
          for (const [attr, w] of [[im.instanceMatrix, 16], [im.instanceColor, 3]]) { attr.clearUpdateRanges(); attr.addUpdateRange(0, n * w); attr.needsUpdate = true; } }
      }
    }
    const extra = def.extra?.({ THREE, group, far, models, solid: cloth, bend, makeSolid: makeCloth, scene, lite, PERIOD });
    return { def, group, far, keys, road, place, scroll, extra };
  }
  let grassOn = true;
  const built = []; eras.forEach((e, i) => { if (e) built[i] = makeEra(e); });          // the others come later, through add()

  // ------------------------------------------------ per frame
  const now = { disc: new THREE.Vector3(), light: new THREE.Vector3() }, A = new THREE.Vector3(), B = new THREE.Vector3();
  const corner = new THREE.Vector3(), centre = new THREE.Vector3(0, 0, -27), inv = new THREE.Matrix4(), UP = new THREE.Vector3(0, 0, 1);
  let time = 0, on = null;
  function paint(E, w) {
    const [a, b = a] = E.keys, mixC = (out, key) => out.copy(a[key]).lerp(b[key], w), num = key => lerp(a[key], b[key], w);
    mixC(skyU.top.value, 'top'); mixC(skyU.mid.value, 'mid'); mixC(fog.color, 'hor'); mixC(skyU.glow.value, 'glow'); mixC(skyU.cloudCol.value, 'cloud'); mixC(skyU.disc2Col.value, 'disc2Col');
    mixC(sun.color, 'sun'); mixC(hemi.color, 'sky'); mixC(hemi.groundColor, 'gnd'); hemi.intensity = num('hemiI'); sun.intensity = num('sunI');
    skyU.clouds.value = num('clouds'); skyU.stars.value = num('stars'); skyU.moon.value = a.moon; skyU.discSize.value = num('discSize'); haze.value = num('haze'); glowUniform.value = num('glowPower');
    now.disc.copy(dirFrom(a.disc, A)).lerp(dirFrom(b.disc, B), w).normalize(); skyU.discDir.value.copy(now.disc);
    now.light.copy(dirFrom(a.light, A)).lerp(dirFrom(b.light, B), w).normalize();
    if (a.disc2) { dirFrom(a.disc2, A); skyU.disc2.value.set(A.x, A.y, A.z, a.disc2[2]); } else skyU.disc2.value.set(0, 1, 0, 0);
  }
  function aimShadow(dist) {
    const cam = sun.shadow.camera; sun.position.copy(centre).addScaledVector(now.light, 90); sun.target.position.copy(centre); inv.lookAt(sun.position, centre, UP).invert();
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < 8; i++) { corner.set(i & 1 ? 11 : -11, i & 2 ? 6 : 0, i & 4 ? 7 : -60).sub(sun.position).applyMatrix4(inv);
      x0 = Math.min(x0, corner.x); x1 = Math.max(x1, corner.x); y0 = Math.min(y0, corner.y); y1 = Math.max(y1, corner.y); z0 = Math.min(z0, corner.z); z1 = Math.max(z1, corner.z); }
    cam.left = x0 - 1; cam.right = x1 + 1; cam.bottom = y0 - 1; cam.top = y1 + 1; cam.near = Math.max(1, -z1 - 30); cam.far = -z0 + 5; cam.updateProjectionMatrix();
    // ride along with the ground, one texel at a time, so shadow edges do not swim
    const upZ = Math.abs(corner.set(0, 0, 1).transformDirection(inv).y), step = (cam.top - cam.bottom) / size / Math.max(upZ, .2), shift = mod(dist, step);
    sun.position.z += shift; sun.target.position.z += shift;
  }
  function setEra(i) {
    const E = built[i]; if (E === on) return; if (on) on.group.visible = false; on = E; E.group.visible = true;
    const u = ground.userData.u, r = E.def.land.road; u.roadA.value.copy(E.road.a); u.roadB.value.copy(E.road.b); u.tread.value.copy(E.road.tread); u.mark.value.copy(E.road.mark); u.berm.value.copy(E.road.berm);
    u.style.value = r.style; u.marks.value = r.marks; u.ripple.value = E.def.land.ripple ?? 0; u.verge.value = r.verge ?? 0; u.shine.value = r.shine ?? 1; [fog.near, fog.far] = E.def.fog ?? [40, 225];
  }
  /** u: 0..1 progress through the era, moves its sky from the first key to the second */
  function update(dist, u, dt = 0, playerX = 0) {
    time += dt; paint(on, u); aimShadow(dist);
    windUniform.value = time; detailUniforms.travel.value = mod(dist, PERIOD); ground.userData.u.skyTop.value.copy(skyU.mid.value).lerp(skyU.top.value, .5);
    skyU.time.value = time; skyU.drift.value = mod(time * .0016 + dist * .00002, 5);
    bendUniforms.bendX.value = .00034 * Math.sin(dist / 190) * smooth(30, 200, dist);
    on.scroll(dist); on.far.position.set(playerX * .5, 0, 45 * (1 - Math.cos(dist / 700))); on.far.rotation.y = .05 * Math.sin(dist / 900);
    on.extra?.({ time, dt, dist, u, playerX });
  }
  /** once the camera stands: where the light in the air comes from, as seen */
  function air(camera) { airUniforms.airSun.value.copy(now.disc).transformDirection(camera.matrixWorldInverse); airUniforms.airGlow.value.copy(skyU.glow.value).multiplyScalar(1 - .7 * skyU.moon.value); }
  setEra(0); update(0, 0);
  return { update, setEra, air, get wet() { return on.def.land.road.wet ?? 0; }, get puddles() { return on.def.land.road.puddles ?? 1; }, get rays() { return (1 - skyU.moon.value) * smooth(-.03, .06, now.disc.y); }, grass(on) { grassOn = on; }, disc: now.disc, sun, hemi, fog, skyU, solid, get count() { return built.length; }, setSeed(seed) { seed = Math.floor(seed) | 0; for (const E of built) E.place(seed); },
    /** builds one more era; takes 50 to 100 ms or more, so never during a run */
    add(i, era) { built[i] = makeEra(era); } };
}
