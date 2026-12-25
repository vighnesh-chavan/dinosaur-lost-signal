// 12,000 AD: a desert planet of knife dunes, black rock citadels, dead starships and a whale that swims the sand.
import { glowUniform, bendUniforms } from '../world.js';

const TOWERS = [[0, -12.5, 30], [3, 13, 16], [5, -14, 34], [8, 12.5, 8]].map(([k, x, a]) => ({ k, x, along: a, s: k * 40 + a }));
const HUB = 15, WX = -85, WY = -66, WZ = -470;

export default {
  id: 'dunes', name: 'Shifting Sands', from: 12000, to: 12099,
  fog: [48, 228],
  sky: [
    { top: '#4f7fae', mid: '#cbbf9e', hor: '#efcf94', glow: '#ffe2a0', sun: '#ffeac4', sunI: 2.7, sky: '#bcc8e4', gnd: '#b0814e', hemiI: 1.12, disc: [-15, 15], light: [-52, 38], cloud: '#fff2d6', clouds: .35, haze: .34, glowPower: .75, disc2: [-29, 15.5, .037], disc2Col: '#f4e8da' },
    { top: '#0c0f30', mid: '#2a2352', hor: '#87402c', glow: '#c2481c', sun: '#d98a66', sunI: 1.8, sky: '#7486d0', gnd: '#4e3a46', hemiI: 1.5, disc: [-23, 3], light: [-58, 27], cloud: '#7a4660', clouds: .5, stars: .9, discSize: 1.3, haze: .34, glowPower: 2.1, disc2: [-29, 15.5, .037], disc2Col: '#c4e6ff' },
  ],
  land: {
    tint: ['#cda264', '#dfbd80', '#a38c72', '#ecd29c'], ripple: 1.3, pebbles: ['#2c262a', '#4c3e3c', '#93795c'],
    road: { wet: .16, puddles: .4, style: 1, marks: 0, a: '#54494a', b: '#736261', tread: '#c2a47a', mark: '#e8d3a8', berm: '#d4ac72' },
    height(x, s, noise) {
      const st = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, d = Math.abs(x) - 5.4;
      const ridge = 1 - Math.abs(noise(x * .9, s + x * 1.1, 60, 1) * 2 - 1);
      return st(3, 9, d) * (noise(x, s, 16, 2) * .9 - .3) + st(11, 28, d) * ridge * ridge * ridge * 6.5 + st(30, 100, d) * (noise(x, s, 96, 3) * 11 - 1);
    },
  },
  //      model, azimuth, distance, scale, extra haze
  far: [['farCitadel', 22, 560, 1.0, -.04], ['farCitadel', -52, 640, 1.15, .06], ['farWreck', -34, 600, 1.05, .02], ['farWreck', 56, 500, .8, .02],
    ['farDune', -30, 720, 1.2, .08], ['farDune2', 41, 400, .95, -.08], ['farDune', 9, 700, 1.3, .1], ['farDune2', -46, 450, 1.1, -.04], ['farDune', 66, 470, 1.1, -.02], ['farDune2', -3, 820, 1.4, .2], ['farDune', -68, 500, 1.2, 0]],
  layout(k, { scatter, landmark, put, block, side }) {
    // hero pieces are placed by hand, facing the road
    for (const t of TOWERS) if (t.k === k) { put('tower', t.x, t.along, 1, 0, { sink: 0, y: 0 }); block(t.x, t.along, 3); }
    const hero = (name, x, along, scale, yaw, r, opt) => { put(name, x, along, scale, yaw, opt); block(x, along, r); };
    if (k === 1) hero('citadel', -16.5, 22, 1, .12, 9, { sink: .1 });
    if (k === 7) hero('citadel', 17, 16, 1.1, Math.PI - .1, 10, { sink: .1 });
    if (k === 10) hero('citadel', -23, 20, 1.25, -.1, 11, { sink: .1 });
    if (k === 2) { hero('outpost', 10.8, 10, 1, Math.PI - .15, 4.5); hero('outpost', 16, 24, .85, Math.PI + .3, 4); }
    if (k === 6) hero('outpost', 11, 30, 1.05, Math.PI + .1, 4.5);
    if (k === 9) { hero('outpost', -10.5, 6, .95, .2, 4.5); }
    if (k === 11) hero('outpost', -12, 26, 1.1, -.2, 5);
    if (k === 0) hero('bones', 13.5, 18, 1, .18, 10, { sink: .1 });
    if (k === 6) hero('bones', -14, 14, 1.15, -.25, 12, { sink: .1 });
    if (k === 4) hero('wreck', -16, 18, 1.15, .45, 11, { sink: .15 });
    if (k === 11) hero('wreck', 18, 14, 1.25, -.6, 12, { sink: .15 });
    if (k === 3) hero('fin', -13, 30, 1, .35, 6, { sink: .05 });
    if (k === 8) hero('fin', 15, 30, 1.15, -.4, 7, { sink: .05 });
    if (k === 5) hero('gate', 0, 6, 1, 0, 1, { sink: 0, y: 0 });
    if (k === 5) { block(-11, 6, 4); block(11, 6, 4); }
    scatter('spire', .9, [15, 36], [.6, 1.4], { big: true, sink: .12 });
    scatter('debris', 1.3, [6.4, 15], [.7, 1.2], { big: true });
    scatter('crystal', 2.3, [5.7, 20], [.45, 1.05], { sink: .1, tilt: .12 });
    scatter('shard', 5, [5.7, 24], [.4, 1.1], { sink: .15, tilt: .15 });
    scatter('grass', 11, [5.3, 22], [.65, 1.35]);
    scatter('spire', 1.2, [45, 100], [1.6, 2.8], { sink: .25 });
    scatter('shard', 2, [30, 90], [2.5, 5], { sink: .2 });
  },
  extra({ THREE, group, far, models, solid, bend, scene, PERIOD }) {
    const mod = (a, n) => ((a % n) + n) % n, fogCol = scene.fog.color;

    // ---- wind harvester blades, one draw call
    let blades = null;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), Z = new THREE.Vector3(0, 0, 1);
    if (models.blades) {
      blades = new THREE.InstancedMesh(models.blades, solid, TOWERS.length);
      blades.instanceMatrix.setUsage(THREE.DynamicDrawUsage); blades.frustumCulled = false; blades.castShadow = true;
      for (let i = 0; i < TOWERS.length; i++) blades.setColorAt(i, new THREE.Color('#fff'));
      group.add(blades);
    }

    // ---- the dune whale: swims an arc far away, rising out of the sand and diving back
    let whale = null;
    if (models.whale) {
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false });
      mat.onBeforeCompile = sh => {
        sh.uniforms.hazeCol = { value: fogCol }; sh.uniforms.glowPower = glowUniform;
        sh.vertexShader = 'varying float vUp;\n' + sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvUp = (modelMatrix * vec4(transformed, 1.0)).y;');
        sh.fragmentShader = 'uniform vec3 hazeCol; uniform float glowPower; varying float vUp;\n' + sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb;')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * (1.0 - vColor.a) * glowPower;')
          .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeCol, clamp(0.12 + 0.88 * (1.0 - smoothstep(1.0, 18.0, vUp)), 0.0, 1.0));');
      };
      mat.customProgramCacheKey = () => 'dunewhale';
      whale = new THREE.Mesh(models.whale, mat); whale.frustumCulled = false; whale.scale.setScalar(1.2); far.add(whale);
    }

    // sand thrown up where the whale breaks the surface
    const px = new Uint8Array(64 * 64 * 4);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const d = Math.hypot(x - 31.5, y - 31.5) / 31.5, n = .75 + .25 * Math.sin(x * .55) * Math.sin(y * .7 + x * .2); px.set([255, 255, 255, 255 * Math.max(0, 1 - d) ** 1.4 * n], (y * 64 + x) * 4); }
    const puff = new THREE.DataTexture(px, 64, 64); puff.magFilter = puff.minFilter = THREE.LinearFilter; puff.needsUpdate = true;
    const sandCol = new THREE.Color('#d9a062'), splash = whale ? [0, 1].map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: '#f0c682', fog: false, transparent: true, depthWrite: false })); far.add(s); return s; }) : [];

    // ---- a ringed giant hanging in the sky
    const dir = (az, el, r) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return new THREE.Vector3(Math.sin(a) * Math.cos(e) * r, Math.sin(e) * r, -Math.cos(a) * Math.cos(e) * r); };
    const planet = new THREE.Group(); planet.position.copy(dir(27, 14.5, 1100)); planet.rotation.set(.32, -.3, -.36); group.add(planet);
    const skyMat = (frag, extra = {}) => new THREE.ShaderMaterial({ transparent: true, uniforms: { hazeCol: { value: fogCol } }, ...extra,
      vertexShader: 'varying vec3 vP, vN; void main(){ vP = position; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 hazeCol; varying vec3 vP, vN;\nvoid main(){ ${frag}\n #include <tonemapping_fragment>\n #include <colorspace_fragment>\n }` });
    const globe = new THREE.Mesh(new THREE.SphereGeometry(86, 48, 32), skyMat(`
      float y = vP.y / 86.0, w = y * 9.0 + sin(vP.x * 0.045 + y * 7.0) * 0.5;
      vec3 c = mix(vec3(0.66, 0.30, 0.17), vec3(0.95, 0.72, 0.46), 0.5 + 0.5 * sin(w));
      c = mix(c, vec3(0.34, 0.2, 0.25), smoothstep(0.35, 1.0, sin(w * 2.3 + 1.7)) * 0.55);
      float lit = smoothstep(-0.35, 0.75, dot(vN, normalize(vec3(-0.75, 0.25, 0.6))));
      float rim = 1.0 - clamp(vN.z, 0.0, 1.0);
      c = c * (0.16 + 0.95 * lit) + vec3(1.0, 0.7, 0.45) * pow(rim, 3.0) * lit * 0.5;
      gl_FragColor = vec4(mix(c, hazeCol, 0.24 + 0.2 * (1.0 - lit)), 0.95);`));
    globe.renderOrder = 2; planet.add(globe);
    const ring = new THREE.Mesh(new THREE.RingGeometry(108, 178, 96, 1), skyMat(`
      float r = (length(vP.xy) - 108.0) / 70.0;
      float band = 0.55 + 0.45 * sin(r * 34.0) * sin(r * 13.0 + 1.0);
      float a = band * smoothstep(0.0, 0.08, r) * smoothstep(1.0, 0.85, r) * (1.0 - 0.85 * smoothstep(0.03, 0.0, abs(r - 0.62)));
      gl_FragColor = vec4(mix(vec3(1.0, 0.82, 0.6), hazeCol, 0.22), a * 0.8);`, { side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -1.32; ring.renderOrder = 3; planet.add(ring);

    // ---- spice coloured plumes blowing off the dunes: soft billboards, animated wholly on the GPU
    const N = 180, at = new Float32Array(N * 4), geo = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1); geo.index = quad.index; geo.setAttribute('position', quad.attributes.position);
    for (let i = 0; i < N; i++) {
      const src = Math.floor(i / 18), sx = (src % 2 ? 1 : -1) * (17 + (src * 7.3) % 19);
      at.set([sx, (src * 137) % PERIOD, (i % 18) / 18 + (src * .37) % 1 / 18, (i * .618) % 1], i * 4);
    }
    geo.setAttribute('seed', new THREE.InstancedBufferAttribute(at, 4)); geo.instanceCount = N;
    const dust = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { dist: { value: 0 }, dusk: { value: 0 }, time: { value: 0 }, hazeCol: { value: fogCol } },
      vertexShader: `attribute vec4 seed; uniform float dist, time; varying vec2 vUv; varying float vA, vR;
        void main(){
          float life = fract(seed.z + time * 0.085), ahead = mod(seed.y - dist + 160.0, ${PERIOD}.0) - 160.0;
          vec3 transformed = vec3(seed.x + life * 11.0 + sin(seed.w * 40.0) * 1.2, 2.0 + life * (3.0 + seed.w * 3.0) + seed.w, -ahead + (seed.w - 0.5) * 6.0);
          #include <project_vertex>
          mvPosition.xy += position.xy * (1.6 + life * 8.0) * vec2(1.5, 0.8); gl_Position = projectionMatrix * mvPosition;
          vUv = position.xy * 2.0; vR = seed.w;
          vA = sin(life * 3.14159) * (1.0 - smoothstep(150.0, 220.0, ahead)) * smoothstep(-20.0, 10.0, ahead);
        }`,
      fragmentShader: `uniform vec3 hazeCol; uniform float dusk; varying vec2 vUv; varying float vA, vR;
        void main(){
          float r = length(vUv), a = vA * smoothstep(1.0, 0.1, r) * 0.3;
          if (a < 0.004) discard;
          gl_FragColor = vec4(mix(vec3(0.72, 0.36, 0.14), vec3(0.95, 0.68, 0.34), vR), a);
          gl_FragColor.rgb = mix(gl_FragColor.rgb * (1.0 - 0.5 * dusk), hazeCol, 0.3 + 0.45 * dusk);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    bend(dust);
    const plumes = new THREE.Mesh(geo, dust); plumes.frustumCulled = false; plumes.renderOrder = 4; group.add(plumes);

    return ({ time, dist, u }) => {
      if (blades) {
        for (let i = 0; i < TOWERS.length; i++) {
          const t = TOWERS[i], ahead = mod(t.s - dist + 160, PERIOD) - 160, seen = ahead < 232 && ahead > -30;
          q.setFromAxisAngle(Z, time * (.75 + i * .07) + i * 1.7); p.set(t.x, HUB, -ahead + .9);
          m.compose(p, q, one); if (!seen) m.makeScale(0, 0, 0); blades.setMatrixAt(i, m);
        }
        blades.instanceMatrix.needsUpdate = true;
      }
      if (whale) {
        const T = 19, c = mod(time + 6 + dist / 90, T), th = -1.7 + Math.min(1, c / 15) * 3.8;   // a breach, then a while under the sand
        whale.visible = c < 15; whale.position.set(WX, WY, WZ); whale.rotation.z = -th;
        const half = Math.sqrt((90 * 1.2) ** 2 - (WY - 6) ** 2);
        for (let i = 0; i < splash.length; i++) {
          // strongest while some part of the body is passing through that point
          const s = splash[i], at = (i ? 1 : -1) * Math.acos((6 - WY) / 108), k = Math.max(0, Math.min(1, (th + .85 - at) * 3, (at - th + 1.0) * 3));
          s.visible = whale.visible && k > 0; s.material.opacity = k * .7; s.material.color.copy(sandCol).lerp(fogCol, .6);
          const big = 34 + 26 * k + 3 * Math.sin(time * 5 + i * 2);
          s.position.set(WX + (i ? half : -half), 14, WZ + 12); s.scale.set(big * 1.5, big, 1);
        }
      }
      dust.uniforms.dusk.value = u; dust.uniforms.dist.value = dist; dust.uniforms.time.value = time;
    };
  },
  crash: { barrel: 'Scrap canisters. Not the snack kind.', prickly: 'Shiny crystals, very pointy.', log: 'The pipeline was not a suggestion.', ribs: 'Ducking is free, even in the year 12,000.', ptero: 'A sand manta took the right of way.',
    saguaro: 'The wind vane saw you coming.', boulder: 'That rock fell from space to be there.', wagon: 'The dune crawler does not brake.', slab: 'Starship hull: still very hard.' },
};
