// The other people in a race: their dinosaurs, name tags and boosts, placed relative to your own runner.
import * as THREE from 'three';
import { bend } from './world.js';
import { LANE_W } from './course.js';
import { makeRunner } from './pip.js';
import { makeBoost } from './boost.js';
import { SEAT_COLOURS } from './species.js';
import { RACE, gridX } from './race.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const NEAR = 2.4, SPREAD = [-.8, .8, -.45, .45, -1, 1];         // side steps, so runners at the same spot do not melt together

function makeTag(name, colour) {
  const c = document.createElement('canvas'), W = c.width = 512, H = c.height = 112, g = c.getContext('2d');
  g.font = '800 58px system-ui, -apple-system, "Segoe UI", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(W - 8, g.measureText(name).width + 64), x = (W - w) / 2;
  g.fillStyle = 'rgba(16,14,30,.72)'; g.beginPath(); g.roundRect(x, 10, w, H - 28, 40); g.fill();
  g.fillStyle = colour; g.beginPath(); g.moveTo(W / 2 - 15, H - 19); g.lineTo(W / 2 + 15, H - 19); g.lineTo(W / 2, H - 2); g.fill(); g.lineWidth = 6; g.strokeStyle = colour; g.stroke();
  g.beginPath(); g.roundRect(x + 3, 13, w - 6, H - 34, 38); g.stroke();
  g.fillStyle = '#fff'; g.fillText(name, W / 2, H / 2 - 6, w - 44);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, H / W), bend(new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false, toneMapped: false })));
  m.renderOrder = 6; m.frustumCulled = false; m.userData.free = () => { map.dispose(); m.geometry.dispose(); m.material.dispose(); };
  return m;
}

export function makeRivals(scene, kits, dust) {
  const placed = [], actors = new Map(), pool = [];                            // pool: finished dinosaurs, reused by species
  function take(dino) {
    const i = pool.findIndex(a => a.dino === dino); if (i >= 0) return pool.splice(i, 1)[0];
    const root = new THREE.Group(), runner = makeRunner(kits[dino], { fades: true }); runner.root.rotation.y = Math.PI; root.add(runner.root); scene.add(root);
    return { dino, root, runner, boost: makeBoost(root, dino), pose: { mode: 'idle', t: 0 }, fade: 0, tag: null, move: 9 };
  }
  const release = a => { a.tag?.userData.free(); a.tag?.removeFromParent(); a.tag = null; a.root.visible = false; pool.push(a); };
  return {
    actors,
    /** players: [{ id, name, dino, seat }] without yourself. Do this before the start, never during a race. */
    set(players, outfit) {
      for (const a of actors.values()) release(a); actors.clear();
      for (const p of players) { const a = take(p.dino); a.seat = p.seat; a.fade = 0; a.tag = makeTag(p.name, SEAT_COLOURS[p.seat]); scene.add(a.tag); a.root.visible = a.tag.visible = false; a.runner.setOutfit(outfit); actors.set(p.id, a); }
    },
    outfit(id) { for (const a of actors.values()) a.runner.setOutfit(id); },
    clear() { this.set([]); },
    /** you: { dist, x }. from, to: the stretch of course whose era is on screen. */
    update(dt, clock, you, list, line, from, to, camera, scroll) {
      placed.length = 0;
      for (const r of list) {
        const a = actors.get(r.id); if (!a) continue;
        const z = you.dist - r.dist, on = !r.left && z < NEAR + 1 && z > -170 && r.dist >= from && r.dist < to;
        // solid when beside or ahead; see-through when right in front of you or slipping behind, so that hazards stay visible
        const same = 1 - clamp((Math.abs(r.x - you.x) - .6) / 1.1, 0, 1), close = line ? 0 : same * clamp((z + 11) / 4, 0, 1) * (z > -1.6 ? .45 : 1);
        const want = !on || z > NEAR ? 0 : r.away ? .3 : 1 - .55 * close;
        a.fade += (want - a.fade) * ease(10, dt); a.root.visible = a.fade > .03; a.tag.visible = a.root.visible && z < 1.2; if (!a.root.visible) continue;
        const near = 1 - clamp((Math.abs(z) - 1.5) / 3, 0, 1), x = r.x + (gridX(a.seat) - r.x) * line + SPREAD[a.seat] * near * same * (1 - line);
        a.root.position.set(x, r.y, z); a.runner.fade(a.fade);
        const mode = r.mode === 'dash' || r.mode === 'hurt' ? 'run' : r.mode; a.pose.hurt = r.mode === 'hurt' ? 1 : 0; if (mode !== a.pose.mode) { a.pose.mode = mode; a.pose.t = 0; } else a.pose.t += dt;
        a.pose.speed = Math.max(r.speed, 4); a.pose.vy = r.vy; a.pose.lean = clamp((r.lane * LANE_W - r.x) / LANE_W, -1, 1); a.pose.dash = r.dash; a.pose.pitch = 0;
        if (r.attack > .05 && a.move > 1.2) { a.move = 0; a.pose.side = r.side || 1; } a.move += dt;       // plays through at its own pace, however late the news
        const u = a.move < RACE.attack ? a.move / RACE.attack : -1; a.pose.attack = u < 0 ? 0 : 1 - u; a.boost.attack(u, a.pose.side);
        a.runner.root.visible = !(r.grace > .15 && !r.done && Math.sin(clock * 38) > .35);
        a.runner.update(dt, a.pose);
        const tip = a.boost.update(dt, clock, r.dash > 0, a.runner);
        if (tip && r.dash > 0 && z > -60 && Math.random() < dt * 26) dust.sparkle(tip.x, tip.y, tip.z, a.boost.tone[0], 2);
        const far = Math.max(4, camera.position.z - z), size = clamp(far * .115, 1.25, 5.2);
        let lift = 0; for (const p of placed) if (Math.abs(p.x - x) < 1.3 && Math.abs(p.z - z) < 5) lift = Math.max(lift, p.lift + size * .2);
        placed.push({ x, z, lift });                                                  // tags in a crowd stack up instead of covering each other
        a.tag.position.set(x, r.y + 2.2 + size * .13 + lift, z); a.tag.quaternion.copy(camera.quaternion); a.tag.scale.setScalar(size); a.tag.material.opacity = Math.min(1, a.fade * 1.5) * clamp((170 + z) / 40, 0, 1);
      }
    },
    /** one of each on screen while loading, so nothing is compiled or uploaded during a race */
    warm(on) {
      if (on) this.set(Object.keys(kits).map((dino, seat) => ({ id: dino, name: 'warm', dino, seat })), '');
      for (const a of actors.values()) { a.root.visible = a.tag.visible = on; a.root.position.set(0, 0, -12); a.tag.position.set(0, 2, -12); a.runner.fade(on ? .5 : 1); a.runner.dress(); a.boost.warm(on); }
      if (!on) this.clear();
    },
  };
}
