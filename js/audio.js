// Guarded so pure helpers (beat-sync, analyzer tests) can import this module
// in Node, where there is no window or AudioContext.
const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;

let ctx = null;
let masterGain = null;
let musicGain = null;
let sfxGain = null;
let unlocked = false;

let _src = null;
let _playing = false;
let _paused = false;
let _startCtx = 0;
let _startOffset = 0;
let _buffer = null;
let _musicVol = 0.8;
let _fadeToken = 0;
let _interruptHandler = null;

const demoCache = new Map();

export function getContext() {
  if (!ctx) {
    ctx = new AC({ latencyHint: 'interactive' });
    masterGain = ctx.createGain();
    musicGain = ctx.createGain();
    sfxGain = ctx.createGain();
    musicGain.connect(masterGain);
    sfxGain.connect(masterGain);
    masterGain.connect(ctx.destination);
    masterGain.gain.value = 1;
    musicGain.gain.value = _musicVol;
    // A phone interruption (incoming call, another app taking audio) changes
    // the context state without a user pause. Tell the game so it can show
    // Pause and resume from the same song position afterwards.
    ctx.onstatechange = () => {
      if (ctx.state !== 'running' && _playing && !_paused && _interruptHandler) {
        try { _interruptHandler(ctx.state); } catch (e) { /* ignore */ }
      }
    };
  }
  return ctx;
}

export function setInterruptHandler(fn) { _interruptHandler = typeof fn === 'function' ? fn : null; }

export function unlock() {
  const c = getContext();
  // A paused game is in control of the audio context: the first key press of
  // a session (for example Escape to pause) must not resume it by accident.
  if (_paused) { unlocked = true; return Promise.resolve(); }
  if (c.state === 'suspended') {
    return c.resume().then(() => { unlocked = true; }, () => { unlocked = true; });
  }
  unlocked = true;
  return Promise.resolve();
}

export function isUnlocked() { return unlocked; }
export function getState() { return getContext().state; }

export function setMusicVolume(v) {
  getContext();
  _musicVol = Math.max(0, Math.min(1, Number(v) || 0));
  if (!_src || _src.__muted) return;
  try {
    const now = ctx.currentTime;
    musicGain.gain.cancelScheduledValues(now);
    musicGain.gain.setValueAtTime(_musicVol, now);
  } catch (e) { /* ignore */ }
}
export function setSfxVolume(v) { getContext(); sfxGain.gain.value = Math.max(0, Math.min(1, v)); }
export function getMusicVolume() { return musicGain ? musicGain.gain.value : 0.8; }

export function now() { return getContext().currentTime; }

/* ---------- playback ---------- */
// muted:true keeps the buffer source running as the master clock but routes it
// through a zero gain, so beat-by-beat mode stays silent between taps.
export function startSong(buffer, offset = 0, delay = 0, opts = {}) {
  const c = getContext();
  stopSource();
  _fadeToken++;
  _buffer = buffer;
  const when = c.currentTime + Math.max(0, delay);
  _src = c.createBufferSource();
  _src.buffer = buffer;
  _src.__muted = !!opts.muted;
  try {
    musicGain.gain.cancelScheduledValues(c.currentTime);
    musicGain.gain.setValueAtTime(opts.muted ? 0 : _musicVol, c.currentTime);
  } catch (e) { /* ignore */ }
  if (opts.muted) {
    const silent = c.createGain();
    silent.gain.value = 0;
    _src.connect(silent);
    silent.connect(masterGain);
  } else {
    _src.connect(musicGain);
  }
  try { _src.start(when, Math.max(0, Math.min(buffer.duration, offset))); } catch (e) {}
  _startCtx = when;
  _startOffset = Math.max(0, offset);
  _playing = true;
  _paused = false;
}

// Fade the music out over `seconds`, then stop the source. Used when the
// player loses the last heart and when the song ends. Never touches a song
// that was started after the fade began.
export function fadeOutSong(seconds = 0.6) {
  if (!_src) return;
  const c = getContext();
  const now = c.currentTime;
  const f = Math.max(0.02, Number(seconds) || 0.6);
  const src = _src;
  const token = ++_fadeToken;
  _playing = false;
  _paused = false;
  _src = null;
  try {
    const g = musicGain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.0001, g.value), now);
    g.linearRampToValueAtTime(0.0001, now + f);
  } catch (e) { /* ignore */ }
  try { src.stop(now + f + 0.02); } catch (e) { /* already stopped */ }
  const restore = () => {
    if (token !== _fadeToken) return;
    try { musicGain.gain.cancelScheduledValues(c.currentTime); musicGain.gain.setValueAtTime(_musicVol, c.currentTime); } catch (e) { /* ignore */ }
  };
  src.onended = () => { try { src.disconnect(); } catch (e) { /* ignore */ } restore(); };
  if (typeof setTimeout === 'function') setTimeout(restore, (f + 0.25) * 1000);
}

