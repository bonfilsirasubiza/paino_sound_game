import * as audio from './audio.js';
import * as input from './input.js';
import * as storage from './storage.js';
import { normalizeChart } from './chart.js';

export const DIFF_SETTINGS = {
  easy:   { windowScale: 1.45, drain: 0.45, speedMul: 0.85, rockGain: 1.4, label: 'Easy' },
  normal: { windowScale: 1.2,  drain: 0.75, speedMul: 1.0,  rockGain: 1.15, label: 'Normal' },
  hard:   { windowScale: 1.0,  drain: 1.05, speedMul: 1.15, rockGain: 1.0,  label: 'Hard' },
  expert: { windowScale: 0.85, drain: 1.45, speedMul: 1.3,  rockGain: 0.9,  label: 'Expert' }
};

const BASE_WINDOWS = { perfect: 0.05, good: 0.10, miss: 0.15 };

let state = null;
let callbacks = null;
let countdownLast = 4;
let autoRelease = [];

export function createState() {
  return {
    phase: 'idle', // idle | countdown | playing | paused | results
    song: null,
    difficulty: 'normal',
    chart: null,
    keys: [],
    settings: {},
    autoplay: false,
    // runtime
    songTime: 0,
    score: 0,
    combo: 0,
    maxCombo: 0,
    perfect: 0,
    good: 0,
    miss: 0,
    multiplier: 1,
    rock: 50,
    starPower: 0,
    starActive: false,
    starTimer: 0,
    fail: false,
    totalNotes: 0,
    hitsJudged: 0,
    sustainScore: 0,
    duration: 0,
    progress: 0,
    judgePops: [],
    laneFlash: [0, 0, 0, 0, 0],
    hitFlash: 0,
    missFlash: 0,
    shake: 0,
    comboFlash: 0,
    fps: 0,
    startedAt: 0,
    newBest: false,
    starUsed: false,
    countdownValue: 3,
    // lane layout: 'tiles' = 4 lanes (default), 'guitar' = 5 lanes
    laneCount: 4,
    // game modes (docs/02): 'lives' = Ubuzima (3 hearts), 'classic' = one miss ends the run
    gameMode: 'lives',
    lives: 3,
    livesMax: 3,
    pendingFail: false
  };
}

export function getState() { return state; }
export function isActive() { return state && (state.phase === 'playing' || state.phase === 'countdown' || state.phase === 'paused'); }

export function initGame(cb) {
  callbacks = cb;
  input.initInput({
    onLaneDown: (lane) => onLaneDown(lane),
    onLaneUp: (lane) => onLaneUp(lane),
    onStar: () => activateStar(),
    onPause: () => { if (callbacks && callbacks.onPauseRequest) callbacks.onPauseRequest(); }
  });
}

function windowScale() {
  return DIFF_SETTINGS[state.difficulty].windowScale;
}

export function startSong(song, difficulty, chart, settings, opts = {}) {
  state = createState();
  state.song = song;
  state.difficulty = difficulty;
  state.settings = settings || {};
  state.autoplay = !!opts.autoplay;
  const laneCount = (settings && settings.laneMode === 'guitar') ? 5 : 4;
  state.laneCount = laneCount;
  state.chart = normalizeChart({
    ...chart,
    notes: (chart.notes || []).map((n) => ({ ...n, hit: false, judged: false, missed: false, holding: false, released: false, holdT: 0 }))
  });
  // fold source lanes into laneCount, resolving simultaneous same-lane duplicates
  const usedByTime = new Map();
  for (const n of state.chart.notes) {
    let l = ((n.lane % laneCount) + laneCount) % laneCount;
    const tk = n.time.toFixed(3);
    let used = usedByTime.get(tk);
    if (!used) { used = new Set(); usedByTime.set(tk, used); }
    if (used.has(l)) {
      for (let c = 0; c < laneCount; c++) { if (!used.has(c)) { l = c; break; } }
    }
    used.add(l);
    n.lane = l;
  }
  state.laneFlash = new Array(laneCount).fill(0);
  state.keys = state.chart.notes.map((_, i) => i);
  state.totalNotes = state.chart.notes.length;
  const mode = (settings && settings.gameMode) || 'lives';
  state.gameMode = mode === 'classic' ? 'classic' : 'lives';
  state.livesMax = state.gameMode === 'classic' ? 1 : 3;
  state.lives = state.livesMax;
  state.pendingFail = false;
  state.timeOffset = (chart.offset || 0)
    + (state.settings.audioOffset || 0) / 1000
    + (state.settings.calibrationOffset || 0) / 1000;
  state.diffSettings = DIFF_SETTINGS[difficulty];

  const buf = opts.buffer;
  state._buf = buf;
  state.duration = (buf ? buf.duration : 0) + (chart.offset || 0);
  state.fps = 0;

  audio.setMusicVolume(settings.musicVolume != null ? settings.musicVolume : 0.8);
  audio.setSfxVolume(settings.sfxVolume != null ? settings.sfxVolume : 0.7);

  audio.startSong(buf, 0, 3.0);
  state.phase = 'countdown';
  state.songTime = -3.0;
  countdownLast = 4;
  return state;
}

