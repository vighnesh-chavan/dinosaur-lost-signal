// 1200 AD: a storybook kingdom on a cobbled road, from a crisp blue morning into a lantern-lit blue-hour dusk.
// z of a thing at course distance s is dist - s.
/** windmills: [course s, x, yaw]; the sails are live meshes, so layout and extra share this list */
const MILLS = [[7 * 40 + 24, -15.5, -.62], [9 * 40 + 18, 16, Math.PI + .62]];

function extra({ THREE, group, far, models, solid, bend, PERIOD }) {
  // both sets of sails in one instanced draw
  const sails = models.sails && new THREE.InstancedMesh(models.sails, solid, MILLS.length), dummy = new THREE.Object3D();
  if (sails) { sails.frustumCulled = false; sails.instanceMatrix.setUsage(THREE.DynamicDrawUsage); dummy.rotation.order = 'YXZ'; group.add(sails); }

  // a flock of rooks wheeling over the castle: one mesh, wings flapped by squashing it
  const pos = [];
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4, r = 8 + (i % 5) * 7, x = Math.cos(a) * r, y = (i % 4) * 3.5, z = Math.sin(a) * r * .5, w = 2.6 + (i % 3) * .5;
    for (const side of [-1, 1]) pos.push(x, y, z, x + side * w, y + .9, z + .5, x + side * w * .35, y - .15, z + 1.1);
  }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const birds = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: '#27314e', side: THREE.DoubleSide, fog: false }));
  birds.frustumCulled = false; far.add(birds);

  // fireflies over the verges once the light goes
  const N = 90, at = new Float32Array(N * 3), home = [];
  for (let i = 0; i < N; i++) { const h = k => { const n = Math.sin(i * 91.7 + k * 47.3) * 43758.5453; return n - Math.floor(n); };
    home.push({ x: (h(1) < .5 ? -1 : 1) * (5.6 + h(2) * 9), y: .4 + h(3) * 2.4, s: h(4) * PERIOD, p: h(5) * 6.28 }); }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(at, 3).setUsage(THREE.DynamicDrawUsage));
  const dot = document.createElement('canvas'); dot.width = dot.height = 32;
  const cx = dot.getContext('2d'), halo = cx.createRadialGradient(16, 16, 0, 16, 16, 16);
  halo.addColorStop(0, '#ffffff'); halo.addColorStop(.3, '#ffffffcc'); halo.addColorStop(1, '#ffffff00'); cx.fillStyle = halo; cx.fillRect(0, 0, 32, 32);
  const flyMat = bend(new THREE.PointsMaterial({ color: '#ffd978', map: new THREE.CanvasTexture(dot), size: .24, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  const flies = new THREE.Points(fg, flyMat); flies.frustumCulled = false; group.add(flies);

  const wrap = a => ((a + 60) % PERIOD + PERIOD) % PERIOD - 60;
  return ({ time, dist, u }) => {
    if (sails) {
      let n = 0;
      for (let i = 0; i < MILLS.length; i++) {
        const [s, x, yaw] = MILLS[i], ahead = wrap(s - dist); if (ahead > 232 || ahead < -30) continue;
        dummy.position.set(x + Math.cos(yaw) * 2.85, 5.9, -ahead - Math.sin(yaw) * 2.85); dummy.rotation.set(time * .7 + i * 1.3, yaw, 0); dummy.updateMatrix();
        sails.setMatrixAt(n++, dummy.matrix);
      }
      sails.count = n; sails.visible = n > 0; sails.instanceMatrix.needsUpdate = true;
    }
    birds.position.set(-70 + Math.sin(time * .09) * 45, 120 + Math.sin(time * .23) * 6, -430); birds.scale.set(1, Math.sin(time * 6) * .8 + .5, 1);
    const night = Math.min(1, Math.max(0, (u - .5) / .35)); flies.visible = night > 0; flyMat.opacity = night;
    if (night > 0) {
      for (let i = 0; i < N; i++) { const f = home[i];
        at[i * 3] = f.x + Math.sin(time * .7 + f.p) * .5; const ahead = wrap(f.s - dist); at[i * 3 + 1] = ahead > 60 ? -50 : f.y + Math.sin(time * 1.3 + f.p * 2) * .3; at[i * 3 + 2] = -ahead; }
      fg.attributes.position.needsUpdate = true;
    }
  };
}

export default {
  id: 'medieval', name: 'Medieval', from: 1100, to: 1350,
  fog: [48, 232],
  sky: [
    { top: '#2462c4', mid: '#6db0ee', hor: '#cbe4f2', glow: '#ffe6b0', sun: '#ffefd0', sunI: 3.0, sky: '#bcd6ff', gnd: '#8d9a62', hemiI: 1.3, disc: [-32, 22], light: [-48, 42], cloud: '#ffffff', clouds: .9, haze: .34, glowPower: .35, disc2: [24, 17, .022], disc2Col: '#e8f0ff' },
    { top: '#0b1440', mid: '#223b7c', hor: '#52689f', glow: '#6c86c6', sun: '#a9bcff', sunI: 1.9, sky: '#8598e0', gnd: '#4a4468', hemiI: 1.45, disc: [-20, -9], light: [-32, 40], cloud: '#7688c0', clouds: .75, stars: .7, haze: .36, glowPower: 2.3, disc2: [24, 17, .022], disc2Col: '#e8f0ff' },
  ],
  land: {
    grass: { colours: ['#5f9a34', '#86b944', '#4a7f30', '#b0bf62'], count: 4600, tall: .34, wide: 12, bare: .26 },
    tint: ['#649636', '#7cab40', '#4d7c34', '#98ae58'], ripple: 0, pebbles: ['#9a958c', '#7d786f', '#b5ab98'],
    road: { wet: .6, puddles: 1, style: 2, marks: 0, verge: .7, a: '#6c6b74', b: '#85818a', tread: '#97918f', mark: '#aaa193', berm: '#a08560' },
    height(x, s, noise) {
      const st = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, d = Math.abs(x) - 5.4;
      return st(13, 32, d) * (noise(x, s, 40, 1) * 5 - .8) + st(30, 110, d) * (noise(x, s, 80, 3) * 16 - 1);
    },
  },
  //      model, azimuth, distance, scale, extra haze
  far: [['castle', -13, 500, 1.15, -.1], ['hills', 17, 600, 1.25, .04], ['watch', 34, 500, 1.3, -.02], ['hills', -42, 640, 1.4, .08],
    ['watch', -62, 560, 1.2, .1], ['hills', 58, 620, 1.3, .1], ['hills', 2, 840, 1.6, .2]],
  layout(k, { rand, put, scatter, models, block }) {
    const PI = Math.PI, face = side => (side < 0 ? 0 : PI);
    /** a building whose front faces the road, `gap` metres behind the verge */
    function house(name, side, along, gap = 0, scale = 1, turn = 0) {
      const g = models[name]; if (!g) return;
      const hx = g.userData.half[0] * scale, x = side * (5.5 + gap + hx);
      put(name, x, along, scale, face(side) + turn, { sink: 0 });
      block(x, along, Math.max(hx, g.userData.half[1] * scale));
    }
    const lamp = (side, along) => { put('lamp', side * 6.35, along, 1, face(side), { sink: 0 }); block(side * 6.35, along, .6); };
    const tree = (name, x, along, scale) => { put(name, x, along, scale, rand(0, 6.28), { sink: .1 }); block(x, along, 2 * scale); };
    const houses = ['houseA', 'houseB', 'cottage'];
    const town = k === 11 || k <= 3;
    if (town) {
      for (const side of [-1, 1]) {
        const o = (k + (side > 0 ? 1 : 0)) % 3;
        house(houses[o], side, 8, rand(.1, .7), rand(.98, 1.08));
        if ((k + (side > 0 ? 2 : 0)) % 4 === 1) house('stall', side, 20, .5, 1.05);
        else house(houses[(o + 1) % 3], side, 19.5, rand(.4, 1.4), rand(.9, 1));
        house(houses[(o + 2) % 3], side, 31.5, rand(.1, .8), rand(.98, 1.1));
        // a second row of roofs behind
        put(houses[(o + 1) % 3], side * rand(15, 17), 14, rand(.9, 1.15), face(side) + rand(-.3, .3), { sink: .1 });
        put(houses[o], side * rand(15, 18), 29, rand(.9, 1.15), face(side) + rand(-.3, .3), { sink: .1 });
      }
      lamp(-1, 14); lamp(1, 25.5);
      for (const side of [-1, 1]) {                    // greenery and market clutter in the gaps
        if (!(k === 2 && side > 0)) tree(k % 2 === (side > 0 ? 1 : 0) ? 'oak' : 'pine', side * rand(11.5, 13), 2, rand(.8, 1));
        put('fence', side * 6.1, side < 0 ? 25.5 : 14, .9, 0, { sink: .02 });
      }
      if (k === 2) house('tower', 1, 2.5, 6, 1);
    } else if (k === 4 || k === 5) {                    // under the town wall
      const side = k === 4 ? -1 : 1;
      for (let a = 4; a < 40; a += 8.05) if (!(k === 4 && a > 30)) put('wall', side * 8, a, 1, face(side), { sink: 0 });
      block(side * 8, 10, 3); block(side * 8, 26, 3);
      house('tower', side, k === 4 ? 36 : 3, .4, 1.05);
      house(k === 4 ? 'stall' : 'cottage', -side, 11, .8); house('houseA', -side, 24, 1.2); house('stall', -side, 34.5, .4);
      lamp(side, 19); lamp(-side, 29);
    } else if (k === 6) {                               // the gatehouse
      put('gate', 0, 20, 1, 0, { sink: 0, y: 0 }); block(-8.5, 20, 3.5); block(8.5, 20, 3.5);
      for (const side of [-1, 1]) { put('wall', side * 14.4, 20, 1, PI / 2, { sink: 0 }); put('wall', side * 22.4, 20, 1.02, PI / 2, { sink: 0 }); block(side * 16, 20, 4);
        lamp(side, 6); house('cottage', side, 33, 1.5, .95); }
    } else {                                            // fields, woods, mills
      for (const side of [-1, 1]) for (let a = 2.5; a < 40; a += 4.55) if ((k * 3 + (a | 0) + side) % 7 > 1) put('fence', side * 6.1, a, 1, 0, { sink: .02 });
      if (k === 7) { put('windmill', MILLS[0][1], 24, 1, MILLS[0][2], { sink: 0, y: 0 }); block(MILLS[0][1], 24, 4.5); house('cottage', 1, 14, 2, 1); }
      if (k === 9) { put('windmill', MILLS[1][1], 18, 1, MILLS[1][2], { sink: 0, y: 0 }); block(MILLS[1][1], 18, 4.5); house('cottage', -1, 28, 1.5, 1); }
      if (k === 8) { house('stall', -1, 16, 1.2, 1.1); house('houseA', 1, 26, 3, 1); }
      if (k === 10) { house('tower', -1, 20, 5, .95); house('stall', 1, 12, 1, 1); }
      lamp(k % 2 ? 1 : -1, 9);
      scatter('haystack', 2.4, [8, 24], [.7, 1.05], { big: true });
    }
    // trees fill every gap and the hills beyond
    for (const side of [-1, 1]) {
      if (!town && k !== 6) { tree('oak', side * rand(9, 13), rand(3, 9), rand(.85, 1.15)); tree('pine', side * rand(9, 14), rand(32, 37), rand(.9, 1.25)); }
    }
    scatter(['oak', 'pine', 'pine'], town ? 3 : 6, [town ? 21 : 10, 44], [.8, 1.35], { big: true, sink: .15 });
    scatter(['pine', 'pine', 'oak'], 5, [40, 100], [1.3, 2.3], { sink: .2 });
    scatter('tuft', town ? 16 : 30, [5.3, town ? 7 : 20], [.6, 1.3]);
  },
  extra,
  crash: { barrel: 'Barrel of trouble. Mostly trouble.', prickly: 'Found the pitchfork in the haystack.', log: 'The barricade did its one job.', ribs: 'The tavern sign says: duck.', ptero: 'Toasted by a very small dragon.',
    saguaro: 'The knight would not yield.', boulder: 'Cargo: one dinosaur, slightly dented.', wagon: 'Hay! Watch where you are going.', slab: 'Stormed the castle wall. Sideways.' },
};
