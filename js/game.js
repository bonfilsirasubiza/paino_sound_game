import * as audio from './audio.js';
import * as input from './input.js';
import * as storage from './storage.js';
import { normalizeChart } from './chart.js';
import { UI } from './ui-config.js';
import {
  createNeonEngine, resolveSongTiming, NEON_LANES
} from './neon-engine.js';
import { applyMissRule, MAX_CHANCES } from './three-chance.js';

// Seconds of countdown before the song starts (the song is already decoded).
export const COUNTDOWN_SECONDS = 3.0;

// One hit window for every difficulty: 150 ms before or after the beat.
// Earlier taps do nothing; later taps miss.
// travelScale: > 1 makes tiles move slower on the board. Easy is clearly slow,
// harder levels move faster. Tiles still reach the hit line on the beat.
export const DIFF_SETTINGS = {
  easy:   { windowScale: 1.0, drain: 0.45, speedMul: 0.67, travelScale: 1.5,  rockGain: 1.4,  label: 'Easy' },
  normal: { windowScale: 1.0, drain: 0.75, speedMul: 1.0,  travelScale: 1.0,  rockGain: 1.15, label: 'Normal' },
  hard:   { windowScale: 1.0, drain: 1.05, speedMul: 1.25, travelScale: 0.9,  rockGain: 1.0,  label: 'Hard' },
  expert: { windowScale: 1.0, drain: 1.45, speedMul: 1.6,  travelScale: 0.8,  rockGain: 0.9,  label: 'Expert' }
};

// Song levels: after a player completes a song, the next level moves the
// tiles faster for that song. Level 1 is the base speed; each level adds 10%.
export const MAX_SONG_LEVEL = 10;
export function levelSpeedFor(level) {
  const l = Math.max(1, Math.min(MAX_SONG_LEVEL, Math.round(Number(level) || 1)));
  return 1 + 0.1 * (l - 1);
}

// Project hit windows (seconds, before difficulty scaling). The difficulty
// scale from DIFF_SETTINGS is kept, exactly as the game used before.
const BASE_WINDOWS = {
  perfect: UI.windows.perfect,
  great: UI.windows.great,
  good: UI.windows.good
};

let state = null;
let callbacks = null;
let countdownLast = 4;

export function validateTiming(song, chart) {
  return resolveSongTiming(song, chart);
}

export function createState() {
  return {
    phase: 'idle', // idle | countdown | playing | paused | results
    song: null,
    difficulty: 'normal',
    level: 1,
    levelSpeed: 1,
    chart: null,
    settings: {},
    autoplay: false,
    // runtime
    songTime: 0,
    score: 0,
    combo: 0,
    maxCombo: 0,
    perfect: 0,
    great: 0,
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
    laneFlash: [0, 0, 0, 0],
    hitFlash: 0,
    missFlash: 0,
    shake: 0,
    comboFlash: 0,
    fps: 0,
    startedAt: 0,
    newBest: false,
    starUsed: false,
    countdownValue: 3,
    // Neon board: always 4 equal lanes, one active tile at a time.
    laneCount: NEON_LANES,
    boardStyle: 'neon',
    gameMode: 'lives',
    lives: MAX_CHANCES,
    livesMax: MAX_CHANCES,
    pendingFail: false,
    chanceNotice: null,
    sourceChart: null,
    timing: null,
    bpm: null,
    firstBeatOffset: null,
    engine: null,
    activeTile: null,
    timeOffset: 0,
    // The whole song always plays from the decoded buffer. Taps never touch
    // the music: they only add hit sounds.
    soundMode: 'full'
  };
}

export function getState() { return state; }
export function isActive() {
  return !!state && (state.phase === 'playing' || state.phase === 'countdown' || state.phase === 'paused');
}

export function initGame(cb) {
  callbacks = cb;
  input.initInput({
    onLaneDown: (lane, hover) => onLaneDown(lane, hover),
    onLaneUp: (lane) => onLaneUp(lane),
    onStar: () => activateStar(),
    onPause: () => { if (callbacks && callbacks.onPauseRequest) callbacks.onPauseRequest(); }
  });
}

function windowScale() {
  return (DIFF_SETTINGS[state.difficulty] || DIFF_SETTINGS.normal).windowScale;
}

