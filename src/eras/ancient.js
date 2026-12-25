// 2500 BC to AD 100: a river-valley kingdom of pyramids, painted temples and palm groves, from hot noon to violet and gold.

// where the fire bowls stand (x, metres along the loop); layout puts the stands, extra() lights them
const BRAZIERS = [[-6.6, 6], [6.6, 6], [-6.6, 86], [6.6, 86], [6.6, 154], [-6.6, 196], [-7, 246], [7, 246], [-6.6, 326], [6.6, 326], [6.6, 396], [-6.6, 446]];

export default {
  id: 'ancient', name: 'Ancient', from: -2500, to: 100,
  fog: [55, 235],
  sky: [
    { top: '#1668c4', mid: '#69bbe6', hor: '#f7e2ae', glow: '#ffd98a', sun: '#fff0cc', sunI: 3.1, sky: '#bcd8f8', gnd: '#d2a060', hemiI: 1.22, disc: [-30, 24], light: [-48, 48], cloud: '#ffffff', clouds: .45, glowPower: .8, haze: .34 },
    { top: '#231a5e', mid: '#8a4596', hor: '#ffae52', glow: '#ff8a1e', sun: '#ffa254', sunI: 2.8, sky: '#b0a0ee', gnd: '#c07c4c', hemiI: 1.5, disc: [9, 5], light: [-60, 25], cloud: '#ff8fa0', clouds: .9, stars: .3, discSize: 1.9, glowPower: 2.2, haze: .36 },
  ],
  land: {
    grass: { colours: ['#b89a48', '#d8bc6a', '#8f8a3a'], count: 1500, tall: .34, wide: 11, bare: .52 },
    tint: ['#d99a50', '#e9b76a', '#a89040', '#f4d692'], ripple: .55, pebbles: ['#b98a58', '#96663f', '#d9b47c'],
    road: { wet: .16, puddles: .3, style: 1, marks: 0, a: '#bfa278', b: '#d6bd92', tread: '#e2ceA6', mark: '#1f9a98', berm: '#b0522f', verge: .15 },
    height(x, s, noise) {
      const st = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, d = Math.abs(x) - 5.4;
      return st(20, 34, d) * (noise(x, s, 24, 1) * 2.2 - .4) + st(30, 80, d) * noise(x, s, 48, 3) * 7;
    },
  },
  //      model, azimuth, distance, scale, extra haze
  far: [['ziggurat', -19, 520, 1.55, -.1], ['pyramid', 17, 620, 1.35, -.08], ['acropolis', 40, 540, 1.35, -.04], ['acropolis', -47, 620, 1.3, .06],
    ['pyramid', -66, 640, 1.4, .06], ['ziggurat', 68, 700, 1.3, .1], ['pyramid', 2, 900, 1.0, .2], ['pyramid', 56, 800, 1.1, .16]],
  layout(k, { rand, scatter, landmark, put, block, models }) {
    const base = k * 40;
    for (const [x, s] of BRAZIERS) if (s >= base && s < base + 40) { put('brazier', x, s - base, 1, 0, { sink: 0, y: 0 }); block(x, s - base, 1); }
    // buildings stand with their front toward the road
    const face = x => x < 0 ? 0 : Math.PI;
    const set = (name, x, along, hx, hz, scale = 1) => {
      put(name, x, along, scale, face(x), { sink: 0, y: 0 });
      for (let z = -hz; z <= hz; z += Math.max(1.5, hx)) block(x, along + z * scale, hx * scale);
    };
    if (k === 0) { set('wall', 8.4, 17, 1, 4.6); set('wall', 8.4, 26.4, 1, 4.6); set('temple', -13, 26, 4.4, 7); }
    if (k === 1) { set('colossus', -10.2, 24, 3, 2.6); set('colossus', 10.2, 24, 3, 2.6); set('guardian', -7.8, 9, 1.8, 1); set('guardian', 7.8, 9, 1.8, 1); }
    if (k === 2) { set('pond', -9.4, 20, 3, 4.6); set('house', 10, 10, 2.8, 3); set('house', 11.5, 30, 2.8, 3); }
    if (k === 3) { set('temple', 12.6, 20, 4.4, 7); set('wall', -8, 8, 1, 4.6); set('wall', -8, 17.4, 1, 4.6); set('wall', -8, 26.8, 1, 4.6); }
    if (k === 4) { for (const s of [6, 17, 28]) { set('column', -8, s, 1.2, 1); set('column', 8, s, 1.2, 1); } }
    if (k === 5) { set('house', -10, 9, 2.8, 3); set('house', -12, 24, 2.8, 3); set('stele', 9, 26, 2, 2); set('guardian', 8, 8, 1.8, 1); }
    if (k === 6 && models.gate) { put('gate', 0, 14, 1, 0, { sink: 0, y: 0 }); block(-9, 14, 4.5); block(9, 14, 4.5);
      for (const s of [24, 31, 38]) { set('guardian', -7.6, s, 1.8, 1); set('guardian', 7.6, s, 1.8, 1); } }
    if (k === 7) { set('pond', 9.4, 18, 3, 4.6); set('temple', -14, 20, 4.4, 7); set('guardian', -7.8, 36, 1.8, 1); }
    if (k === 8) { set('wall', 8.2, 7, 1, 4.6); set('wall', 8.2, 16.4, 1, 4.6); set('house', 10.5, 31, 2.8, 3); set('colossus', -10.5, 18, 3, 2.6); }
    if (k === 9) { set('stele', -9, 14, 2, 2); set('pond', -9.6, 31, 3, 4.6); set('temple', 13, 26, 4.4, 7); }
    if (k === 10) { for (const s of [7, 18, 29]) { set('guardian', -7.8, s, 1.8, 1); set('guardian', 7.8, s, 1.8, 1); } }
    if (k === 11) { set('house', -10, 12, 2.8, 3); set('wall', -8.4, 30, 1, 4.6); set('column', 8, 10, 1.2, 1); set('column', 8, 24, 1.2, 1); set('stele', 15, 34, 2, 2); }
    // a second street behind the first: the same buildings again (instances, so no more draw calls)
    for (const x of [-21, 21]) {
      const along = rand(6, 34), r = rand(0, 1);
      if (k === 6 || (k % 2 === 0 && x > 0 === (k % 4 === 0))) set('wall', x, along, 1, 4.6);
      else if (r < .75) set('house', x, along, 2.8, 3, rand(.95, 1.2));
      else set('column', x, along, 1.2, 1);
    }
    scatter('palm', 5, [7.5, 30], [.8, 1.25], { big: true });
    scatter('palms', 2.6, [7, 24], [.7, 1.15], { big: true });
    scatter('reeds', 8, [5.7, 16], [.55, 1.05], { sink: .1 });
    scatter('palm', 3, [30, 85], [1, 1.6]);
    scatter('palms', 2, [30, 85], [1, 1.7]);
    if (k % 3 === 2) scatter(['house', 'column', 'stele'], 3, [28, 70], [1, 1.5], { sink: .2 });
    scatter('reeds', 5, [5.5, 9], [.3, .55], { sink: .15 });
  },
  extra({ THREE, group, far, bend, PERIOD, lite }) {
    // tongues of flame over every bowl, one instanced draw
    const flameGeo = new THREE.ConeGeometry(.2, .9, 6, 1, true); flameGeo.translate(0, .45, 0);
    const flameMat = bend(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.05, .22), transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    const flames = new THREE.InstancedMesh(flameGeo, flameMat, BRAZIERS.length * 3); flames.frustumCulled = false; group.add(flames);
    // embers drifting up from the fires
    const N = BRAZIERS.length * (lite ? 4 : 8), pos = new Float32Array(N * 3), eg = new THREE.BufferGeometry();
    eg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const emberMat = bend(new THREE.PointsMaterial({ color: new THREE.Color(3, 1.3, .3), size: .09, fog: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const embers = new THREE.Points(eg, emberMat); embers.frustumCulled = false; group.add(embers);
    // ibises wheeling over the valley
    const bird = new THREE.BufferGeometry();
    bird.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -1, 0, 0, 1, -3.4, 0, .5, 0, 0, -1, 3.4, 0, .5, 0, 0, 1], 3));
    const birds = new THREE.InstancedMesh(bird, new THREE.MeshBasicMaterial({ color: '#4a3048', fog: false, side: THREE.DoubleSide }), 14);
    birds.frustumCulled = false; far.add(birds);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    const near = at => ((at % PERIOD) + PERIOD + 160) % PERIOD - 160;
    return ({ time, dist, u }) => {
      let n = 0, j = 0;
      for (let i = 0; i < BRAZIERS.length; i++) {
        const x = BRAZIERS[i][0], ahead = near(BRAZIERS[i][1] - dist), seen = ahead < 130 && ahead > -20;
        for (let f = 0; f < 3; f++) {
          if (!seen) break;
          const w = time * (7 + f * 2.3) + i * 1.7 + f * 2.1, h = (f ? .7 : 1.1) * (1 + .28 * Math.sin(w) + .14 * Math.sin(w * 2.7)) * (.85 + .35 * u);
          p.set(x + (f === 1 ? .2 : f === 2 ? -.18 : 0), 2.05, -ahead + (f ? .05 : 0)); q.setFromEuler(e.set(Math.sin(w * .8) * .12, w * .3, Math.sin(w * 1.3) * .14));
          m.compose(p, q, s.set(f ? .8 : 1.15, h, f ? .8 : 1.15)); flames.setMatrixAt(n++, m);
        }
        for (let k = 0; k < N / BRAZIERS.length; k++, j++) {
          const life = (time * .55 + k * .137 + i * .31) % 1;
          pos[j * 3] = x + Math.sin(life * 7 + k * 2.4) * .35 * life; pos[j * 3 + 1] = seen ? 2.3 + life * 2.6 : -20; pos[j * 3 + 2] = -ahead + Math.cos(life * 5 + k) * .3 * life;
        }
      }
      flames.count = n; flames.instanceMatrix.needsUpdate = true; eg.attributes.position.needsUpdate = true;
      for (let i = 0; i < 14; i++) {
        const a = time * (.09 + (i % 3) * .012) + i * .47, cx = i < 7 ? -75 : 110, r = 30 + (i % 5) * 9;
        p.set(cx + Math.cos(a) * r, 52 + (i % 4) * 7 + (i < 7 ? 0 : 16), -330 + Math.sin(a) * r * .7);
        q.setFromEuler(e.set(0, -a, Math.sin(time * 3.2 + i * 1.9) * .25)); m.compose(p, q, s.set(1, 1, 1)); birds.setMatrixAt(i, m);
      }
      birds.instanceMatrix.needsUpdate = true;
    };
  },
  crash: { barrel: 'Priceless jars. Now priced.', prickly: 'That column had already fallen. So did you.', log: 'Toppled a toppled column.', ribs: 'Laundry day at the temple.', ptero: 'The sacred falcon is not amused.',
    saguaro: 'The obelisk has stood 4,000 years. Still does.', boulder: 'The cat did not move. Cats never do.', wagon: 'Ran into the royal chariot. Guards informed.', slab: 'The temple steps are for climbing.' },
};
