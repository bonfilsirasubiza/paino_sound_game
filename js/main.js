import * as i18n from './i18n.js';
import * as storage from './storage.js';
import * as audio from './audio.js';
import * as render from './render.js';
import * as game from './game.js';
import * as ui from './ui.js';
import * as library from './library.js';
import * as input from './input.js';
import * as editor from './editor.js';
import * as analyzer from './analyzer.js';
import * as progress from './progress.js';
import * as motion from './motion.js';
import { auth } from './auth.js';
import { CONFIG } from './config.js';
import * as appearance from './appearance.js';
import * as scoreSync from './score-sync.js';

const DEFAULT_SETTINGS = {
  bindings: ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG'],
  starKey: 'Space',
  pauseKey: 'Escape',
  noteSpeed: 2,
  appearance: { mode: 'umucyo', accentSet: 'classic', accent: 'blue', colorblind: false, highContrast: false, reduceMotion: false, textSize: 100, dyslexic: false },
  musicVolume: 0.8,
  sfxVolume: 0.7,
  audioOffset: 0,
  calibrationOffset: 0,
  noFail: false,
  leftHanded: false,
  theme: 'neon',
  boardBg: 'default',
  boardStyle: 'neon',
  language: 'en',
  showFPS: false,
  reduceEffects: false,
  screenShake: true,
  performanceMode: 'auto',
  difficulty: 'normal',
  gameMode: 'lives',
  laneMode: 'tiles',
  shuffle: false,
  repeat: false
};

let settings = null;
let playlist = null;
let playlistIndex = 0;
let lastBuffer = null;
let lastFrame = 0;
let autoplay = false;
let rafId = 0;
let cleanupPointer = null;
let shuttingDown = false;

function loadSettings() {
  const saved = storage.loadSettings();
  if (!saved) document.body.classList.add('first-visit');
  const merged = Object.assign({}, DEFAULT_SETTINGS, saved || {});
  merged.appearance = Object.assign({}, DEFAULT_SETTINGS.appearance, (saved && saved.appearance) || {});
  return merged;
}

function saveSettings(s) {
  storage.saveSettings(s);
  render.setKeyLabels((s.bindings || settings.bindings).map((b) => input.keyLabel(b)));
}

function applySettings() {
  audio.setMusicVolume(settings.musicVolume);
  audio.setSfxVolume(settings.sfxVolume);
  render.setTheme(settings.theme);
  render.setBoardBg(settings.boardBg);
  render.setLeftHanded(settings.leftHanded);
  // Neon gameplay is always 4 equal lanes with one active tile.
  render.setLanes(4);
  render.setBoardStyle('neon');
  document.body.classList.toggle('theme-rwanda', settings.theme === 'rwanda');
  appearance.apply(settings.appearance);
  document.body.classList.toggle('reduce-fx', !!(settings.reduceEffects || appearance.reduceMotionOn()));
  motion.setReducedMotion(!!(settings.reduceEffects || appearance.reduceMotionOn()));
  i18n.setLanguage(settings.language);
  input.setBindings(settings.bindings);
  render.setKeyLabels(settings.bindings.map((b) => input.keyLabel(b)));
  input.setStarKey(settings.starKey);
  input.setPauseKey(settings.pauseKey);
  window.__ishemaBindings = settings.bindings;
  applyQuality();
}

const QUALITY_LEVELS = ['high', 'balanced', 'performance'];
const frameTimes = [];
let qualityLevel = 'high';
let qualityHold = 0;

function applyQuality() {
  const requested = (settings && settings.performanceMode) || 'auto';
  if (requested !== 'auto') qualityLevel = requested;
  document.body.dataset.ibQuality = qualityLevel;
  document.body.classList.toggle('ib-low-fx', qualityLevel === 'performance');
  if (render.setQuality) render.setQuality(qualityLevel);
}

function sampleQuality(ms) {
  if (!settings || settings.performanceMode !== 'auto') { applyQuality(); return; }
  frameTimes.push(ms);
  if (frameTimes.length > 60) frameTimes.shift();
  if (frameTimes.length < 30) return;
  const avg = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
  if (qualityHold > 0) { qualityHold--; return; }
  const idx = QUALITY_LEVELS.indexOf(qualityLevel);
  if (avg > 20 && idx < QUALITY_LEVELS.length - 1) {
    qualityLevel = QUALITY_LEVELS[idx + 1];
    qualityHold = 180;
    frameTimes.length = 0;
    applyQuality();
  } else if (avg < 13 && idx > 0) {
    qualityLevel = QUALITY_LEVELS[idx - 1];
    qualityHold = 300;
    frameTimes.length = 0;
    applyQuality();
  }
}

