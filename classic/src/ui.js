// Menus, heads-up display, pause and game-over screens. Plain DOM over the canvas.
const POWER = { magnet: { name: 'Magnet', max: 8 }, shield: { name: 'Shield', max: 1 }, boost: { name: 'Double', max: 10 } };
const CAUSE = {
  barrel: 'Sat on a barrel cactus. It was in bloom.', prickly: 'Found the prickliest thing for miles.',
  saguaro: 'A tall cactus did not step aside.', boulder: 'The boulder had the right of way.',
  wagon: 'Somebody parked a wagon in your lane.', log: 'Tripped on a very, very old log.',
  ribs: 'Forgot to duck under the old bones.', slab: 'Met a sandstone ledge face first.',
  ptero: 'A pterosaur dropped the call.',
};
const pad = n => String(Math.max(0, Math.floor(n))).padStart(6, '0');
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

const ICON = {
  egg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#ffc83d" stroke="#8a4b12" stroke-width="1.6" d="M12 2.5c4.2 0 7.5 6.6 7.5 11.4 0 4.6-3.3 7.6-7.5 7.6s-7.5-3-7.5-7.6C4.5 9.1 7.8 2.5 12 2.5Z"/><circle cx="9.5" cy="10" r="1.7" fill="#fff3c4"/><circle cx="14.5" cy="15" r="1.3" fill="#b8741a"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 4.5v15l13-7.500z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6 5h4.500v14H6zM13.500 5H18v14h-4.500z"/></svg>',
  sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 9h4l6-5v16l-6-5H3z"/><path class="wave" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" d="M16.500 8.500a5 5 0 0 1 0 7M19.500 5.500a9.500 9.500 0 0 1 0 13"/><path class="cross" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" d="m16 9 6 6m0-6-6 6"/></svg>',
  signal: '<svg viewBox="0 0 28 24" aria-hidden="true"><g fill="currentColor"><rect x="1" y="17" width="5" height="6" rx="1.500"/><rect x="8.500" y="13" width="5" height="10" rx="1.500" opacity=".35"/><rect x="16" y="9" width="5" height="14" rx="1.500" opacity=".35"/></g><path stroke="#ff7a5c" stroke-width="3.200" stroke-linecap="round" d="m17 1 8 8m0-8-8 8" fill="none"/></svg>',
};

// Shown while the models are still being unpacked; goes away on the first show().
const loader = el('div', 'loader', `${ICON.signal}<p>Searching for signal<span class="dots"><i>.</i><i>.</i><i>.</i></span></p>`);
loader.setAttribute('role', 'status'); document.body.append(loader);