/* ---------- beat-by-beat segments ---------- */
// Play one slice of the song buffer (offset + duration) with short fades so
// there is no click. Returns a handle used by stopSegment().
export function playSegment(buffer, seg) {
  const c = getContext();
  if (!buffer || !seg) return null;
  const duration = Math.max(0, Math.min(seg.duration, buffer.duration - seg.offset));
  if (!(duration > 0.005)) return null;
  const now = c.currentTime;
  const when = now + 0.004; // tiny look-ahead so the fade starts cleanly
  const src = c.createBufferSource();
  src.buffer = buffer;
  const gain = c.createGain();
  src.connect(gain);
  gain.connect(musicGain);
  const fadeIn = Math.max(0.002, Math.min(seg.fadeIn || 0.012, duration / 3));
  const fadeOut = Math.max(0.005, Math.min(seg.fadeOut || 0.06, duration / 3));
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.linearRampToValueAtTime(1, when + fadeIn);
  gain.gain.setValueAtTime(1, when + Math.max(fadeIn, duration - fadeOut));
  gain.gain.linearRampToValueAtTime(0.0001, when + duration);
  try { src.start(when, seg.offset, duration + 0.01); } catch (e) { return null; }
  const handle = { src, gain, seg, startedAt: when };
  src.onended = () => { try { src.disconnect(); gain.disconnect(); } catch (e) {} };
  return handle;
}

// Fade out one segment and stop it. Safe to call more than once.
export function stopSegment(handle, fade = 0.06) {
  if (!handle) return;
  const c = getContext();
  const now = c.currentTime;
  const f = Math.max(0.005, Number(fade) || 0.06);
  try {
    const g = handle.gain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.0001, g.value), now);
    g.linearRampToValueAtTime(0.0001, now + f);
  } catch (e) { /* ignore */ }
  try { handle.src.stop(now + f + 0.01); } catch (e) { /* already stopped */ }
}

export function stopSource() {
  _fadeToken++;
  if (_src) {
    try { _src.onended = null; _src.stop(0); } catch (e) {}
    try { _src.disconnect(); } catch (e) {}
    _src = null;
  }
  _playing = false;
  _paused = false;
  if (ctx) {
    try {
      musicGain.gain.cancelScheduledValues(ctx.currentTime);
      musicGain.gain.setValueAtTime(_musicVol, ctx.currentTime);
    } catch (e) { /* ignore */ }
  }
}

export function pauseSong() {
  if (!_playing || _paused) return;
  const c = getContext();
  _paused = true;
  if (c.state === 'running') {
    try {
      const p = c.suspend();
      if (p && p.catch) p.catch(() => {});
    } catch (e) { /* ignore */ }
  }
}

export function resumeSong() {
  const c = getContext();
  _paused = false;
  if (c.state !== 'running') {
    try {
      const p = c.resume();
      if (p && p.then) return p.then(() => {}, () => {});
    } catch (e) { /* ignore */ }
  }
  return Promise.resolve();
}

export function isPlaying() { return _playing && !_paused; }
export function isPaused() { return _paused; }

// Test-only override so the headless harness can drive a deterministic clock
// (see tools/selftest_autoplay_all.js). Never set in production.
let _songTimeOverride = null;
export function _setSongTimeOverride(v) { _songTimeOverride = v; }

export function songTime() {
  if (_songTimeOverride !== null) return _songTimeOverride;
  const c = getContext();
  if (!_playing) return 0;
  return c.currentTime - _startCtx + _startOffset;
}

export function getBuffer() { return _buffer; }

/* ---------- decode ---------- */
export async function decodeAudioData(arrayBuffer) {
  const c = getContext();
  return await c.decodeAudioData(arrayBuffer.slice(0));
}

/* ---------- SFX ---------- */
// Judge sounds: Perfect = bright chime, Good = blip, Miss = low thud.
// The beat music itself is untouched — these are short, quiet accents.
export function playRating(rating, streak = 0) {
  if (rating === 'perfect') playPerfectChime(streak);
  else if (rating === 'miss') playMissSound();
  else playHit(streak);
}

