// What a real camera and wet streets add, worked out from the finished picture and its depth, at half size:
// soft shadow where things meet, sun rays past whatever stands before the sun, and the street mirrored in a wet road.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { airUniforms, bendUniforms, detailUniforms } from './world.js';

const VERTEX = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const COMMON = `varying vec2 u; uniform sampler2D depth; uniform vec2 slope, clip, cell;
  float away(vec2 p){ float d = texture2D(depth, p).r; return clip.x * clip.y / (clip.y - d * (clip.y - clip.x)); }       // metres from the camera
  vec3 place(vec2 p, float z){ return vec3((p * 2.0 - 1.0) * slope * z, -z); }
  float dither(vec2 p){ return fract(52.9829189 * fract(dot(floor(p), vec2(0.06711056, 0.00583715)))); }\n`;
const SHADE = COMMON + `uniform vec3 sunAt; uniform float aspect;
  void main(){
    float z = away(u), j = dither(gl_FragCoord.xy), open = 1.0;
    if (z < 60.0) {
      vec3 p = place(u, z); vec2 dx = vec2(cell.x, 0.0), dy = vec2(0.0, cell.y);
      vec3 r = place(u + dx, away(u + dx)) - p, l = p - place(u - dx, away(u - dx)), t = place(u + dy, away(u + dy)) - p, b = p - place(u - dy, away(u - dy));
      vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
      float reach = 0.75, wide = min(reach / (z * slope.y * 2.0), 0.16), dark = 0.0, turn = j * 6.2831853;
      for (int i = 0; i < 10; i++) {
        float k = (float(i) + 0.5 + j * 0.5) / 10.5, a = turn + float(i) * 2.3999632; vec2 q = u + vec2(cos(a) / aspect, sin(a)) * wide * k;
        vec3 v = place(q, away(q)) - p; float vv = dot(v, v);
        dark += max(dot(v, n) - 0.012 * z * 0.35 - 0.012, 0.0) / (vv + 0.03) * max(1.0 - vv / (reach * reach * 1.6), 0.0);
      }
      open = mix(clamp(1.0 - dark * 0.2, 0.25, 1.0), 1.0, smoothstep(30.0, 60.0, z));
    }
    float rays = 0.0;
    if (sunAt.z > 0.001) {
      vec2 way = sunAt.xy - u; float len = length(way * vec2(aspect, 1.0)); vec2 go = way * min(1.0, 0.75 / max(len, 0.001));
      for (int i = 0; i < 20; i++) { vec2 q = u + go * (float(i) + j) / 20.0; float d = length((sunAt.xy - q) * vec2(aspect, 1.0));
        if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) rays += step(0.99999, texture2D(depth, q).r) * exp(-d * d * 9.0); }
      rays *= sunAt.z / 20.0 * (1.0 - smoothstep(0.35, 1.15, len)) * (0.25 + 0.75 * smoothstep(5.0, 70.0, z));          // little air in front of what is near
    }
    gl_FragColor = vec4(open, rays, z, 1.0);
  }`;
const SMOOTH = `varying vec2 u; uniform sampler2D from; uniform vec2 cell;
  void main(){ vec4 c = texture2D(from, u); float sum = 0.0, w = 0.0, rays = 0.0;
    for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { vec3 s = texture2D(from, u + (vec2(float(x), float(y)) - 1.5) * cell).rgb; float k = max(0.0, 1.0 - abs(s.b - c.b) / (0.12 + c.b * 0.035)) + 0.0001; sum += s.r * k; w += k; rays += s.g; }
    gl_FragColor = vec4(sum / w, rays / 16.0, 0.0, 1.0); }`;
