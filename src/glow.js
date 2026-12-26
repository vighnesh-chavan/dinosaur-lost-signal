// The glow. three.js's bloom pass ends by blending its result over the whole picture; the grade pass in fx.js adds the
// glow itself, so here that last blend is switched off and only the small glow texture is made.
import { Vector2 } from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

export function makeGlow() {
  const pass = new UnrealBloomPass(new Vector2(256, 256), .28, .6, 1), texture = pass.renderTargetsHorizontal?.[0]?.texture;
  if (!pass.blendMaterial || !texture) throw new Error('This three.js version changed UnrealBloomPass (no blendMaterial or renderTargetsHorizontal[0]): update src/glow.js');
  pass.blendMaterial.visible = false;       // public: the blend draws nothing, so the glow is never added twice
  // private, so only used if it is there: not drawing at all also saves a full-size multisample resolve
  const quad = pass._fsQuad;
  if (typeof quad?.render === 'function') { const draw = quad.render.bind(quad); quad.render = r => { if (quad.material !== pass.blendMaterial) draw(r); }; }
  const size = pass.setSize.bind(pass); pass.setSize = (w, h) => size(Math.max(1, w / 2), Math.max(1, h / 2));       // glow is soft: quarter size looks the same
  return { pass, texture };
}