const LOAD_STAGE_KEYS = {
  download: 'loadingDownload',
  prepare: 'loadingPrepare',
  decode: 'loadingDecode',
  analyze: 'loadingAnalyze',
  ready: 'loadingReady'
};
let gameLoadToken = 0;

function stageLabel(stage) {
  return i18n.t(LOAD_STAGE_KEYS[stage] || 'loadingSong');
}

// Download and fully decode the whole song before the countdown. The song is
// played later from memory (Web Audio buffer), so a slow or disconnected
// server cannot stop it. On failure the overlay shows a Retry button.
async function handleStartGame({ song, difficulty, playlist: pl, index = 0 }) {
  if (!progress.isSongUnlocked(song)) {
    ui.showToast(i18n.t('songLocked'));
    ui.goShop();
    return;
  }
  const token = ++gameLoadToken;
  const diff = difficulty || settings.difficulty;
  ui.showLoading(true, { label: stageLabel('download'), progress: 0 });
  const showLoadError = (msg) => {
    if (token !== gameLoadToken) return;
    ui.showLoading(true, {
      label: i18n.t('loadFailedTitle'),
      progress: 0,
      error: msg || i18n.t('loadFailed'),
      onRetry: () => handleStartGame({ song, difficulty: diff, playlist: pl, index })
    });
  };
  try {
    const buffer = await library.loadSongBuffer(song, {
      onProgress: (pct, stage) => {
        if (token !== gameLoadToken) return;
        ui.showLoading(true, { label: stageLabel(stage), progress: pct });
      }
    });
    if (token !== gameLoadToken) return;
    if (!buffer) { showLoadError(); return; }
    ui.showLoading(true, { label: stageLabel('analyze'), progress: 1 });
    // Beat chart is built before play (analysis never runs during play).
    const charts = await library.getSongCharts(song);
    if (token !== gameLoadToken) return;
    if (!charts) { ui.showToast(i18n.t('noChart')); ui.showLoading(false); return; }
    const chart = charts[diff] || charts.expert || charts.normal;
    if (!chart) { ui.showToast(i18n.t('noChart')); ui.showLoading(false); return; }
    // BPM and first-beat offset must come from the song data. Never guess them.
    const timing = game.validateTiming(song, chart);
    if (!timing.ok) {
      ui.showToast(i18n.t('timingMissing'));
      ui.showLoading(false);
      return;
    }
    await audio.unlock();
    if (token !== gameLoadToken) return;
    playlist = pl || null;
    playlistIndex = index || 0;
    lastBuffer = buffer;
    game.initGame({
      onEnd: handleEnd,
      onPauseRequest: requestPause,
      onHit: (lane, rating) => {
        // Taps never touch the music; only a light vibration is added.
        if (settings.reduceEffects) return;
        if (navigator.vibrate) navigator.vibrate(rating === 'perfect' ? [12, 20, 12] : 10);
      },
      onMiss: () => {
        // Misses stay silent; the song continues.
      }
    });
    const level = progress.getSongLevel ? progress.getSongLevel(song.id) : 1;
    game.startSong(song, diff, chart, settings, { autoplay, buffer, exitFraction: render.exitFraction(), level });
    game.setBufferHandle(buffer);
    progress.setLastSong(song.id);
    ui.showLoading(false);
    ui.goHud();
  } catch (err) {
    showLoadError();
  }
}

async function handleEnd(results) {
  let isBest = false;
  try { const r = await game.saveResult(results); isBest = !!(r && r.isBest); } catch (e) { isBest = false; }
  let coinsEarned = 0;
  try { coinsEarned = progress.grantRunReward(results); } catch (e) { coinsEarned = 0; }
  // First completion of a song with fewer than 3 misses: one gold star.
  // Replays never add another.
  let firstStar = false;
  if (!results.fail && results.miss < 3 && results.song && results.song.id) {
    try { firstStar = progress.awardGoldStar(results.song.id); } catch (e) { firstStar = false; }
  }
  // Completing the song unlocks the next level for that song: the tiles move
  // faster on the next run.
  let leveledUp = false, nextLevel = results.level || 1, maxed = false;
  if (!results.fail && results.song && results.song.id && progress.completeSongLevel) {
    try {
      const lv = progress.completeSongLevel(results.song.id);
      leveledUp = lv.leveledUp;
      nextLevel = lv.level;
      maxed = !!lv.maxed;
    } catch (e) { /* keep the run result */ }
  }
  // Score upload runs in the background. If the server is unavailable the
  // result stays in a retry queue (see js/score-sync.js).
  scoreSync.submit(results);
  ui.showResults(results, { isBest, hasPlaylist: !!(playlist && playlist.length > 1), coinsEarned, firstStar, leveledUp, nextLevel, maxed });
  ui.goResults();
}

