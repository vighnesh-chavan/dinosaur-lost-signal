// Particles, power-up auras and the final picture (glow, speed blur, vignette).
import * as THREE from 'three';
import { LensPass } from './lens.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const rnd = (a = 1, b = 0) => b + Math.random() * (a - b);

export function makeParticles(scene, max = 700) {
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 4), size = new Float32Array(max);
  const vel = new Float32Array(max * 3), life = new Float32Array(max), full = new Float32Array(max).fill(1), grow = new Float32Array(max), base = new Float32Array(max), fall = new Float32Array(max);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('tint', new THREE.BufferAttribute(col, 4)); g.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: 500 } },
    vertexShader: `attribute vec4 tint; attribute float size; varying vec4 c; uniform float px;
      void main(){ c = tint; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = size * px / max(.5, -p.z); }`,
    fragmentShader: `varying vec4 c; void main(){ float r = length(gl_PointCoord - .5) * 2.; float a = c.a * smoothstep(1., .35, r); if (a < .01) discard; gl_FragColor = vec4(c.rgb, a); }` });
  const points = new THREE.Points(g, m); points.frustumCulled = false; points.renderOrder = 5; scene.add(points);
  let next = 0; const tint = new THREE.Color();
  function emit(x, y, z, vx, vy, vz, s, t, color, alpha = 1, growth = 0, gravity = 0) {
    const i = next; next = (next + 1) % max; tint.set(color);
    pos.set([x, y, z], i * 3); vel.set([vx, vy, vz], i * 3); col.set([tint.r, tint.g, tint.b, alpha], i * 4);
    base[i] = alpha; size[i] = s; life[i] = full[i] = t; grow[i] = growth; fall[i] = gravity;
  }
  return {
    points,
    dust(x, y, z, n = 1, power = 1, color = '#d9a468') { for (let i = 0; i < n; i++) emit(x + rnd(.25, -.25), y + .06, z + rnd(.2, -.2), rnd(1.3, -1.3) * power, rnd(1.5, .3) * power, rnd(1, -1), rnd(.42, .16), rnd(.75, .35), color, .42, 1.1); },
    sparkle(x, y, z, color = '#ffd34a', n = 12) { for (let i = 0; i < n; i++) { const a = rnd(6.283), v = rnd(4.5, 1.5); emit(x, y, z, Math.cos(a) * v, Math.sin(a) * v + 1, rnd(1, -3), rnd(.2, .07), rnd(.5, .25), color, 1, -.25, 7); } },
    burst(x, y, z) { this.dust(x, y, z, 34, 2.6); this.sparkle(x, y + 1, z, '#ff7b4a', 22); this.sparkle(x, y + 1, z, '#fff1c4', 16); },
    mote(speed) { emit(rnd(13, -13), rnd(5, .2), rnd(-20, -55), rnd(.6, -.6), rnd(.2, -.1), 0, rnd(.09, .03), 60 / Math.max(8, speed), '#ffe6b0', .5); },
    update(dt, scroll) {
      for (let i = 0; i < max; i++) {
        if (life[i] <= 0) { col[i * 4 + 3] = 0; continue; }
        life[i] -= dt; vel[i * 3 + 1] -= fall[i] * dt;
        for (let k = 0; k < 3; k++) pos[i * 3 + k] += vel[i * 3 + k] * dt;
        pos[i * 3 + 2] += scroll; size[i] = Math.max(.01, size[i] + grow[i] * dt);
        col[i * 4 + 3] = base[i] * Math.min(1, Math.max(0, life[i] / full[i]) * 2);
      }
      for (const k of ['position', 'tint', 'size']) g.attributes[k].needsUpdate = true;
    },
    resize(h, fov) { m.uniforms.px.value = h / (2 * Math.tan(fov * Math.PI / 360)); },
  };
}

