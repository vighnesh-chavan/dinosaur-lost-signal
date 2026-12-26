// Menus, heads-up display, pause and game-over screens. Plain DOM over the canvas.
// The friends, room, race and podium screens live in lobby.js and are mounted here, so callers see one `ui`.
import { makeLobby, makePicker, el, HEART, DASH, dashMeter, quick } from './lobby.js';
import { ERA_IDS } from './timeline.js';
import { LIVES, MAX_LIVES } from './physics.js';

// one accent per era, used by the title card, the year counter and the time line on the game-over card
const ERA_TINT = { dino: '#9be15d', ancient: '#ffd34a', medieval: '#ff8d7a', frontier: '#ffab4d', modern: '#5fd8ff', future: '#d59bff', dunes: '#ffcf8a' };
const NAME_ID = { 'Age of Dinosaurs': 'dino', Ancient: 'ancient', Medieval: 'medieval', Frontier: 'frontier', 'Modern City': 'modern', 'Far Future': 'future', 'Shifting Sands': 'dunes' };
const group = n => Math.round(n).toLocaleString('en-US');
const yearLabel = y => (y <= -1e6 ? `${Math.round(-y / 1e6)} MILLION BC` : y < 0 ? `${group(-y)} BC` : y < 1000 ? `${Math.max(1, Math.round(y))} AD` : y >= 10000 ? group(y) : `${Math.round(y)}`);
const POWER = { magnet: { name: 'Magnet', max: 8 }, shield: { name: 'Shield', max: 1 }, boost: { name: 'Double', max: 10 } };
const CAUSE = {
  barrel: 'Sat on a barrel cactus. It was in bloom.', prickly: 'Found the prickliest thing for miles.',
  saguaro: 'A tall cactus did not step aside.', boulder: 'The boulder had the right of way.',
  wagon: 'Somebody parked a wagon in your lane.', log: 'Tripped on a very, very old log.',
  ribs: 'Forgot to duck under the old bones.', slab: 'Met a sandstone ledge face first.',
  ptero: 'A pterosaur dropped the call.',
};
const pad = n => String(Math.max(0, Math.floor(n))).padStart(6, '0');
// the Graphics chooser, on the menu and on the pause card: one tab stop, arrows move within it
const GFX = `<div class="gfx"><span aria-hidden="true">Graphics</span><div class="seg" role="radiogroup" aria-label="Graphics">${['Auto', 'Low', 'Medium', 'High'].map((name, i) => `<button type="button" role="radio" data-q="${name.toLowerCase()}" aria-checked="${!i}" tabindex="${i ? -1 : 0}">${name}</button>`).join('')}</div></div>`;

const ICON = {
  heart: HEART,
  egg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#ffc83d" stroke="#8a4b12" stroke-width="1.6" d="M12 2.5c4.2 0 7.5 6.6 7.5 11.4 0 4.6-3.3 7.6-7.5 7.6s-7.5-3-7.5-7.6C4.5 9.1 7.8 2.5 12 2.5Z"/><circle cx="9.5" cy="10" r="1.7" fill="#fff3c4"/><circle cx="14.5" cy="15" r="1.3" fill="#b8741a"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 4.5v15l13-7.500z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6 5h4.500v14H6zM13.500 5H18v14h-4.500z"/></svg>',
  sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 9h4l6-5v16l-6-5H3z"/><path class="wave" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" d="M16.500 8.500a5 5 0 0 1 0 7M19.500 5.500a9.500 9.500 0 0 1 0 13"/><path class="cross" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" d="m16 9 6 6m0-6-6 6"/></svg>',
  friends: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><circle cx="8" cy="7.500" r="4"/><path d="M1 20c0-4.500 3-7 7-7s7 2.500 7 7z"/><circle cx="17" cy="9" r="3.200"/><path d="M15.500 13.500c4.500-1 7.5 2 7.5 6.500h-6c0-2.800-.5-4.800-1.500-6.500z"/></g></svg>',
  leave: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round" d="M10 4H5v16h5M14 7.500 19 12l-5 4.500M19 12H9"/></svg>',
  signal: '<svg viewBox="0 0 28 24" aria-hidden="true"><g fill="currentColor"><rect x="1" y="17" width="5" height="6" rx="1.500"/><rect x="8.500" y="13" width="5" height="10" rx="1.500" opacity=".35"/><rect x="16" y="9" width="5" height="14" rx="1.500" opacity=".35"/></g><path stroke="#ff7a5c" stroke-width="3.200" stroke-linecap="round" d="m17 1 8 8m0-8-8 8" fill="none"/></svg>',
};

