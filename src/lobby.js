// Friends, room, race and podium screens, with the pieces the menu shares with them. ui.js mounts it all.
// Names and anything else off the network go in through textContent or setAttribute, never as markup.
import { SPECIES, SEAT_COLOURS, speciesId } from './species.js';
import { LIVES, MAX_LIVES } from './physics.js';
import qrcode from 'qrcode-generator';

export const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
export const set = (node, text) => { if (node.textContent !== text) node.textContent = text; };
export const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.500C5.500 16 2.500 12.400 2.500 8.600 2.500 5.700 4.700 3.700 7.300 3.700c1.900 0 3.600 1 4.700 2.900 1.100-1.900 2.800-2.900 4.700-2.900 2.600 0 4.800 2 4.800 4.900 0 3.800-3 7.400-9.500 11.900Z"/><path class="shine" d="M6 9.200c0-1.300.8-2.200 1.900-2.400"/></svg>';
const BOLT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13.500 1.500 4 13.500h6L8.500 22.500 20 9.500h-6.500z"/></svg>';
const SWIPE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 1 2.500 6.500L20 4l-2 6.500 5 2-5.500 3 2.500 6-6.500-2.500L11 23l-2-5.500-6 2 3-5.500-5-3 6-1.500L4.500 4l5.500 3z"/></svg>';
const FLAME = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#ff8a3d" d="M12 1.5c1 4.500 7.5 7 7.5 13.500a7.500 7.500 0 0 1-15 0c0-3 1.400-5 3-6.500.2 1.700 1 2.800 2.200 3.300C9 7.500 10 4 12 1.5Z"/><path fill="#ffe27a" d="M12.200 11.500c.6 2.600 3.800 3.500 3.800 6.500a4 4 0 0 1-8 0c0-2.600 2.8-3.600 4.200-6.500Z"/></svg>';
const FLAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path stroke="#fff1d6" stroke-width="2" stroke-linecap="round" d="M5 2v21"/><path fill="#fff1d6" d="M6 3h15v11H6z"/><path fill="#24163a" d="M6 3h5v3.700H6zM16 3h5v3.700h-5zM11 6.700h5v3.600h-5zM6 10.300h5V14H6zM16 10.300h5V14h-5z"/></svg>';
const CROWN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#ffd34a" stroke="#6b4310" stroke-width="1.4" stroke-linejoin="round" d="M3 7.500 8 12l4-7.500 4 7.500 5-4.500-2 12H5z"/></svg>';