export function makeAuras(parent) {
  const bubble = new THREE.Mesh(new THREE.SphereGeometry(1.25, 40, 28), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { t: { value: 0 }, k: { value: 0 } },
    vertexShader: 'varying vec3 n, v, p; void main(){ p = position; n = normalize(normalMatrix * normal); vec4 q = modelViewMatrix * vec4(position, 1.); v = normalize(-q.xyz); gl_Position = projectionMatrix * q; }',
    fragmentShader: 'varying vec3 n, v, p; uniform float t, k; void main(){ float f = pow(1. - abs(dot(n, v)), 2.6); float w = .5 + .5 * sin(p.y * 9. - t * 5.); gl_FragColor = vec4(vec3(.25, .95, .85) * (f * .5 + w * f * .3 + .015) * k, 1.); }' }));
  bubble.position.y = .95; bubble.visible = false; parent.add(bubble);
  const rings = [0, 1, 2].map(() => { const r = new THREE.Mesh(new THREE.TorusGeometry(1, .025, 8, 48), new THREE.MeshBasicMaterial({ color: '#ff6a4a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); r.rotation.x = Math.PI / 2; r.visible = false; parent.add(r); return r; });
  let k = 0;
  return { update(t, dt, power) {
    k += ((power.shield > 0 ? 1 : 0) - k) * Math.min(1, dt * 9); bubble.visible = k > .02; bubble.material.uniforms.t.value = t; bubble.material.uniforms.k.value = k; bubble.scale.setScalar(.8 + .2 * k);
    rings.forEach((r, i) => { const u = (t * .9 + i / 3) % 1, on = power.magnet > 0 && (power.magnet > 2 || Math.sin(t * 18) > 0); r.visible = on; r.scale.setScalar(2.1 - u * 1.6); r.position.y = .3 + u * .9; r.material.opacity = Math.sin(u * Math.PI) * .7; });
  } };
}

export function makePicture(renderer, scene, camera, lite) {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: lite || devicePixelRatio > 1.4 ? 2 : 4 });
  if (!lite) target.depthTexture = new THREE.DepthTexture(1, 1);
  const composer = new EffectComposer(renderer, target); composer.addPass(new RenderPass(scene, camera));
  const lens = lite ? null : new LensPass(camera); if (lens) composer.addPass(lens);
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .28, .6, 1); composer.addPass(bloom);
  const quad = bloom._fsQuad, drawQuad = quad.render.bind(quad); quad.render = r => { if (quad.material !== bloom.blendMaterial) drawQuad(r); };      // the last pass adds the glow, saving a full-size blend and resolve
  const none = new THREE.DataTexture(new Uint8Array([255, 0, 0, 0]), 1, 1); none.needsUpdate = true;
  const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, tGlow: { value: null }, tLens: { value: null }, tMirror: { value: null }, wet: { value: 0 }, rays: { value: new THREE.Color(0) }, cell: { value: new THREE.Vector2() }, seed: { value: 0 }, blur: { value: 0 }, hit: { value: 0 }, flash: { value: 0 }, warp: { value: 0 }, tint: { value: new THREE.Color('#fff') }, aspect: { value: 1 } },
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 u; uniform sampler2D tDiffuse, tGlow, tLens, tMirror; uniform float blur, hit, aspect, flash, warp, wet, seed; uniform vec3 tint, rays; uniform vec2 cell;
      void main(){ vec2 d = u - vec2(.5, .52); float r = length(d * vec2(aspect, 1.)); vec2 v = u;
        if (warp > .001) { float w = warp * exp(-r * 2.2) * 1.6, cs = cos(w), sn = sin(w); d *= vec2(aspect, 1.); d = mat2(cs, -sn, sn, cs) * d * (1. - warp * .22); d /= vec2(aspect, 1.); v = d + vec2(.5, .52); }
        float a = blur * smoothstep(.32, 1., r); vec3 c = vec3(0.);
        float j = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))));        // jitter hides the separate samples
        for (int i = 0; i < 6; i++) c += min(texture2D(tDiffuse, v - d * a * (float(i) + j) / 6.).rgb, vec3(10.));
        c /= 6.;
        vec3 round4 = min(texture2D(tDiffuse, v + vec2(cell.x, 0.)).rgb, vec3(10.)) + min(texture2D(tDiffuse, v - vec2(cell.x, 0.)).rgb, vec3(10.)) + min(texture2D(tDiffuse, v + vec2(0., cell.y)).rgb, vec3(10.)) + min(texture2D(tDiffuse, v - vec2(0., cell.y)).rgb, vec3(10.));
        c = max(c + clamp((c - round4 * .25) * .35, -.12 * c, .12 * c + .01) * (1. - smoothstep(0., .02, a)), 0.);        // crisp, but not in the speed blur
        vec2 lens = texture2D(tLens, v).rg; float bright = dot(c, vec3(.3, .5, .2));
        if (wet > 0.) { vec4 m = vec4(0.); for (int i = -3; i <= 3; i++) m += texture2D(tMirror, v + vec2(cell.x * (mod(float(i + 3), 2.) * 3. - 1.5), cell.y * float(i) * 2.6)); m /= 7.; c = c * (1. - .75 * m.a) + m.rgb; }
        c *= mix(mix(vec3(.05, .03, .06), vec3(1.), lens.r), vec3(1.), smoothstep(.7, 2., bright));          // lamps are not darkened
        c += rays * lens.g + texture2D(tGlow, v).rgb;
        c *= 1. - .3 * smoothstep(.5, 1.2, r); c = mix(c, c * vec3(1.5, .5, .4), hit * smoothstep(.15, .9, r)); c = mix(c, tint, flash); gl_FragColor = vec4(c, 1.);
