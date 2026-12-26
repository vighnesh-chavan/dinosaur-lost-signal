// The glow pass draws its texture and never touches the full-size picture. No GPU: a fake renderer writes down the draws.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WebGLRenderTarget } from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { makeGlow } from '../src/glow.js';

function draw(pass) {
  const draws = [], clears = []; let target = null;
  const renderer = { autoClear: true, state: { buffers: { stencil: { setTest() {} } } }, getClearColor: c => c, getClearAlpha: () => 1, setClearColor() {},
    setRenderTarget(t) { target = t; }, clear() { clears.push(target); },
    render(mesh) { draws.push({ target, material: mesh.material, visible: mesh.material.visible }); } };      // read now: the mesh is reused
  const read = new WebGLRenderTarget(64, 64);
  pass.render(renderer, new WebGLRenderTarget(64, 64), read, 0, false);
  return { read, draws, clears, onRead: draws.filter(d => d.target === read) };
}
/** runs make() as if UnrealBloomPass kept `name` somewhere else: reading it gives `seen` until restore() */
function hide(name, seen, make) {
  const kept = new WeakMap(); let hidden = true;
  Object.defineProperty(UnrealBloomPass.prototype, name, { configurable: true, set(v) { kept.set(this, v); }, get() { return hidden ? seen() : kept.get(this); } });
  try { return { made: make(), restore() { hidden = false; } }; } catch (e) { delete UnrealBloomPass.prototype[name]; throw e; }
}

test('this three.js still has what the shortcut uses', () => {
  const p = new UnrealBloomPass();
  assert.equal(typeof p._fsQuad?.render, 'function'); assert.ok('material' in p._fsQuad);
  assert.ok(p.blendMaterial); assert.ok(p.renderTargetsHorizontal?.[0]?.texture);
});

test('draws the glow texture and nothing into the picture', () => {
  const { pass, texture } = makeGlow(), { read, draws, clears, onRead } = draw(pass);
  assert.equal(onRead.length, 0, 'the full-size blend was not skipped'); assert.ok(!clears.includes(read));
  assert.equal(draws.length, 12);       // bright parts, five blurs both ways, composite
  const last = draws.at(-1); assert.equal(last.material, pass.compositeMaterial); assert.equal(last.target.texture, texture);
  assert.ok(draws.every(d => d.visible));
  assert.deepEqual([pass.strength, pass.radius, pass.threshold, pass.resolution.x, pass.resolution.y], [.28, .6, 1, 256, 256]);
});

test('without the private quad the blend is still invisible', () => {
  const { made: { pass }, restore } = hide('_fsQuad', () => undefined, makeGlow);
  try {
    restore(); const { draws, onRead } = draw(pass);
    assert.equal(draws.length, 13); assert.equal(onRead.length, 1);
    assert.equal(onRead[0].material, pass.blendMaterial); assert.equal(onRead[0].visible, false);
    assert.ok(draws.slice(0, 12).every(d => d.visible));
  } finally { delete UnrealBloomPass.prototype._fsQuad; }
});

for (const [name, seen] of [['blendMaterial', () => undefined], ['renderTargetsHorizontal', () => []]])
  test(`says where to look if ${name} is gone`, () => {
    assert.throws(() => hide(name, seen, makeGlow), e => /three\.js/.test(e.message) && e.message.includes('src/glow.js'));
  });

test('works at half size', () => {
  const { pass, texture } = makeGlow(), bright = pass.renderTargetBright;
  pass.setSize(1000, 600);
  assert.deepEqual([bright.width, bright.height, texture.image.width, texture.image.height], [250, 150, 250, 150]);
  pass.setSize(1, 1);       // what the composer asks for before the first resize
  assert.ok(bright.width >= 1 && pass.separableBlurMaterials.every(m => Number.isFinite(m.uniforms.invSize.value.x)));
});