// the road is flat at height 0 and 8 m wide, so its pixels are known by where they stand, once the bend is undone
const MIRROR = COMMON + `uniform sampler2D scene, grain; uniform mat4 eye, eyeBack; uniform float bendX, bendY, travel, wet, puddles; uniform vec3 low, high;
  vec3 seenAt(vec3 world){ vec3 v = (eyeBack * vec4(world, 1.0)).xyz; float f = max(-v.z - 14.0, 0.0); v.xy -= vec2(bendX, bendY) * f * f; return vec3(v.xy / (slope * -v.z) * 0.5 + 0.5, -v.z); }
  void main(){
    gl_FragColor = vec4(0.0); float z = away(u); if (z > 90.0) return;
    vec3 p = place(u, z); float f = max(z - 14.0, 0.0); p.xy += vec2(bendX, bendY) * f * f; vec3 w = (eye * vec4(p, 1.0)).xyz;
    float road = (1.0 - smoothstep(3.7, 3.95, abs(w.x))) * (1.0 - smoothstep(0.02, 0.05 + z * 0.002, abs(w.y))); if (road < 0.01) return;
    vec2 at = vec2(w.x, w.z - travel); vec3 broad = texture2D(grain, at / 15.0).rgb, fine = texture2D(grain, at / 3.0).rgb;
    float pool = mix(1.0, smoothstep(0.47, 0.6, broad.g * 0.75 + fine.r * 0.25), puddles);
    vec3 n = normalize(vec3((fine.r - 0.5) * 0.05, 1.0, (fine.b - 0.5) * 0.07)), go = normalize(w - eye[3].xyz); float facing = max(-dot(go, n), 0.0); vec3 r = reflect(go, n); r.y = abs(r.y);
    float amount = road * pool * wet * (0.12 + 0.88 * pow(1.0 - facing, 3.0)) * (1.0 - smoothstep(55.0, 90.0, z)); if (amount < 0.01) return;
    float t = 0.12, last = 0.0, j = dither(gl_FragCoord.xy); vec3 s; bool hit = false;
    for (int i = 0; i < 20; i++) {
      float d = t * (0.95 + 0.1 * j); s = seenAt(w + r * d); if (s.z < 0.2 || s.x < 0.0 || s.x > 1.0 || s.y > 1.0) break;
      float gap = s.z - away(s.xy); if (gap > 0.02 && gap < 0.5 + (d - last) * 1.6) { hit = true; t = d; break; }
      last = d; t *= 1.36;
    }
    vec3 sky = mix(low, high, smoothstep(0.0, 0.5, r.y));
    if (!hit) { gl_FragColor = vec4(sky * amount, amount); return; }
    float a = last, b = t; for (int i = 0; i < 4; i++) { float m = (a + b) * 0.5; s = seenAt(w + r * m); if (s.z > away(s.xy) + 0.01) b = m; else a = m; }
    vec2 rim = smoothstep(vec2(0.0), vec2(0.06), s.xy) * smoothstep(vec2(0.0), vec2(0.06), 1.0 - s.xy);
    gl_FragColor = vec4(mix(sky, min(texture2D(scene, s.xy).rgb, vec3(6.0)), rim.x * rim.y) * amount, amount);
  }`;

export class LensPass extends Pass {
  constructor(camera) {
    super(); this.needsSwap = false; this.camera = camera; this.wet = 0; this.puddles = 1; this.full = true;
    const target = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.raw = target(); this.soft = target(); this.mirror = target();
    const shared = { depth: { value: null }, slope: { value: new THREE.Vector2() }, clip: { value: new THREE.Vector2() }, cell: { value: new THREE.Vector2() } };
    this.shared = shared; const make = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    this.shade = make(SHADE, { ...shared, sunAt: { value: new THREE.Vector3() }, aspect: { value: 1 } });
    this.smooth = make(SMOOTH, { from: { value: this.raw.texture }, cell: shared.cell });
    this.wetRoad = make(MIRROR, { ...shared, scene: { value: null }, grain: detailUniforms.grain, travel: detailUniforms.travel, bendX: bendUniforms.bendX, bendY: bendUniforms.bendY, eye: { value: camera.matrixWorld }, eyeBack: { value: camera.matrixWorldInverse }, low: { value: new THREE.Color() }, high: { value: new THREE.Color() }, wet: { value: 0 }, puddles: { value: 1 } });
    this.quad = new FullScreenQuad(this.shade); this.wasWet = true;
  }
  setSize(w, h) { w = Math.max(1, Math.round(w / 2)); h = Math.max(1, Math.round(h / 2)); for (const t of [this.raw, this.soft, this.mirror]) t.setSize(w, h); this.shared.cell.value.set(1 / w, 1 / h); this.shade.uniforms.aspect.value = w / h; }
  draw(renderer, material, target) { this.quad.material = material; renderer.setRenderTarget(target); this.quad.render(renderer); }
  render(renderer, _, picture) {
    const c = this.camera, e = c.projectionMatrix.elements, s = this.shared, sun = airUniforms.airSun.value, at = this.shade.uniforms.sunAt.value;
    s.depth.value = picture.depthTexture; s.slope.value.set(1 / e[0], 1 / e[5]); s.clip.value.set(c.near, c.far);
    const front = Math.max(-sun.z, .001); at.set(sun.x / front * e[0] * .5 + .5, sun.y / front * e[5] * .5 + .5, 0);
    const off = Math.max(Math.abs(at.x - .5), Math.abs(at.y - .5)) - .5; at.z = this.sunUp * Math.min(1, Math.max(0, (-sun.z - .2) * 4)) * Math.min(1, Math.max(0, 1 - off / .35));      // none when the sun is behind or far out of the picture
    this.draw(renderer, this.shade, this.raw); this.draw(renderer, this.smooth, this.soft);
    if (this.wet > 0) { const u = this.wetRoad.uniforms; u.scene.value = picture.texture; u.wet.value = this.wet; u.puddles.value = this.puddles; this.draw(renderer, this.wetRoad, this.mirror); }
  }
  sunUp = 1;
}
