import { DIFFS, deriveDifficulty } from './chart.js';

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function nextFrame() {
  return new Promise((r) => setTimeout(r, 0));
}

/* Compute an onset-strength envelope from an AudioBuffer.
   Uses 1024-sample windows with 512 hop. Returns { env, hop, sr, duration } */
export async function computeOnsetEnvelope(buffer, onProgress) {
  const sr = buffer.sampleRate;
  const chCount = buffer.numberOfChannels;
  const data = buffer.getChannelData(0);
  const data2 = chCount > 1 ? buffer.getChannelData(1) : null;
  const win = 1024;
  const hop = 512;
  const frames = Math.floor((data.length - win) / hop) + 1;
  const env = new Float32Array(Math.max(0, frames));
  let prev = 0;
  const chunk = 512;
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    const s0 = i * hop;
    for (let j = 0; j < win; j += 2) {
      let s = data[s0 + j];
      if (data2) s = (s + data2[s0 + j]) * 0.5;
      sum += s * s;
    }
    const rms = Math.sqrt(sum / (win / 2));
    const diff = rms - prev;
    env[i] = diff > 0 ? diff : 0;
    prev = rms;
    if (i % chunk === 0) {
      if (onProgress) onProgress(i / frames);
      await nextFrame();
    }
  }
  // normalize
  let max = 0;
  for (let i = 0; i < env.length; i++) if (env[i] > max) max = env[i];
  if (max > 0) for (let i = 0; i < env.length; i++) env[i] /= max;
  return { env, hop, sr, duration: buffer.duration };
}

/* Estimate BPM + offset via autocorrelation of the onset envelope */
export function estimateBPM(envData, hop, sr) {
  const { env } = envData;
  const frameRate = sr / hop; // frames per second
  const minBPM = 60, maxBPM = 200;
  const minLag = Math.floor((60 / maxBPM) * frameRate);
  const maxLag = Math.ceil((60 / minBPM) * frameRate);
  let bestLag = minLag, bestCorr = -1;
  // limit env length for speed
  const N = Math.min(env.length, Math.floor(frameRate * 60));
  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    for (let i = 0; i + lag < N; i++) corr += env[i] * env[i + lag];
    // normalize by overlap
    corr /= (N - lag) || 1;
    if (corr > bestCorr) { bestCorr = corr; bestLag = lag; }
  }
  let bpm = (60 * frameRate) / bestLag;
  // fold into common range
  while (bpm < 70) bpm *= 2;
  while (bpm > 190) bpm /= 2;

  // find beat offset: strongest onset phase over one beat
  const beatFrames = (60 / bpm) * frameRate;
  const phases = new Array(Math.max(1, Math.round(beatFrames))).fill(0);
  for (let i = 0; i < env.length; i++) {
    const p = Math.floor((i % beatFrames));
    if (p < phases.length) phases[p] += env[i];
  }
  let bestPhase = 0, bestP = -1;
  for (let i = 0; i < phases.length; i++) {
    if (phases[i] > bestP) { bestP = phases[i]; bestPhase = i; }
  }
  const offsetSec = bestPhase / frameRate; // first beat occurs offsetSec into audio
  // chart notes are generated on a pure grid; chart.offset shifts them onto the audio
  return { bpm: +bpm.toFixed(2), offset: +offsetSec.toFixed(4) };
}

const PATTERN_POOL = [
  [0, 1, 2, 3, 4],
  [4, 3, 2, 1, 0],
  [0, 2, 4, 2],
  [1, 3, 2, 4],
  [0, 1, 2, 1, 0],
  [2, 0, 2, 4, 2]
];

/* Build a single master note list (expert-level) with priorities.
   priority 0 = core downbeats (easy), 1 = 8th offbeats (normal),
   2 = chords (hard), 3 = 16th flourishes + extra chords (expert).
   Deriving subsets from this guarantees monotonic difficulty. */
