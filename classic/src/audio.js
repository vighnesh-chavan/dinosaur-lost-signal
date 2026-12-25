// All sound is synthesised here: a desert groove and the effects. Nothing is loaded.
const hz = n => 440 * 2 ** ((n - 69) / 12);
// D phrygian dominant, one entry per bar: bass root and the chord above it.
const BARS = [[38, [62, 66, 69]], [38, [62, 66, 69]], [43, [62, 67, 70]], [39, [63, 67, 70]], [38, [62, 66, 69]], [36, [60, 64, 67]], [39, [63, 67, 70]], [38, [62, 66, 69]]];
// Lead phrase, 16 steps per bar; 0 is a rest.
const LEAD = [
  [74, 0, 0, 75, 78, 0, 75, 0, 74, 0, 0, 0, 69, 0, 72, 0], [74, 0, 0, 0, 0, 0, 0, 0, 69, 0, 70, 0, 69, 0, 66, 0],
  [67, 0, 0, 70, 74, 0, 0, 0, 79, 0, 78, 0, 74, 0, 0, 0], [75, 0, 0, 74, 70, 0, 75, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [74, 0, 74, 75, 78, 0, 81, 0, 82, 0, 81, 0, 78, 0, 75, 0], [76, 0, 0, 72, 0, 0, 79, 0, 0, 0, 76, 0, 72, 0, 0, 0],
  [75, 0, 79, 0, 82, 0, 79, 0, 75, 0, 74, 0, 72, 0, 70, 0], [74, 0, 0, 0, 0, 0, 0, 0, 0, 0, 62, 0, 66, 0, 69, 0],
];

export function makeAudio() {
  let ctx = null, master, music, sfx, echo, hiss, timer = 0;
  let mute = false, mode = 'menu', intensity = .3, next = 0, tick = 0, eggAt = -9, eggRun = 0;

  function build() {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6; comp.connect(ctx.destination);
    master = ctx.createGain(); master.gain.value = mute ? 0 : .9; master.connect(comp);
    music = ctx.createGain(); music.gain.value = 0; music.connect(master);
    sfx = ctx.createGain(); sfx.gain.value = .9; sfx.connect(master);
    // one shared echo for the lead
    echo = ctx.createDelay(1); echo.delayTime.value = .39;
    const back = ctx.createGain(), tone_ = ctx.createBiquadFilter(), wet = ctx.createGain();
    back.gain.value = .32; tone_.type = 'lowpass'; tone_.frequency.value = 2200; wet.gain.value = .45;
    echo.connect(tone_); tone_.connect(back); back.connect(echo); tone_.connect(wet); wet.connect(music);
    hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    document.addEventListener('visibilitychange', () => { (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {}); });
  }

  // one voice: source -> [filter] -> envelope -> bus, all taken apart when it ends
  function voice(src, t, dur, { vol = .2, attack = .004, filter, cut = 1000, cutTo, q = 1, to = sfx, send = false } = {}) {
    const g = ctx.createGain(), nodes = [src, g];
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    let head = src;
    if (filter) {
      const f = ctx.createBiquadFilter(); f.type = filter; f.Q.value = q; f.frequency.setValueAtTime(cut, t);
      if (cutTo) f.frequency.exponentialRampToValueAtTime(cutTo, t + dur);
      src.connect(f); head = f; nodes.push(f);
    }
    head.connect(g); g.connect(to); if (send) g.connect(echo);
    src.onended = () => { for (const n of nodes) n.disconnect(); };
  }
  function tone(t, f, dur, { type = 'sine', slide, ...o } = {}) {
    const s = ctx.createOscillator(); s.type = type; s.frequency.setValueAtTime(f, t);
    if (slide) s.frequency.exponentialRampToValueAtTime(slide, t + dur);
    voice(s, t, dur, o); s.start(t); s.stop(t + dur + .02);
  }
  function noise(t, dur, o = {}) {
    const s = ctx.createBufferSource(); s.buffer = hiss; s.loop = true;
    voice(s, t, dur, { filter: 'bandpass', ...o }); s.start(t, Math.random() * .5); s.stop(t + dur + .02);
  }

  // ---- music
  const stepTime = () => 60 / (mode === 'run' ? 112 + intensity * 20 : 96) / 4;
  function playStep(n, t) {
    const i = n % 16, bar = Math.floor(n / 16) % 8, [root, chord] = BARS[bar], run = mode === 'run', to = music;
    if (run) {
      if (i === 0 || i === 6 || i === 8 || (intensity > .55 && i === 14)) tone(t, 130, .2, { slide: 45, vol: .5, to });
      if (i === 4 || i === 12) { noise(t, .12, { cut: 1700, q: .8, vol: .22, to }); noise(t + .012, .09, { cut: 1200, vol: .14, to }); }
      // hand drum
      if (i === 3 || i === 7 || i === 10 || i === 11 || i === 15) tone(t, i === 10 ? 190 : 290, .09, { slide: i === 10 ? 140 : 230, vol: .13, to });
      if (i % 2 === 0 || intensity > .4) noise(t, .045, { filter: 'highpass', cut: 6500, vol: i % 4 === 2 ? .12 : .05, to });
      const b = { 0: 0, 3: 0, 6: 12, 8: 0, 11: 7, 14: 10 }[i];
      if (b != null) tone(t, hz(root + b), .19, { type: 'sawtooth', filter: 'lowpass', cut: 900, cutTo: 160, q: 4, vol: .2, to });
      const note = LEAD[bar][i];
      if (note) {
        tone(t, hz(note), .26, { type: 'square', filter: 'lowpass', cut: 3400, cutTo: 600, q: 3, vol: .075, to, send: true });
        if (intensity > .7) tone(t, hz(note + 12), .16, { type: 'triangle', vol: .05, to });
      }
      if (i === 2 || i === 10) for (const c of chord) tone(t, hz(c), .13, { type: 'triangle', vol: .055, to });
    } else {
      if (i === 0) for (const c of chord) tone(t, hz(c - 12), stepTime() * 17, { type: 'triangle', attack: .5, vol: .06, to });
      if (i === 0 || i === 10) tone(t, hz(root), .5, { type: 'triangle', vol: .16, to });
      if (i % 4 === 2) noise(t, .05, { filter: 'highpass', cut: 6000, vol: .035, to });
      if (i % 3 === 0) tone(t, hz(chord[(i / 3 + bar) % 3] + 12), .3, { type: 'square', filter: 'lowpass', cut: 1800, cutTo: 500, vol: .035, to, send: true });
    }
  }
  function schedule() {
    if (!ctx || ctx.state !== 'running') return;
    if (next < ctx.currentTime) next = ctx.currentTime + .05;
    while (next < ctx.currentTime + .14) { playStep(tick, next); next += stepTime(); tick++; }
  }
  function apply() {
    if (!ctx) return;
    const on = !mute && mode !== 'off';
    music.gain.setTargetAtTime(on ? (mode === 'run' ? .75 : .65) : 0, ctx.currentTime, on ? .08 : .04);
    if (on && !timer) { next = 0; timer = setInterval(schedule, 30); }
    if (!on && timer) { clearInterval(timer); timer = 0; }
  }

  // ---- effects
  const fx = {
    jump(t) { tone(t, 260, .2, { type: 'square', slide: 620, filter: 'lowpass', cut: 1800, vol: .12 }); noise(t, .16, { cut: 700, cutTo: 2400, vol: .12 }); },
    land(t) { tone(t, 110, .14, { slide: 45, vol: .3 }); noise(t, .16, { filter: 'lowpass', cut: 900, cutTo: 200, vol: .3 }); },
    duck(t) { noise(t, .3, { cut: 2200, cutTo: 350, q: 1.4, vol: .22 }); },
    lane(t) { noise(t, .13, { cut: 900, cutTo: 2600, q: 2, vol: .16, attack: .03 }); },
    egg(t) {
      if (t - eggAt < .045) return;
      eggRun = t - eggAt < .7 ? Math.min(eggRun + 1, 10) : 0; eggAt = t;
      const n = [74, 75, 78, 79, 81, 82, 84, 86, 87, 90, 91][eggRun];
      tone(t, hz(n), .12, { type: 'triangle', vol: .2 }); tone(t + .05, hz(n + 12), .2, { vol: .14 });
    },
    power(t, kind) {
      const set = { magnet: ['sawtooth', [50, 57, 62, 69, 74]], shield: ['triangle', [62, 69, 74, 78, 86]], boost: ['square', [62, 66, 69, 74, 78, 81]] }[kind] ?? ['triangle', [62, 69, 74]];
      set[1].forEach((n, k) => tone(t + k * .055, hz(n), .28, { type: set[0], filter: 'lowpass', cut: 3200, vol: .12 }));
    },
    bump(t) { tone(t, 180, .22, { type: 'square', slide: 60, filter: 'lowpass', cut: 700, vol: .3 }); noise(t, .14, { cut: 500, vol: .3 }); },
    shieldbreak(t) { noise(t, .5, { filter: 'highpass', cut: 2500, vol: .25 }); [86, 81, 78, 74].forEach((n, k) => tone(t + k * .05, hz(n), .25, { type: 'triangle', slide: hz(n - 5), vol: .14 })); },
    crash(t) {
      tone(t, 150, .5, { slide: 32, vol: .55 }); noise(t, .6, { filter: 'lowpass', cut: 2600, cutTo: 120, vol: .45 });
      // the dial tone dropping away
      [69, 66, 63, 57].forEach((n, k) => tone(t + .3 + k * .13, hz(n), .22, { type: 'square', filter: 'lowpass', cut: 1500, vol: .1 }));
    },
    milestone(t) { [74, 78, 81, 86].forEach((n, k) => tone(t + k * .08, hz(n), .24, { type: 'triangle', vol: .16, send: true })); },
    click(t) { tone(t, 720, .07, { type: 'triangle', slide: 980, vol: .18 }); },
    // modem-like chirp, then off you go
    start(t) { [69, 81, 74, 86].forEach((n, k) => tone(t + k * .065, hz(n), .1, { type: 'square', filter: 'lowpass', cut: 2600, vol: .09 })); noise(t + .1, .35, { cut: 500, cutTo: 3000, vol: .12, attack: .1 }); },
  };

  return {
    unlock() {
      try {
        if (!ctx) { build(); apply(); }
        if (ctx?.state === 'suspended') ctx.resume().catch(() => {});
      } catch { ctx = null; /* no audio device: the game plays on silently */ }
    },
    toggle() { mute = !mute; if (ctx) { master.gain.setTargetAtTime(mute ? 0 : .9, ctx.currentTime, .02); apply(); } return mute; },
    setMusic(m, amount = 0) {
      intensity = Math.min(1, Math.max(0, +amount || 0));
      if (m === mode) return;
      if (mode === 'off' || m === 'run') tick = 0;
      mode = m; apply();
    },
    step(speed = 13) {
      if (!ctx || mute || ctx.state !== 'running') return;
      const t = ctx.currentTime, k = Math.min(1, Math.max(0, (speed - 13) / 21));
      noise(t, .075, { filter: 'lowpass', cut: 520 + Math.random() * 260 + k * 300, vol: .14 });
    },
    play(name, detail) {
      if (!ctx || mute || ctx.state === 'closed' || !Object.hasOwn(fx, name)) return;
      fx[name](ctx.currentTime + .005, typeof detail === 'string' ? detail : detail?.kind);
    },
  };
}
