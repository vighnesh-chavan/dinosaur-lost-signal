// Pictures of one era with the real engine, before it is part of the game.
//   node test/era.mjs <id> [out dir]      env LINEUP=1: hazards in a row instead of on the road
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const [id, out = `shots/eras/${id}`] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const glb = id === 'frontier' ? ['props', 'scenery'] : [`era-${id}`], line = !!process.env.LINEUP;
writeFileSync(`${out}/entry.js`, `
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import def from '${process.cwd()}/src/eras/${id}.js';
import { makeWorld, makeSolid } from '${process.cwd()}/src/world.js';
import { makePicture } from '${process.cwd()}/src/fx.js';
import { KINDS } from '${process.cwd()}/src/course.js';
${glb.map((g, i) => `import b${i} from '${process.cwd()}/assets/${g}.glb';`).join('\n')}
const files = [${glb.map((_, i) => 'b' + i)}], nodes = {}, models = {};
for (const b of files) { const g = await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''); for (const c of g.scene.children) { nodes[c.name] = c; models[c.name] = c.isMesh ? c : c.getObjectByProperty('isMesh', true); } }
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('view') }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.info.autoReset = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, .1, 1500), pic = makePicture(renderer, scene, camera, false);
renderer.setSize(innerWidth, innerHeight, false); pic.resize(innerWidth, innerHeight, 1); camera.position.set(0, 3.6, 7); camera.lookAt(0, 1.3, -8);
const world = makeWorld(scene, renderer, [{ def, models }], {}), kinds = Object.keys(KINDS).filter(k => KINDS[k].act !== 'take'), missing = kinds.filter(k => !nodes[k]);
if (missing.length) console.log('missing hazards:', missing.join(' '));
const solid = makeSolid(), haz = new THREE.Group(); scene.add(haz);
kinds.forEach((k, i) => { if (!nodes[k]) return; const o = nodes[k].clone(true); o.traverse(m => { if (m.isMesh) { m.material = solid; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; } });
  const spot = { barrel: [-2.3, -7], prickly: [2.3, -8], ptero: [0, -7.5], saguaro: [-2.3, -17], boulder: [0, -18], wagon: [2.3, -20], log: [0, -29], ribs: [0, -38], slab: [2.3, -48] }[k]; o.position.set(spot[0], k === 'ptero' ? 1.6 : 0, spot[1]); haz.add(o); });
haz.visible = ${line};
window.shot = (dist, u, h = 0) => { haz.visible = !!h; world.update(dist, u, 1 / 60, 0); renderer.info.reset(); pic.set(0, 0); pic.render(); return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; };
window.move = (x, y, z, a, b, c) => { camera.position.set(x, y, z); camera.lookAt(a, b, c); };
shot(0, 0); window.ready = true;`);
execFileSync('node', ['build.mjs', `${out}/era.html`, `${out}/entry.js`], { stdio: 'inherit' });
execFileSync('node', ['test/shoot.mjs', `${out}/era.html`, out, ...(process.argv.length > 4 ? process.argv.slice(4) : ['js:shot(20,0)', 'pic:start', 'js:shot(200,.5)', 'pic:middle', 'js:shot(345,1)', 'pic:end', 'js:shot(100,.5,1)', 'pic:hazards'])], { stdio: 'inherit' });
