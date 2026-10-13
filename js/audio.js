const AC = window.AudioContext || window.webkitAudioContext;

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

const demoCache = new Map();

export function getContext() {
  if (!ctx) {
    ctx = new AC();
    masterGain = ctx.createGain();
    musicGain = ctx.createGain();
    sfxGain = ctx.createGain();
    musicGain.connect(masterGain);
    sfxGain.connect(masterGain);
    masterGain.connect(ctx.destination);
    masterGain.gain.value = 1;
  }
  return ctx;
}

export function unlock() {
  const c = getContext();
  if (c.state === 'suspended') {
    return c.resume().then(() => { unlocked = true; });
  }
  unlocked = true;
  return Promise.resolve();
}

export function isUnlocked() { return unlocked; }
export function getState() { return getContext().state; }

export function setMusicVolume(v) { getContext(); musicGain.gain.value = Math.max(0, Math.min(1, v)); }
export function setSfxVolume(v) { getContext(); sfxGain.gain.value = Math.max(0, Math.min(1, v)); }
export function getMusicVolume() { return musicGain ? musicGain.gain.value : 0.8; }

export function now() { return getContext().currentTime; }

/* ---------- playback ---------- */
export function startSong(buffer, offset = 0, delay = 0) {
  const c = getContext();
  stopSource();
  _buffer = buffer;
  const when = c.currentTime + Math.max(0, delay);
  _src = c.createBufferSource();
  _src.buffer = buffer;
  _src.connect(musicGain);
  try { _src.start(when, Math.max(0, Math.min(buffer.duration, offset))); } catch (e) {}
  _startCtx = when;
  _startOffset = Math.max(0, offset);
  _playing = true;
  _paused = false;
}

export function stopSource() {
  if (_src) {
    try { _src.onended = null; _src.stop(0); } catch (e) {}
    try { _src.disconnect(); } catch (e) {}
    _src = null;
  }
  _playing = false;
  _paused = false;
}

export function pauseSong() {
  if (!_playing || _paused) return;
  const c = getContext();
  if (c.state === 'running') {
    c.suspend();
    _paused = true;
  }
}

export function resumeSong() {
  const c = getContext();
  if (c.state === 'suspended') {
    c.resume();
  }
  _paused = false;
}

export function isPlaying() { return _playing && !_paused; }
export function isPaused() { return _paused; }

export function songTime() {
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

export const DEMO_CONFIGS = [
  { id: 'demo1', title: 'Ingoma Yacu', artist: 'Gapeti Ensemble', genre: 'Traditional', bpm: 100, bars: 40, seed: 1234, vibe: 'ingoma' },
  { id: 'demo2', title: 'Kigali Nights', artist: 'Amahoro Beats', genre: 'Afrobeat', bpm: 120, bars: 48, seed: 98765, vibe: 'afro' },
  { id: 'demo3', title: 'Amahoro Anthem', artist: 'Inanga Project', genre: 'Gospel', bpm: 140, bars: 56, seed: 555, vibe: 'gospel' }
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

// Compose a demo: returns { events, duration, bpm }
export function composeDemo(index) {
  const cfg = DEMO_CONFIGS[index];
  const bpm = cfg.bpm;
  const beat = 60 / bpm;
  const bars = cfg.bars;
  const rand = mulberry32(cfg.seed);
  const events = []; // { time, kind, lane, priority, freq, dur }
  let leadIdx = 0;

  for (let b = 0; b < bars; b++) {
    const barT = b * 4 * beat;
    const section = Math.floor(b / 8) % 4; // evolving arrangement
    const intensity = [0.7, 1.0, 0.85, 1.15][section];

    // kick pattern
    const kicks = cfg.vibe === 'ingoma' ? [0, 1, 2, 3] : cfg.vibe === 'afro' ? [0, 1.5, 2, 3.5] : [0, 2];
    kicks.forEach((k) => {
      events.push({ time: barT + k * beat, kind: 'kick', lane: 0, priority: k % 1 === 0 ? 0 : 1 });
    });

    // low drum (ingoma) accents
    const lowHits = cfg.vibe === 'ingoma' ? [0.5, 1.25, 2.5, 3.75] : [1, 3];
    lowHits.forEach((k, i) => {
      events.push({ time: barT + k * beat, kind: 'low', lane: 1, priority: i % 2 === 0 ? 0 : 2 });
    });

    // high drum patterns
    const highCount = cfg.vibe === 'ingoma' ? 8 : 4;
    for (let h = 0; h < highCount; h++) {
      const sub = h / highCount;
      if (cfg.vibe === 'gospel' && h % 2 === 1) continue;
      events.push({
        time: barT + sub * 4 * beat,
        kind: 'high',
        lane: 3,
        priority: (h % 2 === 0) ? 0 : 2
      });
    }

    // shakers (8ths -> 16ths when intense)
    const shCount = intensity > 1 ? 16 : 8;
    for (let s = 0; s < shCount; s++) {
      const sub = s / shCount;
      events.push({
        time: barT + sub * 4 * beat,
        kind: 'shaker',
        lane: 4,
        priority: (s % 2 === 0) ? 1 : 3
      });
    }

    // claps on 2 and 4
    if (cfg.vibe !== 'ingoma') {
      [1, 3].forEach((k) => {
        events.push({ time: barT + k * beat, kind: 'clap', lane: 2, priority: 0 });
      });
    } else {
      events.push({ time: barT + 2 * beat, kind: 'clap', lane: 2, priority: 0 });
    }

    // melody: pentatonic line, one or two notes per beat
    const notesThisBar = cfg.vibe === 'ingoma' ? 4 : 6;
    for (let m = 0; m < notesThisBar; m++) {
      const sub = (m + (b % 2 ? 0.5 : 0)) / notesThisBar;
      if (sub >= 1) continue;
      const nf = PENTA[Math.floor(rand() * PENTA.length)];
      const dur = beat * (0.4 + rand() * 0.6);
      const lane = 2 + (rand() < 0.25 ? 1 : 0) - (rand() < 0.15 ? 1 : 0);
      events.push({
        time: barT + sub * 4 * beat,
        kind: 'tone',
        lane: Math.max(1, Math.min(4, lane)),
        priority: (m % 2 === 0) ? 0 : 1,
        freq: nf,
        dur
      });
      leadIdx++;
    }

    // bass root
    events.push({ time: barT, kind: 'bass', lane: 0, priority: 2, freq: PENTA[(b % 4)] / 4, dur: beat * 3.5 });
    if (cfg.vibe === 'afro') {
      events.push({ time: barT + 2 * beat, kind: 'bass', lane: 0, priority: 3, freq: PENTA[(b % 4)] / 2, dur: beat * 1.5 });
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
