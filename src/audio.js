// All sound is synthesised here: one groove for each era and the effects. Nothing is loaded.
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

// Per era: tempo, steps in a bar (12 gives a rolling triple feel), echo time, then 8 bars of [bass root, chord].
// The frontier keeps the desert groove above; the others have their own scale, beat and instruments.
const GROOVES = {
  dino: { bpm: 94, len: 16, echo: .48, bars: [[38, [62, 65, 69]], [38, [62, 65, 69]], [41, [60, 65, 69]], [36, [60, 64, 67]], [38, [62, 65, 69]], [38, [62, 65, 69]], [43, [62, 67, 70]], [33, [60, 64, 69]]],
    lead: [74, 0, 0, 77, 0, 0, 79, 0, 0, 0, 77, 0, 74, 0, 72, 0, 74, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 77, 0, 0, 79, 0, 0, 81, 0, 84, 0, 81, 0, 79, 0, 77, 0, 79, 0, 0, 0, 72, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  ancient: { bpm: 106, len: 16, echo: .42, bars: [[40, [64, 68, 71]], [40, [64, 68, 71]], [41, [65, 69, 72]], [40, [64, 68, 71]], [45, [64, 69, 72]], [41, [65, 69, 72]], [38, [62, 65, 69]], [40, [64, 68, 71]]],
    lead: [76, 0, 77, 0, 80, 0, 81, 80, 77, 0, 76, 0, 0, 0, 0, 0, 80, 0, 81, 0, 83, 0, 84, 83, 81, 0, 80, 0, 77, 0, 0, 0, 81, 0, 0, 84, 0, 0, 88, 0, 87, 0, 84, 0, 81, 0, 0, 0, 77, 0, 76, 0, 77, 80, 77, 0, 76, 0, 0, 0, 0, 0, 0, 0] },
  medieval: { bpm: 100, len: 12, echo: .3, bars: [[38, [62, 65, 69]], [36, [60, 64, 67]], [38, [62, 65, 69]], [45, [60, 64, 69]], [41, [60, 65, 69]], [36, [60, 64, 67]], [43, [62, 67, 71]], [38, [62, 65, 69]]],
    lead: [74, 0, 76, 77, 0, 79, 81, 0, 0, 79, 0, 77, 76, 0, 0, 72, 0, 74, 76, 0, 77, 76, 0, 72, 74, 0, 76, 77, 0, 81, 83, 0, 81, 79, 0, 0, 81, 0, 0, 84, 0, 81, 79, 0, 77, 76, 0, 0, 72, 0, 76, 79, 0, 76, 74, 0, 79, 83, 0, 79, 81, 0, 77, 74, 0, 0, 74, 0, 0, 0, 0, 0] },
  modern: { bpm: 122, len: 16, echo: .37, bars: [[36, [60, 63, 67]], [36, [60, 63, 67]], [32, [60, 63, 68]], [32, [60, 63, 68]], [39, [63, 67, 70]], [39, [63, 67, 70]], [34, [62, 65, 70]], [34, [62, 65, 70]]],
    lead: [0, 0, 79, 0, 0, 75, 0, 0, 79, 0, 82, 0, 0, 0, 0, 0, 0, 0, 79, 0, 0, 75, 0, 0, 77, 0, 75, 0, 72, 0, 0, 0, 0, 0, 80, 0, 0, 75, 0, 0, 80, 0, 84, 0, 0, 0, 82, 0, 79, 0, 0, 77, 0, 0, 74, 0, 77, 0, 0, 0, 0, 0, 0, 0] },
  future: { bpm: 130, len: 16, echo: .346, bars: [[42, [66, 69, 73]], [38, [66, 69, 74]], [45, [64, 69, 73]], [40, [64, 68, 71]], [42, [66, 69, 73]], [38, [66, 69, 74]], [35, [66, 71, 74]], [37, [65, 68, 73]]],
    lead: [85, 0, 0, 0, 0, 0, 83, 0, 81, 0, 0, 0, 0, 0, 0, 0, 86, 0, 0, 0, 0, 0, 85, 0, 81, 0, 0, 0, 78, 0, 0, 0, 81, 0, 0, 0, 0, 0, 83, 0, 85, 0, 0, 0, 88, 0, 0, 0, 87, 0, 0, 0, 0, 0, 0, 0, 83, 0, 0, 0, 80, 0, 0, 0] },
  dunes: { bpm: 82, len: 16, echo: .55, bars: [[35, [59, 62, 66]], [35, [59, 62, 66]], [36, [60, 65, 67]], [35, [59, 62, 66]], [31, [59, 62, 67]], [30, [58, 61, 66]], [36, [60, 64, 67]], [35, [59, 62, 66]]],
    lead: [83, 0, 0, 0, 0, 0, 0, 0, 84, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 87, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 90, 0, 0, 0, 0, 0, 89, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 83, 0, 0, 0, 78, 0, 0, 0] },
  frontier: { bpm: 112, len: 16, echo: .39, bars: BARS },
};

export function makeAudio() {
  let era = 'frontier', wanted = 'frontier', pos = 0, barNo = 0;
  let ctx = null, master, music, sfx, echo, hiss, timer = 0;
  let mute = false, mode = 'menu', intensity = .3, next = 0, eggAt = -9, eggRun = 0;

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
  const groove = () => GROOVES[mode === 'run' ? era : 'frontier'];
  const stepTime = () => 60 / (mode === 'run' ? groove().bpm + intensity * 16 : 96) / 4;

  // a held note: swells in, holds, then lets go (pads, drones, sirens), with optional pitch wobble
  function pad(t, f, dur, { type = 'sawtooth', vol = .05, attack = .12, release = .2, cut = 1400, q = .7, detune = 0, wobble = 0, rate = 5, to = music, send = false } = {}) {
    const s = ctx.createOscillator(), f_ = ctx.createBiquadFilter(), g = ctx.createGain(), nodes = [s, f_, g];
    s.type = type; s.frequency.value = f; s.detune.value = detune; f_.type = 'lowpass'; f_.frequency.value = cut; f_.Q.value = q;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.setValueAtTime(vol, t + Math.max(attack, dur - release)); g.gain.linearRampToValueAtTime(0, t + dur);
    if (wobble) { const l = ctx.createOscillator(), d = ctx.createGain(); l.frequency.value = rate; d.gain.value = wobble; l.connect(d); d.connect(s.frequency); l.start(t); l.stop(t + dur); nodes.push(l, d); }
    s.connect(f_); f_.connect(g); g.connect(to); if (send) g.connect(echo);
    s.onended = () => { for (const n of nodes) n.disconnect(); };
    s.start(t); s.stop(t + dur + .02);
  }
  const drum = (t, from, to_, dur, vol) => tone(t, from, dur, { slide: to_, vol, to: music });
  const hat = (t, vol, dur = .045, cut = 6500) => noise(t, dur, { filter: 'highpass', cut, vol, to: music });
  const clap = (t, vol, dur = .12, cut = 1700) => { noise(t, dur, { cut, q: .8, vol, to: music }); noise(t + .012, dur * .75, { cut: cut * .7, vol: vol * .65, to: music }); };

  const PLAY = {
    frontier(i, t, bar, [root, chord]) {
      const to = music;
      if (i === 0 || i === 6 || i === 8 || (intensity > .55 && i === 14)) drum(t, 130, 45, .2, .5);
      if (i === 4 || i === 12) clap(t, .22);
      if (i === 3 || i === 7 || i === 10 || i === 11 || i === 15) drum(t, i === 10 ? 190 : 290, i === 10 ? 140 : 230, .09, .13);        // hand drum
      if (i % 2 === 0 || intensity > .4) hat(t, i % 4 === 2 ? .12 : .05);
      const b = { 0: 0, 3: 0, 6: 12, 8: 0, 11: 7, 14: 10 }[i];
      if (b != null) tone(t, hz(root + b), .19, { type: 'sawtooth', filter: 'lowpass', cut: 900, cutTo: 160, q: 4, vol: .2, to });
      const note = LEAD[bar][i];
      if (note) {
        tone(t, hz(note), .26, { type: 'square', filter: 'lowpass', cut: 3400, cutTo: 600, q: 3, vol: .075, to, send: true });
        if (intensity > .7) tone(t, hz(note + 12), .16, { type: 'triangle', vol: .05, to });
      }
      if (i === 2 || i === 10) for (const c of chord) tone(t, hz(c), .13, { type: 'triangle', vol: .055, to });
    },
    // big skin drums, hollow logs, seed shakers, bone flute
    dino(i, t, bar, [root], note) {
      const to = music;
      if (i === 0 || i === 3 || i === 8 || (bar % 2 && i === 11)) drum(t, 105, 38, .42, .55);
      if (i === 6 || i === 12 || i === 14 || (intensity > .5 && i === 15)) drum(t, i === 12 ? 160 : 210, i === 12 ? 90 : 130, .2, .26);
      if (i === 2 || i === 5 || i === 10 || i === 13) tone(t, i % 5 ? 520 : 690, .06, { type: 'triangle', slide: 430, vol: .11, to });
      noise(t, i % 4 === 2 ? .07 : .035, { cut: 4800, q: 2, vol: i % 4 === 2 ? .13 : .05, to, attack: .012 });
      if (i === 0) pad(t, hz(root - 12), stepTime() * 16, { vol: .09, cut: 320, attack: .25 });
      if (i === 0 || i === 7 || i === 10) tone(t, hz(root), .3, { type: 'triangle', vol: .24, to });
      if (note) { pad(t, hz(note), .42, { type: 'sine', vol: .11, attack: .05, release: .18, cut: 5000, wobble: 9, send: true }); noise(t, .12, { cut: hz(note) * 2, q: 6, vol: .09, to, attack: .02 }); }
    },
    // frame drum, finger cymbals, plucked lyre and a nasal reed
    ancient(i, t, bar, [root, chord], note) {
      const to = music;
      if (i === 0 || i === 2 || i === 8) drum(t, 120, 58, .26, .45);                                   // doum
      if (i === 4 || i === 7 || i === 10 || i === 12 || (intensity > .55 && i === 15)) { noise(t, .05, { cut: 2600, q: 3, vol: .2, to }); drum(t, 380, 300, .05, .09); }  // tek
      if (i % 4 === 2 || (intensity > .45 && i % 2)) hat(t, .035, .03, 9000);
      if (i === 0 || i === 8) { tone(t, 2637, .5, { vol: .022, to }); tone(t, 3961, .35, { vol: .012, to }); }
      const lyre = [0, 1, 2, 1][(i / 2) % 4];
      if (i % 2 === 0) { const n = chord[lyre] + (i >= 8 ? 12 : 0); tone(t, hz(n), .22, { type: 'triangle', vol: .08, to }); tone(t, hz(n + 12), .07, { type: 'sine', vol: .04, to }); }
      if (i === 0 || i === 6 || i === 8 || i === 14) tone(t, hz(root), .28, { type: 'triangle', vol: .24, to });
      if (note) tone(t, hz(note), .3, { type: 'sawtooth', attack: .025, filter: 'bandpass', cut: 1500, cutTo: 1100, q: 2.2, vol: .2, to, send: true });
    },
    // a jig in three: drone, tabor, lute and recorder
    medieval(i, t, bar, [root, chord], note) {
      const to = music;
      if (i === 0) { pad(t, hz(38), stepTime() * 12, { vol: .035, cut: 700, attack: .05, release: .1 }); pad(t, hz(45), stepTime() * 12, { vol: .028, cut: 900, attack: .05, release: .1 }); }
      if (i === 0 || i === 6) drum(t, 150, 62, .2, .4);
      if (i === 3 || i === 9 || i === 11 || (intensity > .5 && i === 5)) { noise(t, .07, { cut: 1100, q: 1.2, vol: .16, to }); drum(t, 230, 170, .07, .12); }
      if (i % 3 === 0) for (const jingle of [0, .013]) noise(t + jingle, .08, { filter: 'highpass', cut: 8000, vol: .045, to });
      if (i === 0 || i === 6) tone(t, hz(root), .3, { type: 'triangle', vol: .24, to });
      if (i === 2 || i === 4 || i === 8 || i === 10) tone(t, hz(chord[(i >> 1) % 3]), .2, { type: 'sawtooth', filter: 'lowpass', cut: 2600, cutTo: 500, vol: .06, to });
      if (note) { pad(t, hz(note), stepTime() * 1.9, { type: 'triangle', vol: .11, attack: .02, release: .05, cut: 6000, wobble: intensity > .6 ? 5 : 2.5, send: true }); tone(t, hz(note + 12), .05, { type: 'square', filter: 'lowpass', cut: 3000, vol: .02, to }); }
    },
    // four on the floor, clap, offbeat bass, chord stabs and a neon lead
    modern(i, t, bar, [root, chord], note) {
      const to = music;
      if (i % 4 === 0) drum(t, 150, 42, .22, .58);
      if (i === 4 || i === 12) clap(t, .24, .15, 1500);
      hat(t, i % 4 === 2 ? .11 : intensity > .35 ? .035 : 0.012, i % 4 === 2 ? .12 : .03, 7500);
      if (i % 4 === 2 || i === 7 || i === 15) tone(t, hz(root + (i === 15 ? 12 : 0)), .16, { type: 'sawtooth', filter: 'lowpass', cut: 1100, cutTo: 200, q: 6, vol: .24, to });
      if (i === 3 || i === 6 || i === 11) for (const c of chord) tone(t, hz(c), .15, { type: 'sawtooth', filter: 'lowpass', cut: 2400, cutTo: 700, vol: .045, to });
      if (note) tone(t, hz(note), .2, { type: 'square', filter: 'lowpass', cut: 3000, cutTo: 900, q: 5, vol: .07, to, send: true });
    },
    // synthwave: running arpeggio, wide saw pads, huge snare
    future(i, t, bar, [root, chord], note) {
      const to = music, arp = [...chord, chord[0] + 12];
      if (i === 0 || i === 8 || i === 10) drum(t, 170, 36, .3, .55);
      if (i === 4 || i === 12) { noise(t, .28, { cut: 2200, q: .5, vol: .2, to, send: true }); drum(t, 220, 120, .12, .2); }
      if (i % 2 === 0) hat(t, i % 4 === 2 ? .07 : .035, .03, 9000);
      if (i === 0) for (const c of chord) for (const d of [-9, 9]) pad(t, hz(c - 12), stepTime() * 16, { vol: .022, detune: d, cut: 1100 + intensity * 900, attack: .2, release: .3 });
      tone(t, hz(arp[i % 4] + (i % 8 > 3 ? 12 : 0)), .1, { type: 'square', filter: 'lowpass', cut: 1400 + intensity * 2200, cutTo: 500, vol: .042, to, send: i % 4 === 0 });
      if (i % 2 === 0) tone(t, hz(root + (i % 4 ? 12 : 0)), .12, { type: 'sawtooth', filter: 'lowpass', cut: 700, cutTo: 150, q: 3, vol: .18, to });
      if (note) pad(t, hz(note), .55, { vol: .055, attack: .02, release: .25, cut: 3200, wobble: 7, rate: 6, send: true });
    },
    // slow and vast: half-time booms, sand wind, a deep drone and glass bells
    dunes(i, t, bar, [root, chord], note) {
      const to = music;
      if (i === 0 || (bar % 2 && i === 11)) drum(t, 80, 30, .9, .6);
      if (i === 8) { noise(t, .4, { cut: 900, q: .7, vol: .22, to, send: true }); drum(t, 190, 70, .3, .22); }
      if (i === 3 || i === 6 || i === 14 || (intensity > .5 && (i === 5 || i === 13))) drum(t, i === 14 ? 330 : 250, 200, .07, .11);
      if (i % 2 === 0) noise(t, .09, { cut: 3200, q: 3, vol: i % 8 === 4 ? .08 : .03, to, attack: .03 });
      if (i === 0) {
        const long = stepTime() * 16.5;
        pad(t, hz(root), long, { vol: .085, cut: 260 + intensity * 200, q: 6, attack: .5, release: .5 }); pad(t, hz(root), long, { vol: .06, detune: 14, cut: 500, attack: .7, release: .5 });
        for (const c of chord) pad(t, hz(c), long, { type: 'triangle', vol: .022, attack: .8, release: .6 });
        if (bar % 4 === 0) noise(t, long, { cut: 350, cutTo: 1400, q: 2, vol: .09, to, attack: long * .5 });
      }
      if (i === 10 || i === 12) tone(t, hz(root + 12), .22, { type: 'sawtooth', filter: 'lowpass', cut: 500, cutTo: 120, vol: .16, to });
      if (note) { tone(t, hz(note), 1.3, { vol: .1, to, send: true }); tone(t, hz(note) * 2.76, .5, { vol: .025, to, send: true }); }
    },
  };

  function menuStep(i, t, bar) {
    const [root, chord] = BARS[bar], to = music;
    if (i === 0) for (const c of chord) tone(t, hz(c - 12), stepTime() * 17, { type: 'triangle', attack: .5, vol: .06, to });
    if (i === 0 || i === 10) tone(t, hz(root), .5, { type: 'triangle', vol: .16, to });
    if (i % 4 === 2) noise(t, .05, { filter: 'highpass', cut: 6000, vol: .035, to });
    if (i % 3 === 0) tone(t, hz(chord[(i / 3 + bar) % 3] + 12), .3, { type: 'square', filter: 'lowpass', cut: 1800, cutTo: 500, vol: .035, to, send: true });
  }
  // a new era takes over on the next bar line
  function playStep(t) {
    if (pos >= groove().len) { pos = 0; barNo = (barNo + 1) % 8; }
    if (pos === 0 && era !== wanted) { era = wanted; barNo = 0; }
    if (pos === 0) echo.delayTime.setTargetAtTime(groove().echo, t, .05);
    if (mode === 'run') {
      const g = groove();
      PLAY[era](pos, t, barNo, g.bars[barNo], g.lead?.[barNo * g.len + pos] ?? 0);
    } else menuStep(pos, t, barNo);
  }
  function schedule() {
    if (!ctx || ctx.state !== 'running') return;
    if (next < ctx.currentTime) next = ctx.currentTime + .05;
    while (next < ctx.currentTime + .14) { playStep(next); next += stepTime(); pos++; }
  }
  function apply() {
    if (!ctx) return;
    const on = !mute && mode !== 'off';
    music.gain.setTargetAtTime(on ? (mode === 'run' ? .75 : .65) : 0, ctx.currentTime, on ? .08 : .04);
    if (on && !timer) { next = 0; timer = setInterval(schedule, 30); }
    if (!on && timer) { clearInterval(timer); timer = 0; }
  }

  // noise or a tone chopped by a second oscillator: propeller blades, a crowd's roar, a wobbling head
  function chop(src, t, dur, { rate, rateTo = rate, depth = .9, vol = .2, attack = .02, filter = 'lowpass', cut = 1200, cutTo, q = 1 }) {
    const am = ctx.createGain(), lfo = ctx.createOscillator(), amt = ctx.createGain(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    am.gain.value = 1 - depth / 2; lfo.frequency.setValueAtTime(rate, t); lfo.frequency.exponentialRampToValueAtTime(rateTo, t + dur); amt.gain.value = depth / 2; lfo.connect(amt); amt.connect(am.gain);
    f.type = filter; f.Q.value = q; f.frequency.setValueAtTime(cut, t); if (cutTo) f.frequency.exponentialRampToValueAtTime(cutTo, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.setValueAtTime(vol, t + Math.max(attack, dur * .6)); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    src.connect(f); f.connect(am); am.connect(g); g.connect(sfx);
    src.onended = () => { for (const n of [src, f, am, g, lfo, amt]) n.disconnect(); };
    src.start(t); lfo.start(t); src.stop(t + dur + .02); lfo.stop(t + dur + .02);
  }
  const wind = () => { const s = ctx.createBufferSource(); s.buffer = hiss; s.loop = true; return s; };
  const buzz = (t, f, to, dur, type = 'sawtooth') => { const s = ctx.createOscillator(); s.type = type; s.frequency.setValueAtTime(f, t); s.frequency.exponentialRampToValueAtTime(to, t + dur); return s; };
  // a brass-ish blast: a stack of detuned saws through an opening filter
  function horn(t, dur, f, to, stack, vol, cut = 2600, send = false) {
    for (const [mult, detune, level] of stack) {
      const s = buzz(t, f * mult, to * mult, dur * .4); s.detune.value = detune;
      voice(s, t, dur, { vol: vol * level, attack: .025, filter: 'lowpass', cut: 500, cutTo: cut, q: 5, send }); s.start(t); s.stop(t + dur + .02);
    }
  }

  // ---- the six tail boosts
  const DASH = {
    // a little propeller spinning up
    pip(t) {
      chop(buzz(t, 90, 190, 1.3), t, 1.3, { rate: 16, rateTo: 46, vol: .22, cut: 900, cutTo: 2600 });
      chop(wind(), t, 1.3, { rate: 16, rateTo: 46, vol: .26, filter: 'bandpass', cut: 700, cutTo: 2200, q: 1.5 });
      tone(t + .05, 500, .7, { type: 'triangle', slide: 1400, vol: .06, attack: .3 });
    },
    // three quick cuts through the air, each higher than the last
    raptor(t) {
      [0, .14, .28].forEach((d, k) => {
        noise(t + d, .2, { cut: 500 + k * 250, cutTo: 4200 + k * 900, q: 1.6, vol: .8, attack: .07 });
        tone(t + d + .05, 900 + k * 260, .1, { type: 'triangle', slide: 1900 + k * 400, vol: .16 });
      });
    },
    // the tail comes down and the ground answers
    trex(t) {
      noise(t, .09, { filter: 'highpass', cut: 1500, vol: .22 });
      tone(t, 140, .5, { slide: 34, vol: .6 }); noise(t, .45, { filter: 'lowpass', cut: 1400, cutTo: 110, vol: .45 });
      tone(t + .16, 70, 1.3, { slide: 24, vol: .55, attack: .02 }); noise(t + .16, 1.2, { filter: 'lowpass', cut: 420, cutTo: 60, q: 2, vol: .45, attack: .03 });
    },
    // hooves in threes, getting faster, with a snort to lead
    trike(t) {
      noise(t, .22, { cut: 900, cutTo: 300, q: 2, vol: .25, attack: .03 });
      let at = t + .1;
      for (let k = 0; k < 4; k++) {
        const gap = .085 - k * .011;
        [0, 1, 2].forEach(n => { tone(at + n * gap, n === 2 ? 150 : 210, .11, { slide: 55, vol: n === 2 ? .48 : .3 }); noise(at + n * gap, .05, { cut: 1300, q: 1.5, vol: .16 }); });
        at += gap * 3 + .05;
      }
      tone(t + .1, 70, 1.1, { type: 'sawtooth', slide: 150, filter: 'lowpass', cut: 420, vol: .13, attack: .5 });
    },
    // fuses lit: a roar and a shower of crackles
    stego(t) {
      noise(t, 1.35, { filter: 'lowpass', cut: 500, cutTo: 3200, vol: .36, attack: .15 });
      noise(t, 1.2, { filter: 'highpass', cut: 3800, vol: .09, attack: .1 });
      for (let k = 0; k < 34; k++) noise(t + .04 + k * .033 + Math.random() * .025, .022, { cut: 1500 + Math.random() * 5200, q: 2, vol: .4 + Math.random() * .4, attack: .001 });
      tone(t, 90, 1.1, { type: 'sawtooth', slide: 320, filter: 'lowpass', cut: 700, vol: .12, attack: .2 });
    },
    // bwaa-BAAAMP
    para(t) {
      const stack = [[1, 0, 1], [1.5, 6, .5], [2, -9, .4], [.5, 4, .7]];
      horn(t, .2, 165, 185, stack, .22, 2600, true); horn(t + .24, .9, 175, 233, stack, .23, 2600, true);
    },
  };

  // ---- the six attacks, short and cartoonish
  const ATTACK = {
    // a whirl of the tail, then a wet-towel snap
    pip(t) {
      chop(wind(), t, .22, { rate: 24, rateTo: 40, vol: .28, filter: 'bandpass', cut: 500, cutTo: 2600, q: 2 });
      noise(t + .22, .06, { filter: 'highpass', cut: 2200, vol: .6, attack: .001 }); tone(t + .22, 1500, .09, { type: 'square', slide: 200, filter: 'lowpass', cut: 4000, vol: .2 });
    },
    // two screeching swipes
    raptor(t) {
      [0, .17].forEach((d, k) => {
        tone(t + d, 1500 + k * 300, .14, { type: 'sawtooth', slide: 3100 + k * 400, filter: 'bandpass', cut: 2600, q: 1.2, vol: .42, attack: .02 });
        noise(t + d, .13, { cut: 1800, cutTo: 6500, q: 1.6, vol: .55, attack: .03 });
      });
    },
    // jaws shut: CHOMP
    trex(t) {
      tone(t, 190, .14, { type: 'sawtooth', slide: 320, filter: 'lowpass', cut: 900, vol: .16, attack: .06 });
      for (const d of [.14, .165]) noise(t + d, .045, { cut: 2100, q: 2, vol: .5, attack: .001 });
      tone(t + .14, 240, .28, { slide: 45, vol: .65 }); noise(t + .15, .2, { filter: 'lowpass', cut: 700, cutTo: 150, vol: .35 });
    },
    // a grunt, then wood on wood
    trike(t) {
      tone(t, 120, .2, { type: 'sawtooth', slide: 75, filter: 'bandpass', cut: 500, cutTo: 300, q: 2, vol: .6, attack: .03 });
      for (const [d, f] of [[.18, 420], [.27, 330]]) { tone(t + d, f, .09, { type: 'triangle', slide: f * .9, vol: .45, attack: .001 }); tone(t + d, f * 2.6, .04, { vol: .15, attack: .001 }); noise(t + d, .02, { cut: 1600, q: 2, vol: .3, attack: .001 }); }
    },
    // something very heavy going past
    stego(t) {
      noise(t, .55, { filter: 'lowpass', cut: 180, cutTo: 1700, q: 3, vol: .6, attack: .3 });
      noise(t + .25, .3, { cut: 1100, cutTo: 250, q: 2, vol: .3, attack: .05 }); tone(t, 55, .6, { slide: 130, vol: .3, attack: .3 });
    },
    // a short, rude honk
    para(t) {
      horn(t, .12, 260, 250, [[1, 0, 1], [1.06, 20, .8]], .2, 1800);
      horn(t + .14, .3, 230, 150, [[1, 0, 1], [1.06, 30, .8], [.5, 0, .7]], .24, 1500);
    },
  };

  // ---- effects
  const fx = {
    dash(t, dino) { (Object.hasOwn(DASH, dino) ? DASH[dino] : DASH.pip)(t); },
    attack(t, dino) { (Object.hasOwn(ATTACK, dino) ? ATTACK[dino] : ATTACK.pip)(t); },
    // you were hit: a hollow bonk and a wobbling head
    struck(t) {
      tone(t, 520, .18, { slide: 140, vol: .5, attack: .001 }); tone(t, 830, .06, { type: 'triangle', vol: .25, attack: .001 }); noise(t, .08, { filter: 'lowpass', cut: 900, vol: .35 });
      chop(buzz(t + .1, 420, 170, .7, 'triangle'), t + .1, .7, { rate: 13, rateTo: 7, depth: 1, vol: .26, cut: 3000 });
    },
    // your hit landed: thwack, with a little reward on top
    landed(t) {
      noise(t, .1, { filter: 'highpass', cut: 1200, vol: .85, attack: .001 }); tone(t, 210, .28, { slide: 60, vol: .95, attack: .001 });
      tone(t + .07, hz(86), .12, { type: 'triangle', vol: .28 }); tone(t + .13, hz(93), .25, { type: 'triangle', vol: .28 });
    },
    dashready(t) { [81, 86, 88, 93].forEach((n, k) => tone(t + k * .05, hz(n), .2, { type: 'triangle', vol: .17 })); tone(t + .2, hz(98), .35, { vol: .08, send: true }); },
    dashend(t) { noise(t, .35, { cut: 2600, cutTo: 300, q: .8, vol: .5, attack: .04 }); tone(t, 520, .25, { type: 'triangle', slide: 240, vol: .24 }); },
    downed(t) { [69, 65, 62, 57].forEach((n, k) => tone(t + k * .15, hz(n), .3, { type: 'square', filter: 'lowpass', cut: 1400, vol: .12, slide: hz(n - 1) })); tone(t + .6, 110, .6, { slide: 40, vol: .35 }); },
    back(t) { [62, 69, 74, 81].forEach((n, k) => tone(t + k * .06, hz(n), .18, { type: 'triangle', vol: .17 })); noise(t, .35, { cut: 500, cutTo: 3500, vol: .1, attack: .2 }); },
    finish(t) {
      [[0, 74], [.12, 74], [.24, 74], [.38, 81], [.62, 78], [.76, 81], [.9, 86]].forEach(([d, n], k) => {
        tone(t + d, hz(n), k === 6 ? .9 : .16, { type: 'square', filter: 'lowpass', cut: 2800, vol: .13, send: k === 6 }); tone(t + d, hz(n - 12), k === 6 ? .9 : .16, { type: 'triangle', vol: .14 });
      });
    },
    count(t) { tone(t, hz(69), .22, { type: 'square', filter: 'lowpass', cut: 2000, vol: .34 }); tone(t, hz(57), .2, { type: 'triangle', vol: .34 }); },
    go(t) { for (const n of [74, 81, 86]) tone(t, hz(n), .6, { type: 'square', filter: 'lowpass', cut: 3200, vol: .18, send: true }); noise(t, .5, { cut: 600, cutTo: 4000, vol: .2, attack: .12 }); },
    // the crowd by the podium: roar, claps and two whistles
    cheer(t) {
      for (const [cut, rate, vol] of [[700, 7, .22], [1200, 5.3, .19], [2300, 8.7, .1]]) chop(wind(), t, 2.6, { rate, depth: .5, vol, attack: .45, filter: 'bandpass', cut, cutTo: cut * 1.25, q: 1.1 });
      for (let k = 0; k < 40; k++) noise(t + .1 + Math.random() * 2, .045, { cut: 1100 + Math.random() * 1600, q: 1.5, vol: .1 + Math.random() * .12, attack: .001 });
      tone(t + .3, 1600, .35, { slide: 2500, vol: .05, attack: .1 }); tone(t + 1.1, 2400, .5, { slide: 1700, vol: .045, attack: .08 });
    },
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
      const set = { magnet: ['sawtooth', [50, 57, 62, 69, 74]], shield: ['triangle', [62, 69, 74, 78, 86]], boost: ['square', [62, 66, 69, 74, 78, 81]], life: ['triangle', [69, 74, 78, 81, 86, 90, 93]] }[kind] ?? ['triangle', [62, 69, 74]];
      set[1].forEach((n, k) => tone(t + k * .055, hz(n), .28, { type: set[0], filter: 'lowpass', cut: 3200, vol: .12 }));
    },
    bump(t) { tone(t, 180, .22, { type: 'square', slide: 60, filter: 'lowpass', cut: 700, vol: .3 }); noise(t, .14, { cut: 500, vol: .3 }); },
    shieldbreak(t) { noise(t, .5, { filter: 'highpass', cut: 2500, vol: .25 }); [86, 81, 78, 74].forEach((n, k) => tone(t + k * .05, hz(n), .25, { type: 'triangle', slide: hz(n - 5), vol: .14 })); },
    lifelost(t) { tone(t, 170, .35, { slide: 45, vol: .45 }); noise(t, .35, { filter: 'lowpass', cut: 2200, cutTo: 160, vol: .38 }); [74, 69, 62].forEach((n, k) => tone(t + .1 + k * .09, hz(n), .2, { type: 'square', filter: 'lowpass', cut: 1700, vol: .1 })); },
    crash(t) {
      tone(t, 150, .5, { slide: 32, vol: .55 }); noise(t, .6, { filter: 'lowpass', cut: 2600, cutTo: 120, vol: .45 });
      // the dial tone dropping away
      [69, 66, 63, 57].forEach((n, k) => tone(t + .3 + k * .13, hz(n), .22, { type: 'square', filter: 'lowpass', cut: 1500, vol: .1 }));
    },
    milestone(t) { [74, 78, 81, 86].forEach((n, k) => tone(t + k * .08, hz(n), .24, { type: 'triangle', vol: .16, send: true })); },
    // through the time rift: air rushing up and away with a rising shimmer
    rift(t) {
      noise(t, .55, { cut: 250, cutTo: 5200, q: 1.6, vol: .34, attack: .34 }); noise(t + .4, .9, { cut: 4200, cutTo: 280, q: 1.4, vol: .26, attack: .05 });
      tone(t, 70, 1, { slide: 520, vol: .16, attack: .3 });
      [62, 69, 74, 81, 86, 93].forEach((n, k) => tone(t + .12 + k * .06, hz(n), .5, { type: 'triangle', slide: hz(n + 7), vol: .08, send: true }));
    },
    // an air-raid wail, three rises and falls
    siren(t) {
      for (const [mult, vol] of [[1, .1], [1.26, .06]]) {
        const s = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        s.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 1900; s.frequency.setValueAtTime(300 * mult, t);
        for (let k = 0; k < 3; k++) { s.frequency.exponentialRampToValueAtTime(760 * mult, t + k * .9 + .55); s.frequency.exponentialRampToValueAtTime(340 * mult, t + k * .9 + .9); }
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .2); g.gain.setValueAtTime(vol, t + 2.3); g.gain.linearRampToValueAtTime(0, t + 2.8);
        s.connect(f); f.connect(g); g.connect(sfx); g.connect(echo); s.onended = () => { s.disconnect(); f.disconnect(); g.disconnect(); }; s.start(t); s.stop(t + 2.85);
      }
    },
    // the whistle of something very big coming down
    missile(t) {
      tone(t, 2100, 2.8, { slide: 260, vol: .14, attack: 2.2 }); tone(t, 2118, 2.8, { type: 'triangle', slide: 268, vol: .07, attack: 2.3 });
      noise(t, 2.8, { cut: 2600, cutTo: 420, q: 1.2, vol: .22, attack: 2.4 });
    },
    // a crack, a floor-shaking drop, then a long rumbling tail; the music ducks under it
    boom(t) {
      noise(t, .18, { filter: 'highpass', cut: 900, vol: .4 });
      tone(t, 95, 4.8, { slide: 22, vol: .75, attack: .01 }); tone(t, 62, 2.8, { type: 'triangle', slide: 28, vol: .4 });
      noise(t, 6, { filter: 'lowpass', cut: 2400, cutTo: 55, vol: .7, attack: .02 }); noise(t + .25, 3.4, { filter: 'lowpass', cut: 420, cutTo: 70, q: 3, vol: .4, attack: .5 });
      noise(t + 1.1, 5, { filter: 'lowpass', cut: 180, cutTo: 50, vol: .35, attack: .7 });
      music.gain.setTargetAtTime(.2, t, .03); music.gain.setTargetAtTime(mode === 'off' ? 0 : .75, t + 1.6, .7);
    },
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
    setEra(id) { if (GROOVES[id]) { wanted = id; if (mode !== 'run') era = id; } },
    setMusic(m, amount = 0) {
      intensity = Math.min(1, Math.max(0, +amount || 0));
      if (m === mode) return;
      if (mode === 'off' || m === 'run') { pos = 0; barNo = 0; era = wanted; }
      mode = m; apply();
    },
    step(speed = 13) {
      if (!ctx || mute || ctx.state !== 'running') return;
      const t = ctx.currentTime, k = Math.min(1, Math.max(0, (speed - 13) / 21));
      noise(t, .075, { filter: 'lowpass', cut: 520 + Math.random() * 260 + k * 300, vol: .14 });
    },
    play(name, detail) {
      if (!ctx || mute || ctx.state === 'closed' || !Object.hasOwn(fx, name)) return;
      fx[name](ctx.currentTime + .005, typeof detail === 'string' ? detail : detail?.dino ?? detail?.kind);
    },
  };
}
