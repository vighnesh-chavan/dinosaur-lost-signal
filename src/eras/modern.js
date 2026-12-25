// 2026: a downtown avenue at sunset that lights up into a neon night.
const rows = [['brick', 'shops', 'glass', 'cinema'], ['shops', 'cinema', 'brick', 'glass'], ['glass', 'brick', 'cinema', 'shops'],
  ['cinema', 'brick', 'shops', 'brick'], ['shops', 'glass', 'brick', 'cinema']];
const TINTS = ['#ffffff', '#ffe9dc', '#e4e8ff', '#fff6e0', '#f0dcff'];
const CARS = ['#e8524a', '#2fa6a0', '#e9edf5', '#5a68d0', '#8a5ab8', '#3d4254'];
const BRIDGE = 6;                              // the chunk where the railway crosses

// wet-road light: one static strip mesh, two periods long, slid along the course
function reflections({ THREE, group, bend, PERIOD, lite }) {
  const N = 32, data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x + .5) / N * 2 - 1, v = (y + .5) / N * 2 - 1, a = Math.max(0, 1 - u * u - v * v);
    data.set([255, 255, 255, 255 * a * a * (.78 + .22 * Math.sin(y * 2.1) * Math.sin(y * .7))], (y * N + x) * 4);
  }
  const map = new THREE.DataTexture(data, N, N); map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
  const pos = [], uv = [], col = [], index = [], c = new THREE.Color();
  function quad(x, s, w, len, y, colour, k) {
    const n = pos.length / 3; c.set(colour).multiplyScalar(k);
    for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push(x + (i - .5) * w, y, -s - (j - .5) * len); uv.push(i, j); col.push(c.r, c.g, c.b); }
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const hash = i => { const v = Math.sin(i * 91.7) * 43758.5453; return v - Math.floor(v); };
  const NEON = ['#ff4f9a', '#35e8dc', '#ffc24a', '#9a6aff', '#ffc24a'];
  for (let s0 = -40; s0 < PERIOD + 280; s0 += 10) {
    const s = ((s0 % PERIOD) + PERIOD) % PERIOD, i = s / 10, cross = Math.floor(s / 40) === BRIDGE;
    for (const side of [-1, 1]) {
      const h = hash(i * 2 + side + 3);
      if (i % 2 === 0) { quad(side * 5.7, s0, 4.2, 6, .016, '#ffc070', .75); quad(side * 3.1, s0, .9, 11, .018, '#ffb45a', .55); }
      if (!cross) {
        quad(side * 6.9, s0 + 5, 2.2, 7, .02, NEON[Math.floor(h * 5)], .55);
        if (h > .35 && !lite) quad(side * (.4 + h * 2.9), s0 + 3 + h * 6, .42, 5 + h * 6, .014, NEON[Math.floor(h * 17) % 5], .5);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(index);
  const m = new THREE.MeshBasicMaterial({ map, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .2 });
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', 'gl_FragColor.a *= 1.0 - smoothstep(fogNear, fogFar * 0.75, vFogDepth);'); };
  m.customProgramCacheKey = () => 'modern-wet';
  const mesh = new THREE.Mesh(g, bend(m)); mesh.frustumCulled = false; mesh.renderOrder = 2; group.add(mesh);
  return { mesh, material: m };
}

export default {
  id: 'modern', name: 'Modern City', from: 2000, to: 2040,
  fog: [45, 228],
  sky: [
    { top: '#3b55ae', mid: '#c97fb4', hor: '#ffb27c', glow: '#ff7440', sun: '#ffbe86', sunI: 3.0, sky: '#bcbcf4', gnd: '#b47a78', hemiI: 1.25, disc: [5, 6.5], light: [152, 50], cloud: '#ff9cb0', clouds: .9, stars: 0, discSize: 1.6, glowPower: .85, haze: .3, disc2: [-4, 15, .03], disc2Col: '#ffe8d8' },
    { top: '#0b0f3a', mid: '#2b2a74', hor: '#73408f', glow: '#c2479c', sun: '#a9bcff', sunI: 1.45, sky: '#8792ea', gnd: '#84488a', hemiI: 1.3, disc: [5, -9], light: [152, 52], cloud: '#6a48a0', clouds: .55, stars: .4, discSize: 1.6, glowPower: 2.2, haze: .34, disc2: [-4, 15, .03], disc2Col: '#e4ecff' },
  ],
  land: {
    tint: ['#8d8894', '#958f9a', '#7f7b8a', '#8d8894'], ripple: .85,
    road: { wet: .85, puddles: .75, style: 3, marks: 1, a: '#2c2e3c', b: '#383a48', tread: '#444758', mark: '#f6e7ae', berm: '#a29aa6', verge: 3 },
    height: () => 0,
  },
  //      model, azimuth, distance, scale, extra haze, height
  far: [['skyA', -5, 520, 1.05, -.02], ['skyB', 10, 640, 1.0, .08], ['skyA', 23, 700, 1.15, .16], ['skyB', -21, 690, .95, .14],
    ['skyA', 47, 600, 1.2, .1], ['skyA', -46, 620, 1.25, .1]],
  layout(k, { rand, put, models }) {
    const at = { sink: 0, y: 0 }, cross = k === BRIDGE && models.bridge;
    if (cross) put('bridge', 0, 20, 1, 0, at);
    for (const side of [-1, 1]) {
      const face = side < 0 ? 0 : Math.PI, row = rows[(k * 2 + (side > 0 ? 1 : 0) + Math.floor(k / 5)) % rows.length];
      for (let i = 0; i < 4; i++) {
        if (cross && (i === 1 || i === 2)) continue;
        const name = row[i], tall = name === 'lamp' ? 1 : rand(.9, name === 'glass' ? 1.15 : 1.08);
        put(name, side * 10.8, 5 + i * 10, 1, face, { ...at, sy: tall, tint: TINTS });
      }
      // lamps stand in the seams between buildings, clear of awnings and marquees
      for (const along of [0, 20]) if (!(cross && along === 20)) put('lamp', side * 7.0, along, 1, face, at);
      if (cross) for (const along of [12, 28]) put('signal', side * 5.55, along, 1, 0, at);
      // a bus shelter fits only under the high canopy of an office tower
      const shelter = k % 2 === 1 && !cross && (k % 4 === 1) === (side > 0) ? row.indexOf('glass') : -1, stopAt = 5 + shelter * 10;
      if (shelter >= 0) put('stop', side * 6.6, stopAt, 1, face, at);
      for (const along of [10, 30]) if (!(shelter >= 0 && Math.abs(along - stopAt) < 4)) put('tree', side * 6.05, along, rand(.8, .87), rand(0, 6.3), at);
      const park = along => { if (!(shelter >= 0 && Math.abs(along - stopAt) < 4.5)) put('parked', side * 6.15, along, 1, side > 0 ? 0 : Math.PI, { ...at, tint: CARS }); };
      if (!cross && (k + (side > 0 ? 1 : 0)) % 2 === 0) park(rand(15, 17));
      if (!cross && k % 3 === (side > 0 ? 0 : 2)) park(26);
      // towers behind the street, so the sky line is never empty
      put('glass', side * rand(24, 32), rand(3, 17), rand(1.15, 1.5), face, { ...at, tint: TINTS });
      if (k % 2 === 0) put('glass', side * rand(40, 60), rand(22, 36), rand(1.4, 2), face, { ...at, tint: TINTS });
    }
  },
  extra(ctx) {
    const wet = reflections(ctx);
    return ({ dist, u }) => {
      wet.mesh.position.z = ((dist % ctx.PERIOD) + ctx.PERIOD) % ctx.PERIOD;
      wet.material.opacity = .16 + .5 * u * u * (3 - 2 * u);
    };
  },
  crash: {
    barrel: 'Cone zone. Pip did not read the memo.', prickly: 'Hydrant: one. Pip: zero.', log: 'Road closed means road closed.', ribs: 'Missed the exit. Caught the sign.',
    ptero: 'Special delivery, straight to the snout.', saguaro: 'That light was very, very red.', boulder: 'Pip got mixed up with a mixer.', wagon: 'Hailed a cab a bit too hard.', slab: 'Sideswiped a shipping container.',
  },
};
