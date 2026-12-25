// 2400: a white and glass megacity at teal-violet dusk that turns blood orange before the strike.
export default {
  id: 'future', name: 'Far Future', from: 2400, to: 2450,
  fog: [55, 240],
  sky: [
    { top: '#1d1a5c', mid: '#4a55b0', hor: '#62a9bd', glow: '#ff8fe0', sun: '#ffd9ee', sunI: 2.6, sky: '#a4ccff', gnd: '#7a62b0', hemiI: 1.25, disc: [-30, 12], light: [-52, 40], cloud: '#d9a8ff', clouds: .75, stars: .35, discSize: 1.3,
      haze: .34, glowPower: 1.3, disc2: [24, 17, .055], disc2Col: '#c9b8ff' },
    { top: '#2c0b2e', mid: '#a92a35', hor: '#f2661f', glow: '#ff3d12', sun: '#ffa066', sunI: 2.9, sky: '#c880b0', gnd: '#94465e', hemiI: 1.4, disc: [9, 5], light: [-60, 26], cloud: '#ff8a4a', clouds: 1, stars: .12, discSize: 2,
      haze: .36, glowPower: 1.75, disc2: [24, 17, .055], disc2Col: '#ffb089' },
  ],
  land: {
    tint: ['#7b87aa', '#8793b5', '#69759a', '#97a3c2'], ripple: .9,
    road: { wet: .7, puddles: 0, style: 4, marks: 2, a: '#384668', b: '#485880', tread: '#5b6a92', mark: '#25e6ff', berm: '#8f9abb', verge: 18 },
    height() { return 0; },
  },
  //      model, azimuth, distance, scale, extra haze, base height
  far: [['ring', -11, 560, 3.3, -.08, -16], ['spire', 9, 640, 1.7, .06], ['spire', 36, 520, 1.5, -.02], ['spire', -45, 560, 1.8, .02], ['twin', 21, 700, 2.4, .12], ['twin', -32, 680, 2.6, .14],
    ['towerA', 2, 820, 3.6, .2], ['towerB', -6, 760, 3.4, .18], ['towerB', 49, 600, 4, .04], ['towerA', -60, 540, 3.6, .04], ['spire', -2, 900, 1.4, .26], ['twin', 62, 560, 2.8, .04]],
  layout(k, { put, scatter, block, rand }) {
    const face = side => side < 0 ? 0 : Math.PI, flat = { sink: 0 };
    // street furniture: lamps and planters in a steady rhythm
    for (const side of [-1, 1]) {
      for (const at of k === 7 ? [32] : [6, 26]) { put('lamp', side * 7.05, at + (side > 0 ? 9 : 0), 1, face(side), flat); }
      if (k !== 7) { put('planter', side * 6.45, 16 + (side > 0 ? 9 : 0), 1, 0, flat); block(side * 6.8, 16 + (side > 0 ? 9 : 0), 1.8); }
    }
    // what lines the pavement: each chunk a different pair
    const near = (what, side, at) => {
      if (what === 'midrise') { const s = rand(.9, 1.1); put('midrise', side * (8.3 + 3.6 * s), at, s, face(side), flat); block(side * 12, at, 6.5); }
      else if (what === 'garden') { put('garden', side * rand(10.5, 12), at, rand(.95, 1.15), rand(0, 6), flat); block(side * 11, at, 3.5); }
      else if (what === 'billboard') { put('billboard', side * 8.6, at, 1, face(side) + (side < 0 ? -.95 : .95), flat); block(side * 8.6, at, 3); }
      else if (what === 'pod') { put('pod', side * 8.4, at, 1, rand(-.4, .4), flat); block(side * 8.4, at, 2); }
      else if (what === 'pylon') { put('pylon', side * 9, at, rand(.9, 1.15), rand(0, 6), flat); block(side * 9, at, 2); }
    };
    const L = ['midrise', 'billboard', 'midrise', 'garden', 'midrise', 'pylon', 'midrise', 'billboard', 'garden', 'midrise', 'billboard', 'midrise'];
    const R = ['garden', 'midrise', 'pylon', 'midrise', 'billboard', 'midrise', 'garden', 'pod', 'midrise', 'pylon', 'midrise', 'garden'];
    if (k !== 7) { near(L[k], -1, 10); near(R[k], 1, 12); }
    near(L[(k + 5) % 12], -1, 30); near(R[(k + 7) % 12], 1, 31);
    if (k % 3 === 1) near('pod', k % 2 ? -1 : 1, 21);
    if (k === 7) { put('arch', 0, 16, 1, 0, { sink: 0, y: 0 }); block(-7, 16, 2.6); block(7, 16, 2.6); }
    // the city behind
    for (const side of [-1, 1]) {
      const tower = (k + (side > 0 ? 1 : 0)) % 2 ? 'towerA' : 'towerB';
      put(tower, side * rand(25, 33), rand(4, 18), rand(.6, 1), rand(0, 6), flat);
      put(tower === 'towerA' ? 'towerB' : 'towerA', side * rand(40, 56), rand(22, 36), rand(.8, 1.25), rand(0, 6), flat);
      block(side * 29, 11, 5);
    }
    if (k % 4 === 2) put('twin', (k % 8 === 2 ? -1 : 1) * 34, 6, 1, (k % 8 === 2 ? 1 : -1) * .35, flat);
    scatter(['towerA', 'towerB'], 2, [62, 130], [.8, 1.6], { big: true, sink: 0 });
    scatter('midrise', 1.4, [19, 34], [.65, 1], { big: true, sink: 0 });
    scatter(['planter', 'planter', 'pod', 'lamp'], 4, [12, 26], [.85, 1.15], { big: true, sink: 0 });
  },
  extra({ THREE, group, models, solid, PERIOD }) {
    // flying traffic: four streams in one instanced mesh, well clear of the road
    const N = 56, mesh = new THREE.InstancedMesh(models.flyer, solid, N), m = new THREE.Matrix4(), white = new THREE.Color('#fff');
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; group.add(mesh);
    const lanes = [[-13, 19.5, 15, 1.6], [14, 22, -11, 1.6], [-19, 27, -17, 2.1], [12, 31, 20, 2.1]];   // x, y, m/s, size
    const tints = ['#ffffff', '#ffd27a', '#ff8fb8', '#9fe8ff'].map(c => new THREE.Color(c));
    for (let i = 0; i < N; i++) mesh.setColorAt(i, tints[(i * 7 >> 1) % 4] ?? white);
    const per = N / lanes.length;
    return ({ time, dist }) => {
      for (let i = 0; i < N; i++) {
        const [x, y, v, k] = lanes[i % lanes.length], n = Math.floor(i / lanes.length), jit = (i * 0.618) % 1;
        let s = (n + jit * .6) * PERIOD / per + v * time - dist;
        s = ((s + 160) % PERIOD + PERIOD) % PERIOD - 160;
        const e = m.elements, dir = v > 0 ? k : -k;       // nose along travel: +Y in Blender is -Z here
        m.makeScale(dir, k, dir);
        e[12] = x + Math.sin(i * 2.4) * 1.6; e[13] = y + Math.sin(i * 1.7) * 1.3 + Math.sin(time * 1.4 + i) * .15; e[14] = -s;
        mesh.setMatrixAt(i, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };
  },
  crash: { barrel: 'Fully charged. Then fully flattened.', prickly: 'Security pucks say: no running.', log: 'Lasers ahead. Legs should have left the ground.', ribs: 'The gate said duck. It meant it.',
    ptero: 'Drone delivery: one face.', saguaro: 'That pillar was mostly plasma.', boulder: 'Cargo does not yield.', wagon: 'Parked hover car. Very parked.', slab: 'Mind the floating kerb.' },
};