export function restart() {
  const s = state;
  if (!s) return;
  const song = s.song, diff = s.difficulty, settings = s.settings, auto = s.autoplay, buf = s._buf;
  startSong(song, diff, s.chart, settings, { autoplay: auto, buffer: buf });
}

export function pauseGame() {
  if (!state || state.phase !== 'playing' && state.phase !== 'countdown') return false;
  state.phase = 'paused';
  audio.pauseSong();
  input.clearInputState();
  return true;
}

export function resumeGame() {
  if (!state || state.phase !== 'paused') return false;
  audio.resumeSong();
  state.phase = state.songTime < 0 ? 'countdown' : 'playing';
  return true;
}

export function quitGame() {
  audio.stopSource();
  if (state) state.phase = 'idle';
}

export function update(dt) {
  if (!state) return;
  const s = state;
  if (s.phase === 'idle' || s.phase === 'paused' || s.phase === 'results') return;

  s.songTime = audio.songTime();
  s.fps = dt > 0 ? Math.round(1 / dt) : 0;

  if (s.phase === 'countdown') {
    const c = Math.ceil(-s.songTime + 0.0001);
    s.countdownValue = c;
    if (c !== countdownLast && c >= 0) countdownLast = c;
    if (s.songTime >= 0) s.phase = 'playing';
    updateFlashes(dt);
    return;
  }

  // playing
  const t = s.songTime;
  s.progress = Math.min(1, Math.max(0, t / (s.duration || 1)));
  s.judgePops = s.judgePops.filter((p) => t - p.time < 0.7);

  updateStarPower(dt, t);
  updateDrain(dt);
  if (s.autoplay) autoplayStep(t);
  updateNotes(dt, t);
  updateFlashes(dt);

  // Ubuzima (lives) / Classic (one miss ends the run)
  if (s.pendingFail && !s.settings.noFail && !s.autoplay) {
    failSong();
    return;
  }
  if (s.gameMode === 'meter' && s.rock <= 0 && !s.settings.noFail && !s.autoplay) {
    failSong();
    return;
  }
  // Hard rule: 10 misses ends the run (applies in every mode, even No Fail;
  // autoplay never fails).
  if (!s.autoplay && s.miss >= 10 && s.phase === 'playing') {
    failSong();
    return;
  }
  if (s.duration && t > s.duration + 1.5) {
    finishSong();
  }
}

function updateFlashes(dt) {
  const s = state;
  if (s.hitFlash > 0) s.hitFlash = Math.max(0, s.hitFlash - dt * 4);
  if (s.missFlash > 0) s.missFlash = Math.max(0, s.missFlash - dt * 3);
  if (s.shake > 0) s.shake = Math.max(0, s.shake - dt * 40);
  if (s.comboFlash > 0) s.comboFlash = Math.max(0, s.comboFlash - dt * 3);
  for (let i = 0; i < s.laneCount; i++) {
    const target = input.isLaneDown(i) ? 1 : 0;
    s.laneFlash[i] += (target - s.laneFlash[i]) * Math.min(1, dt * 20);
  }
}

function nT(n) { return n.time + (state.timeOffset || 0); }