#include <tonemapping_fragment>
        // film: deeper contrast, richer dull colours, cool shadows and warm lights, a breath of grain
        c = pow(max(gl_FragColor.rgb, 0.), vec3(1. / 2.2)); c = mix(c, c * c * (3. - 2. * c), .22 * (1. - flash)); float l = dot(c, vec3(.2126, .7152, .0722)), most = max(c.r, max(c.g, c.b)), least = min(c.r, min(c.g, c.b));
        c = mix(vec3(l), c, 1. + .2 * (1. - (most - least))); c += mix(vec3(-.006, .002, .014), vec3(.012, .004, -.012), smoothstep(.1, .8, l)) * (1. - flash);
        c += (fract(sin(dot(gl_FragCoord.xy + seed, vec2(12.9898, 78.233))) * 43758.5453) - .5) * .014; gl_FragColor.rgb = pow(clamp(c, 0., 1.), vec3(2.2));
#include <colorspace_fragment>
 }` });
  grade.needsSwap = false; composer.addPass(grade);          // last pass: also does tone mapping and colour space, saving a full-screen pass
  const U = grade.uniforms; U.tGlow.value = bloom.renderTargetsHorizontal[0].texture;
  const quality = on => { if (!lens) on = false; else lens.enabled = on; U.tLens.value = on ? lens.soft.texture : none; U.tMirror.value = on ? lens.mirror.texture : none; }; quality(true);
  const bloomSize = bloom.setSize.bind(bloom); bloom.setSize = (w, h) => bloomSize(w / 2, h / 2);   // glow is soft: quarter size looks the same
  return { bloom, composer, grade, lens, quality, render() { U.seed.value = (U.seed.value + 7.31) % 97; U.wet.value = lens?.enabled ? lens.wet : 0; composer.render(); },
    /** how wet the road is (0: dry), whether in puddles (1) or all over (0), and the light of the sun's rays */
    scene(wet, puddles, sun, up, low, high) { if (lens) { const u = lens.wetRoad.uniforms; u.low.value.copy(low); u.high.value.copy(high); lens.wet = wet; lens.puddles = puddles; lens.sunUp = up; } U.rays.value.copy(sun); },
    flash(k, warp, tint) { U.flash.value = k; U.warp.value = warp; if (tint) U.tint.value.copy(tint); }, set(blur, hit) { U.blur.value = blur; U.hit.value = hit; },
    resize(w, h, ratio) { composer.setPixelRatio(ratio); composer.setSize(w, h); U.aspect.value = w / h; U.cell.value.set(1 / (w * ratio), 1 / (h * ratio)); } };
}
