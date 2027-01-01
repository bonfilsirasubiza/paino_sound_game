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