export function startSong(song, difficulty, chart, settings, opts = {}) {
  const diff = DIFF_SETTINGS[difficulty] ? difficulty : 'normal';
  const timing = resolveSongTiming(song || {}, chart || null);
  if (!timing.ok) {
    // Never guess BPM or offset: stop and tell the caller what is missing.
    throw new Error(timing.error);
  }
  // Stop any audio from a previous run before the new state replaces it.
  input.clearInputState();
  state = createState();
  state.song = song;
  state.difficulty = diff;
  state.settings = settings || {};
  state.autoplay = !!opts.autoplay;
  state.sourceChart = chart;
  state.chart = normalizeChart(chart || {});
  state.chart.bpm = timing.bpm;
  state.chart.offset = timing.offset;
  state.timeOffset = timing.offset;
  state.bpm = timing.bpm;
  state.firstBeatOffset = timing.offset;
  state.timing = timing;
  state.diffSettings = DIFF_SETTINGS[diff];
  state.level = Math.max(1, Math.min(MAX_SONG_LEVEL, Math.round(Number(opts.level) || 1)));
  state.levelSpeed = levelSpeedFor(state.level);
  state.laneCount = NEON_LANES;
  state.boardStyle = 'neon';
  state.laneFlash = new Array(NEON_LANES).fill(0);

  const mode = (settings && settings.gameMode) || 'lives';
  state.gameMode = mode === 'classic' ? 'classic' : 'lives';
  state.livesMax = state.gameMode === 'classic' ? 1 : MAX_CHANCES;
  state.lives = state.livesMax;
  state.pendingFail = false;
  state.chanceNotice = null;

  const buf = opts.buffer || null;
  state._buf = buf;
  state.duration = buf ? buf.duration : 0;
  state.startedAt = Date.now();

  const calib = ((state.settings.audioOffset || 0) + (state.settings.calibrationOffset || 0)) / 1000;
  // Charted beat times are real song positions. When the chart has beats, the
  // engine targets those (tempo changes included); otherwise it uses the
  // BPM / first-beat grid.
  const chartBeats = (state.chart.beats && state.chart.beats.length)
    ? state.chart.beats.map((t) => Math.max(0, t + calib))
    : null;
  state.engine = createNeonEngine({
    bpm: timing.bpm,
    offset: timing.offset + calib,
    beats: chartBeats,
    windows: BASE_WINDOWS,
    windowScale: windowScale(),
    rng: opts.rng || Math.random,
    maxTargetTime: state.duration > 0 ? state.duration : undefined,
    exitFraction: opts.exitFraction,
    travelScale: state.diffSettings.travelScale / state.levelSpeed
  });
  state.engine.mount();

  audio.setMusicVolume(settings && settings.musicVolume != null ? settings.musicVolume : 0.8);
  audio.setSfxVolume(settings && settings.sfxVolume != null ? settings.sfxVolume : 0.7);
  // One continuous Web Audio buffer source, started once after the countdown.
  // It plays from memory, so network or tap events cannot stop or delay it.
  audio.startSong(buf, 0, COUNTDOWN_SECONDS);
  // Restart can be pressed from the pause screen, where the AudioContext was
  // suspended. Resume it so the new run's clock and music start normally.
  audio.resumeSong();

  state.phase = 'countdown';
  state.songTime = -COUNTDOWN_SECONDS;
  state.countdownValue = 3;
  countdownLast = 4;
  state.engine.tick(state.songTime);
  state.activeTile = state.engine.active;
  return state;
}

export function restart() {
  const s = state;
  if (!s) return;
  startSong(s.song, s.difficulty, s.sourceChart || s.chart, s.settings, {
    autoplay: s.autoplay, buffer: s._buf, level: s.level
  });
}

export function pauseGame() {
  if (!state || (state.phase !== 'playing' && state.phase !== 'countdown')) return false;
  state.songTime = audio.songTime();
  state.phase = 'paused';
  state.engine.pause(state.songTime);
  audio.pauseSong();
  input.clearInputState();
  return true;
}

export function resumeGame() {
  if (!state || state.phase !== 'paused') return false;
  state.engine.resume();
  audio.resumeSong();
  state.phase = state.songTime < 0 ? 'countdown' : 'playing';
  return true;
}

export function quitGame() {
  audio.stopSource();
  if (state) {
    if (state.engine) state.engine.unmount();
    state.activeTile = null;
    state.phase = 'idle';
  }
}