function updateNotes(dt, t) {
  const s = state;
  const w = BASE_WINDOWS.miss * windowScale();
  for (const n of s.chart.notes) {
    const nt = nT(n);
    if (n.judged) {
      if (n.holding) {
        n.holdT += dt;
        if (input.isLaneDown(n.lane) && t < nt + n.length) {
          const gain = 38 * s.multiplier * (s.starActive ? 2 : 1) * dt;
          s.score += gain;
          s.sustainScore += gain;
          s.rock = Math.min(100, s.rock + 2 * dt);
        } else if (t >= nt + n.length) {
          n.holding = false;
          n.completed = true;
        } else if (n.length > 0 && !input.isLaneDown(n.lane)) {
          n.holding = false;
          n.completed = true;
        }
      }
      continue;
    }
    if (!n.hit && t > nt + w) {
      registerMiss(n);
    }
  }
}

function updateDrain(dt) {
  const s = state;
  if (s.autoplay) return;
  const d = DIFF_SETTINGS[s.difficulty].drain;
  s.rock = Math.max(0, s.rock - d * dt * 3);
}

function updateStarPower(dt, t) {
  const s = state;
  if (s.starActive) {
    s.starTimer -= dt;
    s.starPower = Math.max(0, (s.starTimer / 8) * 100);
    if (s.starTimer <= 0) {
      s.starActive = false;
      s.starPower = 0;
      s.starTimer = 0;
    }
  }
}

function laneNoteCandidate(lane, t) {
  const s = state;
  const w = BASE_WINDOWS.miss * windowScale();
  let best = null;
  let bestDiff = Infinity;
  for (const n of s.chart.notes) {
    if (n.judged || n.hit || n.lane !== lane) continue;
    const nt = nT(n);
    const d = Math.abs(nt - t);
    if (nt - t > w) continue; // too far in future
    if (t - nt > w) continue; // too late
    if (d < bestDiff) { bestDiff = d; best = n; }
  }
  return best;
}

function onLaneDown(lane) {
  const s = state;
  if (!s || s.phase !== 'playing') return;
  if (lane < 0 || lane >= s.laneCount) return;
  s.laneFlash[lane] = 1;
  if (s.autoplay) return;
  const t = s.songTime;
  const note = laneNoteCandidate(lane, t);
  if (note) {
    judgeNote(note, t);
  } else {
    // stray press
    s.rock = Math.max(0, s.rock - 2.0);
  }
}

function onLaneUp(lane) {
  const s = state;
  if (!s || s.phase !== 'playing') return;
  if (s.autoplay) return;
  for (const n of s.chart.notes) {
    if (n.lane === lane && n.holding) {
      n.holding = false;
      n.completed = true;
    }
  }
}

function judgeNote(note, t) {
  const s = state;
  const scale = windowScale();
  const diff = Math.abs(nT(note) - t);
  let rating;
  if (diff <= BASE_WINDOWS.perfect * scale) rating = 'perfect';
  else rating = 'good';

  note.hit = true;
  note.judged = true;
  s.hitsJudged++;
  if (rating === 'perfect') s.perfect++; else s.good++;

  s.combo++;
  if (s.combo > s.maxCombo) s.maxCombo = s.combo;
  s.multiplier = Math.min(4, 1 + Math.floor(s.combo / 10));
  const base = rating === 'perfect' ? 100 : 50;
  s.score += base * s.multiplier * (s.starActive ? 2 : 1);
  s.comboFlash = 1;

  const gain = DIFF_SETTINGS[s.difficulty].rockGain * (rating === 'perfect' ? 1.3 : 1.0);
  s.rock = Math.min(100, s.rock + gain);
  addStarPower(rating === 'perfect' ? 3.0 : 1.7);

  if (note.length > 0) {
    note.holding = true;
    note.holdT = 0;
  }

  pushJudge(rating, note.lane);
  s.hitFlash = 1;
  if (s.settings.screenShake) s.shake = Math.min(6, s.shake + 3);
  if (callbacks && callbacks.onHit) callbacks.onHit(note.lane, rating);
}

