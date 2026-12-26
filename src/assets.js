// Which models there are, and how they get here.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import creatureBytes from '../assets/creatures.glb';
import propBytes from '../assets/props.glb';
import sceneryBytes from '../assets/scenery.glb';
import outfitBytes from '../assets/outfits.glb';
import raptorBytes from '../assets/dino-raptor.glb';
import raptorClothes from '../assets/outfits-raptor.glb';
import trexBytes from '../assets/dino-trex.glb';
import trexClothes from '../assets/outfits-trex.glb';
import trikeBytes from '../assets/dino-trike.glb';
import trikeClothes from '../assets/outfits-trike.glb';
import stegoBytes from '../assets/dino-stego.glb';
import stegoClothes from '../assets/outfits-stego.glb';
import paraBytes from '../assets/dino-para.glb';
import paraClothes from '../assets/outfits-para.glb';
import dinoBytes from '../assets/era-dino.glb';
import ancientBytes from '../assets/era-ancient.glb';
import medievalBytes from '../assets/era-medieval.glb';
import modernBytes from '../assets/era-modern.glb';
import futureBytes from '../assets/era-future.glb';
import dunesBytes from '../assets/era-dunes.glb';

export const DINO = { pip: [creatureBytes, outfitBytes], raptor: [raptorBytes, raptorClothes], trex: [trexBytes, trexClothes], trike: [trikeBytes, trikeClothes], stego: [stegoBytes, stegoClothes], para: [paraBytes, paraClothes] };
export const LAND = [[dinoBytes], [ancientBytes], [medievalBytes], [propBytes, sceneryBytes], [modernBytes], [futureBytes], [dunesBytes]];      // in the order of the eras
export const PTERO = creatureBytes;                        // the frontier's pterosaur lives in Pip's file

// Models are part of the page in the offline file (bytes), and separate files on the web (addresses).
const nap = ms => new Promise(r => setTimeout(r, ms));
let onSlow = () => {};
export const whenSlow = f => { onSlow = f; };
async function fetchBytes(url) {
  for (let n = 0; ; n++) {
    try {
      const r = await fetch(url); if (r.ok) return new Uint8Array(await r.arrayBuffer());
      if (r.status === 404 && !sessionStorage.getItem('renewed')) { sessionStorage.setItem('renewed', '1'); location.reload(); await new Promise(() => {}); }     // the game was updated while this page was opening
    } catch { /* no connection: try again */ }
    if (n === 1) onSlow(); await nap(Math.min(8000, 700 * 2 ** n));
  }
}
const files = new Map();
export const forget = () => files.clear();                 // once everything is built, the unpacked files can go
export const load = src => files.get(src) ?? files.set(src, (async () => { const b = typeof src === 'string' ? await fetchBytes(src) : src; return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''); })()).get(src);

export const nodesOf = g => Object.fromEntries(g.scene.children.map(c => [c.name, c]));
export const meshOf = nodes => Object.fromEntries(Object.entries(nodes).map(([n, c]) => [n, c.isMesh ? c : c.getObjectByProperty('isMesh', true)]));