function syncActive() {
  if (!state) return;
  state.activeTile = state.engine ? state.engine.active : null;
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

function updateStarPower(dt) {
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

function updateDrain(dt) {
  const s = state;
  if (s.autoplay) return;
  const d = (DIFF_SETTINGS[s.difficulty] || DIFF_SETTINGS.normal).drain;
  s.rock = Math.max(0, s.rock - d * dt * 3);
}

function applyHit(event) {
  const s = state;
  const rating = event.rating;
  s.hitsJudged++;
  if (rating === 'perfect') s.perfect++;
  else if (rating === 'great') s.great++;
  else s.good++;

  s.combo++;
  if (s.combo > s.maxCombo) s.maxCombo = s.combo;
  s.multiplier = Math.min(4, 1 + Math.floor(s.combo / 10));
  const base = UI.points[rating] != null ? UI.points[rating] : 0;
  s.score += base * s.multiplier * (s.starActive ? 2 : 1);
  s.comboFlash = 1;

  const gain = (UI.rock[rating] != null ? UI.rock[rating] : 0) * (DIFF_SETTINGS[s.difficulty] || DIFF_SETTINGS.normal).rockGain;
  s.rock = Math.max(0, Math.min(100, s.rock + gain));
  if (!s.starActive && s.starPower < 100) {
    const add = rating === 'perfect' ? UI.star.perfect : rating === 'great' ? UI.star.great : 0;
    s.starPower = Math.min(100, s.starPower + add);
  }

  // A long tile shows "Perfect" when the hold completes, not on the press.
  if (!(event.tile && event.tile.hold)) {
    s.judgePops.push({ rating, time: s.songTime, lane: event.lane });
    if (s.judgePops.length > 12) s.judgePops.shift();
  }
  s.hitFlash = 1;
  if (s.settings.screenShake) s.shake = Math.min(6, s.shake + 3);
  if (callbacks && callbacks.onHit) callbacks.onHit(event.lane, rating);
}

function applyMiss(event) {
  const s = state;
  s.miss++;
  s.combo = 0;
  s.multiplier = 1;
  s.rock = Math.max(0, Math.min(100, s.rock + (UI.rock.miss != null ? UI.rock.miss : -8)));
  s.judgePops.push({ rating: 'miss', time: s.songTime, lane: event.lane });
  if (s.judgePops.length > 12) s.judgePops.shift();
  s.missFlash = 1;
  const outcome = applyMissRule({ lives: s.lives, gameMode: s.gameMode });
  s.lives = outcome.lives;
  if (outcome.fail) {
    s.pendingFail = true;
    s.chanceNotice = null;
  } else if (outcome.notice) {
    // First miss: "Warning: 2 chances left". Second miss: "Last chance!".
    // The notice is drawn for a short time and never touches the music.
    s.chanceNotice = { key: outcome.notice, at: s.songTime };
  }
  if (callbacks && callbacks.onMiss) callbacks.onMiss(event.lane);
}

function handleEvents(events) {
  const s = state;
  if (!s || !events || !events.length) { syncActive(); return; }
  for (const ev of events) {
    if (ev.type === 'hit') {
      applyHit(ev);
    } else if (ev.type === 'miss') {
      // Missed tile or wrong lane: one heart, combo reset. The music keeps
      // playing from the same buffer source without any change.
      applyMiss(ev);
    } else if (ev.type === 'holdComplete') {
      // Long tile completed while held: show "Perfect" now. The score was
      // already added on the press.
      s.judgePops.push({ rating: 'perfect', time: s.songTime, lane: ev.lane });
      if (s.judgePops.length > 12) s.judgePops.shift();
      s.hitFlash = 1;
      if (callbacks && callbacks.onHit) callbacks.onHit(ev.lane, 'perfect');
    }
  }
  syncActive();
}

function shouldFail() {
  const s = state;
  if (!s || s.autoplay) return false;
  if (s.pendingFail && !s.settings.noFail) return true;
  if (s.gameMode === 'meter' && s.rock <= 0 && !s.settings.noFail) return true;
  return false;
}

export function update(dt) {
  if (!state) return;
  const s = state;
  if (s.phase === 'idle' || s.phase === 'paused' || s.phase === 'results') return;

  // One clock only: the audio clock. No timers or frame counts here.
  s.songTime = audio.songTime();
  s.fps = dt > 0 ? Math.round(1 / dt) : 0;

  if (s.phase === 'countdown') {
    const c = Math.ceil(-s.songTime + 0.0001);
    s.countdownValue = Math.max(0, c);
    if (c !== countdownLast && c >= 0) countdownLast = c;
    // Let a tile appear during the last countdown beat, but never judge or
    // remove hearts before the song starts.
    const pre = s.engine.tick(s.songTime);
    if (pre.length) syncActive();
    if (s.songTime >= 0 && s.phase === 'countdown') s.phase = 'playing';
    updateFlashes(dt);
    return;
  }

  // playing
  const t = s.songTime;
  s.progress = Math.min(1, Math.max(0, t / (s.duration || 1)));
  s.judgePops = s.judgePops.filter((p) => t - p.time < 0.7);

  updateStarPower(dt);
  updateDrain(dt);
  handleEvents(s.engine.tick(t));
  if (shouldFail()) { failSong(); return; }

  if (s.autoplay && s.phase === 'playing') {
    handleEvents(s.engine.autoplay(t));
    if (shouldFail()) { failSong(); return; }
  }
  updateFlashes(dt);

  // The chart ends with the song: wait for the last tile to slide off, never
  // loop or restart. Only Retry starts the song again.
  if (s.duration && t >= s.duration && !(s.engine && s.engine.active)) finishSong();
}

function onLaneDown(lane, hover) {
  const s = state;
  if (!s || s.phase !== 'playing') return;
  if (!Number.isInteger(lane) || lane < 0 || lane >= NEON_LANES) return;
  s.laneFlash[lane] = 1;
  if (s.autoplay) return;
  // A hold tile already held by the pointer keeps going; no new press.
  if (hover && s.engine.active && s.engine.active.hold && s.engine.active.holding) return;
  const res = s.engine.press(lane, s.songTime, hover ? { hover: true } : undefined);
  handleEvents(res.events);
  if (shouldFail()) { failSong(); return; }
  if (s.phase !== 'playing') return;
  // A tap counts once, only for the active tile, in its lane. A wrong-lane
  // tap inside the hit window is a miss (the engine reports it in events and
  // it costs one heart). Other stray or early presses only cool the meter.
  if (res.judgement && (res.judgement.type === 'stray' || res.judgement.type === 'early')) {
    s.rock = Math.max(0, s.rock - 1.5);
  }
}

function onLaneUp(lane) {
  const s = state;
  if (!s || s.phase !== 'playing' || s.autoplay) return;
  if (!Number.isInteger(lane) || lane < 0 || lane >= NEON_LANES) return;
  if (!s.engine) return;
  // Long (hold) tiles need the key or pointer to stay down. Tap tiles are
  // already complete on press, so a quick release does nothing for them.
  const res = s.engine.release(lane, s.songTime);
  if (!res.events.length && !res.judgement) return;
  handleEvents(res.events);
  if (shouldFail()) { failSong(); return; }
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

function stopRunAudio(fadeSeconds = 0) {
  if (fadeSeconds > 0) audio.fadeOutSong(fadeSeconds);
  else audio.stopSource();
}

function failSong() {
  const s = state;
  s.fail = true;
  s.chanceNotice = null;
  s.phase = 'results';
  s.totalNotes = s.perfect + s.great + s.good + s.miss;
  // Last heart lost: fade the music out, then show results with Retry.
  stopRunAudio(0.6);
  if (s.engine) s.engine.unmount();
  s.activeTile = null;
  if (callbacks && callbacks.onEnd) callbacks.onEnd(buildResults());
}

function finishSong() {
  const s = state;
  s.phase = 'results';
  s.totalNotes = s.perfect + s.great + s.good + s.miss;
  stopRunAudio();
  if (s.engine) s.engine.unmount();
  s.activeTile = null;
  if (callbacks && callbacks.onEnd) callbacks.onEnd(buildResults());
}

export function buildResults() {
  const s = state;
  const total = Math.max(1, s.perfect + s.great + s.good + s.miss);
  const accuracy = ((s.perfect + s.great * 0.7 + s.good * 0.4) / total) * 100;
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
    level: s.level || 1,
    levelSpeed: s.levelSpeed || 1,
    score,
    accuracy: +accuracy.toFixed(2),
    maxCombo: s.maxCombo,
    perfect: s.perfect,
    great: s.great,
    good: s.good,
    miss: s.miss,
    grade,
    stars,
    fail: s.fail,
    gameMode: s.gameMode,
    lives: s.lives,
    livesMax: s.livesMax,
    totalNotes: s.perfect + s.great + s.good + s.miss,
    fullCombo: s.miss === 0 && !s.fail,
    failed: s.fail
  };
}

export async function saveResult(results) {
  const s = state;
  if (!s || !s.song) return null;
  const songId = s.song.id;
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