function registerMiss(note) {
  const s = state;
  note.missed = true;
  note.judged = true;
  s.miss++;
  s.combo = 0;
  s.multiplier = 1;
  s.rock = Math.max(0, s.rock - 7.5);
  pushJudge('miss', note.lane);
  s.missFlash = 1;
  // Game-mode consequence of a miss (docs/02).
  if (s.gameMode === 'classic') {
    s.pendingFail = true;            // miss ends the run
  } else {
    s.lives = Math.max(0, s.lives - 1); // Ubuzima: lose one life
    if (s.lives <= 0) s.pendingFail = true;
  }
  if (callbacks && callbacks.onMiss) callbacks.onMiss(note.lane);
}

function addStarPower(amount) {
  const s = state;
  if (s.starActive) return;
  if (s.starPower < 100) {
    s.starPower = Math.min(100, s.starPower + amount);
  }
}

export function activateStar() {
  const s = state;
  if (!s || s.phase !== 'playing') return;
  if (s.starPower >= 100 && !s.starActive) {
    s.starActive = true;
    s.starUsed = true;
    s.starTimer = 8;
    audio.playStarSound();
    if (callbacks && callbacks.onStar) callbacks.onStar();
  }
}

function pushJudge(rating, lane) {
  state.judgePops.push({ rating, time: state.songTime, lane });
  if (state.judgePops.length > 12) state.judgePops.shift();
}

function autoplayStep(t) {
  const s = state;
  for (const n of s.chart.notes) {
    const nt = nT(n);
    if (!n.judged && t >= nt - 0.001) {
      judgeNote(n, nt);
      if (n.holding) autoRelease.push(n);
    }
    if (n.holding && t >= nt + n.length) {
      n.holding = false;
      n.completed = true;
    }
  }
}

function failSong() {
  const s = state;
  s.fail = true;
  s.phase = 'results';
  audio.stopSource();
  if (callbacks && callbacks.onEnd) callbacks.onEnd(buildResults());
}

function finishSong() {
  const s = state;
  s.phase = 'results';
  audio.stopSource();
  if (callbacks && callbacks.onEnd) callbacks.onEnd(buildResults());
}

export function buildResults() {
  const s = state;
  const total = s.totalNotes || 1;
  const accuracy = ((s.perfect + s.good * 0.5) / total) * 100;
  const score = Math.round(s.score + s.sustainScore);
  let grade = 'F';
  if (!s.fail) {
    if (accuracy >= 95) grade = 'S';
    else if (accuracy >= 90) grade = 'A';
    else if (accuracy >= 80) grade = 'B';
    else if (accuracy >= 70) grade = 'C';
    else if (accuracy >= 60) grade = 'D';
    else grade = 'F';
  }
  let stars = 0;
  if (!s.fail) {
    if (accuracy >= 95) stars = 5;
    else if (accuracy >= 88) stars = 4;
    else if (accuracy >= 78) stars = 3;
    else if (accuracy >= 65) stars = 2;
    else stars = 1;
  }
  return {
    song: s.song,
    difficulty: s.difficulty,
    score,
    accuracy: +accuracy.toFixed(2),
    maxCombo: s.maxCombo,
    perfect: s.perfect,
    good: s.good,
    miss: s.miss,
    grade,
    stars,
    fail: s.fail,
    gameMode: s.gameMode,
    lives: s.lives,
    livesMax: s.livesMax,
    totalNotes: s.totalNotes,
    fullCombo: s.miss === 0 && !s.fail,
    failed: s.fail
  };
}

export async function saveResult(results) {
  const s = state;
  if (!s.song) return null;
  const songId = s.song.id;
  if (s.song.source === 'db') {
    // also update in-memory
  }
  const prev = await storage.getBestScore(songId, s.difficulty);
  const isBest = !prev || results.score > prev.score;
  const rec = {
    songId,
    songTitle: s.song.title,
    difficulty: s.difficulty,
    score: results.score,
    accuracy: results.accuracy,
    maxCombo: results.maxCombo,
    perfect: results.perfect,
    good: results.good,
    miss: results.miss,
    grade: results.grade,
    stars: results.stars,
    fail: results.fail,
    date: Date.now()
  };
  await storage.putScore(rec);
  s.newBest = isBest && !results.fail;
  return { isBest, prev };
}

export function setBufferHandle(buf) {
  if (state) state._buf = buf;
}

export function getBindings() { return input.getBindings(); }
export function setBindings(b) { input.setBindings(b); }
