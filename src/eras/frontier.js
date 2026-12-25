// 1870: the red desert, wagons and cacti. Also the worked example for the other eras.
export default {
  id: 'frontier', name: 'Frontier', from: 1850, to: 1899,
  fog: [40, 225],
  sky: [
    { top: '#2f6cbc', mid: '#8fc0de', hor: '#f6d3a2', glow: '#ffc472', sun: '#ffdcae', sunI: 3.1, sky: '#b4ccf0', gnd: '#c8905f', hemiI: 1.28, disc: [-27, 14], light: [-55, 38], cloud: '#fff0dc', clouds: .8 },
    { top: '#33306e', mid: '#c0587a', hor: '#ff9152', glow: '#ff6a2a', sun: '#ff9048', sunI: 3.0, sky: '#9a82c8', gnd: '#b0603f', hemiI: 1.3, disc: [7, 4.5], light: [-62, 25], cloud: '#ff9a78', clouds: 1, stars: .08, discSize: 1.7 },
  ],
  land: {
    grass: { colours: ['#c8a050', '#a98a48', '#8f8a4a'], count: 1300, tall: .3, wide: 12, bare: .54 },
    tint: ['#e59a55', '#f0b96e', '#c96f42', '#f7d394'], ripple: 1, pebbles: ['#b0704a', '#8f5638', '#c98a60'],
    road: { style: 0, marks: 0, a: '#844f3b', b: '#9d6f4a', tread: '#b18259', mark: '#dcb686', berm: '#eeb878' },
    height(x, s, noise) {
      const st = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, d = Math.abs(x) - 5.4;
      const ridge = 1 - Math.abs(noise(x * .8, s + x * .7, 30, 2) * 2 - 1);
      return st(0, 7, d) * (noise(x, s, 16, 1) * 1.7 + ridge * ridge * 1.3 - .35) + st(12, 60, d) * (noise(x, s, 48, 3) * 9 + ridge * 3 - 1);
    },
  },
  //      model, azimuth, distance, scale, extra haze
  far: [['mesaA', -34, 520, 1.5, -.04], ['mesaB', -16, 700, 1.3, .16], ['mesaC', 25, 560, 1.55, -.04], ['mesaA', 45, 640, 1.8, .1], ['mesaB', -58, 600, 1.7, .08],
    ['mesaC', 1, 850, 1.1, .25], ['mesaB', 72, 520, 1.5, .02], ['mesaB', 13, 760, 1.0, .2]],
  layout(k, { scatter, landmark, put, block, models }) {
    if (k === 1) landmark('sign', 5.6, 14, 1.25, -.25, { sink: 0 });
    if (k === 7) landmark('sign', -5.6, 30, 1.25, .3, { sink: 0 });
    if (k === 2) landmark('mast', -13, 18, 1.15, .5);
    if (k === 9) landmark('mast', 17, 8, 1.3, -2.4);
    if (k === 4) landmark('skull', 9, 20, 1.3, -.7, { sink: .12 });
    if (k === 11) landmark('skull', -11, 12, 1.5, .9, { sink: .15 });
    if (k === 3) landmark('ribcage', -10, 14, 1.4, .5, { sink: .1 });
    if (k === 6 && models.arch) { put('arch', 0, 20, 1, 0, { sink: 0, y: 0 }); block(-9, 20, 4); block(9, 20, 4); }
    const rocks = ['rockA', 'rockB', 'rockC'];
    scatter(rocks[k % 3], 1, [9, 22], [1.3, 2.3], { big: true, sink: .2 });
    scatter('joshua', 1.7, [8, 34], [.75, 1.3], { big: true });
    scatter('cactusFar', 2, [9, 38], [.8, 1.4], { big: true });
    scatter(rocks, 6, [5.8, 30], [.25, .9], { sink: .15, tilt: .15 });
    scatter('agave', 3, [5.6, 18], [.6, 1.15]);
    scatter('tuft', 17, [5.4, 26], [.7, 1.6]);
    scatter('cactusFar', 2, [36, 90], [1.2, 2]);
    scatter('joshua', 1.5, [36, 90], [1.2, 1.9]);
    scatter(rocks, 2, [34, 110], [2, 4.5], { sink: .25, sy: .8 });
  },
  crash: { barrel: 'Barrel cactus, meet Pip.', prickly: 'That cactus was pricklier than it looked.', log: 'Tripped over a petrified log.', ribs: 'Old bones, low ceiling.', ptero: 'A pterodactyl had right of way.',
    saguaro: 'A tall cactus did not step aside.', boulder: 'The boulder won.', wagon: 'Parked wagon. Unparked dino.', slab: 'Clipped the ledge once too often.' },
};
