// A track for looking at the six dinosaurs. node build.mjs shots/dinos/x.html test/dinos.mjs, then test/shoot.mjs with js:pose({...}) and pic:.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import pip from '../assets/creatures.glb'; import raptor from '../assets/dino-raptor.glb'; import trex from '../assets/dino-trex.glb'; import trike from '../assets/dino-trike.glb'; import stego from '../assets/dino-stego.glb'; import para from '../assets/dino-para.glb';
import { makeKit, makeRunner } from '../src/pip.js'; import { makeBoost } from '../src/boost.js';
const load = b => new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
const r = new THREE.WebGLRenderer({ canvas: document.getElementById('view'), antialias: true, preserveDrawingBuffer: true }); r.setSize(innerWidth, innerHeight); r.shadowMap.enabled = true; r.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, .1, 100); scene.background = new THREE.Color('#c9b08a');
scene.add(new THREE.HemisphereLight('#dfefff', '#b58a5a', 1.6)); const sun = new THREE.DirectionalLight('#ffe2b0', 3); sun.position.set(5, 9, 6); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 8, bottom: -8 }); sun.shadow.mapSize.set(2048, 2048); scene.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: '#d8a86a' })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const all = []; let i = 0;
for (const [id, b] of Object.entries({ pip, raptor, trex, trike, stego, para })) { const g = await load(b), kit = makeKit(id, g.scene, null), run = makeRunner(kit), root = new THREE.Group(); run.root.rotation.y = Math.PI; root.add(run.root); root.position.x = (i++ - 2.5) * 2.1; scene.add(root); all.push({ id, run, root, boost: makeBoost(root, id) }); }
/** poses all six: secs of animation, then one picture. from: 'back' | 'front' | 'side' | 'face' (close, needs only). only: one id */
window.pose = ({ mode = 'run', secs = 1, dash = 0, attack = 0, side = 1, from = 'back', only, speed = 26, vy = 0, hurt = 0 }) => {
  const dt = 1 / 60; for (const a of all) { a.root.visible = !only || a.id === only;
    for (let k = 0, n = Math.round(secs / dt); k < n; k++) { const at = attack ? Math.max(.001, 1 - attack * (k + 1) / n) : 0; a.run.update(dt, { mode, speed, vy, t: k * dt, dash, attack: at, side, hurt }); scene.updateMatrixWorld(); a.boost.update(dt, k * dt, dash > 0, a.run); a.boost.attack(at ? 1 - at : -1, side); } }
  const x = only ? all.find(a => a.id === only).root.position.x : 0, d = only ? 6 : 14;
  cam.position.set(x + (from === 'side' ? d : 0), only ? 2.6 : 4, from === 'back' ? d : from === 'front' ? -d : 0); cam.lookAt(x, .95, 0); if (from === 'face') { cam.position.set(x + 1.15 * side, 1.36, -2.0); cam.lookAt(x, 1.36, -.72); } r.render(scene, cam); return r.info.render.triangles; };
pose({}); window.ready = true;