function requestPause() {
  if (game.getState() && (game.getState().phase === 'playing' || game.getState().phase === 'countdown')) {
    game.pauseGame();
    ui.goPause();
  }
}

function resumeFromPause() {
  game.resumeGame();
  ui.goHud();
}

function restartGame() {
  const s = game.getState();
  if (!s) return;
  // The decoded song is cached, so this restart is instant.
  handleStartGame({ song: s.song, difficulty: s.difficulty, playlist, index: playlistIndex });
}

function quitToMenu() {
  game.quitGame();
  playlist = null;
  ui.goMain();
}

function nextInPlaylist() {
  if (!playlist || playlist.length < 2) return;
  playlistIndex++;
  if (playlistIndex >= playlist.length) {
    if (settings.repeat) playlistIndex = 0;
    else { quitToMenu(); return; }
  }
  const song = playlist[playlistIndex];
  handleStartGame({ song, difficulty: settings.difficulty, playlist, index: playlistIndex });
}

function mainLoop(ts) {
  rafId = requestAnimationFrame(mainLoop);
  const dt = lastFrame ? Math.min(0.1, (ts - lastFrame) / 1000) : 0.016;
  if (lastFrame) sampleQuality(ts - lastFrame);
  lastFrame = ts;

  if (editor.isOpen()) return;

  const s = game.getState();
  const active = s && (s.phase === 'playing' || s.phase === 'countdown' || s.phase === 'paused' || s.phase === 'results');
  if (active) {
    if (s.phase === 'playing' || s.phase === 'countdown') {
      game.update(dt);
      input.pollGamepad();
      input.pollHover(s.phase === 'playing');
    } else {
      input.pollHover(false);
    }
    render.draw(s, dt);
  } else {
    render.drawIdle(dt);
  }
}

function maybeAutoPause() {
  const s = game.getState();
  if (s && (s.phase === 'playing' || s.phase === 'countdown')) requestPause();
}

function setupGlobalInput() {
  // Pause only on purpose: the pause button, a hidden tab, or a phone audio
  // interruption (incoming call / another app). A plain window blur (address
  // bar, notification shade, permission prompt, volume popup) does NOT pause
  // the music any more.
  document.addEventListener('visibilitychange', () => { if (document.hidden) maybeAutoPause(); });
  audio.setInterruptHandler(() => maybeAutoPause());
  // One pause toggle for the keyboard: pause while playing, resume when paused.
  window.addEventListener('keydown', (e) => {
    if (e.code !== settings.pauseKey && e.code !== 'Escape') return;
    const s = game.getState();
    if (!s) return;
    if (s.phase === 'paused') {
      e.preventDefault();
      resumeFromPause();
    } else if (s.phase === 'playing' || s.phase === 'countdown') {
      e.preventDefault();
      requestPause();
    }
  });

  // first gesture unlocks audio
  const unlock = () => { audio.unlock(); };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });

  // interactive background follows the pointer
  window.addEventListener('pointermove', (e) => {
    const x = (e.clientX / window.innerWidth) * 100;
    const y = (e.clientY / window.innerHeight) * 100;
    const s = document.body.style;
    s.setProperty('--mx', x + '%');
    s.setProperty('--my', y + '%');
    s.setProperty('--mx2', (100 - x) + '%');
    s.setProperty('--my2', (100 - y) + '%');
  }, { passive: true });
}