export function makeUI(on) {
  const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;
  const root = el('div'); root.id = 'ui'; document.body.append(root);

  const controls = touch
    ? '<li><b>Swipe</b><span>side to side to change lane</span></li><li><b>Tap</b><span>or swipe up to jump</span></li><li><b>Swipe down</b><span>to duck</span></li>'
    : '<li><b><kbd>&larr;</kbd><kbd>&rarr;</kbd></b><span>change lane</span></li><li><b><kbd>&uarr;</kbd><kbd class="wide">Space</kbd></b><span>jump</span></li><li><b><kbd>&darr;</kbd></b><span>duck or drop</span></li><li><b><kbd>P</kbd><kbd>M</kbd></b><span>pause, mute</span></li>';

  const screens = {
    menu: el('section', 'screen menu', `
      <header class="brand">
        <div class="pill">${ICON.signal}<span>No connection</span></div>
        <h1><span>Lost</span> <span>Signal</span></h1>
        <p class="tag">Run the desert. Find a bar.</p>
      </header>
      <div class="start">
        <button class="btn primary" data-act="play">${ICON.play}<span>Play</span></button>
        <p class="hint">${touch ? 'Tap play to start running' : 'or press <kbd>Enter</kbd>'}</p>
        <ul class="controls">${controls}</ul>
      </div>
      <div class="side">
        <dl class="stats panel">
          <div><dt>Best</dt><dd data-f="best">000000</dd></div>
          <div><dt>Egg bank</dt><dd class="eggs">${ICON.egg}<span data-f="bank">0</span></dd></div>
        </dl>
        <div class="shop panel"><h2>Skins</h2><div class="skins"></div></div>
      </div>`),
    play: el('section', 'screen hud', `
      <div class="readout">
        <div class="score" data-f="score">000000</div>
        <div class="sub"><span>HI <b data-f="best">000000</b></span><span class="eggs">${ICON.egg}<b data-f="eggs">0</b></span><b class="mult" data-f="mult" hidden></b></div>
        <div class="pace" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><span>pace</span></div>
        <div class="powers">${Object.entries(POWER).map(([k, p]) => `<div class="chip ${k}" data-p="${k}" hidden><span>${p.name}</span><em><i></i></em></div>`).join('')}</div>
      </div>`),
    pause: el('section', 'screen modal pause', `
      <div class="card scrolls">
        <div class="pill">${ICON.signal}<span>Connection on hold</span></div>
        <h2>Paused</h2>
        <button class="btn primary" data-act="resume">${ICON.play}<span>Resume</span></button>
        <div class="row"><button class="btn" data-act="restart">Restart</button><button class="btn" data-act="home">Menu</button></div>
        <p class="hint">${touch ? 'Take a breather' : '<kbd>P</kbd> or <kbd>Esc</kbd> to carry on'}</p>
      </div>`),
    over: el('section', 'screen modal over', `
      <div class="card scrolls">
        <div class="pill">${ICON.signal}<span>Signal lost</span></div>
        <h2 data-f="title">Wiped out</h2>
        <p class="cause" data-f="cause"></p>
        <p class="newbest" data-f="newbest" hidden>New best!</p>
        <div class="big" data-f="score">000000</div>
        <dl class="stats">
          <div><dt>Distance</dt><dd data-f="dist">0 m</dd></div>
          <div><dt>Eggs</dt><dd class="eggs">${ICON.egg}<span data-f="eggs">0</span></dd></div>
          <div><dt>Best</dt><dd data-f="best">000000</dd></div>
        </dl>
        <button class="btn primary" data-act="restart">${ICON.play}<span>Run again</span></button>
        <div class="row"><button class="btn" data-act="home">Menu</button></div>
        <p class="hint">${touch ? '' : '<kbd>Enter</kbd> or <kbd>Space</kbd> to run again'}</p>
      </div>`),
  };

  const corner = el('div', 'corner', `
    <button class="icon" data-act="mute" aria-label="Mute sound" aria-pressed="false">${ICON.sound}</button>
    <button class="icon pausebtn" data-act="pause" aria-label="Pause" hidden>${ICON.pause}</button>`);
  const toasts = el('div', 'toasts'); toasts.setAttribute('role', 'status');
  const flashEl = el('div', 'flash');
  for (const s of Object.values(screens)) { s.hidden = true; root.append(s); }
  root.append(corner, toasts, flashEl);

  const field = (screen, name) => screens[screen].querySelector(`[data-f="${name}"]`);
  const unfocus = () => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); };

  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    // A mouse or finger click must not leave focus behind, or the next Space would press the button again.
    if (e.detail > 0 || current === 'play') b.blur();
    if (b.dataset.skin) on.skin(b.dataset.skin);
    else if (b.dataset.act) on[b.dataset.act]?.();
  });

  // ---- menu
  const list = screens.menu.querySelector('.skins'), cards = new Map();
  function menu({ best, bank, skins, owned, skin }) {
    field('menu', 'best').textContent = pad(best); field('menu', 'bank').textContent = bank;
    for (const s of skins) {
      let c = cards.get(s.id);
      if (!c) {
        c = el('button', 'skin', `<i class="swatch" style="--body:${s.body};--belly:${s.belly};--stripe:${s.stripe}"></i><span class="name">${s.name}</span><span class="state"></span>`);
        c.dataset.skin = s.id; list.append(c); cards.set(s.id, c);
      }
      const has = owned.includes(s.id), on_ = s.id === skin, can = bank >= s.cost;
      c.classList.toggle('equipped', on_); c.classList.toggle('locked', !has); c.classList.toggle('affordable', !has && can);
      c.querySelector('.state').innerHTML = on_ ? 'Wearing' : has ? 'Owned' : `${ICON.egg}${s.cost}`;
      c.setAttribute('aria-pressed', on_);
      c.setAttribute('aria-label', `${s.name}, ${on_ ? 'wearing' : has ? 'owned' : `costs ${s.cost} eggs${can ? '' : ', not enough eggs yet'}`}`);
    }
  }

  // ---- heads-up display: called every frame, so touch the DOM only when something changed
  const seen = new Map();
  const changed = (k, v) => seen.get(k) !== v && (seen.set(k, v), true);
  const chips = Object.fromEntries(Object.keys(POWER).map(k => [k, screens.play.querySelector(`[data-p="${k}"]`)]));
  const bars = screens.play.querySelectorAll('.pace i');
  function hud({ score, best, eggs, mult, power, speed }) {
    if (changed('score', pad(score))) field('play', 'score').textContent = pad(score);
    const hi = pad(Math.max(best, score));
    if (changed('best', hi)) field('play', 'best').textContent = hi;
    if (changed('eggs', eggs)) field('play', 'eggs').textContent = eggs;
    if (changed('mult', mult)) { const m = field('play', 'mult'); m.textContent = `x${mult}`; m.hidden = !(mult > 1); }
    const level = 1 + Math.round(Math.min(1, Math.max(0, (speed - 13) / 21)) * 4);
    if (changed('pace', level)) bars.forEach((b, i) => b.classList.toggle('on', i < level));
    for (const k in POWER) {
      const left = power?.[k] ?? 0, q = left > 0 ? Math.ceil(Math.min(1, left / POWER[k].max) * 100) : 0;
      if (!changed(k, q)) continue;
      chips[k].hidden = !q; chips[k].classList.toggle('ending', k !== 'shield' && left < 2);
      chips[k].querySelector('i').style.transform = `scaleX(${q / 100})`;
    }
  }

  function over({ score, best, eggs, dist, isBest, cause }) {
    field('over', 'score').textContent = pad(score); field('over', 'best').textContent = pad(best);
    field('over', 'eggs').textContent = eggs; field('over', 'dist').textContent = `${Math.floor(dist)} m`;
    field('over', 'cause').textContent = CAUSE[cause] ?? 'The desert won this round.';
    field('over', 'newbest').hidden = !isBest;
    field('over', 'title').textContent = isBest ? 'What a run' : 'Wiped out';
  }

  let current = null;
  function show(name) {
    loader.hidden = name !== 'loading';
    if (name === current) return;
    current = name; unfocus();
    for (const [k, s] of Object.entries(screens)) s.hidden = k !== name;
    root.dataset.screen = name;
    corner.hidden = name === 'loading';
    corner.querySelector('.pausebtn').hidden = name !== 'play';
    if (name !== 'play') toasts.replaceChildren();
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
  return { show, hud, over, menu, toast, flash, muted };
}