// ---------------------------------------------------------------- the six silhouettes, facing right in a 64 x 52 box
// behind: drawn first; solid: the animal, outlined as one shape; front: paint on top.
const CREAM = '#fff1d6', INK = '#24163a';
const eye = (x, y, r = 2.6) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${x + .8}" cy="${y + .2}" r="${r * .55}" fill="${INK}"/><circle cx="${x + 1.2}" cy="${y - .5}" r="${r * .2}" fill="#fff"/>`;
const LEGS = '<path d="M23 35q-4 6-.5 8l1.500 3-3 4h10q1-3-2.500-4l-1-2q6-3 6-8z"/>';
const FAR_LEG = '<path d="M33 35q-2 6 2 8l1 3-2 4h10q1-3-3-4l-1-2q3-5-.5-9z"/>';
const DRAW = {
  pip: c => ({
    behind: `<path d="M25 24 22 7" stroke="${CREAM}" stroke-width="1.8" fill="none"/><circle cx="22" cy="6" r="3" fill="#ff5a5a" stroke="${INK}" stroke-width="1.2"/>
      <path fill="#ff9a4a" stroke="${INK}" stroke-width="1" d="M36 16l-6-3 4 6-6 0 4 5z"/>`,
    solid: '<path d="M29 27C19 30 11 28 3 21c3 11 12 19 26 18z"/><ellipse cx="30" cy="33" rx="11" ry="9"/><path d="M30 29c1-12 7-18 16-18 7 0 12 5 12 9.500S53 26 46 26c-3 1-4 4-5 8z"/>' + LEGS + FAR_LEG,
    front: `<path fill="${c.belly}" d="M40 30c0 7-4 11-10 12 9 2 13-5 12-9z"/><path fill="${c.belly}" d="M45 24c4 1 10 0 13-3 0 4-4 5.500-12 5.500z"/>
      <rect x="20" y="22" width="12" height="11" rx="3" fill="#8a5232" stroke="${INK}" stroke-width="1.3"/><rect x="21" y="23.500" width="10" height="3.500" rx="1.500" fill="#c98b52"/>
      <path d="M34 27q6 4 13-1l-2 4-3 0 0 5-4-5q-3 0-4-3z" fill="#e0453f" stroke="${INK}" stroke-width="1"/>
      <path d="M38 35l7 1 1 3-3-1-5 0z" fill="${c.body}" stroke="${INK}" stroke-width="1"/><path d="M12 29l3 5 2-3zM19 32l2 6 3-4z" fill="${c.stripe}"/>${eye(49, 17, 3)}`,
  }),
  raptor: c => ({
    behind: `<g fill="${c.stripe}" stroke="${INK}" stroke-width="1.400" stroke-linejoin="round"><path d="M45 12 28 6l9 8-11 0 10 6-9 3 14 2z"/><path d="M8 26 0 17l13 7zM8 29l-7 9 13-7z"/></g>`,
    solid: '<path d="M30 27C20 28 12 25 2 26c9 7 17 12 29 12z"/><ellipse cx="31" cy="32" rx="11" ry="7.500" transform="rotate(-12 31 32)"/><path d="M33 28c1-10 6-18 14-18 5 0 10 5 16 8 0 4-7 4-13 4-5 1-6 7-9 12z"/>' + LEGS + FAR_LEG,
    front: `<path fill="${c.belly}" d="M42 26c-1 7-5 12-11 13 9 2 14-6 13-12z"/><path fill="${c.belly}" d="M47 21c5 1 11-1 16-3-1 5-9 5-16 4z"/>
      <path d="M40 33l8 1 2 4-4-1-7 0z" fill="${c.body}" stroke="${INK}" stroke-width="1"/><path d="M15 28l2 6 3-4zM22 29l2 7 3-5z" fill="${c.stripe}"/>
      <path d="M45 49q6-2 4-8 6 4 1 10z" fill="${CREAM}" stroke="${INK}" stroke-width="1"/>${eye(48, 16)}`,
  }),
  trex: c => ({
    behind: `<path fill="#ff9a7a" d="M33 14l-3-6 7 3zM28 22l-6-3 6-3zM22 28l-7-2 5-4z"/>`,
    solid: '<path d="M27 24C18 29 10 27 2 21c3 14 14 22 30 21z"/><ellipse cx="30" cy="33" rx="12" ry="10.500"/><path d="M29 30C27 14 34 5 46 5c10 0 17 6 17 12v5l-10 1 9 3c-1 6-10 8-19 5l-3 7z"/><path d="M22 34q-6 8 1 10l0 2-4 4h13q1-3-3-4l-1-2q7-3 6-10zM34 36q-1 6 4 8l0 2-2 4h13q1-3-4-4l-1-2q2-5-2-9z"/>',
    front: `<path fill="#4a0f24" d="M46 22l16 0-1 4-10-.5z"/><path fill="#fff" d="M50 22l2 3.500 2-3.500zM56 21.800l2 3.500 2-3.700zM53 26.500l1.500-2.500 2 3z"/>
      <path fill="${c.belly}" d="M42 30c0 8-5 12-11 13 10 2 16-6 14-12zM45 27c6 3 13 3 17-1-2 7-11 8-18 5z"/>
      <path d="M40 34l6 2 0 3-2-1.500-5-1z" fill="${c.body}" stroke="${INK}" stroke-width="1.200"/><path d="M13 29l3 6 2-3zM21 30l2 8 4-6z" fill="${c.stripe}"/>
      <path d="M45 10q5-3 9 0l-1 2q-4-2-8 0z" fill="${c.stripe}"/>${eye(49, 14, 2.5)}`,
  }),
  trike: c => ({
    behind: '',
    solid: '<path d="M27 27C19 30 11 30 5 27c3 10 12 14 25 13z"/><ellipse cx="29" cy="33" rx="12" ry="9.500"/>' + LEGS + FAR_LEG,
    front: `<circle cx="39" cy="19" r="14.500" fill="${c.stripe}" stroke="${INK}" stroke-width="1.600"/><circle cx="39" cy="19" r="10" fill="${c.body}" opacity=".75"/>
      <g fill="${CREAM}" stroke="${INK}" stroke-width=".9"><circle cx="26" cy="23" r="2.400"/><circle cx="25.500" cy="15" r="2.400"/><circle cx="29.500" cy="8.500" r="2.400"/><circle cx="36" cy="5" r="2.400"/><circle cx="44" cy="5.500" r="2.400"/></g>
      <path d="M41 17C40 26 40 33 47 33c6 0 13-2 16-6 0-4-4-4-6-6-4-5-9-7-16-4z" fill="${c.body}" stroke="${INK}" stroke-width="1.600"/>
      <path fill="${c.belly}" d="M63 27q-3 5-12 5.500 3-2 3-5z"/><path fill="${c.belly}" d="M38 31c-1 6-4 10-9 11 8 2 13-4 12-9z"/>
      <g fill="${CREAM}" stroke="${INK}" stroke-width="1.200" stroke-linejoin="round"><path d="M45 17q6-4 9-14 3 11-4 17z"/><path d="M51 19q6-3 11-10 0 10-7 14z"/><path d="M57 23q1-4 5-6 0 5-1 8z"/></g>${eye(48, 23, 2.4)}`,
  }),
  stego: c => ({
    behind: `<g fill="#ff9a4a" stroke="${INK}" stroke-width="1.400" stroke-linejoin="round"><path d="M10 28 9 18l9 7 1 6z"/><path d="M16 26l1-15 10 11 0 9z"/><path d="M25 24l5-17 9 13-4 9z"/><path d="M35 23l8-10 3 13-6 6z"/></g>
      <g fill="${CREAM}" stroke="${INK}" stroke-width="1.100"><path d="M7 27 1 15l10 9zM5 30-0 24l9 2zM9 33l-8 5 5-9z"/></g>`,
    solid: '<path d="M27 25C18 30 11 29 4 25c4 11 13 17 27 16z"/><ellipse cx="30" cy="33" rx="13" ry="10"/><path d="M37 28c4-2 7-6 12-7 7-1 13 3 13 7s-6 5-11 4c-4 0-6 6-11 7z"/>' + LEGS + FAR_LEG,
    front: `<path fill="${c.belly}" d="M44 34c-2 6-7 9-13 9 11 3 17-4 16-10zM50 31c5 1 10 0 12-2-1 4-6 5-12 3z"/>
      <path d="M16 31l2 6 3-3zM24 34l3 7 3-6z" fill="${c.stripe}"/>${eye(53, 26, 2.3)}`,
  }),
  para: c => ({
    behind: `<path d="M47 14C40 5 29 2 17 5c-4 2-3 7 2 6 9-1 17 3 23 11z" fill="${c.stripe}" stroke="${INK}" stroke-width="1.600"/>`,
    solid: '<path d="M27 26C19 30 11 29 3 23c3 12 13 18 28 17z"/><ellipse cx="30" cy="33" rx="11" ry="9"/><path d="M32 29c1-11 6-19 14-19 7 0 9 6 16 9 3 2 1 6-4 5-4 0-9-1-11 1-3 2-3 6-5 10z"/>' + LEGS + FAR_LEG,
    front: `<path fill="${c.belly}" d="M41 28c-1 8-5 12-11 13 10 2 15-6 13-12z"/><path fill="#c9603f" d="M55 18c4 1 8 2 8 4s-2 3-5 2z"/>
      <path d="M38 34l7 1 1 3-3-1-5 0z" fill="${c.body}" stroke="${INK}" stroke-width="1"/><path d="M13 30l3 5 2-3zM21 32l2 7 3-5z" fill="${c.stripe}"/>
      <path d="M24 8l5 6M31 8l5 7" stroke="${c.belly}" stroke-width="1.600" fill="none" stroke-linecap="round"/>${eye(48, 17)}`,
  }),
};
const ART = new Map();
export function dinoSVG(any) {
  const id = speciesId(any);
  if (!ART.has(id)) {
    const c = SPECIES.find(s => s.id === id), d = DRAW[id](c);
    ART.set(id, `<svg class="dino" viewBox="-2 -1 68 54" aria-hidden="true">${d.behind}<g stroke="${INK}" stroke-width="3.400" stroke-linejoin="round" fill="${INK}">${d.solid}</g><g fill="${c.body}">${d.solid}</g>${d.front}</svg>`);
  }
  return ART.get(id);
}

