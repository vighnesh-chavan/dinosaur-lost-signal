// 66 million BC: a jungle valley, from a misty golden morning to a red volcanic evening.
import { noise } from '../world.js';

const st = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// flat beside the road, then humps, then the valley walls
function height(x, s, n) {
  const d = Math.abs(x) - 5.4;
  return st(3, 10, d) * (n(x, s, 12, 1) * 1.5 - .45) + st(13, 48, d) * (n(x, s, 30, 3) * 8 + 1.5) + st(45, 150, d) * n(x, s, 60, 5) * 16;
}

// where the two long-necks graze: course distance, x, yaw, size
const GRAZERS = [[132, -19, .75, 1.15], [368, 23, -.95, 1.3]];
// the volcano in the far ring: azimuth (degrees), distance, scale
const VAZ = 9, VR = 600, VK = 1.85, VUP = -34;   // VUP sinks the foot below the horizon

export default {
  id: 'dino', name: 'Age of Dinosaurs', from: -66000000, to: -65000000,
  fog: [28, 228],
  sky: [
    { top: '#3f86b8', mid: '#9fd0bc', hor: '#f4dc9c', glow: '#ffc45a', sun: '#ffdc9a', sunI: 3.1, sky: '#c4e0e8', gnd: '#7c8a3c', hemiI: 1.7, disc: [-21, 12.5], light: [-34, 52], cloud: '#fff2d4', clouds: .75, discSize: 1.3, haze: .42, glowPower: 1 },
    { top: '#2a1a3c', mid: '#9c343c', hor: '#f4713c', glow: '#ff4418', sun: '#ff9456', sunI: 3.1, sky: '#c496c4', gnd: '#8a5c38', hemiI: 1.75, disc: [-9, 4.5], light: [-44, 36], cloud: '#5a2440', clouds: 1, stars: .12, discSize: 1.8, haze: .36, glowPower: 2.1 },
  ],
  land: {
    grass: { colours: ['#3f8a24', '#6aa62a', '#2c6a20', '#8fae34'], count: 4200, tall: .46, wide: 11, bare: .3 },
    tint: ['#2f6c22', '#628c1e', '#3c4a1e', '#2c5420'], ripple: 0, pebbles: ['#6a5a40', '#4c4430', '#5f7a30'],
    road: { wet: .2, puddles: .8, style: 0, marks: 0, a: '#41291c', b: '#5c3f2a', tread: '#6e4c32', mark: '#8f9462', berm: '#4c4a22', verge: .1 },
    height,
  },
  //      model, azimuth, distance, scale, extra haze
  far: [['volcano', VAZ, VR, VK, -.24, VUP], ['ridge', -24, 560, 1.35, -.02], ['ridge', -47, 500, 1.7, -.06], ['ridge', 36, 520, 1.5, -.04], ['ridge', 60, 640, 2.0, .06],
    ['ridge', -72, 560, 1.9, 0], ['ridge', 28, 800, 1.6, .2], ['ridge', -8, 860, 1.4, .24], ['ridge', 82, 520, 1.7, 0]],
  layout(k, { scatter, landmark, put, block, models, side }) {
    if (k === 5 && models.rootarch) { put('rootarch', 0, 20, 1, 0, { sink: 0, y: 0 }); block(-8.6, 20, 3.5); block(8.6, 20, 3.5); }
    // the long-necks need a clearing
    for (const [s, x] of GRAZERS) if (Math.floor(s / 40) === k) { block(x, s % 40, 8); block(x * .7, s % 40 + 4, 4); }
    if (k === 2) { put('cliff', -21, 12, 1.25, -.75); block(-21, 12, 10); }
    if (k === 8) { put('cliff', 22, 24, 1.35, Math.PI + .75); block(22, 24, 11); }
    if (k === 0) { put('cliff', 30, 18, 1.1, Math.PI + .7); block(30, 18, 9); }
    // vast old trunks right beside the road
    const giants = { 0: [[-12.5, 30]], 1: [[11.5, 12]], 3: [[11, 26]], 4: [[-13, 8]], 6: [[-12, 18], [13, 36]], 7: [[11.5, 6]], 9: [[-12.5, 24]], 10: [[11, 20]], 11: [[-13, 34]] };
    for (const [x, along] of giants[k] ?? []) { put('giant', x, along, .9 + (k % 3) * .08, k * 1.7, { sink: 0 }); block(x, along, 2.4); }
    if (k === 1 || k === 6 || k === 10) landmark('nest', side() * 6.9, k === 1 ? 30 : 6, 1, k, { sink: .02 });

    scatter('treefern', 4, [7.5, 23], [.85, 1.35], { big: true });
    scatter('cycad', 2, [6.4, 15], [.8, 1.3], { big: true });
    scatter('shrub', 9, [5.8, 24], [.7, 1.5], { sink: .3, tint: ['#ffffff', '#d4ecc0', '#fff0b8'] });
    scatter('bigleaf', 9, [5.4, 14], [.8, 1.6]);
    scatter('horsetail', 2.6, [5.4, 12], [.7, 1.2]);
    scatter('fern', 15, [5.3, 18], [.8, 1.8]);
    scatter('grass', 28, [5.0, 15], [.8, 1.7]);
    // the wall of jungle behind
    scatter('canopy', 6, [17, 44], [1.1, 1.9], { big: true, sink: .1, tint: ['#ffffff', '#d8f0d0', '#fff0c8'] });
    scatter('thicket', 5, [23, 60], [.8, 1.5], { sink: .2, tint: ['#ffffff', '#d8f0d0', '#fff0c8', '#c0e0d0'] });
    scatter('thicket', 2, [55, 100], [1.5, 2.6], { sink: .2, tint: ['#e0f0e0', '#c8e0d8'] });
  },
  extra({ THREE, group, far, models, makeSolid, PERIOD }) {
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), S = new THREE.Vector3();
    // ---- grazing long-necks: bodies and necks, two copies each
    const solid = makeSolid(), make = geo => { if (!geo) return null; const m = new THREE.InstancedMesh(geo, solid, GRAZERS.length); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.receiveShadow = true; group.add(m); return m; };
    const bodies = make(models.longneck), necks = make(models.longneckHead);
    const ground = GRAZERS.map(([s, x]) => height(x, s, noise) - .1);

    // ---- smoke from the volcano
    const a = VAZ * Math.PI / 180, top = new THREE.Vector3(Math.sin(a) * VR, VUP + 67 * VK, -Math.cos(a) * VR);
    const N = 34, quad = new THREE.PlaneGeometry(1, 1), smokeGeo = new THREE.InstancedBufferGeometry();
    smokeGeo.index = quad.index; smokeGeo.setAttribute('position', quad.attributes.position); smokeGeo.setAttribute('uv', quad.attributes.uv);
    const seeds = new Float32Array(N * 3); for (let i = 0; i < N; i++) seeds.set([i / N, (i * .618) % 1, (i * .377) % 1], i * 3);
    smokeGeo.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 3)); smokeGeo.instanceCount = N;
    const smokeU = { time: { value: 0 }, dusk: { value: 0 } };
    const smoke = new THREE.Mesh(smokeGeo, new THREE.ShaderMaterial({
      uniforms: smokeU, transparent: true, depthWrite: false,
      vertexShader: `attribute vec3 seed; uniform float time; varying vec2 vUv; varying float vT, vS;
        void main(){ float t = fract(seed.x + time * 0.022); vUv = uv; vT = t; vS = seed.y;
          vec3 p = position * 0.0; p.x = t * t * 150.0 + (seed.y - 0.5) * (14.0 + 40.0 * t) + sin(time * 0.3 + seed.z * 9.0) * 6.0 * t;
          p.y = pow(t, 0.75) * 125.0 + (seed.z - 0.5) * 16.0 * t;
          vec4 mv = modelViewMatrix * vec4(p, 1.0); float size = 24.0 + 70.0 * t * (0.7 + 0.6 * seed.z);
          mv.xy += uv * size - size * 0.5; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float dusk; varying vec2 vUv; varying float vT, vS;
        void main(){ vec2 p = vUv - 0.5; float ang = atan(p.y, p.x);
          float r = length(p) * (1.0 + 0.14 * sin(ang * 5.0 + vS * 20.0 + vT * 6.0) + 0.08 * sin(ang * 9.0 - vS * 31.0));
          float al = smoothstep(0.5, 0.27, r) * smoothstep(0.0, 0.05, vT) * (1.0 - smoothstep(0.55, 1.0, vT)) * 0.85;
          if (al < 0.01) discard;
          float lit = smoothstep(-0.35, 0.4, p.y * 0.8 - p.x * 0.5);
          vec3 c = mix(mix(vec3(0.27, 0.2, 0.22), vec3(0.72, 0.56, 0.45), lit), mix(vec3(0.045, 0.015, 0.03), vec3(0.26, 0.07, 0.07), lit), dusk);
          c = mix(c, mix(vec3(1.3, 0.45, 0.08), vec3(2.2, 0.5, 0.05), dusk), (1.0 - smoothstep(0.0, 0.2, vT)) * (1.0 - lit * 0.5));
          gl_FragColor = vec4(c, al);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    smoke.position.copy(top); smoke.frustumCulled = false; far.add(smoke);

    // ---- a far flock wheeling over the valley
    const wing = new THREE.BufferGeometry();
    wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -.5, 3, .5, .5, 0, 0, .5, 0, 0, -.5, 0, 0, .5, -3, .5, .5], 3));
    const flock = new THREE.InstancedMesh(wing, new THREE.MeshBasicMaterial({ color: '#4a2a3a', side: THREE.DoubleSide, fog: false }), 7);
    flock.instanceMatrix.setUsage(THREE.DynamicDrawUsage); flock.frustumCulled = false; far.add(flock);

    // ---- drifting pollen by day, fireflies by evening
    const K = 130, pos = new Float32Array(K * 3);
    for (let i = 0; i < K; i++) { const r = n => { const v = Math.sin(i * 91.7 + n * 47.3) * 43758.5453; return v - Math.floor(v); }; pos.set([(r(1) < .5 ? -1 : 1) * (3.5 + r(2) * 11), .4 + r(3) * r(3) * 5, r(4) * 60], i * 3); }
    const moteGeo = new THREE.BufferGeometry(); moteGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const moteU = { time: { value: 0 }, dist: { value: 0 }, dusk: { value: 0 } };
    const motes = new THREE.Points(moteGeo, new THREE.ShaderMaterial({
      uniforms: moteU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float time, dist, dusk; varying float vA;
        void main(){ vec3 p = position; p.z = mod(p.z + dist, 60.0) - 52.0;
          p.x += sin(time * 0.7 + position.z * 3.0) * 0.5; p.y += sin(time * 1.1 + position.x * 5.0) * 0.3;
          vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp((45.0 + 30.0 * dusk) / -mv.z, 1.0, 7.0);
          vA = smoothstep(-52.0, -35.0, p.z) * (0.55 + 0.45 * sin(time * 2.5 + position.z * 11.0)); }`,
      fragmentShader: `uniform float dusk; varying float vA;
        void main(){ float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vA;
          gl_FragColor = vec4(mix(vec3(0.9, 0.75, 0.35), vec3(1.6, 1.3, 0.25), dusk), a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    motes.frustumCulled = false; group.add(motes);

    return ({ time, dist, u }) => {
      for (let i = 0; i < GRAZERS.length; i++) {
        const [s, x, yaw, k] = GRAZERS[i]; let ahead = (((s - dist + 160) % PERIOD) + PERIOD) % PERIOD - 160;
        const show = ahead < 232 && ahead > -30 ? k : 0;
        M.compose(P.set(x, ground[i], -ahead), Q.setFromEuler(E.set(0, yaw, 0)), S.setScalar(show)); bodies?.setMatrixAt(i, M);
        // neck joint: 2 m ahead of the body centre and 3.9 m up
        P.set(x + Math.sin(yaw) * 2.0 * k, ground[i] + 3.85 * k, -ahead + Math.cos(yaw) * 2.0 * k);
        E.set(.14 + .14 * Math.sin(time * .5 + i * 2), yaw + .3 * Math.sin(time * .31 + i), 0);
        M.compose(P, Q.setFromEuler(E), S); necks?.setMatrixAt(i, M);
      }
      if (bodies) bodies.instanceMatrix.needsUpdate = true; if (necks) necks.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 7; i++) {
        const t = time * .09 + i * .55, flap = .35 + .9 * Math.sin(time * 4 + i * 1.7);
        P.set(-55 + Math.cos(t) * (45 + i * 5), 52 + i * 2.6 + Math.sin(t * 2 + i) * 4, -300 + Math.sin(t) * 30);
        M.compose(P, Q.setFromEuler(E.set(0, -t, .2)), S.set(1.3, flap * 3, 1.3)); flock.setMatrixAt(i, M);
      }
      flock.instanceMatrix.needsUpdate = true;
      smokeU.time.value = time; smokeU.dusk.value = u; moteU.time.value = time; moteU.dist.value = dist % 600; moteU.dusk.value = u;
    };
  },
  crash: {
    barrel: 'Stumped. Literally.', prickly: 'That fern bites back.', log: 'A tree fell, and Pip heard it.', ribs: 'Caught in the hanging vines.', ptero: 'The coral flyer did not give way.',
    saguaro: 'The termites would like a word.', boulder: 'That rock has been there since the Jurassic.', wagon: 'Never wake a sleeping ankylosaur.', slab: 'The roots won that round.',
  },
};