function playPerfectChime(streak = 0) {
  const c = getContext();
  const t = c.currentTime;
  const base = 988 + Math.min(streak, 20) * 10;
  [base, base * 1.5].forEach((f, i) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'triangle';
    o.frequency.value = f;
    const st = t + i * 0.045;
    g.gain.setValueAtTime(0.0001, st);
    g.gain.exponentialRampToValueAtTime(0.22, st + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, st + 0.16);
    o.connect(g).connect(sfxGain);
    o.start(st); o.stop(st + 0.18);
  });
}

export function playHit(streak = 0) {
  const c = getContext();
  const t = c.currentTime;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = 'square';
  const base = 660 + Math.min(streak, 24) * 8;
  osc.frequency.setValueAtTime(base, t);
  osc.frequency.exponentialRampToValueAtTime(base * 1.5, t + 0.05);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.35, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  osc.connect(g).connect(sfxGain);
  osc.start(t); osc.stop(t + 0.1);
}

export function playMissSound() {
  const c = getContext();
  const t = c.currentTime;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(200, t);
  osc.frequency.exponentialRampToValueAtTime(80, t + 0.18);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.25, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
  osc.connect(g).connect(sfxGain);
  osc.start(t); osc.stop(t + 0.24);
}

export function playStarSound() {
  const c = getContext();
  const t = c.currentTime;
  [523, 659, 784, 1046].forEach((f, i) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'triangle';
    o.frequency.value = f;
    const st = t + i * 0.06;
    g.gain.setValueAtTime(0.0001, st);
    g.gain.exponentialRampToValueAtTime(0.2, st + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, st + 0.3);
    o.connect(g).connect(sfxGain);
    o.start(st); o.stop(st + 0.32);
  });
}

export function playCountBeep(high = false) {
  const c = getContext();
  const t = c.currentTime;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = 'sine';
  o.frequency.value = high ? 880 : 440;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.25, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
  o.connect(g).connect(sfxGain);
  o.start(t); o.stop(t + 0.16);
}

/* =========================================================
   DEMO SONG SYNTHESIS  (original, Rwanda-inspired)
   ========================================================= */
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// pentatonic scale (major pentatonic) frequencies around C
const PENTA = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];

/* Per-feel arrangement patterns. All original synthesizer content. */
const FEELS = {
  ingoma:    { kick: [0, 1, 2, 3], low: [0.5, 1.25, 2.5, 3.75], highCount: 8, shaker: 16, clap: [2], notes: 4 },
  inanga:    { kick: [0, 2], low: [1, 3], highCount: 0, shaker: 8, clap: [], notes: 8, arp: true, soft: true },
  umuduri:   { kick: [0, 1.5, 2, 3], low: [1, 3], highCount: 4, shaker: 8, clap: [2], notes: 6 },
  amakondera:{ kick: [0, 2], low: [1, 3], highCount: 2, shaker: 4, clap: [], notes: 4, sustain: true },
  afro:      { kick: [0, 1.5, 2, 3.5], low: [1, 3], highCount: 4, shaker: 8, clap: [1, 3], notes: 6 },
  gospel:    { kick: [0, 2], low: [1, 3], highCount: 4, shaker: 8, clap: [1, 3], notes: 6, skipHighAlt: true },
  modern:    { kick: [0, 1, 2, 3], low: [1, 3], highCount: 4, shaker: 16, clap: [1, 3], notes: 6 }
};

/* 15 original synthesizer songs. Data only; rendered by the same engine.
   unlockPrice is in coins (0 = free / starter). */