// Six tiles. Used big in the menu and small on the friends and room screens.
export function makePicker(onPick, small) {
  const root = el('div', `picker${small ? ' small' : ''}`, '<div class="tiles" role="group" aria-label="Pick your dinosaur"></div><p class="about"><b></b><span></span></p>');
  const grid = root.firstChild, [who, what] = root.lastChild.children, tiles = new Map();
  let list = SPECIES, sel = null;
  function select(any) {
    const id = speciesId(any); if (id === sel) return;
    sel = id; const s = list.find(k => k.id === id) ?? list[0];
    for (const [k, t] of tiles) { t.classList.toggle('on', k === id); t.setAttribute('aria-pressed', k === id); }
    set(who, s.name); set(what, `${s.kind} · ${s.move}`);
  }
  function update(dinos = SPECIES, dino) {
    list = dinos;
    if (!tiles.size) for (const s of list) {
      const t = el('button', 'tile', `<i class="art">${dinoSVG(s.id)}</i><b></b>${small ? '' : `<span class="kind"></span><span class="move">${BOLT}<em></em></span>`}`);
      t.type = 'button'; t.dataset.dino = s.id;
      set(t.querySelector('b'), s.name);
      if (!small) { set(t.querySelector('.kind'), s.kind); set(t.querySelector('em'), s.move); }
      t.setAttribute('aria-label', `${s.name}, ${s.kind}, boost: ${s.move}`);
      t.addEventListener('click', () => { select(s.id); onPick(s.id); });
      tiles.set(s.id, t); grid.append(t);
    }
    if (dino != null || sel == null) select(dino);
  }
  function step(by) {                                    // arrow keys
    const at = list.findIndex(s => s.id === sel), next = list[(at + by + list.length * 2) % list.length];
    select(next.id); onPick(next.id);
  }
  const columns = () => getComputedStyle(grid).gridTemplateColumns.split(' ').length;
  return { root, update, step, columns };
}

