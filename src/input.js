// Keyboard, swipe and tap. take() hands the simulation one-shot actions; duckHeld stays true while held.
// press(name) queues one of those actions for a button drawn on screen.
const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'jump', KeyW: 'jump', Space: 'jump', ArrowDown: 'duck', KeyS: 'duck', ShiftLeft: 'dash', ShiftRight: 'dash', KeyE: 'dash', KeyF: 'attack' };
const SWIPE = 28, TAP_MS = 350;
// Text being typed belongs to the field: no game keys, no menu keys, and the browser does what it always does.
const typing = t => t instanceof Element && !!t.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])');

export function makeInput(el, onAction) {
  const shot = { left: false, right: false, jump: false, duck: false, dash: false, attack: false };
  const held = new Set();          // duck keys and pointers currently held down
  let touch = null;                // the one gesture in progress
  const clear = () => { for (const k in shot) shot[k] = false; held.clear(); touch = null; };
  const take = () => { const out = { ...shot, duckHeld: held.size > 0 }; for (const k in shot) shot[k] = false; return out; };
  const press = name => { if (Object.hasOwn(shot, name)) shot[name] = true; };   // the on-screen boost and attack buttons

  addEventListener('keydown', e => {
    if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    const act = KEYS[e.code], confirm = e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space';
    // A focused button keeps its own Enter and Space.
    if (confirm && e.target instanceof Element && e.target.closest('button')) { if (e.repeat) e.preventDefault(); return; }
    if (act || confirm || e.code === 'PageUp' || e.code === 'PageDown' || e.code === 'Home' || e.code === 'End') e.preventDefault();
    if (e.repeat) return;
    if (act) { shot[act] = true; if (act === 'duck') held.add(e.code); }      // queue first: confirm may clear()
    if (confirm) onAction('confirm');
    else if (e.code === 'KeyP' || e.code === 'Escape') onAction('pause');
    else if (e.code === 'KeyM') onAction('mute');
  });
  addEventListener('keyup', e => held.delete(e.code));
  addEventListener('blur', clear);

  el.addEventListener('pointerdown', e => {
    if (e.button > 0 || touch) return;
    e.preventDefault();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    touch = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, swiped: false };
    try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
  });
  const track = e => {
    if (!touch || e.pointerId !== touch.id || touch.swiped) return;
    const dx = e.clientX - touch.x, dy = e.clientY - touch.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE) return;
    touch.swiped = true;
    if (Math.abs(dx) > Math.abs(dy)) shot[dx < 0 ? 'left' : 'right'] = true;
    else if (dy < 0) shot.jump = true;
    else { shot.duck = true; held.add('touch'); }
  };
  el.addEventListener('pointermove', track);
  el.addEventListener('pointerup', e => {
    if (!touch || e.pointerId !== touch.id) return;
    track(e);
    if (!touch.swiped && e.timeStamp - touch.at < TAP_MS) shot.jump = true;
    held.delete('touch'); touch = null;
  });
  el.addEventListener('pointercancel', e => { if (touch?.id === e.pointerId) { held.delete('touch'); touch = null; } });

  // The page itself never scrolls or zooms.
  const still = e => { if (!(typing(e.target) || e.target instanceof Element && e.target.closest('.scrolls'))) e.preventDefault(); };
  addEventListener('wheel', still, { passive: false });
  addEventListener('touchmove', still, { passive: false });
  addEventListener('contextmenu', e => { if (!typing(e.target)) e.preventDefault(); });

  return { take, clear, press };
}