export const DEMO_CONFIGS = [
  { id: 'demo1',  title: 'Ingoma Yacu',       artist: 'ISHEMA Ensemble',    genre: 'Traditional', feel: 'ingoma',    bpm: 100, bars: 40, seed: 1234,  root: 261.63, unlockPrice: 0 },
  { id: 'demo2',  title: 'Kigali Nights',     artist: 'Amahoro Beats',      genre: 'Afrobeat',    feel: 'afro',      bpm: 120, bars: 48, seed: 98765, root: 293.66, unlockPrice: 0 },
  { id: 'demo3',  title: 'Amahoro Anthem',    artist: 'Inanga Project',     genre: 'Gospel',      feel: 'gospel',    bpm: 140, bars: 56, seed: 555,   root: 261.63, unlockPrice: 0 },
  { id: 'demo4',  title: 'Umuduri w\'Ijoro',  artist: 'Umuseke Trio',       genre: 'Gakondo',     feel: 'umuduri',   bpm: 96,  bars: 36, seed: 2024,  root: 220.00, unlockPrice: 120 },
  { id: 'demo5',  title: 'Inanga y\'U Rwanda',artist: 'Inanga Project',     genre: 'Traditional', feel: 'inanga',    bpm: 80,  bars: 32, seed: 4242,  root: 246.94, unlockPrice: 120 },
  { id: 'demo6',  title: 'Amakondera',        artist: 'Abakondera',         genre: 'Traditional', feel: 'amakondera',bpm: 72,  bars: 40, seed: 777,   root: 233.08, unlockPrice: 150 },
  { id: 'demo7',  title: 'Ikirenga',          artist: 'Kigali Waves',       genre: 'Afrobeat',    feel: 'modern',    bpm: 128, bars: 44, seed: 31337, root: 311.13, unlockPrice: 150 },
  { id: 'demo8',  title: 'Igitangaza',        artist: 'Amahoro Beats',      genre: 'Gospel',      feel: 'gospel',    bpm: 132, bars: 48, seed: 606,   root: 261.63, unlockPrice: 180 },
  { id: 'demo9',  title: 'Umuhigo',           artist: 'ISHEMA Ensemble',    genre: 'Traditional', feel: 'ingoma',    bpm: 108, bars: 40, seed: 909,   root: 196.00, unlockPrice: 180 },
  { id: 'demo10', title: 'Intore',            artist: 'Intore Drummers',    genre: 'Traditional', feel: 'ingoma',    bpm: 116, bars: 44, seed: 1212,  root: 174.61, unlockPrice: 200 },
  { id: 'demo11', title: 'Ibihe',             artist: 'Umuseke Trio',       genre: 'Gakondo',     feel: 'umuduri',   bpm: 88,  bars: 34, seed: 3434,  root: 261.63, unlockPrice: 200 },
  { id: 'demo12', title: 'Urugendo',          artist: 'Kigali Waves',       genre: 'Afrobeat',    feel: 'afro',      bpm: 124, bars: 44, seed: 5656,  root: 349.23, unlockPrice: 220 },
  { id: 'demo13', title: 'Ikimenyetso',       artist: 'Inanga Project',     genre: 'Traditional', feel: 'inanga',    bpm: 76,  bars: 30, seed: 7878,  root: 220.00, unlockPrice: 220 },
  { id: 'demo14', title: 'Amahoro',           artist: 'Abakondera',         genre: 'Gospel',      feel: 'amakondera',bpm: 84,  bars: 34, seed: 2468,  root: 246.94, unlockPrice: 250 },
  { id: 'demo15', title: 'Isangano',          artist: 'Kigali Waves',       genre: 'Afrobeat',    feel: 'modern',    bpm: 130, bars: 46, seed: 1357,  root: 277.18, unlockPrice: 250 }
];

function writeEnv(data, start, dur, peak, decay, sr) {
  const s0 = Math.max(0, Math.floor(start * sr));
  const n = Math.floor(dur * sr);
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx >= data.length) break;
    const t = i / sr;
    let a = 1;
    if (t < 0.005) a = t / 0.005;
    a *= Math.exp(-t / decay);
    data[idx] += peak * a;
  }
}

function addKick(data, t, sr, peak = 0.9) {
  const s0 = Math.max(0, Math.floor(t * sr));
  const dur = 0.28;
  const n = Math.floor(dur * sr);
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx >= data.length) break;
    const tt = i / sr;
    const f = 140 * Math.exp(-tt * 22) + 45;
    const env = Math.exp(-tt * 9);
    data[idx] += Math.sin(2 * Math.PI * f * tt) * peak * env;
  }
}

function addLowDrum(data, t, sr, peak = 0.7) {
  const s0 = Math.max(0, Math.floor(t * sr));
  const dur = 0.32;
  const n = Math.floor(dur * sr);
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx >= data.length) break;
    const tt = i / sr;
    const f = 90 * Math.exp(-tt * 8) + 55;
    const env = Math.exp(-tt * 7);
    data[idx] += (Math.sin(2 * Math.PI * f * tt) + 0.3 * Math.sin(2 * Math.PI * f * 2 * tt)) * peak * env;
  }
}