const ordinal = n => (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
const clockText = s => { const t = Math.max(0, +s || 0); return `${Math.floor(t / 60)}:${(Math.floor((t % 60) * 10) / 10).toFixed(1).padStart(4, '0')}`; };
const finishText = s => { const c = Math.round(Math.max(0, +s || 0) * 100); return `${Math.floor(c / 6000)}:${((c % 6000) / 100).toFixed(2).padStart(5, '0')}`; };
const seatColour = seat => SEAT_COLOURS[seat] ?? CREAM;
const DASH_FOR = 3, RING = 2 * Math.PI * 27;

export const DASH = `<button type="button" class="dash" tabindex="-1" aria-label="Boost">
        <span class="glow"></span>
        <span class="well"><i></i></span>
        <span class="face">${BOLT}<b>Boost</b></span>
        <span class="keys"><kbd>Shift</kbd> or <kbd>E</kbd></span>
      </button>`;
/** keeps a boost button in step with its meter; writes only what changed */
export function dashMeter(button) {
  let was = '', filled = -1;
  return { set(meter, dash, off = false) {
    const state = off ? 'off' : dash > 0 ? 'on' : meter >= .999 ? 'full' : 'filling', fill = Math.round(Math.min(1, Math.max(0, dash > 0 ? dash / DASH_FOR : meter)) * 100);
    if (state !== was) { was = button.dataset.state = state; button.setAttribute('aria-label', state === 'full' ? 'Boost ready' : 'Boost'); }
    if (fill !== filled) { filled = fill; button.style.setProperty('--k', fill / 100); }
  } };
}
/** acts the moment the finger lands; a keyboard or screen reader click has no detail */
export function quick(b, act) {
  const press = () => { act(); b.classList.remove('press'); void b.offsetWidth; b.classList.add('press'); };
  b.addEventListener('mousedown', e => e.preventDefault());          // never takes focus, or Space would press it
  b.addEventListener('pointerdown', e => { if (e.button > 0) return; e.preventDefault(); e.stopPropagation(); press(); });
  b.addEventListener('click', e => { if (e.detail === 0) press(); });
}
/** dark squares on white, with the quiet border scanners need */
export function qrSVG(text) {
  const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) { let w = 1; while (x + w < n && q.isDark(y, x + w)) w++; d += `M${x + 4} ${y + 4}h${w}v1h-${w}z`; x += w; }
  return `<svg viewBox="0 0 ${n + 8} ${n + 8}" shape-rendering="crispEdges" role="img" aria-label="QR code with the invite link"><path fill="#fff" d="M0 0h${n + 8}v${n + 8}H0z"/><path fill="#1a0f2b" d="${d}"/></svg>`;
}

