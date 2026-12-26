// Where the camera stands: circling the menu, behind the runner, beside a crash, round the podium.
import * as THREE from 'three';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = (rate, dt) => 1 - Math.exp(-rate * dt);

export function makeEye(camera, calm) {
  const eye = new THREE.Vector3(2.6, 1.7, -4.6), aim = new THREE.Vector3(0, 1.1, 0), wantEye = new THREE.Vector3(), wantAim = new THREE.Vector3();
  let camY = 0;
  return {
    zoomed: false,                                 // the field of view changed in the last update
    /** returns how fast it feels, 0 to 1.25 */
    update(dt, { G, mode, x, y, lean, shake, clock, modeT, standing }) {
      const wide = camera.aspect < 1 ? 1.45 : 1, fast = clamp((G.speed - 13) / 21, 0, 1.25);
      if (standing) { const a = Math.sin(clock * .25) * .35 + .55; wantEye.set(Math.sin(a) * 4.7 * wide, 1.75, -Math.cos(a) * 4.7 * wide); wantAim.set(0, camera.aspect < 1 ? .75 : .95, 0); if (mode !== 'menu' && mode !== 'wait' && camera.aspect > 1.2) wantAim.x -= mode === 'room' ? 3.7 : 3.1; }     // the dinosaur stands beside the card
      else {
        camY += (y * (G.grounded ? .85 : .4) - camY) * ease(6, dt);
        wantEye.set(x * .72, 3.55 + camY + (wide - 1) * 1.8, (6.1 + fast * .5) * wide); wantAim.set(x * .8, 1.35 + camY * .9, -7);
        if (!G.alive) { wantEye.set(x * .8 + 2.4, 2.3 + y, 4.6 * wide); wantAim.set(x, .8 + y, -.4); }
        if (mode === 'podium') { const a = Math.sin(clock * .3) * .5 + .3; wantEye.set(x + Math.sin(a) * 5 * wide, 1.9, -Math.cos(a) * 5 * wide); wantAim.set(x, 1.15, 0); }
      }
      const rate = standing || mode === 'podium' ? 2.2 : modeT < 1.3 && G.dist < 40 ? 4.5 : G.alive ? 11 : 3.2;
      eye.lerp(wantEye, ease(rate, dt)); aim.lerp(wantAim, ease(rate, dt)); camera.position.copy(eye);
      if (!calm) { const s = shake * shake * .35; camera.position.x += Math.sin(clock * 71) * s; camera.position.y += Math.sin(clock * 93) * s; }
      camera.lookAt(aim); if (!calm && G.alive && mode === 'play') camera.rotateZ(-lean * .035);
      const fov = (camera.aspect < 1 ? 66 : 58) + (mode === 'play' && G.alive ? fast * 15 : 0);
      if (this.zoomed = Math.abs(fov - camera.fov) > .02) { camera.fov += (fov - camera.fov) * ease(3, dt); camera.updateProjectionMatrix(); }
      return fast;
    },
  };
}