function addHighDrum(data, t, sr, peak = 0.55) {
  const s0 = Math.max(0, Math.floor(t * sr));
  const dur = 0.16;
  const n = Math.floor(dur * sr);
  let noise = 0;
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx >= data.length) break;
    const tt = i / sr;
    const env = Math.exp(-tt * 26);
    const f = 230 * Math.exp(-tt * 12) + 150;
    noise = (Math.random() * 2 - 1);
    data[idx] += (Math.sin(2 * Math.PI * f * tt) * 0.6 + noise * 0.35) * peak * env;
  }
}

function addShaker(data, t, sr, peak = 0.18) {
  const s0 = Math.max(0, Math.floor(t * sr));
  const dur = 0.06;
  const n = Math.floor(dur * sr);
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx >= data.length) break;
    const tt = i / sr;
    const env = Math.exp(-tt * 55);
    const noise = Math.random() * 2 - 1;
    lp = lp * 0.4 + noise * 0.6;
    data[idx] += (noise - lp * 0.5) * peak * env;
  }
}

function addClap(data, t, sr, peak = 0.45) {
  const taps = [0, 0.012, 0.024];
  for (let k = 0; k < taps.length; k++) {
    const s0 = Math.max(0, Math.floor((t + taps[k]) * sr));
    const n = Math.floor(0.09 * sr);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const idx = s0 + i;
      if (idx >= data.length) break;
      const tt = i / sr;
      const env = Math.exp(-tt * 42);
      const noise = Math.random() * 2 - 1;
      lp = lp * 0.6 + noise * 0.4;
      data[idx] += (noise * 0.7 + lp * 0.3) * peak * env * (k === 0 ? 1 : 0.7);
    }
  }
}

function addTone(data, t, dur, freq, sr, peak = 0.28) {
  const s0 = Math.max(0, Math.floor(t * sr));
  const n = Math.floor(dur * sr);
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx >= data.length) break;
    const tt = i / sr;
    let a = 1;
    const atk = 0.01, rel = Math.min(0.12, dur * 0.5);
    if (tt < atk) a = tt / atk;
    if (tt > dur - rel) a = Math.max(0, (dur - tt) / rel);
    const s = Math.sin(2 * Math.PI * freq * tt) + 0.35 * Math.sin(2 * Math.PI * freq * 2 * tt) + 0.15 * Math.sin(2 * Math.PI * freq * 3 * tt);
    data[idx] += s * peak * a * 0.5;
  }
}

function addBass(data, t, dur, freq, sr, peak = 0.4) {
  const s0 = Math.max(0, Math.floor(t * sr));
  const n = Math.floor(dur * sr);
  for (let i = 0; i < n; i++) {
    const idx = s0 + i;
    if (idx >= data.length) break;
    const tt = i / sr;
    let a = 1;
    if (tt < 0.01) a = tt / 0.01;
    a *= Math.exp(-tt / Math.max(0.1, dur));
    data[idx] += Math.sin(2 * Math.PI * freq * tt) * peak * a;
  }
}