export function makeLobby({ root, on, touch }) {
  const screens = {
    friends: el('section', 'screen modal friends', `
      <form class="card scrolls" novalidate autocomplete="off">
        <header><h2>Race friends</h2><p>2 to 6 runners, one course, live</p></header>
        <div class="entry">
          <label><span>Your name</span><input name="nick" type="text" maxlength="12" autocomplete="off" spellcheck="false" enterkeyhint="go" dir="auto" placeholder="Name"></label>
          <button type="button" class="btn primary" data-act="create">Create room</button>
          <p class="or"><span>or join a friend</span></p>
          <div class="join"><input name="code" class="codein" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="CODE" aria-label="Room code, 4 letters"><button type="button" class="btn teal" data-act="join">Join</button></div>
          <button type="submit" hidden tabindex="-1">Go</button>
          <p class="error" role="alert" hidden></p>
          <p class="offline" hidden><b>Races need the online game.</b> This copy was opened from a file. Open the game from its web address to race. Solo works right here.</p>
        </div>
        <div class="choose"></div>
        <button type="button" class="btn ghost back" data-act="home">Back</button>
      </form>`),
    room: el('section', 'screen modal room', `
      <div class="card scrolls">
        <header>
          <div class="invite"><p class="label">Room code</p><div class="code"></div>
          <button type="button" class="btn" data-act="copy">Copy link</button></div>
          <figure class="qr"><div></div><figcaption>Scan to join</figcaption></figure>
          <input class="linkbox" type="text" readonly aria-label="Invite link" hidden>
        </header>
        <ol class="seats">${`<li><i class="art"></i><span class="who"><b dir="auto"></b><small></small></span><span class="tags"><em class="host" hidden>${CROWN}Host</em><em class="you" hidden>You</em><em class="away" hidden>Away</em></span></li>`.repeat(6)}</ol>
        <div class="choose"></div>
        <footer>
          <button type="button" class="btn primary" data-act="start">Start race</button>
          <p class="waiting" role="status"></p>
          <p class="reason" role="status"></p>
          <p class="how">${touch ? 'Round buttons: boost and attack' : '<span><kbd>Shift</kbd> boost</span><span><kbd>F</kbd> attack</span>'}</p>
          <button type="button" class="btn ghost" data-act="leave">Leave</button>
        </footer>
      </div>`),
    race: el('section', 'screen hud race', `
      <div class="standing">
        <div class="place"><b></b><sup></sup><span></span></div>
        <div class="timing"><span class="clock">0:00.0</span><span class="speed"></span></div>
        <div class="lives" role="img">${HEART.repeat(MAX_LIVES)}</div>
        <div class="streak" hidden>${FLAME}<b></b><span>eggs in a row</span></div>
        <div class="chip magnet" hidden><span>Magnet</span><em><i></i></em></div>
        <div class="chip shield" hidden><span>Shield up</span></div>
      </div>
      <div class="track" role="img" aria-label="Course positions"><div class="line"><div class="dots"></div>${FLAG}</div><span class="togo"></span></div>
      ${DASH}
      <button type="button" class="hit" tabindex="-1" aria-label="Attack">
        <svg class="ring" viewBox="0 0 60 60" aria-hidden="true"><circle class="bed" cx="30" cy="30" r="27"/><circle class="arc" cx="30" cy="30" r="27" transform="rotate(-90 30 30)" stroke-dasharray="${RING.toFixed(1)}"/></svg>
        <span class="face">${SWIPE}<b>Attack</b></span>
        <kbd>F</kbd>
      </button>
      <div class="down" role="status" hidden><b></b><span>Catch your breath</span></div>`),
    podium: el('section', 'screen modal podium', `
      <div class="card scrolls">
        <header><h2></h2><p class="status" role="status"></p></header>
        <ol class="steps">${[2, 1, 3].map(n => `<li class="p${n}"><i class="art"></i><b class="name" dir="auto"></b><span class="time"></span><span class="block">${n}</span></li>`).join('')}</ol>
        <div class="rest"><table><caption>Score card</caption><thead><tr><th></th><th class="who">Runner</th><th>Time</th><th class="gap">Gap</th><th>Eggs</th><th>Boosts</th><th>Hits</th><th>Outs</th><th class="top">Top km/h</th></tr></thead><tbody></tbody></table></div>
        <footer>
          <p class="waiting" role="status"></p>
          <button type="button" class="btn primary" data-act="again">Race again</button>
          <div class="row"><button type="button" class="btn" data-act="room">Back to room</button><button type="button" class="btn ghost" data-act="leave">Leave</button></div>
        </footer>
      </div>`),
  };
  const q = (screen, sel) => screens[screen].querySelector(sel);
  const pick = id => on.dino(id);
  const countEl = el('div', 'countdown'); countEl.hidden = true; countEl.setAttribute('role', 'status');
  const confirmEl = el('div', 'screen modal confirm', `
    <div class="card" role="alertdialog" aria-label="Leave the race?">
      <h2>Leave race?</h2><p>The race goes on without you.</p>
      <button type="button" class="btn primary" data-act="stay">Keep racing</button>
      <div class="row"><button type="button" class="btn" data-act="quit">Leave race</button></div>
    </div>`);
  confirmEl.hidden = true;

  // ---- friends
  const form = q('friends', 'form'), nick = form.elements.nick, codeIn = form.elements.code, err = q('friends', '.error');
  const friendPicker = makePicker(pick, true); q('friends', '.choose').append(friendPicker.root);
  let off = false, waiting = false; const gave = {};
  const complain = (text, field) => { err.textContent = text; err.hidden = !text; if (field && !touch) field.focus(); };
  function create() {
    const name = nick.value.trim(); if (off || waiting) return;
    if (!name) return complain('Type a name first.', nick);
    complain(''); on.create(name);
  }
  function join() {
    const name = nick.value.trim(), code = codeIn.value; if (off || waiting) return;
    if (!name) return complain('Type a name first.', nick);
    if (code.length !== 4) return complain('A room code is 4 letters.', codeIn);
    complain(''); on.join(code, name);
  }
  form.addEventListener('submit', e => { e.preventDefault(); codeIn.value ? join() : create(); });
  codeIn.addEventListener('input', () => {
    let v = codeIn.value.trim();
    const link = /(?:room=|\/)([a-z]{4})\/?$/i.exec(v); if (link) v = link[1];       // a pasted invite link
    v = v.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
    if (v !== codeIn.value) codeIn.value = v;
  });
  function friends({ name = '', code = '', dinos = SPECIES, dino, busy = false, error = '', offline = false } = {}) {
    // Only write a field when what main hands us changes, so typing is never overwritten.
    if (name !== gave.name) nick.value = gave.name = name ?? '';
    if (code !== gave.code) { gave.code = code; codeIn.value = String(code ?? '').toUpperCase().slice(0, 4); }
    off = !!offline; waiting = !!busy;
    if (error !== gave.error || error || busy) { gave.error = error; complain(error || ''); }
    q('friends', '.offline').hidden = !off;
    for (const a of ['create', 'join']) q('friends', `[data-act="${a}"]`).disabled = off || waiting;
    set(q('friends', '[data-act="create"]'), waiting ? 'Connecting…' : 'Create room');
    friendPicker.update(dinos, dino);
  }

  // ---- room
  const rows = [...q('room', '.seats').children].map((li, i) => {
    li.style.setProperty('--seat', SEAT_COLOURS[i]);
    return { li, art: li.querySelector('.art'), name: li.querySelector('b'), sub: li.querySelector('small'), host: li.querySelector('.host'), you: li.querySelector('.you'), away: li.querySelector('.away'), dino: null };
  });
  const roomPicker = makePicker(pick, true); q('room', '.choose').append(roomPicker.root);
  const linkbox = q('room', '.linkbox'), copyBtn = q('room', '[data-act="copy"]');
  const canShare = touch && !!navigator.share, copyLabel = canShare ? 'Share link' : 'Copy link';
  let link = '', roomCode = null, copyTimer = 0;
  set(copyBtn, copyLabel);
  function room({ code = '', link: url = '', players = [], you, host, racing = false, dinos = SPECIES, dino } = {}) {
    if (url !== link) { link = url || ''; q('room', '.qr div').innerHTML = link ? qrSVG(link) : ''; }
    if (code !== roomCode) { roomCode = code; set(q('room', '.code'), code); linkbox.hidden = true; }
    if (!linkbox.hidden && linkbox.value !== link) linkbox.value = link;
    rows.forEach((r, seat) => {
      const p = players.find(k => k.seat === seat), id = p ? speciesId(p.dino) : null;
      r.li.classList.toggle('empty', !p); r.li.classList.toggle('mine', !!p && p.id === you); r.li.classList.toggle('gone', !!p && p.on === false);
      if (id !== r.dino) { r.dino = id; r.art.innerHTML = id ? dinoSVG(id) : ''; }
      set(r.name, p ? String(p.name ?? '') : 'Open seat');
      set(r.sub, id ? dinos.find(s => s.id === id)?.name ?? '' : 'Invite a friend');
      r.host.hidden = !(p && p.id === host); r.you.hidden = !(p && p.id === you); r.away.hidden = !(p && p.on === false);
    });
    const isHost = host === true || (you != null && you === host), ready = players.filter(p => p.on !== false).length;
    const start = q('room', '[data-act="start"]');
    start.hidden = !isHost; start.disabled = ready < 2 || racing;
    const boss = String(players.find(p => p.id === host)?.name ?? 'the host');
    const wait = q('room', '.waiting'); wait.hidden = isHost || racing;
    if (!wait.hidden && wait.dataset.who !== boss) { wait.dataset.who = boss; const b = el('bdi'); b.textContent = boss; wait.replaceChildren('Waiting for ', b, ' to start'); }
    set(q('room', '.reason'), racing ? 'A race is on. You are in the next one.' : isHost && ready < 2 ? 'Needs at least 2 runners' : '');
    roomPicker.update(dinos, dino ?? players.find(p => p.id === you)?.dino);
  }
  function showLink() { linkbox.value = link; linkbox.hidden = false; linkbox.focus(); linkbox.select(); }
  function copied() { set(copyBtn, 'Link copied'); clearTimeout(copyTimer); copyTimer = setTimeout(() => set(copyBtn, copyLabel), 1800); }
  // on a plain http address (a game hosted on the local network) browsers offer only the old way: copy what is selected
  function oldCopy() {
    const open = !linkbox.hidden; showLink(); linkbox.setSelectionRange(0, link.length);
    let ok = false; try { ok = document.execCommand('copy'); } catch { /* the link stays on show, selected */ }
    if (ok) { linkbox.blur(); linkbox.hidden = !open; copied(); }
  }
  const clip = () => { if (navigator.clipboard && isSecureContext) navigator.clipboard.writeText(link).then(copied, oldCopy); else oldCopy(); };
  function copy() {
    if (canShare) navigator.share({ title: 'Lost Signal', text: `Race me in Lost Signal, room ${roomCode}`, url: link }).catch(e => { if (e?.name !== 'AbortError') clip(); });
    else clip();
  }

  // ---- race HUD: called every frame, so nothing is written unless it changed
  const seen = new Map();
  const changed = (k, v) => seen.get(k) !== v && (seen.set(k, v), true);
  const hud = { place: q('race', '.place b'), ord: q('race', '.place sup'), of: q('race', '.place span'), box: q('race', '.place'), clock: q('race', '.clock'), speed: q('race', '.speed'),
    lives: q('race', '.lives'), streak: q('race', '.streak'), streakN: q('race', '.streak b'), magnet: q('race', '.magnet'), magnetBar: q('race', '.magnet i'), shield: q('race', '.shield'),
    dots: q('race', '.dots'), togo: q('race', '.togo'), dash: q('race', '.dash'), hit: q('race', '.hit'), arc: q('race', '.arc'), down: q('race', '.down'), downN: q('race', '.down b') };
  const hearts = [...hud.lives.children], boostBar = dashMeter(hud.dash); let had = 0;
  const dots = new Map(); let stamp = 0;
  function dot(r) {
    let d = dots.get(r.id);
    if (!d) {
      const slide = el('div', 'slide', '<i></i><b dir="auto"></b>');
      d = { slide, i: slide.firstChild, tag: slide.lastChild, at: -1, stamp: 0, name: null, seat: null, state: null };
      hud.dots.append(slide); dots.set(r.id, d);
    }
    return d;
  }
  function race({ place = 1, of = 1, time = 0, meter = 0, dash = 0, attack = 1, near = false, lives = LIVES, streak = 0, speed = 0, down = 0, power, finish = 1, runners = [] }) {
    if (changed('place', place)) { hud.place.textContent = place; hud.ord.textContent = ordinal(place); hud.box.dataset.rank = place; if (had) { hud.box.classList.remove('bump'); void hud.box.offsetWidth; hud.box.classList.add('bump'); } }
    if (changed('of', of)) hud.of.textContent = `of ${of}`;
    const tenth = Math.floor(time * 10);
    if (changed('time', tenth)) hud.clock.textContent = clockText(tenth / 10 + .001);
    const kmh = Math.round(speed * 3.6);
    if (changed('speed', kmh)) hud.speed.textContent = `${kmh} km/h`;
    if (changed('lives', lives)) {
      hearts.forEach((h, i) => {
        h.style.display = i < Math.max(LIVES, lives) ? '' : 'none'; h.classList.toggle('gone', i >= lives);
        h.classList.toggle('won', had > 0 && i >= had && i < lives); h.classList.toggle('lost', i >= lives && i < had);
      });
      hud.lives.classList.toggle('last', lives === 1); hud.lives.setAttribute('aria-label', `${lives} ${lives === 1 ? 'life' : 'lives'} left`); had = lives;
    }
    if (changed('streak', streak)) { hud.streak.hidden = !(streak > 1); hud.streakN.textContent = `x${streak}`; hud.streak.classList.toggle('hot', streak >= 10); }
    const mag = Math.ceil(Math.min(1, Math.max(0, (power?.magnet ?? 0) / 8)) * 100);
    if (changed('magnet', mag)) { hud.magnet.hidden = !mag; hud.magnetBar.style.transform = `scaleX(${mag / 100})`; }
    if (changed('shield', power?.shield > 0)) hud.shield.hidden = !(power?.shield > 0);
    boostBar.set(meter, dash, down > 0);
    const swing = down > 0 ? 'off' : attack < .999 ? 'wait' : near ? 'near' : 'ready';
    if (changed('swing', swing)) { hud.hit.dataset.state = swing; hud.hit.setAttribute('aria-label', swing === 'near' ? 'Attack, somebody is in reach' : 'Attack'); }
    const wound = Math.round(Math.min(1, Math.max(0, attack)) * 30);
    if (changed('wound', wound)) hud.arc.style.strokeDashoffset = (RING * (1 - wound / 30)).toFixed(1);
    const back = down > 0 ? Math.ceil(down) : 0;
    if (changed('down', back)) { hud.down.hidden = !back; if (back) hud.downN.textContent = `Back in ${back}`; }

    stamp++; let lead = null;
    for (const r of runners) {
      const d = dot(r); d.stamp = stamp;
      const at = Math.round(Math.min(1, Math.max(0, r.dist / finish)) * 500) / 5;
      if (at !== d.at) { d.at = at; d.slide.style.transform = `translateX(${at}%)`; }
      if (d.seat !== r.seat) { d.seat = r.seat; d.slide.style.setProperty('--seat', seatColour(r.seat)); }
      const s = `slide${r.you ? ' mine' : ''}${r.left ? ' left' : ''}`;
      if (s !== d.state) { d.state = s; d.slide.className = s; }
      const name = r.you ? 'You' : String(r.name ?? '');
      if (name !== d.name) d.tag.textContent = d.name = name;
      if (r.you) lead = r;
    }
    if (dots.size > runners.length) for (const [id, d] of dots) if (d.stamp !== stamp) { d.slide.remove(); dots.delete(id); }
    const togo = lead ? Math.max(0, Math.ceil((finish - lead.dist) / 10) * 10) : 0;
    if (changed('togo', togo)) hud.togo.textContent = togo ? `${togo} m to go` : 'Finish!';
  }
  quick(hud.dash, () => on.dash()); quick(hud.hit, () => on.attack());

  // ---- countdown: 3, 2, 1, then 0 for Go
  let counting = null, countTimer = 0;
  function countdown(n) {
    if (n === counting) return;
    counting = n; clearTimeout(countTimer);
    if (n == null) { countEl.hidden = true; return; }
    const b = el('b'); b.textContent = n === 0 ? 'Go!' : n;
    countEl.dataset.n = n; countEl.replaceChildren(b); countEl.hidden = false;
    if (n === 0) countTimer = setTimeout(() => { countEl.hidden = true; }, 900);
  }

  const askLeave = (open = confirmEl.hidden) => { confirmEl.hidden = !open; };

  // ---- podium
  const steps = [...screens.podium.querySelectorAll('.steps li')].map(li => ({ li, rank: +li.className.slice(1), art: li.querySelector('.art'), name: li.querySelector('.name'), time: li.querySelector('.time'), id: null, dino: null }));
  steps.sort((a, b) => a.rank - b.rank);
  const sheet = q('podium', '.rest tbody'), lines = new Map(); let order = '';
  const result = (p, over) => (p.time != null ? finishText(p.time) : p.left ? 'Left' : `${Math.floor(p.dist ?? 0)} m`);
  function podium({ board = [], you, host, over = false } = {}) {
    const byPlace = (a, b) => (a.place ?? 99) - (b.place ?? 99);
    const rank = p => (p.time != null ? 0 : p.left ? 2 : 1);
    const all = [...board].sort((a, b) => (over ? byPlace(a, b) : rank(a) - rank(b) || (rank(a) ? (b.dist ?? 0) - (a.dist ?? 0) : byPlace(a, b) || a.time - b.time)));
    const top = all.filter(p => over || p.time != null).slice(0, 3);
    steps.forEach((s, i) => {
      const p = top[i], id = p?.id ?? null, dino = p ? speciesId(p.dino) : null;
      if (id !== s.id) { s.id = id; s.li.classList.remove('in'); if (p) { void s.li.offsetWidth; s.li.classList.add('in'); } }
      if (dino !== s.dino) { s.dino = dino; s.art.innerHTML = dino ? dinoSVG(dino) : ''; }
      s.li.classList.toggle('empty', !p); s.li.classList.toggle('mine', !!p && p.id === you);
      s.li.style.setProperty('--seat', p ? seatColour(p.seat) : '#6a548c');
      set(s.name, p ? String(p.name ?? '') : '?'); set(s.time, p ? result(p, over) : '');
    });
    // the whole score card: everybody, with the best of each column picked out
    for (const [id, l] of lines) if (!all.some(p => p.id === id)) { l.tr.remove(); lines.delete(id); order = ''; }
    const best = [0, 1, 2, 5].map(i => [i, Math.max(1, ...all.map(p => p.card?.[i] ?? 0))]), first = Math.min(...all.map(p => p.time ?? Infinity));
    for (const p of all) {
      let l = lines.get(p.id);
      if (!l) {
        const tr = el('tr', null, '<td class="n"></td><th class="who" scope="row"><i></i><b dir="auto"></b></th><td class="time"></td><td class="gap"></td><td></td><td></td><td></td><td></td><td class="top"></td>'), c = tr.children;
        l = { tr, n: c[0], art: tr.querySelector('i'), name: tr.querySelector('b'), time: c[2], gap: c[3], cells: { 0: c[4], 1: c[5], 2: c[6], 4: c[7], 5: c[8] }, dino: null }; lines.set(p.id, l);
      }
      const dino = speciesId(p.dino); if (dino !== l.dino) { l.dino = dino; l.art.innerHTML = dinoSVG(dino); }
      l.tr.style.setProperty('--seat', seatColour(p.seat)); l.tr.classList.toggle('mine', p.id === you); l.tr.classList.toggle('left', !!p.left);
      set(l.n, over || p.time != null ? String(p.place ?? '') : p.left ? '-' : '…'); set(l.name, String(p.name ?? '')); set(l.time, result(p, over));
      set(l.gap, p.time == null ? '' : p.time === first ? 'winner' : `+${(p.time - first).toFixed(2)}`);
      for (const i in l.cells) { set(l.cells[i], p.card ? String(p.card[i]) : '–'); const top = best.find(b => b[0] === +i); l.cells[i].classList.toggle('peak', !!top && p.card?.[i] === top[1]); }
    }
    const next = JSON.stringify(all.map(p => p.id));
    if (next !== order) { order = next; sheet.append(...all.map(p => lines.get(p.id).tr)); }
    const running = board.filter(p => p.time == null && !p.left).length, me = board.find(p => p.id === you);
    set(q('podium', 'h2'), me?.time != null && me.place === 1 ? 'You win!' : over ? 'Results' : 'Finish line');
    set(q('podium', '.status'), over ? (me?.place ? `You came ${me.place}${ordinal(me.place)} of ${board.length}` : 'Race over') : running ? `${running} still running` : 'Waiting for the last results');
    const isHost = host === true || (you != null && you === host);
    const again = q('podium', '[data-act="again"]'); again.hidden = !isHost; again.disabled = !over;
    const wait = q('podium', '.waiting'); wait.hidden = isHost || !over; set(wait, 'Waiting for the host to start another');
  }

  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const act = b.dataset.act;
    if (act === 'create') create();
    else if (act === 'join') join();
    else if (act === 'copy') copy();
    else if (act === 'ask') askLeave(true);
    else if (act === 'stay') askLeave(false);
    else if (act === 'quit') { askLeave(false); on.leave(); }
  });
  // main ignores pause during a race, so Esc and P ask about leaving from here
  addEventListener('keydown', e => {
    if (root.dataset.screen !== 'race' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); askLeave(); }
  });

  let was = null;
  function shown(name) {
    if (name !== 'race') { countdown(null); askLeave(false); }
    else if (was !== 'race') {                      // a fresh race: forget what the last one showed
      seen.clear(); had = 0; hud.box.classList.remove('bump'); hud.dots.replaceChildren(); dots.clear();
    }
    if (name === 'friends' && was !== 'friends' && !touch) (nick.value ? codeIn : nick).focus({ preventScroll: true });
    was = name;
  }

  return { screens, overlays: [countEl, confirmEl], friends, room, race, podium, countdown, askLeave, shown };
}