export function generateMaster({ bpm, offset, duration, envData, seed = 7 }) {
  const rand = mulberry32(seed);
  const beat = 60 / bpm;
  const frameRate = envData ? envData.sr / envData.hop : 0;
  const startBeat = Math.floor((offset || 0) / beat);
  const endBeat = Math.floor(duration / beat);
  const pattern = PATTERN_POOL[Math.floor(rand() * PATTERN_POOL.length)];
  const notes = [];

  const energyAt = (t) => {
    if (!envData || !envData.env.length) return 1;
    const idx = Math.floor(t * frameRate);
    if (idx < 0 || idx >= envData.env.length) return 0.3;
    let s = 0, c = 0;
    for (let k = -3; k <= 3; k++) {
      const j = idx + k;
      if (j >= 0 && j < envData.env.length) { s += envData.env[j]; c++; }
    }
    return c ? s / c : 0;
  };

  for (let b = startBeat; b < endBeat; b++) {
    const base = b * beat;
    const e = energyAt(base + (offset || 0));
    const busy = e > 0.28 || (b % 4 === 0);
    const lane = pattern[b % pattern.length];

    // core downbeat (easy) - occasional sustain
    const len = rand() < 0.22 ? beat * (1 + Math.floor(rand() * 2)) : 0;
    notes.push({ time: +(base).toFixed(4), lane, length: +len.toFixed(4), priority: 0 });

    // 8th offbeat (normal)
    notes.push({ time: +(base + beat * 0.5).toFixed(4), lane: pattern[(b + 2) % pattern.length], length: 0, priority: 1 });

    // chord on downbeat (hard)
    if (rand() < 0.22) {
      const l2 = (lane + 1 + Math.floor(rand() * 3)) % 5;
      if (l2 !== lane) notes.push({ time: +(base).toFixed(4), lane: l2, length: 0, priority: 2 });
    }

    // 16th flourishes + extra chord (expert, only when busy)
    if (busy) {
      notes.push({ time: +(base + beat * 0.25).toFixed(4), lane: pattern[(b + 1) % pattern.length], length: 0, priority: 3 });
      notes.push({ time: +(base + beat * 0.75).toFixed(4), lane: pattern[(b + 3) % pattern.length], length: 0, priority: 3 });
      if (rand() < 0.2) {
        const l2 = (lane + 2 + Math.floor(rand() * 2)) % 5;
        if (l2 !== lane) notes.push({ time: +(base + beat * 0.5).toFixed(4), lane: l2, length: 0, priority: 3 });
      }
    }
  }

  // dedupe identical time+lane, keeping the lowest priority (most core)
  notes.sort((a, b) => a.time - b.time || a.lane - b.lane || a.priority - b.priority);
  const out = [];
  let key = '';
  for (const n of notes) {
    const k = n.time + ':' + n.lane;
    if (k === key) continue;
    out.push(n);
    key = k;
  }
  return out;
}

/* Auto-generate a chart for one difficulty (derives from a monotonic master) */
export function generateChart({ bpm, offset, duration, envData, difficulty, seed = 7 }) {
  const master = generateMaster({ bpm, offset, duration, envData, seed });
  return deriveDifficulty(master, difficulty);
}

/* Full analysis: returns { bpm, offset, charts: {easy,normal,hard,expert} } */
export async function analyzeBuffer(buffer, opts = {}) {
  const onProgress = opts.onProgress || null;
  const envData = await computeOnsetEnvelope(buffer, onProgress);
  let { bpm, offset } = estimateBPM(envData, envData.hop, envData.sr);
  if (opts.bpm) bpm = opts.bpm;
  if (typeof opts.offset === 'number') offset = opts.offset;
  const master = generateMaster({ bpm, offset, duration: buffer.duration, envData, seed: opts.seed || 7 });
  const charts = {};
  for (const d of DIFFS) {
    if (onProgress) onProgress(1, d);
    await nextFrame();
    charts[d] = { bpm, offset, notes: deriveDifficulty(master, d) };
  }
  return { bpm, offset, charts, envData };
}

export function regenerateCharts(buffer, bpm, offset, seed = 7) {
  return analyzeBuffer(buffer, { bpm, offset, seed, onProgress: null });
}