// Compose a demo: returns { events, duration, bpm, cfg }
export function composeDemo(index) {
  const cfg = DEMO_CONFIGS[index];
  const feel = FEELS[cfg.feel] || FEELS.ingoma;
  const bpm = cfg.bpm;
  const beat = 60 / bpm;
  const bars = cfg.bars;
  const rand = mulberry32(cfg.seed);
  const events = []; // { time, kind, lane, priority, freq, dur }

  // transpose the pentatonic scale into this song's key
  const ratio = (cfg.root || 261.63) / 261.63;
  const SCALE = PENTA.map((f) => f * ratio);

  for (let b = 0; b < bars; b++) {
    const barT = b * 4 * beat;
    const section = Math.floor(b / 8) % 4;
    const intensity = [0.7, 1.0, 0.85, 1.15][section];

    // kick pattern
    feel.kick.forEach((k) => {
      events.push({ time: barT + k * beat, kind: 'kick', lane: 0, priority: k % 1 === 0 ? 0 : 1 });
    });

    // low drum accents
    feel.low.forEach((k, i) => {
      events.push({ time: barT + k * beat, kind: 'low', lane: 1, priority: i % 2 === 0 ? 0 : 2 });
    });

    // high drum patterns
    const highCount = feel.highCount;
    for (let h = 0; h < highCount; h++) {
      const sub = h / highCount;
      if (feel.skipHighAlt && h % 2 === 1) continue;
      events.push({ time: barT + sub * 4 * beat, kind: 'high', lane: 3, priority: (h % 2 === 0) ? 0 : 2 });
    }

    // shakers (8ths -> 16ths when intense)
    const shCount = intensity > 1 ? Math.max(feel.shaker, 16) : feel.shaker;
    for (let s = 0; s < shCount; s++) {
      const sub = s / shCount;
      events.push({ time: barT + sub * 4 * beat, kind: 'shaker', lane: 4, priority: (s % 2 === 0) ? 1 : 3 });
    }

    // claps
    feel.clap.forEach((k) => {
      events.push({ time: barT + k * beat, kind: 'clap', lane: 2, priority: 0 });
    });

    // melody
    const notesThisBar = feel.notes;
    for (let m = 0; m < notesThisBar; m++) {
      const sub = (m + (b % 2 ? 0.5 : 0)) / notesThisBar;
      if (sub >= 1) continue;
      let nf;
      if (feel.arp) {
        // inanga-style flowing arpeggio
        const step = (b * notesThisBar + m) % (SCALE.length);
        nf = SCALE[(b % 2 === 0) ? step : SCALE.length - 1 - step];
      } else {
        nf = SCALE[Math.floor(rand() * SCALE.length)];
      }
      const dur = feel.sustain ? beat * (1.6 + rand() * 1.6) : beat * (0.4 + rand() * 0.6);
      const lane = 2 + (rand() < 0.25 ? 1 : 0) - (rand() < 0.15 ? 1 : 0);
      events.push({
        time: barT + sub * 4 * beat,
        kind: 'tone',
        lane: Math.max(1, Math.min(4, lane)),
        priority: (m % 2 === 0) ? 0 : 1,
        freq: nf,
        dur
      });
    }

    // bass root
    events.push({ time: barT, kind: 'bass', lane: 0, priority: 2, freq: SCALE[(b % 4)] / 4, dur: beat * 3.5 });
    if (cfg.feel === 'afro' || cfg.feel === 'modern') {
      events.push({ time: barT + 2 * beat, kind: 'bass', lane: 0, priority: 3, freq: SCALE[(b % 4)] / 2, dur: beat * 1.5 });
    }
  }

  const duration = bars * 4 * beat + 2;
  events.sort((a, b) => a.time - b.time);
  return { events, duration, bpm, cfg };
}

export function renderDemo(index) {
  const c = getContext();
  const { events, duration } = composeDemo(index);
  const sr = c.sampleRate;
  const len = Math.ceil(duration * sr);
  const buffer = c.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);

  for (const ev of events) {
    switch (ev.kind) {
      case 'kick': addKick(data, ev.time, sr, 0.85); break;
      case 'low': addLowDrum(data, ev.time, sr, 0.7); break;
      case 'high': addHighDrum(data, ev.time, sr, 0.5); break;
      case 'shaker': addShaker(data, ev.time, sr, 0.16); break;
      case 'clap': addClap(data, ev.time, sr, 0.42); break;
      case 'tone': addTone(data, ev.time, ev.dur || 0.3, ev.freq, sr, 0.3); break;
      case 'bass': addBass(data, ev.time, ev.dur || 0.4, ev.freq, sr, 0.4); break;
    }
  }

  // gentle soft-clip / normalize
  let peak = 0;
  for (let i = 0; i < len; i++) { const a = Math.abs(data[i]); if (a > peak) peak = a; }
  const norm = peak > 1e-6 ? 0.92 / peak : 1;
  for (let i = 0; i < len; i++) {
    data[i] = Math.tanh(data[i] * norm * 1.1) * 0.9;
  }
  return buffer;
}

export function getDemoBuffer(index) {
  if (demoCache.has(index)) return demoCache.get(index);
  const buf = renderDemo(index);
  demoCache.set(index, buf);
  return buf;
}

/* ---------- test tone generator (used by tools/test harness) ---------- */
export function renderToneBuffer(bpm, seed = 1, seconds = 12) {
  const c = getContext();
  const sr = c.sampleRate;
  const len = Math.ceil(seconds * sr);
  const buffer = c.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);
  const beat = 60 / bpm;
  const rand = mulberry32(seed);
  const count = Math.floor(seconds / beat);
  for (let i = 0; i < count; i++) {
    addKick(data, i * beat, sr, 0.9);
    if (i % 2 === 0) addHighDrum(data, i * beat + beat * 0.5, sr, 0.5);
    addShaker(data, i * beat + beat * 0.25, sr, 0.15);
    addShaker(data, i * beat + beat * 0.75, sr, 0.15);
    const nf = PENTA[Math.floor(rand() * PENTA.length)];
    addTone(data, i * beat, beat * 0.6, nf, sr, 0.25);
  }
  return buffer;
}