async function init() {
  settings = loadSettings();
  const canvas = document.getElementById('gameCanvas');
  render.init(canvas);
  render.setBoardPhoto(progress.getBoardPhoto && progress.getBoardPhoto());
  render.setTouchMode(input.isTouchDevice());
  applySettings();
  appearance.watch();

  cleanupPointer = input.attachPointer(canvas, render.laneFromX, render.laneFromPoint);

  ui.init({
    settings,
    saveSettings,
    onLanguageChange: rebuildForLang,
    onThemeChange: (t) => { render.setTheme(t); document.body.classList.toggle('theme-rwanda', t === 'rwanda'); },
    onBoardBgChange: (v) => { render.setBoardBg(v); },
    onBoardPhotoChange: (src) => { render.setBoardPhoto(src); },
    onQualityChange: () => { applyQuality(); },
    startGame: handleStartGame,
    openEditor: openEditorFor,
    openEditorPicker: openEditorPicker,
    currentEditorSong: null,
    onResume: resumeFromPause,
    onRestart: restartGame,
    onQuit: quitToMenu,
    onRetry: () => {
      const s = game.getState();
      if (s && s.song) handleStartGame({ song: s.song, difficulty: s.difficulty, playlist });
    },
    onNext: nextInPlaylist,
    onMenu: quitToMenu,
    onPauseRequest: requestPause,
    onPauseSettings: () => {},
  });

  setupGlobalInput();
  motion.bindPops(document);

  // URL params. Lane count is fixed at 4, so ?lanes is ignored.
  const params = new URLSearchParams(location.search);
  if (params.get('autoplay') === '1') autoplay = true;
  if (params.get('theme')) { settings.theme = params.get('theme'); applySettings(); }
  if (params.get('lang')) { settings.language = params.get('lang'); i18n.setLanguage(settings.language); }
  if (params.get('nofail') === '1') settings.noFail = true;
  if (params.get('speed')) { settings.noteSpeed = parseFloat(params.get('speed')) || 2; }
  if (params.get('mode')) settings.gameMode = params.get('mode') === 'classic' ? 'classic' : 'lives';
  const look = params.get('appearance') || params.get('ui');
  if (look && ['auto', 'ijoro', 'umucyo'].includes(look)) { settings.appearance.mode = look; applySettings(); }
  const accentset = params.get('accentset');
  if (accentset && appearance.ACCENT_SETS.some((s) => s.id === accentset)) { settings.appearance.accentSet = accentset; applySettings(); }
  if (params.get('accent')) { settings.appearance.accent = params.get('accent'); applySettings(); }
  if (params.get('mood')) { progress.setMood(params.get('mood')); }
  if (params.get('textsize')) { settings.appearance.textSize = parseInt(params.get('textsize'), 10) || 100; applySettings(); }

  await library.loadLibrary();
  ui.refreshLibrary();
  ui.showScreen('menu-main');
  // Retry any score uploads that failed while the server was unavailable.
  scoreSync.flush();

  progress.recordEvent('app_open', { version: CONFIG.version });
  auth.signIn().catch(() => {});
  setupPWA();

  window.addEventListener('pagehide', shutdown);
  rafId = requestAnimationFrame(mainLoop);
  window.__ishemaReady = true;

  // reveal UI with a fade once the first frame has painted
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('app-ready')));

  // ?song=<id> opens one imported song directly (library is user music only).
  const songParam = params.get('song');
  if (songParam !== null) {
    const song = library.getSongById(songParam);
    if (song) {
      handleStartGame({ song, difficulty: params.get('diff') || settings.difficulty, playlist: null });
    }
  }
}

// Clean up the frame loop, canvas listeners, input state and audio nodes when
// the page goes away. Game sessions also unmount their engine on quit/finish.
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  if (cleanupPointer) { cleanupPointer(); cleanupPointer = null; }
  game.quitGame();
  input.detachInput();
  if (render.destroy) render.destroy();
}

function rebuildForLang() {
  // UI rebuilds itself on i18n:change
}

/* ---------- PWA: service worker + update toast ---------- */
function setupPWA() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol === 'file:') return;
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      if (!nw) return;
      nw.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) {
          ui.showUpdateToast(() => {
            try { reg.waiting && reg.waiting.postMessage({ type: 'SKIP_WAITING' }); } catch (e) {}
            navigator.serviceWorker.addEventListener('controllerchange', () => location.reload());
          });
        }
      });
    });
  }).catch(() => { /* offline / unsupported */ });
}

function openEditorFor(song) {
  ui.openEditor(song);
}

function openEditorPicker() {
  ui.goLibrary();
  ui.showToast(i18n.t('openInEditor'));
}

window.addEventListener('DOMContentLoaded', init);
window.__ishema = {
  game, library, audio, ui, render, i18n, input, editor, analyzer,
  getSettings: () => settings,
  startGame: handleStartGame
};