// Shown while the models are still being unpacked; goes away on the first show().
const loader = el('div', 'loader', `${ICON.signal}<p>Searching for signal<span class="wait"><i>.</i><i>.</i><i>.</i></span></p>`);
loader.setAttribute('role', 'status');
const meter = el('div', 'meter', '<i></i>'); meter.setAttribute('role', 'progressbar'); meter.setAttribute('aria-label', 'Loading'); meter.setAttribute('aria-valuemin', 0); meter.setAttribute('aria-valuemax', 100);
loader.append(meter); document.body.append(loader);

export function makeUI(on) {
  const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;
  const root = el('div'); root.id = 'ui'; root.classList.toggle('touch', touch); document.body.append(root);

  const controls = touch
    ? '<li><b>Swipe</b><span>side to side to change lane</span></li><li><b>Tap</b><span>or swipe up to jump</span></li><li><b>Swipe down</b><span>to duck</span></li><li><b>Round buttons</b><span>boost, and attack <i>in races</i></span></li>'
    : '<li><b><kbd>&larr;</kbd><kbd>&rarr;</kbd></b><span>change lane</span></li><li><b><kbd>&uarr;</kbd><kbd class="wide">Space</kbd></b><span>jump</span></li><li><b><kbd>&darr;</kbd></b><span>duck or drop</span></li><li><b><kbd class="wide">Shift</kbd><kbd>E</kbd></b><span>tail boost</span></li><li><b><kbd>F</kbd></b><span>attack <i>in races</i></span></li><li><b><kbd>P</kbd><kbd>M</kbd></b><span>pause, mute</span></li>';

  const screens = {
    menu: el('section', 'screen menu', `
      <header class="brand">
        <div class="pill">${ICON.signal}<span>No connection</span></div>
        <h1><span>Lost</span> <span>Signal</span></h1>
        <p class="tag">Run through time. Find a bar.</p>
      </header>
      <div class="start">
        <button class="btn primary" data-act="play">${ICON.play}<span>Play solo</span></button>
        <button class="btn teal" data-act="friends">${ICON.friends}<span>Race friends</span></button>
        <p class="hint">${touch ? 'Swipe to steer and duck, tap to jump' : '<kbd>Enter</kbd> solo <kbd>&larr;</kbd><kbd>&rarr;</kbd> dinosaur'}</p>
        <ul class="controls">${controls}</ul>
      </div>
      <div class="side">
        <dl class="stats best"><div><dt>Best</dt><dd data-f="best">000000</dd></div></dl>
        <div class="roster panel"><h2>Pick your dinosaur</h2></div>
        ${GFX}
      </div>`),
    play: el('section', 'screen hud', `
      <div class="readout">
        <div class="score" data-f="score">000000</div>
        <div class="sub"><span>HI <b data-f="best">000000</b></span><span class="eggs">${ICON.egg}<b data-f="eggs">0</b></span><b class="mult" data-f="mult" hidden></b></div>
        <div class="lives" role="img">${ICON.heart.repeat(MAX_LIVES)}</div>
        <div class="pace" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><span></span></div>
        <div class="powers">${Object.entries(POWER).map(([k, p]) => `<div class="chip ${k}" data-p="${k}" hidden><span>${p.name}</span><em><i></i></em></div>`).join('')}</div>
      </div>
      <div class="when" data-f="when" hidden>
        <div class="year" data-f="year"></div>
        <div class="age"><span data-f="era"></span><b data-f="loop" hidden></b></div>
      </div>
      ${DASH}`),
    pause: el('section', 'screen modal pause', `
      <div class="card scrolls">
        <div class="pill">${ICON.signal}<span>Connection on hold</span></div>
        <h2>Paused</h2>
        <button class="btn primary" data-act="resume">${ICON.play}<span>Resume</span></button>
        <div class="row"><button class="btn" data-act="restart">Restart</button><button class="btn" data-act="home">Menu</button></div>
        ${GFX}
        <p class="hint">${touch ? 'Take a breather' : '<kbd>P</kbd> or <kbd>Esc</kbd> to carry on'}</p>
      </div>`),
    over: el('section', 'screen modal over', `
      <div class="card scrolls">
        <div class="pill">${ICON.signal}<span>Signal lost</span></div>
        <h2 data-f="title">Wiped out</h2>
        <p class="cause" data-f="cause"></p>
        <p class="newbest" data-f="newbest" hidden>New best!</p>
        <div class="big" data-f="score">000000</div>
        <div class="journey" data-f="journey" hidden>
          <p>You reached <b data-f="reached"></b></p>
          <ol aria-hidden="true">${ERA_IDS.map(id => `<li style="--c:${ERA_TINT[id]}"></li>`).join('')}</ol>
        </div>
        <dl class="stats">
          <div><dt>Distance</dt><dd data-f="dist">0 m</dd></div>
          <div><dt>Time</dt><dd data-f="time">0:00</dd></div>
          <div><dt>Eggs</dt><dd class="eggs">${ICON.egg}<span data-f="eggs">0</span></dd></div>
          <div><dt>Top speed</dt><dd data-f="top">0</dd></div>
          <div><dt>Boosts</dt><dd data-f="boosts">0</dd></div>
          <div><dt>Smashed</dt><dd data-f="smashed">0</dd></div>
          <div><dt>Eras seen</dt><dd data-f="eras">1</dd></div>
          <div><dt>Best</dt><dd data-f="best">000000</dd></div>
        </dl>
        <button class="btn primary" data-act="restart">${ICON.play}<span>Run again</span></button>
        <div class="row"><button class="btn" data-act="home">Menu</button></div>
        <p class="hint">${touch ? '' : '<kbd>Enter</kbd> or <kbd>Space</kbd> to run again'}</p>
      </div>`),
  };

  let current = null;
  const lobby = makeLobby({ root, on, touch });
  Object.assign(screens, lobby.screens);
  const picker = makePicker(id => on.dino(id)); screens.menu.querySelector('.roster').append(picker.root);

  const corner = el('div', 'corner', `
    <button class="icon" data-act="mute" aria-label="Mute sound" aria-pressed="false">${ICON.sound}</button>
    <button class="icon pausebtn" data-act="pause" aria-label="Pause" hidden>${ICON.pause}</button>
    <button class="icon leavebtn" data-act="ask" aria-label="Menu: leave the race" hidden>${ICON.leave}</button>`);
  const toasts = el('div', 'toasts'); toasts.setAttribute('role', 'status');
  const flashEl = el('div', 'flash');
  const card = el('div', 'eracard'); card.setAttribute('role', 'status'); card.hidden = true;
  for (const s of Object.values(screens)) { s.hidden = true; root.append(s); }
  root.append(corner, toasts, card, ...lobby.overlays, flashEl);

  const field = (screen, name) => screens[screen].querySelector(`[data-f="${name}"]`);
  const unfocus = () => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); };

  // create, join, copy and the leave question are lobby.js's
  const OWN = new Set(['play', 'pause', 'resume', 'restart', 'home', 'mute', 'friends', 'start', 'again', 'leave', 'room']);
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    // A mouse or finger click must not leave focus behind, or the next Space would press the button again.
    if (e.detail > 0 || current === 'play' || current === 'race') b.blur();
    if (b.dataset.q) on.quality?.(b.dataset.q);
    else if (OWN.has(b.dataset.act)) on[b.dataset.act]?.();
  });

  // ---- graphics
  const segs = root.querySelectorAll('.seg');
  function quality(choice) {
    for (const b of root.querySelectorAll('.seg button')) { const is = b.dataset.q === choice; b.setAttribute('aria-checked', is); b.tabIndex = is ? 0 : -1; }
  }
  // arrows stop here, so they neither walk the dinosaurs nor steer
  for (const seg of segs) seg.addEventListener('keydown', e => {
    const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.code];
    if (!by || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault(); e.stopPropagation();
    const all = [...seg.children], next = all[(all.indexOf(e.target) + by + all.length) % all.length];
    next.focus(); on.quality?.(next.dataset.q);
  });

  // ---- menu
  function menu({ best, dinos, dino }) {
    field('menu', 'best').textContent = pad(best);
    picker.update(dinos, dino);
  }
  addEventListener('keydown', e => {                  // arrows walk the dinosaur picker
    if (current !== 'menu' || e.ctrlKey || e.metaKey || e.altKey || !e.code.startsWith('Arrow')) return;
    if (e.target instanceof Element && e.target.closest('input,textarea,[contenteditable]')) return;
    e.preventDefault();
    if (document.activeElement instanceof HTMLElement && document.activeElement.closest('.tile')) document.activeElement.blur();
    const by = e.code === 'ArrowLeft' || e.code === 'ArrowRight' ? 1 : picker.columns();
    picker.step(e.code === 'ArrowLeft' || e.code === 'ArrowUp' ? -by : by);
  });

  // ---- heads-up display: called every frame, so touch the DOM only when something changed
  const seen = new Map();
  const changed = (k, v) => seen.get(k) !== v && (seen.set(k, v), true);
  const chips = Object.fromEntries(Object.keys(POWER).map(k => [k, screens.play.querySelector(`[data-p="${k}"]`)]));
  const bars = screens.play.querySelectorAll('.pace i'), paceText = screens.play.querySelector('.pace span');
  const row = screens.play.querySelector('.lives'), hearts = [...row.children]; let had = 0;
  const dashEl = screens.play.querySelector('.dash'), boostBar = dashMeter(dashEl); quick(dashEl, () => on.dash());
  function hud({ tail, score, best, eggs, mult, power, lives = LIVES, speed, year, era, eraId, loop }) {
    if (tail) boostBar.set(tail.meter, tail.dash);
    if (year != null) {
      const label = yearLabel(year);
      if (changed('year', label)) { field('play', 'year').textContent = label; field('play', 'when').hidden = false; }
      if (changed('era', era)) { field('play', 'era').textContent = era ?? ''; field('play', 'when').style.setProperty('--c', ERA_TINT[eraId ?? NAME_ID[era]] ?? '#ffd08a'); }
      if (changed('loop', loop)) { const b = field('play', 'loop'); b.textContent = `Loop ${loop + 1}`; b.hidden = !(loop > 0); }
    }
    if (changed('score', pad(score))) field('play', 'score').textContent = pad(score);
    const hi = pad(Math.max(best, score));
    if (changed('best', hi)) field('play', 'best').textContent = hi;
    if (changed('eggs', eggs)) field('play', 'eggs').textContent = eggs;
    if (changed('mult', mult)) { const m = field('play', 'mult'); m.textContent = `x${mult}`; m.hidden = !(mult > 1); }
    const kmh = Math.round(speed * 3.6); if (changed('kmh', kmh)) paceText.textContent = `${kmh} km/h`;
    const level = 1 + Math.round(Math.min(1, Math.max(0, (speed - 13) / 21)) * 4);
    if (changed('pace', level)) bars.forEach((b, i) => b.classList.toggle('on', i < level));
    if (changed('lives', lives)) {                 // the starting three always show; extra ones only while Pip has them
      hearts.forEach((h, i) => {
        h.style.display = i < Math.max(LIVES, lives) ? '' : 'none'; h.classList.toggle('gone', i >= lives);
        h.classList.toggle('won', had > 0 && i >= had && i < lives); h.classList.toggle('lost', i >= lives && i < had);
      });
      row.classList.toggle('last', lives === 1); row.setAttribute('aria-label', `${lives} ${lives === 1 ? 'life' : 'lives'} left`); had = lives;
    }
    for (const k in POWER) {
      const left = power?.[k] ?? 0, q = left > 0 ? Math.ceil(Math.min(1, left / POWER[k].max) * 100) : 0;
      if (!changed(k, q)) continue;
      chips[k].hidden = !q; chips[k].classList.toggle('ending', k !== 'shield' && left < 2);
      chips[k].querySelector('i').style.transform = `scaleX(${q / 100})`;
    }
  }

  function over({ score, best, eggs, dist, isBest, cause, line, era, eraName, year, loop = 0, secs = 0, top = 0, boosts = 0, smashed = 0 }) {
    field('over', 'score').textContent = pad(score); field('over', 'best').textContent = pad(best);
    field('over', 'eggs').textContent = eggs; field('over', 'dist').textContent = `${Math.floor(dist)} m`;
    field('over', 'cause').textContent = line || CAUSE[cause] || 'Time won this round.';
    const at = ERA_IDS.indexOf(era), whole = Math.floor(secs);
    field('over', 'time').textContent = `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`; field('over', 'top').textContent = `${Math.round(top)} km/h`;
    field('over', 'boosts').textContent = boosts; field('over', 'smashed').textContent = smashed; field('over', 'eras').textContent = Math.max(0, at) + 1 + loop * ERA_IDS.length;
    field('over', 'journey').hidden = at < 0 && !eraName;
    field('over', 'reached').textContent = `${eraName ?? ''}${year != null ? `, ${yearLabel(year)}` : ''}${loop > 0 ? ` (loop ${loop + 1})` : ''}`;
    field('over', 'journey').querySelectorAll('li').forEach((li, i) => { li.className = i < at ? 'done' : i === at ? 'here' : ''; });
    field('over', 'newbest').hidden = !isBest;
    field('over', 'title').textContent = isBest ? 'What a run' : 'Wiped out';
  }

  // ---- the big title as Pip comes through a rift; timers, not animation events, so it also leaves with reduced motion
  let cardTimer = 0;
  function hideCard() { clearTimeout(cardTimer); card.hidden = true; }
  function eraCard(name, yearText) {
    hideCard(); toasts.replaceChildren();              // the title owns this spot on the screen
    card.style.setProperty('--c', ERA_TINT[NAME_ID[name]] ?? '#ffd08a');
    const small = el('small'), big = el('strong'), when = el('em');
    small.textContent = 'Time rift'; big.textContent = name; when.textContent = String(yearText).toUpperCase();
    card.replaceChildren(small, big, when);
    void card.offsetWidth; card.hidden = false;
    cardTimer = setTimeout(hideCard, 2600);
  }

  function loading(k) {
    const q = Math.round(Math.min(1, Math.max(0, +k || 0)) * 100);
    meter.firstChild.style.transform = `scaleX(${q / 100})`; meter.setAttribute('aria-valuenow', q);
  }

  function show(name) {
    loader.hidden = name !== 'loading';
    if (name === current) return;
    current = name; unfocus();
    for (const [k, s] of Object.entries(screens)) s.hidden = k !== name;
    root.dataset.screen = name;
    corner.hidden = name === 'loading';
    corner.querySelector('.pausebtn').hidden = name !== 'play';
    corner.querySelector('.leavebtn').hidden = name !== 'race';
    lobby.shown(name);
    if (name !== 'play') { toasts.replaceChildren(); hideCard(); }
    if (name === 'over' || name === 'menu') flashEl.classList.remove('go');
  }

  function toast(text) {
    const t = el('div', 'toast'); t.textContent = text;
    for (const old of [...toasts.children]) if (old.textContent === text) old.remove();
    toasts.append(t); while (toasts.children.length > 2) toasts.firstChild.remove();
    setTimeout(() => t.remove(), 1800);
  }
  function flash() { flashEl.classList.remove('go'); void flashEl.offsetWidth; flashEl.classList.add('go'); }
  function muted(m) {
    const b = corner.querySelector('[data-act="mute"]');
    b.classList.toggle('muted', m); b.setAttribute('aria-pressed', m); b.setAttribute('aria-label', m ? 'Turn sound on' : 'Mute sound');
    toast(m ? 'Sound off' : 'Sound on');
  }
  const { friends, room, race, podium, countdown, askLeave } = lobby;
  return { show, hud, over, menu, quality, toast, flash, muted, eraCard, loading, friends, room, race, podium, countdown, askLeave };
}
