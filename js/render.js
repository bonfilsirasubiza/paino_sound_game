import { C } from './tokens.js';
import { withAlpha } from './contrast.js';
import * as particles from './particles.js';
import { CONFIG } from './config.js';
import { UI } from './ui-config.js';
import * as i18n from './i18n.js';

// Portrait stage: logical drawing space is always UI.stage (430x860). The canvas
// is scaled to fit the window height and centred; the leftover side area shows a
// blurred, dimmed backdrop (section A).
const STAGE_W = UI.stage.width;
const STAGE_H = UI.stage.height;
let stageCss = { x: 0, y: 0, w: STAGE_W, h: STAGE_H, scale: 1 };
let photoImg = null, photoTried = false;

const LANE_COLORS = [C.hex22c55e, C.hexef4444, C.hexf59e0b, C.hex3b82f6, C.hexa855f7];
const LANE_GLOW = [C.hex4ade80, C.hexf87171, C.hexfbbf24, C.hex60a5fa, C.hexc084fc];

let canvas, ctx;
let dpr = Math.max(1, window.devicePixelRatio || 1);
let W = STAGE_W, H = STAGE_H;
let safeTop = 0, safeBottom = 0;
let resizeHandler = null, orientationHandler = null;
let theme = 'neon';
let leftHanded = false;
let laneCount = 4; // 'tiles' = 4 lanes (default), 'guitar' = 5
let beams = [];
let boardStyle = 'classic';
let lastDt = 0.016;
let scoreShown = 0;
let qualityLevel = 'high';

export function setQuality(q) {
  qualityLevel = q === 'performance' || q === 'balanced' ? q : 'high';
}

// Background scenery drawn behind the lanes: a transparent online SVG first
// (PD treble clef, CORS-enabled), then the bundled photo, then a procedural
// silhouette — the board always renders even fully offline.
let boardImg = null;
let boardImgTried = false;

function ensureBoardImg() {
  if (boardImgTried) return;
  boardImgTried = true;
  if (typeof Image === 'undefined') return;
  const tryLoad = (src, cross) => new Promise((resolve) => {
    try {
      const img = new Image();
      if (cross) img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img && img.width ? img : null);
      img.onerror = () => resolve(null);
      img.src = src;
    } catch (e) { resolve(null); }
  });
  (async () => {
    // 1) local transparent board art (offline, primary)
    const local = CONFIG && CONFIG.boardBgImage;
    if (local) {
      const img = await tryLoad(local, false);
      if (img) { boardImg = img; return; }
    }
    // 2) old bundled photo fallback
    const old = CONFIG && CONFIG.boardBgImageOld;
    if (old) {
      const img = await tryLoad(old, false);
      if (img) { boardImg = img; return; }
    }
    // 3) faint online SVG accent (optional; never required)
    const web = CONFIG && CONFIG.boardBgImageWeb;
    if (web && (CONFIG.allowBoardBgNetwork !== false)) {
      const img = await tryLoad(web, true);
      if (img) { boardImg = img; return; }
    }
    boardImg = null;
  })();
}

// Board photo chosen in Settings → Board photo. It is shown inside the lane
// board while playing. Pass null to go back to the bundled default image.
export function setBoardPhoto(src) {
  if (!src) {
    boardImg = null;
    boardImgTried = false;
    photoImg = null;
    photoTried = false;
    ensureBoardImg();
    ensurePhotoImg();
    return;
  }
  if (typeof Image === 'undefined') return;
  try {
    const img = new Image();
    img.onload = () => { if (img.width) boardImg = img; };
    img.onerror = () => {};
    img.src = src;
  } catch (e) { /* keep the current image */ }
}

// The dimmed photo of a person behind the grid (section B).
function ensurePhotoImg() {
  if (photoTried) return;
  photoTried = true;
  if (typeof Image === 'undefined') return;
  const src = (CONFIG && CONFIG.boardBgImageOld) || 'assets/bg/person.jpg';
  try {
    const img = new Image();
    img.onload = () => { if (img.width) photoImg = img; };
    img.onerror = () => { photoImg = null; };
    img.src = src;
  } catch (e) { photoImg = null; }
}


export function init(c) {
  canvas = c;
  ctx = canvas.getContext('2d', { alpha: true });
  resizeHandler = resize;
  orientationHandler = () => setTimeout(resize, 200);
  resize();
  window.addEventListener('resize', resizeHandler);
  window.addEventListener('orientationchange', orientationHandler);
  initBeams();
  ensureBoardImg();
  ensurePhotoImg();
}

// Remove window listeners on unmount / page shutdown.
export function destroy() {
  if (resizeHandler) window.removeEventListener('resize', resizeHandler);
  if (orientationHandler) window.removeEventListener('orientationchange', orientationHandler);
  resizeHandler = null;
  orientationHandler = null;
  stopNeonVideo();
}

export function getCanvas() { return canvas; }

// Layout the portrait neon stage. On phones it fills the viewport (full height,
// safe areas kept). On desktop/tablet it is a centred portrait board.
function resize() {
  dpr = Math.max(1, window.devicePixelRatio || 1);
  const winW = window.innerWidth;
  const winH = window.innerHeight;
  const fill = winW <= 600 && winH >= winW * 1.18;
  let scale, w, h;
  if (fill) {
    W = STAGE_W;
    H = STAGE_W * (winH / winW);
    scale = winW / STAGE_W;
    w = winW; h = winH;
  } else {
    scale = Math.min(winW / STAGE_W, winH / STAGE_H);
    W = STAGE_W; H = STAGE_H;
    w = STAGE_W * scale; h = STAGE_H * scale;
  }
  stageCss = { x: (winW - w) / 2, y: (winH - h) / 2, w, h, scale };
  canvas.width = Math.floor(winW * dpr);
  canvas.height = Math.floor(winH * dpr);
  canvas.style.width = winW + 'px';
  canvas.style.height = winH + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    const cs = getComputedStyle(root);
    const sat = parseFloat(cs.getPropertyValue('--sat')) || 0;
    const sab = parseFloat(cs.getPropertyValue('--sab')) || 0;
    safeTop = fill ? sat / scale : 0;
    safeBottom = fill ? sab / scale : 0;
    root.style.setProperty('--stage-top', Math.round(stageCss.y) + 'px');
    root.style.setProperty('--stage-right', Math.round(winW - stageCss.x - stageCss.w) + 'px');
    root.style.setProperty('--stage-left', Math.round(stageCss.x) + 'px');
    root.style.setProperty('--stage-bottom', Math.round(winH - stageCss.y - stageCss.h) + 'px');
    root.style.setProperty('--stage-width', Math.round(stageCss.w) + 'px');
    root.style.setProperty('--stage-height', Math.round(stageCss.h) + 'px');
    // DOM pause button sits in the lower control row of the board.
    const px = stageCss.x + (W * 0.69) * scale;
    const py = stageCss.y + (H - safeBottom - 58) * scale;
    root.style.setProperty('--neon-pause-left', Math.round(px) + 'px');
    root.style.setProperty('--neon-pause-top', Math.round(py) + 'px');
    root.style.setProperty('--neon-pause-size', Math.max(48, Math.min(56, Math.round(50 * scale))) + 'px');
  }
}

// Active tile rectangle in stage pixels, refreshed on every drawn frame.
// Touch input uses it to accept only touches on the moving tile.
let activeTileRect = null;

// Map CSS client pixels (touch/mouse) into the logical 430x860 stage.
function clientToStage(x, y) {
  return {
    x: (x - stageCss.x) / stageCss.scale,
    y: (y - stageCss.y) / stageCss.scale
  };
}

// Touch hit test: returns the lane only when the touch lands on the moving
// tile (with a small finger margin). Anything else returns -1 and is ignored.
export function getActiveTileRect() { return activeTileRect; }

export function laneFromPoint(clientX, clientY) {
  if (!activeTileRect) return -1;
  const p = clientToStage(clientX, clientY);
  const r = activeTileRect;
  if (p.x < r.left || p.x > r.right || p.y < r.top || p.y > r.bottom) return -1;
  return r.lane;
}

function applyStageTransform() {
  ctx.setTransform(dpr * stageCss.scale, 0, 0, dpr * stageCss.scale,
    dpr * stageCss.x, dpr * stageCss.y);
}

export function setTheme(t) {
  theme = THEMES[t] ? t : 'neon';
  if (typeof document !== 'undefined') {
    document.body.classList.toggle('theme-rwanda', theme === 'rwanda');
  }
}
export function setLeftHanded(v) { leftHanded = v; }
export function getTheme() { return theme; }
export function setLanes() { laneCount = 4; }
export function getLanes() { return laneCount; }
export function setBoardStyle() { boardStyle = 'neon'; }
export function getBoardStyle() { return boardStyle; }

function initBeams() {
  beams = [];
  const n = 7;
  for (let i = 0; i < n; i++) {
    beams.push({
      x: Math.random(),
      angle: (i / n) * Math.PI * 0.7 + 0.15,
      width: 0.03 + Math.random() * 0.05,
      speed: 0.1 + Math.random() * 0.2,
      hue: Math.random()
    });
  }
}

// Board color modes (Settings → Color mode).
const THEMES = {
  neon:   { tileA: C.hex3b82f6, tileB: C.hexec4899, accent: C.hex06b6d4, accent2: C.hexa855f7, stageA: C.hex0b1020, stageB: C.hex050608, hue: 190, divider: '150,220,255', horizon: '6,182,212',   bodyTop: 'rgba(6,182,212,0.10)',  bodyBot: 'rgba(168,85,247,0.12)' },
  rwanda: { tileA: C.hex00a2e8, tileB: C.hex00a650, accent: C.hex00a650, accent2: C.hexf9e300, stageA: C.hex031a4d, stageB: C.hex02060f, hue: 150, divider: '249,227,0',   horizon: '249,227,0',   bodyTop: 'rgba(0,35,149,0.20)',   bodyBot: 'rgba(0,166,80,0.14)' },
  ocean:  { tileA: C.hex38bdf8, tileB: C.hex2dd4bf, accent: C.hex0ea5e9, accent2: C.hex2dd4bf, stageA: C.hex04263a, stageB: C.hex010a14, hue: 200, divider: '125,211,252', horizon: '14,165,233',  bodyTop: 'rgba(14,165,233,0.12)', bodyBot: 'rgba(45,212,191,0.10)' },
  sunset: { tileA: C.hexf97316, tileB: C.hexec4899, accent: C.hexf97316, accent2: C.hexec4899, stageA: C.hex2b0f1a, stageB: C.hex0d0509, hue: 25,  divider: '253,186,116', horizon: '249,115,22',  bodyTop: 'rgba(249,115,22,0.12)', bodyBot: 'rgba(236,72,153,0.10)' },
  violet: { tileA: C.hex6366f1, tileB: C.hexd946ef, accent: C.hexa855f7, accent2: C.hex6366f1, stageA: C.hex1a0f2e, stageB: C.hex070312, hue: 270, divider: '216,180,254', horizon: '168,85,247',  bodyTop: 'rgba(168,85,247,0.12)', bodyBot: 'rgba(99,102,241,0.10)' }
};
export const THEME_IDS = Object.keys(THEMES);

const ACCENT = {}, STAGE_A = {}, STAGE_B = {};
for (const id of THEME_IDS) {
  ACCENT[id] = THEMES[id].accent;
  STAGE_A[id] = THEMES[id].stageA;
  STAGE_B[id] = THEMES[id].stageB;
}
function themePulse() { return THEMES[theme] || THEMES.neon; }

// Board background colour override (Settings → Board background).
// 'default' uses the colour-mode stage gradient; 'white' and 'darkblue'
// replace it with a flat, high-contrast background.
let boardBg = 'default';
const BOARD_BG = {
  white:    { a: C.hexf6f8ff, b: C.hexe6ecfb, ink: C.hex101828, divider: '40,60,110', horizon: '90,120,200', bodyTop: 'rgba(30,50,110,0.10)', bodyBot: 'rgba(60,90,180,0.14)' },
  darkblue: { a: C.hex07204f, b: C.hex02081c, ink: C.hexeaf2ff, divider: '150,190,255', horizon: '90,150,255', bodyTop: 'rgba(40,90,200,0.14)', bodyBot: 'rgba(20,50,140,0.18)' }
};
export function setBoardBg(mode) {
  boardBg = BOARD_BG[mode] ? mode : 'default';
}

// Phone/touch mode: draws visible tap pads below the hit line so players know
// where to touch (input maps touches to lanes by x-position on the canvas).
let touchMode = false;
export function setTouchMode(on) { touchMode = !!on; }

// Keyboard labels shown under the hit line on computers (one per lane).
let keyLabels = null;
export function setKeyLabels(labels) {
  keyLabels = Array.isArray(labels) ? labels.slice() : null;
}

// Uploaded video plays behind the board. It has no sound of its own: the
// decoded audio track drives the music and the audio clock. The video element
// is kept in sync with the song clock every frame.
let neonVideo = null;
let neonVideoUrl = null;
let neonVideoSongId = null;

function stopNeonVideo() {
  if (neonVideo) {
    try { neonVideo.pause(); } catch (e) {}
    try { neonVideo.removeAttribute('src'); neonVideo.load(); } catch (e) {}
    try { neonVideo.remove(); } catch (e) {}
  }
  if (neonVideoUrl) {
    try { URL.revokeObjectURL(neonVideoUrl); } catch (e) {}
  }
  neonVideo = null;
  neonVideoUrl = null;
  neonVideoSongId = null;
}

function ensureNeonVideo(song) {
  if (!song || !song.videoBlob || typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) {
    if (neonVideo) stopNeonVideo();
    return;
  }
  if (neonVideo && neonVideoSongId === song.id) return;
  stopNeonVideo();
  try {
    const blob = (typeof Blob !== 'undefined' && song.videoBlob instanceof Blob)
      ? song.videoBlob
      : new Blob([song.videoBlob], { type: song.videoMime || 'video/mp4' });
    const url = URL.createObjectURL(blob);
    const el = document.createElement('video');
    el.muted = true;
    el.defaultMuted = true;
    el.playsInline = true;
    el.setAttribute('playsinline', '');
    el.setAttribute('muted', '');
    el.preload = 'auto';
    el.src = url;
    el.style.cssText = 'position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none;';
    document.body.appendChild(el);
    neonVideo = el;
    neonVideoUrl = url;
    neonVideoSongId = song.id;
  } catch (e) {
    stopNeonVideo();
  }
}

function syncNeonVideo(s) {
  if (!neonVideo) return;
  const active = !!(s && (s.phase === 'playing' || s.phase === 'countdown' || s.phase === 'paused'));
  if (!active || s.phase === 'paused') {
    if (!neonVideo.paused) { try { neonVideo.pause(); } catch (e) {} }
    return;
  }
  const t = Number.isFinite(s.songTime) ? s.songTime : 0;
  if (t < 0) {
    if (neonVideo.readyState >= 1 && neonVideo.currentTime > 0.05) {
      try { neonVideo.currentTime = 0; } catch (e) {}
    }
    if (!neonVideo.paused) { try { neonVideo.pause(); } catch (e) {} }
    return;
  }
  const dur = Number.isFinite(neonVideo.duration) && neonVideo.duration > 0 ? neonVideo.duration : Infinity;
  const target = Math.max(0, Math.min(Math.max(0, dur - 0.05), t));
  if (neonVideo.readyState >= 1 && Math.abs(neonVideo.currentTime - target) > 0.3) {
    try { neonVideo.currentTime = target; } catch (e) {}
  }
  if (neonVideo.paused) {
    const p = neonVideo.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  }
}
function stageColors(e) {
  if (boardBg === 'default') return { a: STAGE_A[e], b: STAGE_B[e], ink: null };
  return { a: BOARD_BG[boardBg].a, b: BOARD_BG[boardBg].b, ink: BOARD_BG[boardBg].ink };
}
function boardTheme() {
  if (boardBg === 'default') return themePulse();
  const c = BOARD_BG[boardBg];
  return Object.assign({}, themePulse(), {
    divider: c.divider, horizon: c.horizon, bodyTop: c.bodyTop, bodyBot: c.bodyBot
  });
}

function geom() {
  // Four equal straight columns fill the portrait stage. The board runs from
  // just below the HUD to a hit line close to the bottom, so tiles get the
  // longest possible path on phones and on desktop. A compact control row
  // (pads, pause button, STAR pill) sits under the hit line.
  // The path fills the whole stage: no HUD block above it and only the hit
  // line below it, so tiles travel the longest possible distance.
  const hitLineY = H - safeBottom - Math.max(34, H * 0.052);
  const boardTop = safeTop;
  const halfAtHit = W / 2;
  return {
    W, H, hitLineY, horizonY: boardTop, boardTop, halfAtHit, halfAtHorizon: halfAtHit,
    centerX: W / 2, laneW: W / laneCount, safeTop, safeBottom
  };
}

// Extra travel past the hit line (as a fraction of the travel time) until the
// tile has fully left the bottom of the stage. The engine uses this so a tile
// leaves the screen exactly when the next tile is allowed to start.
export function exitFraction() {
  const g = geom();
  const denom = g.hitLineY - g.boardTop;
  if (!(denom > 0)) return 0.12;
  return Math.max(0.02, (g.H - g.hitLineY) / denom);
}

export const TRAVEL_BASE = { easy: 2.6, normal: 2.2, hard: 1.9, expert: 1.6 };

// Seconds a tile takes to travel from the top of the board to the hit line.
// Speed 1..5 (default 2) scales travel 1.3x slower .. 1.3x faster.
export function travelTimeFor(diff, noteSpeed) {
  const base = TRAVEL_BASE[diff] || TRAVEL_BASE.normal;
  const f = Math.pow(1.3, (3 - (noteSpeed || 2)) / 2);
  return base * f;
}

function scrollPxPerSec(s) {
  return (s && s.settings && s.settings.scrollSpeed) || UI.scroll.pxPerSec;
}

function spawnAheadTime(s) {
  // Tiles fall at a constant reference speed: the time a tile is on screen is
  // simply the distance to the hit line divided by that speed (section H).
  const g = geom();
  return Math.max(0.5, g.hitLineY / scrollPxPerSec(s));
}

export function tileSpawnAhead(s) { return spawnAheadTime(s); }

export function tileRemovalTime(s) {
  const g = geom();
  const px = scrollPxPerSec(s);
  return Math.min(0.22, Math.max(0.12, (UI.tile.heightPct * g.H) / px));
}

export function tileCycleGap(s) {
  return tileSpawnAhead(s) + tileRemovalTime(s) + 0.04;
}

// Returns the normalised travel position 0..1 (0 = spawn at top, 1 = hit line).
function scaleAt(delta, spawnAhead) {
  let p = 1 - delta / spawnAhead;
  if (p < -0.15) p = -0.15;
  if (p > 1.15) p = 1.15;
  return p;
}

function laneNorm(lane) {
  let l = lane;
  if (leftHanded) l = laneCount - 1 - lane;
  return -1 + (2 * l + 1) / laneCount;
}

export function laneFromX(x) {
  const lx = clientToStage(x, 0).x;
  if (lx < 0 || lx >= W) return -1;
  let lane = Math.floor(lx / (W / laneCount));
  if (leftHanded) lane = laneCount - 1 - lane;
  return Math.max(0, Math.min(laneCount - 1, lane));
}

// ===========================================================================
// NEON 4-LANE BOARD (reference look)
// Deep navy/purple stage, pink/purple/cyan/blue neon, glossy rounded tile with
// white border and dot, light trails, glowing hit line and note pads, beat
// equalizer and waves, floating notes, dimmed artist photo behind the lanes.
// ===========================================================================
const NEON_TOP = [C.hexff5fa8, C.hexd946ef, C.hex168bff, C.hex22d3ee];
const NEON_BOTTOM = [C.hexff2dce, C.hex8b5cf6, C.hex0755e8, C.hex0755e8];
const NEON_EDGE = [C.hexff2dce, C.hexa855f7, C.hex168bff, C.hex22d3ee];
const NEON_FLOAT_NOTES = [
  { x: 0.09, y: 0.30, r: 19, g: '\u266A', c: 0, sp: 0.010 },
  { x: 0.91, y: 0.25, r: 24, g: '\u266B', c: 3, sp: 0.013 },
  { x: 0.86, y: 0.38, r: 17, g: '\u266A', c: 2, sp: 0.011 },
  { x: 0.13, y: 0.57, r: 15, g: '\u266B', c: 1, sp: 0.009 },
  { x: 0.88, y: 0.72, r: 20, g: '\u266A', c: 2, sp: 0.012 },
  { x: 0.10, y: 0.80, r: 22, g: '\u266A', c: 0, sp: 0.008 }
];

function neonBeatInfo(s) {
  const beat = (s && s.engine && s.engine.beatDuration) || 0.5;
  const t = (s && Number.isFinite(s.songTime)) ? s.songTime : 0;
  const beats = t / beat;
  const phase = ((beats % 1) + 1) % 1;
  return { beat, beats, phase, pulse: Math.pow(1 - phase, 2.2) };
}

function starPath(c, cx, cy, outer, inner) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? inner : outer;
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
  }
  c.closePath();
}

function neonLaneCenter(g, lane) {
  const disp = leftHanded ? laneCount - 1 - lane : lane;
  return (disp + 0.5) * g.laneW;
}

function padCenter(g, lane) {
  return {
    x: neonLaneCenter(g, lane),
    y: g.hitLineY + Math.min(20, g.laneW * 0.19)
  };
}

// Endless top-to-bottom marquee helper: 0..1 with smooth wrap.
function wrap01(v) {
  return ((v % 1) + 1) % 1;
}

// Tile height follows beat spacing: close beats (fast songs) get short tiles,
// wider gaps (slow songs) get taller tiles. Long hold tiles add one beat of
// height and are capped so they stay readable on the board.
function neonTileHeight(g, eng, tile) {
  const boardH = g.hitLineY - g.boardTop;
  const beat = (eng && eng.beatDuration) || (tile && tile.beatDuration) || 0.5;
  const beatPx = boardH * Math.min(1.15, beat);
  const tapH = Math.min(boardH * 0.30, g.laneW * 1.9, Math.max(boardH * 0.13, beatPx * 0.46));
  const height = tile && tile.hold
    ? Math.min(boardH * 0.58, tapH + beatPx * 0.55)
    : tapH;
  return { tapH, height, boardH, beatPx };
}

function neonAnim(s, dt) {
  if (!s || s.phase === 'paused') return 0;
  return dt;
}

function drawNeonBackdrop(g, s, reduce) {
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, C.hex150b2e);
  bg.addColorStop(0.45, C.hex0b0620);
  bg.addColorStop(1, C.hex05030c);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // uploaded video: cover-fit behind the lanes, dimmed so tiles stay readable
  const vid = (s && neonVideo && neonVideo.readyState >= 2 && neonVideo.videoWidth) ? neonVideo : null;
  if (vid) {
    const sc = Math.max(W / vid.videoWidth, H / vid.videoHeight);
    const vw = vid.videoWidth * sc, vh = vid.videoHeight * sc;
    ctx.save();
    ctx.globalAlpha = 0.86;
    ctx.drawImage(vid, (W - vw) / 2, (H - vh) / 2, vw, vh);
    ctx.restore();
    const wash = ctx.createLinearGradient(0, 0, 0, H);
    wash.addColorStop(0, 'rgba(5,3,18,0.38)');
    wash.addColorStop(0.5, 'rgba(5,3,18,0.26)');
    wash.addColorStop(1, 'rgba(5,3,18,0.50)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, W, H);
  }

  // pink / purple / blue neon glows
  const glows = [
    [W * 0.15, H * 0.26, W * 0.75, 'rgba(255,45,206,0.24)'],
    [W * 0.88, H * 0.42, W * 0.85, 'rgba(22,139,255,0.22)'],
    [W * 0.5, H * 0.64, W * 0.95, 'rgba(168,85,247,0.20)'],
    [W * 0.5, H * 0.05, W * 0.9, 'rgba(7,85,232,0.16)']
  ];
  for (const [x, y, r, col] of glows) {
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, col);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);
  }

  // Board photo, drawn inside the lane board where the tiles move. The image
  // is cover-fitted to the board and gets a light wash so tiles stay readable.
  const art = (!vid && boardImg && boardImg.width) ? boardImg : (!vid && photoImg && photoImg.width ? photoImg : null);
  const boardTop = g.boardTop;
  const boardH = Math.max(1, g.hitLineY - g.boardTop);
  if (art) {
    const sc = Math.max(W / art.width, boardH / art.height);
    const iw = art.width * sc, ih = art.height * sc;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, boardTop, W, boardH);
    ctx.clip();
    ctx.globalAlpha = 0.72;
    ctx.drawImage(art, (W - iw) / 2, boardTop + (boardH - ih) / 2, iw, ih);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(12,6,40,0.38)';
    ctx.fillRect(0, boardTop, W, boardH);
    const fade = ctx.createLinearGradient(0, boardTop, 0, g.hitLineY);
    fade.addColorStop(0, 'rgba(8,4,30,0.55)');
    fade.addColorStop(0.25, 'rgba(8,4,30,0.05)');
    fade.addColorStop(0.75, 'rgba(8,4,30,0.08)');
    fade.addColorStop(1, 'rgba(8,4,30,0.62)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, boardTop, W, boardH);
    ctx.restore();
  }

  // equal lane columns (slightly different shade so the 4 lanes read clearly)
  for (let i = 0; i < laneCount; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(10,6,38,0.26)' : 'rgba(20,10,62,0.18)';
    ctx.fillRect(i * g.laneW, 0, g.laneW, H);
  }
}

function drawNeonEqualizer(g, s, reduce) {
  const info = neonBeatInfo(s);
  const baseY = g.safeTop + Math.max(112, H * 0.126);
  const maxH = 34;
  const n = 14;
  const bw = 5, gap = 3;
  const groupW = n * bw + (n - 1) * gap;
  const step = reduce ? 0 : info.beats * 1.15;
  ctx.save();
  for (let side = 0; side < 2; side++) {
    const x0 = side === 0 ? 10 : W - 10 - groupW;
    const col = side === 0 ? C.hexff2dce : C.hex22d3ee;
    for (let i = 0; i < n; i++) {
      const energy = 0.28 + 0.72 * Math.abs(Math.sin(i * 0.83 + side * 1.7 + step + 0.4));
      const kick = 0.55 + 0.45 * info.pulse;
      const h = Math.max(5, maxH * energy * kick);
      const x = x0 + i * (bw + gap);
      const y = baseY - h;
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.55 + 0.4 * (h / maxH);
      if (!reduce) { ctx.shadowBlur = 10; ctx.shadowColor = col; }
      roundRect(ctx, x, y, bw, h, 2);
      ctx.fill();
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = C.hexffffff;
      roundRect(ctx, x + 1, y + 1, bw - 2, Math.min(3, h * 0.3), 1);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawNeonWave(c, yBase, amp, freq, phase, width, color, alpha, fill) {
  ctx.save();
  ctx.beginPath();
  const steps = 32;
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * width;
    const y = yBase + Math.sin((i / steps) * freq + phase) * amp + Math.sin((i / steps) * freq * 2.3 + phase * 1.7) * amp * 0.35;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  if (fill) {
    ctx.lineTo(width, yBase + amp * 3 + 40);
    ctx.lineTo(0, yBase + amp * 3 + 40);
    ctx.closePath();
    ctx.shadowBlur = 0;
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    ctx.fill();
  } else {
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

function drawNeonTopWaves(g, s, reduce) {
  const info = neonBeatInfo(s);
  // Waves stream from the top of the band to the bottom, endlessly. Their
  // speed is tied to beats (so faster songs move faster) and their glow and
  // thickness pulse on every beat.
  const bandTop = g.safeTop + Math.max(84, H * 0.096);
  const bandBottom = g.boardTop + Math.max(16, H * 0.022);
  const bandH = Math.max(18, bandBottom - bandTop);
  const pulse = reduce ? 0 : info.pulse;
  const grad = ctx.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, C.hexff2dce);
  grad.addColorStop(0.38, C.hexa855f7);
  grad.addColorStop(0.72, C.hex168bff);
  grad.addColorStop(1, C.hex22d3ee);
  const shadowCols = [C.hexff2dce, C.hexa855f7, C.hex22d3ee];
  ctx.save();
  ctx.lineCap = 'round';
  const layers = 3;
  for (let k = 0; k < layers; k++) {
    const q = reduce ? 0.25 + k * 0.25 : wrap01(info.beats * 0.5 + k / layers + 0.08);
    const yBase = bandTop + q * bandH;
    const edge = reduce ? 1 : Math.min(1, Math.sin(Math.PI * q) * 2.4);
    const amp = (5 + 4 * pulse) * (0.55 + 0.45 * edge);
    const phase = (reduce ? 0.4 : info.beats * Math.PI * 0.55) + k * 1.35;
    ctx.globalAlpha = (0.30 + 0.55 * (reduce ? 0.4 : info.pulse)) * edge;
    ctx.strokeStyle = grad;
    ctx.lineWidth = 2.4 + pulse * 1.4;
    if (!reduce) { ctx.shadowBlur = 10 + 16 * pulse; ctx.shadowColor = shadowCols[k]; }
    ctx.beginPath();
    for (let i = 0; i <= 36; i++) {
      const x = (i / 36) * W;
      const yy = yBase + Math.sin((i / 36) * Math.PI * 2.2 + phase) * amp + Math.sin((i / 36) * Math.PI * 5.1 + phase * 1.6) * amp * 0.32;
      if (i === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
    if (k === 0) {
      ctx.shadowBlur = 0;
      ctx.globalAlpha *= 0.7;
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  // bright dot that rides the front wave on every beat
  const qd = reduce ? 0.5 : wrap01(info.beats * 0.5 + 0.08);
  const yd = bandTop + qd * bandH;
  const edgeD = reduce ? 1 : Math.min(1, Math.sin(Math.PI * qd) * 2.4);
  const bx = (reduce ? 0.32 : wrap01(info.beats * 0.25 + 0.15)) * W;
  const phD = reduce ? 0.4 : info.beats * Math.PI * 0.55;
  const ampD = 5 + 4 * pulse;
  const by = yd + Math.sin((bx / W) * Math.PI * 2.2 + phD) * ampD + Math.sin((bx / W) * Math.PI * 5.1 + phD * 1.6) * ampD * 0.32;
  ctx.globalAlpha = edgeD;
  ctx.fillStyle = C.hexffffff;
  if (!reduce) { ctx.shadowBlur = 12 + 12 * pulse; ctx.shadowColor = C.hexff2dce; }
  ctx.beginPath();
  ctx.arc(bx, by, 3.4 + (reduce ? 0 : pulse * 1.2), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawNeonBottomWaves(g, s, reduce) {
  const info = neonBeatInfo(s);
  const base = H - g.safeBottom;
  const pulse = reduce ? 0 : info.pulse;
  // The bottom strip is below the hit line; waves wrap inside it so they never
  // cover tiles, and they scroll from the strip top to the bottom.
  const stripH = Math.max(44, Math.min(76, (base - g.hitLineY) * 0.62));
  const bandTop = base - stripH;
  const bandH = stripH + 10;
  const cols = [C.hexff2dce, C.hex38bdf8, C.hex22d3ee];
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, bandTop - 8, W, stripH + 18);
  ctx.clip();
  const layers = 3;
  for (let k = 0; k < layers; k++) {
    const q = reduce ? 0.25 + k * 0.25 : wrap01(info.beats * 0.5 + k / layers + 0.05);
    const yBase = bandTop + q * bandH;
    const edge = reduce ? 1 : Math.min(1, Math.sin(Math.PI * q) * 2.2);
    const amp = 5 + 3 * pulse;
    const phase = (reduce ? 0.3 : info.beats * Math.PI * 0.9 * (k % 2 ? -1 : 1)) + k * 1.3 + 0.4;
    drawNeonWave(ctx, yBase, amp, Math.PI * 1.8, phase, W, cols[k], (0.06 + 0.05 * edge) * (0.5 + 0.5 * edge), true);
    ctx.shadowBlur = reduce ? 0 : 10 + 14 * pulse;
    ctx.shadowColor = cols[k];
    drawNeonWave(ctx, yBase, amp, Math.PI * 1.8, phase, W, cols[k], (0.40 + 0.45 * pulse) * edge, false);
  }
  ctx.restore();
}

function drawNeonFloatNotes(g, s, reduce) {
  const info = neonBeatInfo(s);
  const top = g.safeTop + Math.max(54, H * 0.07);
  const bottom = g.hitLineY - 22;
  const span = Math.max(40, bottom - top);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const n of NEON_FLOAT_NOTES) {
    // q grows with beats: notes always travel top -> bottom, faster on fast
    // songs, and wrap with a fade so the loop is seamless.
    const speed = 0.11 + n.sp * 5.2;
    const q = reduce ? n.y : wrap01(n.y + info.beats * speed);
    const edge = reduce ? 1 : Math.min(1, Math.sin(Math.PI * q) * 2.4);
    const y = top + q * span;
    const x = n.x * W + Math.sin(info.beats * Math.PI * 0.5 + n.y * 9) * 5;
    const pulse = reduce ? 0 : info.pulse;
    ctx.globalAlpha = (0.34 + 0.34 * pulse) * edge;
    ctx.fillStyle = NEON_EDGE[n.c];
    if (!reduce) { ctx.shadowBlur = 8 + 14 * pulse; ctx.shadowColor = NEON_EDGE[n.c]; }
    else ctx.shadowBlur = 0;
    const size = n.r * (1 + pulse * 0.10);
    ctx.font = '700 ' + size.toFixed(1) + 'px "Outfit", system-ui, sans-serif';
    ctx.fillText(n.g, x, y);
  }
  ctx.restore();
}

function drawNeonLanes(g, s, reduce, info) {
  // lane press glow
  if (s) {
    for (let i = 0; i < laneCount; i++) {
      const f = s.laneFlash[i] || 0;
      if (f <= 0.01) continue;
      const disp = leftHanded ? laneCount - 1 - i : i;
      const x = disp * g.laneW;
      const gr = ctx.createLinearGradient(0, g.boardTop, 0, g.hitLineY);
      gr.addColorStop(0, hexA(NEON_EDGE[i], 0));
      gr.addColorStop(1, hexA(NEON_EDGE[i], 0.30 * f));
      ctx.fillStyle = gr;
      ctx.fillRect(x, g.boardTop, g.laneW, g.hitLineY - g.boardTop);
    }
  }
  // four equal-width lanes, full height; dividers glow pink -> purple -> blue -> cyan
  ctx.save();
  for (let i = 0; i <= laneCount; i++) {
    const x = Math.max(1.5, Math.min(W - 1.5, i * g.laneW));
    const col = i === 0 ? C.hexff2dce : i === laneCount ? C.hex22d3ee : NEON_EDGE[i % NEON_EDGE.length];
    const lg = ctx.createLinearGradient(0, 0, 0, H);
    lg.addColorStop(0, hexA(col, 0.15));
    lg.addColorStop(0.35, hexA(col, 0.62));
    lg.addColorStop(0.8, hexA(col, 0.8));
    lg.addColorStop(1, hexA(col, 0.25));
    ctx.strokeStyle = lg;
    ctx.lineWidth = i === 0 || i === laneCount ? 2.5 : 2;
    if (!reduce) { ctx.shadowBlur = 12; ctx.shadowColor = col; }
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.30)';
    ctx.lineWidth = 0.8;
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  // subtle beat pulse at the board edge
  if (!reduce && info) {
    ctx.globalAlpha = 0.08 + info.pulse * 0.08;
    ctx.fillStyle = C.hexa855f7;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  // marquee: lane lights stream top -> bottom; speed and glow follow the beat
  if (info && !reduce) {
    const beats = info.beats;
    const pulse = info.pulse;
    ctx.save();
    ctx.lineCap = 'round';
    const ySpan = H + 160;
    for (let i = 0; i <= laneCount; i++) {
      const lx = Math.max(1.5, Math.min(W - 1.5, i * g.laneW));
      const col = i === 0 ? C.hexff2dce : i === laneCount ? C.hex22d3ee : NEON_EDGE[i % NEON_EDGE.length];
      for (let k = 0; k < 2; k++) {
        const q = wrap01(beats * 0.5 + i * 0.13 + k * 0.5);
        const y = -80 + q * ySpan;
        const edge = Math.min(1, Math.sin(Math.PI * q) * 2.2) * (0.55 + 0.45 * pulse);
        if (edge <= 0.01) continue;
        const len = 96 + 34 * pulse;
        const lg = ctx.createLinearGradient(0, y - len, 0, y);
        lg.addColorStop(0, hexA(col, 0));
        lg.addColorStop(1, hexA(col, 0.85 * edge));
        ctx.strokeStyle = lg;
        ctx.lineWidth = 2.6 + pulse;
        ctx.shadowBlur = 8 + 12 * pulse;
        ctx.shadowColor = col;
        ctx.globalAlpha = Math.min(1, edge + 0.1);
        ctx.beginPath();
        ctx.moveTo(lx, y - len);
        ctx.lineTo(lx, y);
        ctx.stroke();
        ctx.fillStyle = C.hexffffff;
        ctx.beginPath();
        ctx.arc(lx, y, 1.8 + 1.4 * pulse, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // small falling lights down the middle of each lane
    for (let lane = 0; lane < laneCount; lane++) {
      const lx = neonLaneCenter(g, lane);
      const col = NEON_EDGE[lane];
      for (let k = 0; k < 2; k++) {
        const q = wrap01(beats * 0.5 + lane * 0.27 + k * 0.5 + 0.19);
        const y = -30 + q * (H + 60);
        const edge = Math.min(1, Math.sin(Math.PI * q) * 2.2);
        ctx.globalAlpha = (0.25 + 0.5 * pulse) * edge;
        ctx.fillStyle = C.hexffffff;
        ctx.shadowBlur = 8 + 12 * pulse;
        ctx.shadowColor = col;
        ctx.beginPath();
        ctx.arc(lx + Math.sin(beats * Math.PI + lane) * 7, y, 1.6 + pulse * 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawNeonTile(g, s, reduce, info) {
  const eng = s && s.engine;
  activeTileRect = null;
  if (!eng) return;
  const tiles = eng.live && eng.live.length ? eng.live : (eng.active ? [eng.active] : []);
  for (const tile of tiles) drawOneNeonTile(g, s, reduce, info, tile, eng);
}

function drawOneNeonTile(g, s, reduce, info, tile, eng) {
  const t = s.songTime;
  const metrics = neonTileHeight(g, eng, tile);
  const boardH = metrics.boardH;
  const fullH = metrics.height;
  const holding = !!(tile.hold && tile.holding);
  // A tapped tile hides at once; its melt effect is drawn separately for
  // about 200 ms. A missed tile leaves the board at once, and a completed
  // hold tile is finished.
  if (tile.missed) return;
  if (tile.hit && !tile.hold) return;
  if (tile.hold && tile.holdDone) return;
  let th, top, bottom, alpha;
  if (holding) {
    // Held tile stays pinned at the hit line while its tail drains.
    const len = Math.max(0.0001, tile.length || 0.0001);
    const left = Math.max(0, Math.min(1, (tile.endTime - t) / len));
    th = Math.max(6, fullH * left);
    bottom = g.hitLineY;
    top = bottom - th;
    alpha = 1;
  } else {
    const p = eng.tilePosition ? eng.tilePosition(tile, t) : 1 - (tile.targetTime - t) / tile.travelTime;
    const pOut = 1 + (tile.exitFraction != null ? tile.exitFraction : 0.12);
    if (p <= -0.02 || p > pOut + 0.05) return;
    // The tile's bottom travels at a constant speed: p = 0 at the board top,
    // p = 1 on the hit line exactly on the beat. It keeps going after the
    // beat and slides off the bottom of the board out of sight.
    bottom = g.boardTop + p * boardH;
    th = fullH;
    top = bottom - th;
    alpha = p < 0.06 ? Math.max(0, Math.min(1, p / 0.06)) : 1;
    if (alpha <= 0) return;
  }
  const tw = g.laneW - 16;
  const cx = neonLaneCenter(g, tile.lane);
  const x = cx - tw / 2;
  // Hover target: the moving tile with a generous margin for a finger, only
  // while this tile can still be hit (not after a hit, miss or late window).
  // While a long tile is held, its whole lane column stays a hover target so
  // the hold continues while the pointer rests in that lane.
  if (!tile.hit && !tile.missed && !tile.lateClosed && !(tile.hold && tile.holding)) {
    activeTileRect = {
      lane: tile.lane,
      left: x - 16,
      right: x + tw + 16,
      top: top - Math.max(22, th * 0.12),
      bottom: Math.max(0, Math.min(H, bottom + Math.max(26, th * 0.12)))
    };
  } else if (tile.hold && tile.holding) {
    activeTileRect = {
      lane: tile.lane,
      left: cx - g.laneW / 2,
      right: cx + g.laneW / 2,
      top: g.boardTop,
      bottom: H
    };
  }
  const color = NEON_EDGE[tile.lane];
  const topCol = NEON_TOP[tile.lane];
  const botCol = NEON_BOTTOM[tile.lane];
  const pulse = reduce ? 0 : info.pulse;

  ctx.save();
  // Keep the tile and its light trails inside the lanes, from above the board
  // to the bottom of the stage so the tile can slide off out of sight.
  ctx.beginPath();
  ctx.rect(0, g.boardTop - 1, W, H - g.boardTop + 1);
  ctx.clip();
  ctx.globalAlpha = alpha;

  // upward light trails (thin beams + soft wide glow)
  if (!reduce) {
    const trailBase = holding ? fullH : th;
    const trailLen = trailBase * (0.62 + 0.16 * (tile.index % 3)) + 8;
    const beam = ctx.createLinearGradient(0, top - trailLen, 0, top + 2);
    beam.addColorStop(0, hexA(color, 0));
    beam.addColorStop(1, hexA(color, 0.32));
    ctx.fillStyle = beam;
    ctx.fillRect(cx - tw * 0.38, top - trailLen, tw * 0.76, trailLen);
    for (let i = -1; i <= 1; i++) {
      const tx = cx + i * tw * 0.27;
      const len = trailLen * (i === 0 ? 1 : 0.72);
      const lg = ctx.createLinearGradient(0, top - len, 0, top + 3);
      lg.addColorStop(0, hexA(color, 0));
      lg.addColorStop(0.7, hexA(color, 0.45));
      lg.addColorStop(1, hexA(C.hexffffff, 0.8));
      ctx.strokeStyle = lg;
      ctx.lineWidth = i === 0 ? 2.2 : 1.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, top - len);
      ctx.lineTo(tx, top + 3);
      ctx.stroke();
    }
  }

  // 3D glossy rounded tile
  ctx.save();
  const scale = 1 + pulse * 0.018;
  ctx.translate(cx, (top + bottom) / 2);
  ctx.scale(scale, scale);
  ctx.translate(-cx, -(top + bottom) / 2);
  const gr = ctx.createLinearGradient(0, top, 0, bottom);
  gr.addColorStop(0, topCol);
  gr.addColorStop(0.52, color);
  gr.addColorStop(1, botCol);
  if (!reduce) {
    ctx.shadowBlur = 26 + pulse * 12;
    ctx.shadowColor = color;
  }
  const rad = Math.min(22, tw * 0.24, Math.max(2, th * 0.45));
  ctx.fillStyle = gr;
  roundRect(ctx, x, top, tw, th, rad);
  ctx.fill();
  ctx.shadowBlur = 0;

  if (th > 26) {
    // glossy top light + edge depth
    const glossH = Math.min(th * 0.55, 90);
    const gloss = ctx.createLinearGradient(0, top, 0, top + glossH);
    gloss.addColorStop(0, 'rgba(255,255,255,0.46)');
    gloss.addColorStop(0.55, 'rgba(255,255,255,0.10)');
    gloss.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gloss;
    roundRect(ctx, x + 3, top + 3, tw - 6, glossH, Math.min(20, tw * 0.22, glossH * 0.45));
    ctx.fill();
    const deepH = Math.max(6, th * 0.3 - 3);
    const deep = ctx.createLinearGradient(0, bottom - deepH, 0, bottom);
    deep.addColorStop(0, 'rgba(5,3,20,0)');
    deep.addColorStop(1, 'rgba(5,3,20,0.30)');
    ctx.fillStyle = deep;
    roundRect(ctx, x + 3, bottom - deepH - 3, tw - 6, deepH, Math.min(18, tw * 0.2, deepH * 0.45));
    ctx.fill();
  }

  // white borders on the left and right sides only
  if (!reduce) { ctx.shadowBlur = 14; ctx.shadowColor = C.hexffffff; }
  ctx.strokeStyle = C.hexffffff;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  const sideR = Math.min(22, tw * 0.24, Math.max(2, th * 0.45));
  ctx.beginPath();
  ctx.moveTo(x + 1.5, top + sideR);
  ctx.lineTo(x + 1.5, bottom - sideR);
  ctx.moveTo(x + tw - 1.5, top + sideR);
  ctx.lineTo(x + tw - 1.5, bottom - sideR);
  ctx.stroke();
  ctx.shadowBlur = 0;
  if (th > 30) {
    ctx.strokeStyle = hexA(C.hexffffff, 0.34);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 6, top + sideR);
    ctx.lineTo(x + 6, bottom - sideR);
    ctx.moveTo(x + tw - 6, top + sideR);
    ctx.lineTo(x + tw - 6, bottom - sideR);
    ctx.stroke();
  }

  // long hold tile: glowing centre rail, down chevrons and a small HOLD tag
  if (tile.hold && th > metrics.tapH + 12) {
    const coreTop = top + 34;
    const coreBot = bottom - Math.min(metrics.tapH * 0.62, th * 0.3);
    if (coreBot > coreTop + 8) {
      const cg = ctx.createLinearGradient(0, coreTop, 0, coreBot);
      cg.addColorStop(0, 'rgba(255,255,255,0.06)');
      cg.addColorStop(0.55, 'rgba(255,255,255,0.28)');
      cg.addColorStop(1, 'rgba(255,255,255,0.55)');
      ctx.fillStyle = cg;
      roundRect(ctx, cx - tw * 0.09, coreTop, tw * 0.18, coreBot - coreTop, tw * 0.09);
      ctx.fill();
      const marks = Math.max(1, Math.floor((coreBot - coreTop) / 28));
      ctx.strokeStyle = 'rgba(255,255,255,0.82)';
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      for (let i = 0; i < marks; i++) {
        const my = coreTop + (i + 0.5) * (coreBot - coreTop) / marks;
        ctx.beginPath();
        ctx.moveTo(cx - 6, my - 4);
        ctx.lineTo(cx, my + 3);
        ctx.lineTo(cx + 6, my - 4);
        ctx.stroke();
      }
    }
  }
  if (tile.hold && !holding && th >= 62) {
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '800 9px "Outfit", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (!reduce) { ctx.shadowBlur = 8; ctx.shadowColor = C.hexffffff; }
    ctx.fillText('HOLD', cx, top + 34);
    ctx.shadowBlur = 0;
  }

  // small white dot near the top
  if (th > 22) {
    ctx.fillStyle = C.hexffffff;
    if (!reduce) { ctx.shadowBlur = 10; ctx.shadowColor = C.hexffffff; }
    ctx.beginPath();
    ctx.arc(cx, top + Math.min(20, Math.max(9, th * 0.12)), 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();
}

// Melt effect for a correct press: the tile stretches, drips and fades out in
// about 200 ms, then it is hidden. Drawn on top of the board while the clock
// runs, so pausing freezes it too.
function drawNeonMelt(g, s, reduce) {
  const t = s.songTime;
  const MELT = 0.2;
  for (const p of s.judgePops) {
    if (p.rating === 'miss') continue;
    const age = t - p.time;
    if (!(age >= 0 && age < MELT)) continue;
    const k = age / MELT;
    const lane = Math.max(0, Math.min(laneCount - 1, p.lane));
    const tw = g.laneW - 16;
    const cx = neonLaneCenter(g, lane);
    const h = Math.min(g.hitLineY - g.boardTop, Math.max(70, UI.tile.heightPct * g.H));
    const th = h * (1 + k * 0.45);
    const bottom = g.hitLineY + k * 22;
    const top = bottom - th;
    const rad = Math.min(22, tw * 0.24, th * 0.45);
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - k);
    const grad = ctx.createLinearGradient(0, top, 0, bottom);
    grad.addColorStop(0, NEON_TOP[lane]);
    grad.addColorStop(0.52, NEON_EDGE[lane]);
    grad.addColorStop(1, NEON_BOTTOM[lane]);
    if (!reduce) { ctx.shadowBlur = 20; ctx.shadowColor = NEON_EDGE[lane]; }
    ctx.fillStyle = grad;
    roundRect(ctx, cx - tw / 2, top, tw, th, rad);
    ctx.fill();
    ctx.shadowBlur = 0;
    // white side borders only, no bottom line
    ctx.strokeStyle = C.hexffffff;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - tw / 2 + 1.5, top + rad);
    ctx.lineTo(cx - tw / 2 + 1.5, bottom - rad);
    ctx.moveTo(cx + tw / 2 - 1.5, top + rad);
    ctx.lineTo(cx + tw / 2 - 1.5, bottom - rad);
    ctx.stroke();
    // drips falling below the melting tile
    ctx.fillStyle = C.hexffffff;
    for (let i = 0; i < 3; i++) {
      const dx = cx + (i - 1) * tw * 0.28;
      ctx.beginPath();
      ctx.ellipse(dx, bottom + k * (22 + i * 10), 3.2, 5 + k * 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// Short judge text: "Perfect" on a correct press, "Miss" on a miss.
function drawNeonJudge(g, s, reduce) {
  const t = s.songTime;
  let latest = null;
  for (const p of s.judgePops) {
    const age = t - p.time;
    if (age >= 0 && age < 0.65) latest = p;
  }
  if (!latest) return;
  const age = t - latest.time;
  const k = age / 0.65;
  const miss = latest.rating === 'miss';
  const txt = miss ? 'Miss' : 'Perfect';
  const scale = age < 0.12 ? 1.25 - 0.25 * (age / 0.12) : 1;
  const alpha = k > 0.6 ? Math.max(0, 1 - (k - 0.6) / 0.4) : Math.min(1, 0.4 + age / 0.08);
  ctx.save();
  ctx.translate(g.centerX, g.hitLineY - Math.max(96, g.H * 0.15));
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;
  const size = Math.round(Math.min(52, Math.max(34, W * 0.105)));
  ctx.font = 'italic 900 ' + size + 'px "Outfit", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(10,6,30,0.85)';
  ctx.strokeText(txt, 0, 0);
  if (!reduce) { ctx.shadowBlur = 20; ctx.shadowColor = miss ? C.hexff5f6e : C.hexffffff; }
  ctx.fillStyle = miss ? UI.colors.miss : C.hexffffff;
  ctx.fillText(txt, 0, 0);
  ctx.restore();
}

function drawNeonHitLine(g, s, reduce, info) {
  const flash = Math.max(0, Math.min(1, s.hitFlash || 0));
  const pulse = info ? info.pulse : 0;
  const lg = ctx.createLinearGradient(0, 0, W, 0);
  lg.addColorStop(0, C.hexff2dce);
  lg.addColorStop(0.36, C.hexc084fc);
  lg.addColorStop(0.7, C.hex38bdf8);
  lg.addColorStop(1, C.hex22d3ee);
  ctx.save();
  if (!reduce) { ctx.shadowBlur = 16 + flash * 18 + pulse * 4; ctx.shadowColor = C.hexffffff; }
  ctx.strokeStyle = lg;
  ctx.lineWidth = 3 + flash * 2.5;
  ctx.beginPath();
  ctx.moveTo(0, g.hitLineY);
  ctx.lineTo(W, g.hitLineY);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.2 + flash;
  ctx.beginPath();
  ctx.moveTo(0, g.hitLineY);
  ctx.lineTo(W, g.hitLineY);
  ctx.stroke();
  ctx.restore();
}

function drawNeonPads(g, s, reduce, info) {
  const rad = Math.min(23, g.laneW * 0.20);
  for (let lane = 0; lane < laneCount; lane++) {
    const { x, y } = padCenter(g, lane);
    const flash = (s.laneFlash && s.laneFlash[lane]) || 0;
    const col = NEON_EDGE[lane];
    const sc = 1 + flash * 0.12 + (reduce ? 0 : (info ? info.pulse : 0) * 0.04);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    if (!reduce && flash > 0.02) { ctx.shadowBlur = 28 * flash; ctx.shadowColor = col; }
    // outer ring + glass body
    ctx.fillStyle = 'rgba(10,5,36,0.82)';
    ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = hexA(col, 0.55 + 0.45 * flash);
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = hexA(C.hexffffff, 0.28 + 0.4 * flash);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 0, rad - 4, 0, Math.PI * 2); ctx.stroke();
    // subtle inner gradient on press
    if (flash > 0.02) {
      const ig = ctx.createRadialGradient(0, 0, 1, 0, 0, rad);
      ig.addColorStop(0, hexA(col, 0.55 * flash));
      ig.addColorStop(1, hexA(col, 0));
      ctx.fillStyle = ig;
      ctx.beginPath(); ctx.arc(0, 0, rad - 1, 0, Math.PI * 2); ctx.fill();
    }
    // music-note icon
    ctx.fillStyle = flash > 0.2 ? C.hexffffff : hexA(col, 0.92);
    if (!reduce) { ctx.shadowBlur = 8; ctx.shadowColor = col; }
    ctx.font = '800 ' + Math.round(rad * 1.18) + 'px "Outfit", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('\u266A', 0, 1);
    ctx.restore();
  }
}

function drawNeonRipples(g, s, e, reduce) {
  if (reduce) return;
  const t = s.songTime;
  for (const p of s.judgePops) {
    if (p.rating === 'miss') continue;
    const age = t - p.time;
    if (age < 0 || age > 0.42) continue;
    const k = age / 0.42;
    const c = padCenter(g, p.lane);
    const col = p.rating === 'perfect' ? C.hexfde047 : NEON_EDGE[p.lane];
    ctx.save();
    ctx.globalAlpha = (1 - k) * 0.9;
    ctx.strokeStyle = col;
    ctx.lineWidth = 4.5 * (1 - k) + 1;
    if (qualityLevel !== 'performance') { ctx.shadowBlur = 14; ctx.shadowColor = col; }
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 16 + k * 58, 8 + k * 24, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawNeonHUD(g, s, reduce, info) {
  const pad = g.safeTop + Math.max(10, H * 0.014);
  const leftW = Math.max(92, W / 2 - 84);
  ctx.save();

  // ---- top-left: song title, artist, 3 hearts ----
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = C.hexffffff;
  ctx.font = '800 17px "Outfit", system-ui, sans-serif';
  if (!reduce) { ctx.shadowBlur = 8; ctx.shadowColor = 'rgba(255,45,206,0.55)'; }
  ctx.fillText(fitText(s.song ? s.song.title : '', leftW), 14, pad + 19);
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.80)';
  ctx.font = 'italic 600 11px "Inter", system-ui, sans-serif';
  ctx.fillText(fitText((s.song && s.song.artist) || 'ISHEMA Ensemble', leftW), 14, pad + 37);

  const hSize = 11.5, hGap = 22;
  const heartY = pad + 58;
  const maxLives = s.livesMax || 5;
  for (let i = 0; i < maxLives; i++) {
    const hx = 20 + i * hGap;
    const alive = i < (s.lives || 0);
    if (alive) {
      ctx.save();
      if (!reduce) { ctx.shadowBlur = 10; ctx.shadowColor = C.hexff2dce; }
      ctx.fillStyle = C.hexff2dce;
      ctx.beginPath();
      ctx.moveTo(hx, heartY + 4);
      ctx.bezierCurveTo(hx - 11, heartY - 4, hx - 5, heartY - 11, hx, heartY - 5);
      ctx.bezierCurveTo(hx + 5, heartY - 11, hx + 11, heartY - 4, hx, heartY + 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,143,214,0.75)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(hx, heartY + 4);
      ctx.bezierCurveTo(hx - 11, heartY - 4, hx - 5, heartY - 11, hx, heartY - 5);
      ctx.bezierCurveTo(hx + 5, heartY - 11, hx + 11, heartY - 4, hx, heartY + 4);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
  }

  // ---- top-centre: score pill + multiplier pill ----
  const target = Math.round((s.score || 0) + (s.sustainScore || 0));
  if (target < scoreShown) scoreShown = target;
  scoreShown += (target - scoreShown) * Math.min(1, lastDt * (1000 / UI.score.countMs));
  if (Math.abs(target - scoreShown) < 0.5) scoreShown = target;
  const scoreText = String(Math.round(scoreShown)).padStart(6, '0');
  const pillW = 140, pillH = 46, pillX = W / 2 - pillW / 2, pillY = pad;
  ctx.save();
  const pg = ctx.createLinearGradient(0, pillY, 0, pillY + pillH);
  pg.addColorStop(0, 'rgba(36,14,84,0.92)');
  pg.addColorStop(1, 'rgba(16,7,46,0.92)');
  ctx.fillStyle = pg;
  if (!reduce) { ctx.shadowBlur = 18; ctx.shadowColor = 'rgba(255,45,206,0.65)'; }
  roundRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = C.hexff5fa8;
  ctx.lineWidth = 2.2;
  roundRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 0.8;
  roundRect(ctx, pillX + 4, pillY + 4, pillW - 8, pillH - 8, (pillH - 8) / 2);
  ctx.stroke();
  ctx.fillStyle = C.hexffffff;
  ctx.font = '900 29px "Outfit", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (!reduce) { ctx.shadowBlur = 10; ctx.shadowColor = 'rgba(255,255,255,0.5)'; }
  ctx.fillText(scoreText, W / 2, pillY + pillH / 2 + 1.5);
  ctx.restore();

  const mW = 62, mH = 24, mX = W / 2 - mW / 2, mY = pillY + pillH + 4;
  ctx.save();
  ctx.fillStyle = 'rgba(24,10,60,0.9)';
  ctx.strokeStyle = C.hexff5fa8;
  ctx.lineWidth = 1.8;
  roundRect(ctx, mX, mY, mW, mH, mH / 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = s.starActive ? C.hexfde047 : C.hexffffff;
  ctx.font = '800 15px "Outfit", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('x' + (s.multiplier || 1), W / 2, mY + mH / 2 + 0.5);
  if (s.autoplay) {
    ctx.fillStyle = C.hex22d3ee;
    ctx.font = '800 8px "Outfit", system-ui, sans-serif';
    ctx.fillText('AUTOPLAY', W / 2, mY + mH + 10);
  }
  ctx.restore();

  // ---- top-right: combo ----
  const cxIcon = W - 86, cyIcon = pad + 24;
  const combo = s.combo || 0;
  const bump = 1 + 0.16 * Math.max(0, Math.min(1, s.comboFlash || 0));
  ctx.save();
  ctx.strokeStyle = C.hexff5fa8;
  ctx.lineWidth = 2.2;
  ctx.fillStyle = 'rgba(30,10,62,0.78)';
  if (!reduce) { ctx.shadowBlur = 12; ctx.shadowColor = C.hexff2dce; }
  ctx.beginPath(); ctx.arc(cxIcon, cyIcon, 19, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = C.hexffffff;
  ctx.font = '800 20px "Outfit", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('\u266A', cxIcon, cyIcon + 1);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = C.hexffffff;
  ctx.font = '800 10px "Outfit", system-ui, sans-serif';
  ctx.fillText('COMBO', W - 10, pad + 14);
  ctx.save();
  ctx.translate(W - 10, pad + 44);
  ctx.scale(bump, bump);
  ctx.textAlign = 'right';
  ctx.fillStyle = C.hexffffff;
  ctx.font = '900 27px "Outfit", system-ui, sans-serif';
  if (!reduce) { ctx.shadowBlur = 12; ctx.shadowColor = 'rgba(255,95,168,0.8)'; }
  ctx.fillText(String(combo), 0, 0);
  ctx.restore();
  ctx.restore();

  // ---- right side: vertical progress bar with star ----
  const bx = W - 22, bw = 10;
  const bTop = Math.max(g.safeTop + H * 0.30, pad + 140);
  const bBottom = Math.min(g.hitLineY - 96, H * 0.68);
  const bh = Math.max(60, bBottom - bTop);
  const prog = Math.max(0, Math.min(1, s.progress || 0));
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.2;
  roundRect(ctx, bx, bTop, bw, bh, bw / 2);
  ctx.fill();
  ctx.stroke();
  if (prog > 0.005) {
    const fh = Math.max(bw, bh * prog);
    const fg = ctx.createLinearGradient(0, bTop + bh - fh, 0, bTop + bh);
    fg.addColorStop(0, C.hex6be8c8);
    fg.addColorStop(1, C.hex16b85a);
    ctx.fillStyle = fg;
    if (!reduce) { ctx.shadowBlur = 14; ctx.shadowColor = C.hex2ecc55; }
    roundRect(ctx, bx, bTop + bh - fh, bw, fh, bw / 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  // star on top of the progress bar
  const starY = bTop - 19;
  const ready = prog >= 0.995;
  const sp = 1 + (reduce || !ready ? 0 : (info ? info.pulse * 0.16 : 0));
  ctx.save();
  ctx.translate(bx + bw / 2, starY);
  ctx.scale(sp, sp);
  starPath(ctx, 0, 0, 15, 6.8);
  ctx.fillStyle = C.hexfde047;
  if (!reduce) { ctx.shadowBlur = 16; ctx.shadowColor = C.hexffcd50; }
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = C.hexffcd50;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
  ctx.restore();

  // ---- bottom-right: STAR indicator (dark pill keeps it readable over waves) ----
  const sx = W - 46, sy = H - g.safeBottom - 42;
  const power = Math.max(0, Math.min(100, s.starPower || 0));
  const active = !!s.starActive;
  ctx.save();
  ctx.fillStyle = 'rgba(10,5,32,0.66)';
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1;
  roundRect(ctx, sx - 26, sy - 36, 52, 70, 15);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = C.hexffffff;
  ctx.font = '800 11px "Outfit", system-ui, sans-serif';
  ctx.fillText('STAR', sx, sy - 24);
  ctx.save();
  ctx.translate(sx, sy);
  const pulse = (active || power >= 100) && !reduce ? 1 + (info ? info.pulse * 0.1 : 0) : 1;
  ctx.scale(pulse, pulse);
  starPath(ctx, 0, 0, 15, 7);
  if (active) {
    ctx.fillStyle = C.hex22d3ee;
    if (!reduce) { ctx.shadowBlur = 20; ctx.shadowColor = C.hex22d3ee; }
    ctx.fill();
  } else if (power >= 100) {
    ctx.fillStyle = C.hexfde047;
    if (!reduce) { ctx.shadowBlur = 22; ctx.shadowColor = C.hexffcd50; }
    ctx.fill();
  } else {
    ctx.fillStyle = hexA(C.hexffffff, 0.08 + 0.22 * (power / 100));
    ctx.fill();
  }
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = active ? C.hex22d3ee : (power >= 100 ? C.hexfde047 : 'rgba(255,255,255,0.7)');
  ctx.font = '800 8.5px "Outfit", system-ui, sans-serif';
  ctx.fillText(active ? 'x2 ACTIVE' : (power >= 100 ? 'READY' : Math.round(power) + '%'), sx, sy + 23);
  ctx.restore();

  // debug / no-fail tags
  if (s.settings && s.settings.noFail) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '600 9px "Inter", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('NO FAIL', 14, H - g.safeBottom - 12);
    ctx.restore();
  }
  if (s.settings && s.settings.showFPS) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '600 9px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText((s.fps || 0) + ' FPS', 14, H - g.safeBottom - 26);
    ctx.restore();
  }
  ctx.restore();
}

// Music progress bar at the top of the playing board. The bar shows how far
// the music has reached. Five stars sit on the line: each star turns gold when
// the music reaches it, and all five are gold when the song completes.
function drawNeonMusicProgress(g, s, reduce) {
  if (!s) return;
  const x0 = 22, x1 = W - 22;
  const span = x1 - x0;
  const y = g.safeTop + Math.max(18, H * 0.028);
  const h = 7;
  const p = Math.max(0, Math.min(1, s.progress || 0));
  const STARS = 5;
  const level = s.level || 1;
  ctx.save();
  // small label under the bar: music name, level and percent reached
  ctx.font = '800 10px "Outfit", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = C.hexffffff;
  if (!reduce) { ctx.shadowBlur = 8; ctx.shadowColor = 'rgba(255,45,206,0.7)'; }
  ctx.fillText('\u266A ' + i18n.t('musicProgress') + '  \u00B7  ' + i18n.t('level').toUpperCase() + ' ' + level, x0, y + 18);
  ctx.textAlign = 'right';
  ctx.fillStyle = C.hex22d3ee;
  ctx.fillText(Math.round(p * 100) + '%', x1, y + 18);
  ctx.shadowBlur = 0;
  // track
  ctx.fillStyle = 'rgba(10,6,36,0.72)';
  roundRect(ctx, x0, y - h / 2, span, h, h / 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1;
  roundRect(ctx, x0, y - h / 2, span, h, h / 2);
  ctx.stroke();
  // fill
  if (p > 0) {
    ctx.save();
    ctx.beginPath();
    roundRect(ctx, x0, y - h / 2, Math.max(h, span * p), h, h / 2);
    ctx.clip();
    const grad = ctx.createLinearGradient(x0, 0, x1, 0);
    grad.addColorStop(0, C.hexff2dce);
    grad.addColorStop(0.5, C.hexa855f7);
    grad.addColorStop(1, C.hex22d3ee);
    ctx.fillStyle = grad;
    if (!reduce) { ctx.shadowBlur = 12; ctx.shadowColor = C.hexff2dce; }
    ctx.fillRect(x0, y - h / 2, span * p, h);
    ctx.restore();
  }
  // five stars on the line; each star turns gold when the music reaches it
  for (let i = 0; i < STARS; i++) {
    const fx = x0 + span * ((i + 1) / STARS);
    const earned = p + 0.0001 >= (i + 1) / STARS;
    const pulse = earned && !reduce ? 1 + 0.12 * Math.sin(performance.now() / 220 + i) : 1;
    ctx.save();
    ctx.translate(fx, y);
    ctx.scale(pulse, pulse);
    if (earned) {
      if (!reduce) { ctx.shadowBlur = 10; ctx.shadowColor = C.hexffcd50; }
      ctx.fillStyle = C.hexffcd50;
      starPath(ctx, 0, 0, 10.5, 4.6);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = C.hexffffff;
      ctx.lineWidth = 1;
      starPath(ctx, 0, 0, 10.5, 4.6);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(18,10,48,0.92)';
      starPath(ctx, 0, 0, 9.5, 4.2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1.4;
      starPath(ctx, 0, 0, 9.5, 4.2);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawNeonCountdown(g, s, reduce, info) {
  const n = Math.ceil(-s.songTime);
  if (n <= 0) return;
  const cx = W / 2, cy = H * 0.42;
  const pulse = reduce ? 1 : 1 + (info ? info.pulse * 0.05 : 0);
  const radius = Math.min(W, H) * 0.15 * pulse;
  const fraction = 1 - ((-s.songTime % 1) + 1) % 1;
  ctx.save();
  ctx.lineWidth = Math.max(4, H * 0.006);
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.stroke();
  const lg = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
  lg.addColorStop(0, C.hexff2dce);
  lg.addColorStop(0.5, C.hexa855f7);
  lg.addColorStop(1, C.hex22d3ee);
  ctx.strokeStyle = lg;
  ctx.lineCap = 'round';
  if (!reduce) { ctx.shadowBlur = 18; ctx.shadowColor = C.hexff2dce; }
  ctx.beginPath(); ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fraction); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = C.hexffffff;
  if (!reduce) { ctx.shadowBlur = 26; ctx.shadowColor = C.hexff5fa8; }
  ctx.font = '900 ' + Math.round(Math.max(72, H * 0.2)) + 'px "Outfit", system-ui, sans-serif';
  ctx.fillText(String(n), cx, cy);
  ctx.shadowBlur = 0;
  ctx.font = '700 13px "Outfit", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(i18n.t('getReady'), cx, cy + radius + 26);
  ctx.restore();
}

// Three-chance warning: a small pill in the free top strip, above the board
// and the equalizer. It shows for a short time, does not take input, and never
// pauses, restarts or delays the music or the next tile.
function drawChanceNotice(g, s, reduce) {
  const notice = s.chanceNotice;
  if (!notice) return;
  const age = s.songTime - notice.at;
  const showFor = 1.8;
  if (!(age >= 0 && age < showFor)) return;
  const k = age / showFor;
  const fade = k < 0.12 ? k / 0.12 : k > 0.7 ? Math.max(0, (1 - k) / 0.3) : 1;
  const last = notice.key === 'chanceOne';
  const text = i18n.t(notice.key);
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.font = '800 14px "Outfit", system-ui, sans-serif';
  const nw = Math.min(W - 24, ctx.measureText(text).width + 36);
  const nh = 28;
  const nx = W / 2 - nw / 2;
  const ny = g.safeTop + 12;
  ctx.fillStyle = last ? 'rgba(110,10,26,0.9)' : 'rgba(64,34,6,0.9)';
  if (!reduce) { ctx.shadowBlur = 12; ctx.shadowColor = last ? C.hexef4444 : C.hexf59e0b; }
  roundRect(ctx, nx, ny, nw, nh, nh / 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = last ? C.hexef4444 : C.hexf59e0b;
  ctx.lineWidth = 1.8;
  roundRect(ctx, nx, ny, nw, nh, nh / 2);
  ctx.stroke();
  ctx.fillStyle = C.hexffffff;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(fitText(text, nw - 22), W / 2, ny + nh / 2 + 0.5);
  ctx.restore();
}

export function draw(gameState, dt = 0.016) {
  const s = gameState;
  if (s && s.laneCount) laneCount = 4;
  const g = geom();
  // Reduce background effects when the player asks for it, and automatically
  // on slow phones (auto quality drops to 'balanced' / 'performance').
  const reduce = !!(s && s.settings && s.settings.reduceEffects) || qualityLevel !== 'high';
  fxReduce = reduce;
  // Pause freezes music, tile and effects: no particle motion while paused.
  const animDt = neonAnim(s, dt);
  particles.update(animDt);
  lastDt = dt;
  const playing = !!(s && (s.phase === 'playing' || s.phase === 'countdown' || s.phase === 'paused' || s.phase === 'results'));
  const info = neonBeatInfo(playing ? s : null);

  // Video follows the active song only; idle screens show the normal backdrop.
  if (playing) ensureNeonVideo(s.song); else stopNeonVideo();
  syncNeonVideo(s);
  if (!playing || s.phase === 'results') activeTileRect = null;

  drawLetterbox();
  ctx.save();
  applyStageTransform();
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();

  // Clean playing board: no top HUD, pads, pause/STAR buttons, equalizer or
  // waves. Only the backdrop, marquee lights and notes, lanes, tile, hit line
  // and feedback remain, so the moving path fills the whole stage.
  drawNeonBackdrop(g, s, reduce);
  if (playing) drawNeonEqualizer(g, s, reduce);
  drawNeonFloatNotes(g, s, reduce);
  drawNeonLanes(g, playing ? s : null, reduce, info);

  if (playing && s.phase !== 'results') {
    // No visible hit line and no hit burst: the tap timing stays invisible.
    // No tile covers the 3-2-1 countdown.
    if (s.phase !== 'countdown') {
      drawNeonTile(g, s, reduce, info);
      drawNeonMelt(g, s, reduce);
    }
    particles.draw(ctx);
    if (s.phase === 'countdown') drawNeonCountdown(g, s, reduce, info);
    drawInputHints(g, s);
    if (s.phase === 'playing') {
      drawNeonJudge(g, s, reduce);
      drawChanceNotice(g, s, reduce);
    }
    drawNeonMusicProgress(g, s, reduce);
    if (s.phase === 'paused') drawPausedOverlay(g, s);
  } else {
    particles.draw(ctx);
  }
  ctx.restore();
}

// Physical-coordinate backdrop behind the centred portrait stage. Deep navy
// and purple, with soft neon glows so the board reads as a portrait arcade.
function drawLetterbox() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const winW = canvas.width / dpr;
  const winH = canvas.height / dpr;
  const bg = ctx.createLinearGradient(0, 0, 0, winH);
  bg.addColorStop(0, C.hex150b2e);
  bg.addColorStop(0.55, C.hex0b0620);
  bg.addColorStop(1, C.hex05030c);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, winW, winH);
  const glows = [
    [winW * 0.12, winH * 0.2, Math.max(winW, winH) * 0.5, 'rgba(255,45,206,0.16)'],
    [winW * 0.9, winH * 0.78, Math.max(winW, winH) * 0.55, 'rgba(22,139,255,0.16)']
  ];
  for (const [x, y, r, col] of glows) {
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, col);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, winW, winH);
  }
  // thin neon frame around the portrait stage on desktop
  if (stageCss && stageCss.w < winW - 2) {
    const lg = ctx.createLinearGradient(stageCss.x, 0, stageCss.x + stageCss.w, 0);
    lg.addColorStop(0, 'rgba(255,45,206,0.65)');
    lg.addColorStop(0.5, 'rgba(168,85,247,0.65)');
    lg.addColorStop(1, 'rgba(34,211,238,0.65)');
    ctx.strokeStyle = lg;
    ctx.lineWidth = 2;
    ctx.strokeRect(stageCss.x - 1, stageCss.y - 1, stageCss.w + 2, stageCss.h + 2);
  }
}

// Section B background: dimmed person photo, purple wash, vignette, perspective
// grid converging to 50%/34%, drifting bokeh and the black bottom strip.
function drawStageBackground(g, s, e, reduce, dt) {
  ctx.save();
  const bg = ctx.createRadialGradient(W * 0.5, H * 0.34, 8, W * 0.5, H * 0.34, H * 1.05);
  bg.addColorStop(0, C.hex2a0f55);
  bg.addColorStop(0.55, UI.colors.bg);
  bg.addColorStop(1, C.hex05030c);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const art = (boardImg && boardImg.width) ? boardImg : (photoImg && photoImg.width ? photoImg : null);
  if (art) {
    const scale = Math.max(W / art.width, H / art.height);
    const w = art.width * scale, h = art.height * scale;
    ctx.globalAlpha = (CONFIG && CONFIG.boardBgOpacity) || 0.32;
    ctx.drawImage(art, (W - w) / 2, (H - h) / 2, w, h);
    ctx.globalAlpha = 1;
    // fade the top so the HUD and tiles stay readable
    const fade = ctx.createLinearGradient(0, 0, 0, H);
    fade.addColorStop(0, 'rgba(5,6,8,0.8)');
    fade.addColorStop(0.5, 'rgba(5,6,8,0.2)');
    fade.addColorStop(1, 'rgba(5,6,8,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, W, H);
  }

  // dark purple overlay
  ctx.fillStyle = UI.colors.overlay;
  ctx.fillRect(0, 0, W, H);

  drawGridLines();

  // vignette
  const vg = ctx.createRadialGradient(W * 0.5, H * 0.48, H * 0.16, W * 0.5, H * 0.48, H * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, UI.colors.vignette);
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  if (!reduce) drawDust(dt);

  // dark strip below the play frame (near-black, matching the reference)
  const stripTop = H * UI.frame.bottom;
  const strip = ctx.createLinearGradient(0, stripTop, 0, H);
  strip.addColorStop(0, C.hex16202f);
  strip.addColorStop(0.45, C.hex111222);
  strip.addColorStop(1, C.hex0b0a14);
  ctx.fillStyle = strip;
  ctx.fillRect(0, stripTop, W, H - stripTop);
  ctx.restore();
}

function drawGridLines() {
  const G = UI.grid;
  const vx = W * G.vanishX;
  const vy = H * G.vanishY;
  ctx.save();
  ctx.lineWidth = G.lineWidth;
  ctx.lineCap = 'round';
  // horizontal depth lines, spaced closer near the vanishing point
  for (let i = 0; i <= G.horizonLines; i++) {
    const f = i / G.horizonLines;
    const y = vy + (H - vy) * Math.pow(f, 2.1);
    const col = G.colors[i % G.colors.length];
    ctx.globalAlpha = G.opacity * (0.15 + 0.85 * f);
    ctx.strokeStyle = col;
    ctx.shadowBlur = 8;
    ctx.shadowColor = col;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  // rays from the vanishing point to the bottom edge
  const M = Math.max(4, Math.round(G.verticalRays / 2));
  for (let j = -M; j <= M; j++) {
    const xb = W * 0.5 + (j / M) * (W * 0.72);
    const col = G.colors[Math.abs(j) % G.colors.length];
    ctx.globalAlpha = G.opacity * 0.55;
    ctx.strokeStyle = col;
    ctx.shadowBlur = 8;
    ctx.shadowColor = col;
    ctx.beginPath();
    ctx.moveTo(vx, vy);
    ctx.lineTo(xb, H * 0.98);
    ctx.stroke();
  }
  // horizon glow
  ctx.globalAlpha = 0.5;
  ctx.shadowBlur = 22;
  ctx.shadowColor = G.colors[1];
  ctx.strokeStyle = G.colors[1];
  ctx.beginPath();
  ctx.moveTo(0, vy);
  ctx.lineTo(W, vy);
  ctx.stroke();
  ctx.restore();
}

function drawDust(dt) {
  if (qualityLevel === 'performance') return;
  ctx.save();
  const limit = qualityLevel === 'balanced' ? Math.ceil(dust.length / 2) : dust.length;
  for (let i = 0; i < limit; i++) {
    const d = dust[i];
    d.y -= d.v * dt * 0.35;
    if (d.y < -0.02) { d.y = 1.02; d.x = Math.random(); }
    ctx.globalAlpha = 0.10 + (d.r - 0.6) * 0.12;
    ctx.fillStyle = d.h > 0.6 ? UI.colors.pink : UI.colors.cyanBright;
    ctx.beginPath();
    ctx.arc(d.x * W, d.y * H, d.r * 2.2, 0, 6.2832);
    ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Board backdrop: a person (photo) behind the lanes, tinted with a violet wash
// to match the card theme. Uses the bundled image when available and a
// procedural silhouette otherwise (fully offline).
// ---------------------------------------------------------------------------
function drawBoardBackdrop(g) {
  const op = (CONFIG && CONFIG.boardBgOpacity) || 0.16;
  const cx = g.centerX;
  const bottom = H;

  ctx.save();
  // violet glow wash to tie the board to the card theme
  const glowR = Math.min(W, H) * 0.7;
  const glow = ctx.createRadialGradient(cx, H * 0.72, 0, cx, H * 0.72, glowR);
  glow.addColorStop(0, 'rgba(138,123,242,0.18)');
  glow.addColorStop(1, 'rgba(138,123,242,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  const drawFallback = () => {
    const s = Math.min(W, H) / 600;
    ctx.globalAlpha = op * 0.9;
    ctx.fillStyle = C.hexffffff;
    ctx.beginPath();
    ctx.arc(cx, H * 0.44, 34 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 90 * s, bottom);
    ctx.quadraticCurveTo(cx - 120 * s, H * 0.62, cx - 56 * s, H * 0.54);
    ctx.lineTo(cx + 56 * s, H * 0.54);
    ctx.quadraticCurveTo(cx + 120 * s, H * 0.62, cx + 90 * s, bottom);
    ctx.closePath();
    ctx.fill();
  };

  if (boardImg && boardImg.width) {
    const iw = boardImg.width, ih = boardImg.height;
    // "cover" fit, centred, so the person fills the board behind the lanes.
    const scale = Math.max(W / iw, H / ih);
    const w = iw * scale, h = ih * scale;
    const dx = (W - w) / 2;
    const dy = (H - h) / 2;
    ctx.globalAlpha = op;
    ctx.drawImage(boardImg, dx, dy, w, h);
    // fade the top of the board so the tiles stay readable
    ctx.globalAlpha = 1;
    const fade = ctx.createLinearGradient(0, 0, 0, H);
    fade.addColorStop(0, 'rgba(5,6,8,0.82)');
    fade.addColorStop(0.5, 'rgba(5,6,8,0.22)');
    fade.addColorStop(1, 'rgba(5,6,8,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, W, H);
  } else {
    drawFallback();
  }
  ctx.restore();
}

function drawBeams(dt, e) {
  const baseHue = themePulse().hue;
  for (const b of beams) {
    b.angle += b.speed * dt * 0.35;
    if (b.angle > Math.PI * 0.85) b.angle = Math.PI * 0.15;
    const ox = W / 2 + Math.sin(b.angle + b.x * 3) * W * 0.4;
    const spread = b.width * W * 0.5;
    const grd = ctx.createLinearGradient(ox, 0, ox, H);
    const hue = baseHue + b.hue * 100;
    grd.addColorStop(0, `hsla(${hue}, 90%, 60%, 0.16)`);
    grd.addColorStop(1, 'hsla(0,0%,0%,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.moveTo(ox - 6, 0);
    ctx.lineTo(ox + 6, 0);
    ctx.lineTo(ox + spread, H);
    ctx.lineTo(ox - spread, H);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawHighway(g, e, s) {
  const { hitLineY, centerX, halfAtHit } = g;
  const left = centerX - halfAtHit;
  const right = centerX + halfAtHit;
  const top = 0;
  const fh = hitLineY - top;
  const shakeX = s && s.shake ? (Math.random() - 0.5) * s.shake : 0;
  const shakeY = s && s.shake ? (Math.random() - 0.5) * s.shake : 0;

  ctx.save();
  ctx.translate(shakeX, shakeY);

  // translucent play-area fill so the background shows through
  ctx.fillStyle = UI.frame.fill;
  ctx.fillRect(left, top, right - left, fh);

  // faint lane separators (4 equal lanes)
  ctx.strokeStyle = UI.frame.laneLine;
  ctx.lineWidth = 1;
  for (let i = 1; i < laneCount; i++) {
    const x = left + (right - left) * (i / laneCount);
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, hitLineY);
    ctx.stroke();
  }

  // glowing cyan neon border (open at the top, like the reference board)
  ctx.shadowBlur = 16;
  ctx.shadowColor = UI.colors.cyan;
  ctx.strokeStyle = UI.colors.cyan;
  ctx.lineWidth = UI.frame.borderWidth;
  ctx.beginPath();
  ctx.moveTo(left + 1, top + 1);
  ctx.lineTo(left + 1, hitLineY);
  ctx.lineTo(right - 1, hitLineY);
  ctx.lineTo(right - 1, top + 1);
  ctx.stroke();
  ctx.restore();
}

function drawLaneHighlights(g, s) {
  if (!s) return;
  const { hitLineY, horizonY, halfAtHit, halfAtHorizon, centerX } = g;
  for (let i = 0; i < laneCount; i++) {
    const f = s.laneFlash[i];
    if (f <= 0.01) continue;
    const dispLane = leftHanded ? laneCount - 1 - i : i;
    const n0 = -1 + (dispLane / laneCount) * 2;
    const n1 = -1 + ((dispLane + 1) / laneCount) * 2;
    ctx.save();
    ctx.globalAlpha = 0.22 * f;
    ctx.fillStyle = UI.colors.cyan;
    ctx.shadowBlur = 20 * f;
    ctx.shadowColor = UI.colors.cyan;
    ctx.beginPath();
    ctx.moveTo(centerX + n0 * halfAtHorizon, horizonY);
    ctx.lineTo(centerX + n1 * halfAtHorizon, horizonY);
    ctx.lineTo(centerX + n1 * halfAtHit, hitLineY);
    ctx.lineTo(centerX + n0 * halfAtHit, hitLineY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}


// ---------------------------------------------------------------------------
// "Tiles (one by one)" board: neon synthwave tunnel, glass tiles with notched
// corners, hit ripples and a visible judgement popup. Lanes stay flat so hit
// detection is exact; only the background fakes perspective.
// ---------------------------------------------------------------------------
let tunnelCanvas = null, tunnelKey = '';
const streaks = [];
for (let i = 0; i < 14; i++) streaks.push({ x: Math.random(), y: Math.random(), v: 0.15 + Math.random() * 0.35, l: 0.04 + Math.random() * 0.08, h: Math.random() });
const dust = [];
for (let i = 0; i < 28; i++) dust.push({ x: Math.random(), y: Math.random(), v: 0.02 + Math.random() * 0.05, r: 0.6 + Math.random() * 1.6, h: Math.random() });

function buildTunnel(e) {
  const th = THEMES[e] || THEMES.neon;
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.floor(W)); c.height = Math.max(2, Math.floor(H));
  const x = c.getContext('2d');
  const vx = W / 2, vy = H * 0.34;
  const bg = x.createRadialGradient(vx, vy, 0, vx, vy, H * 0.95);
  bg.addColorStop(0, C.hex2a0f55); bg.addColorStop(0.45, th.stageA); bg.addColorStop(1, th.stageB);
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  // corridor: light strips converging on the vanishing point
  x.lineCap = 'round';
  const cols = [th.tileB, th.tileA, th.accent, th.accent2];
  for (let i = -7; i <= 7; i++) {
    if (i === 0) continue;
    const ex = vx + i * W * 0.16, ey = H * 1.05;
    x.strokeStyle = cols[Math.abs(i) % cols.length];
    x.globalAlpha = 0.18 + 0.5 / (1 + Math.abs(i) * 0.4);
    x.shadowColor = x.strokeStyle; x.shadowBlur = 10;
    x.lineWidth = 1.5 + 3 / Math.abs(i);
    x.beginPath(); x.moveTo(vx + i * 6, vy); x.lineTo(ex, ey); x.stroke();
  }
  // framed corridor "rooms" (receding rectangles)
  x.shadowBlur = 12;
  for (let k = 0; k < 6; k++) {
    const f = 1 - k * 0.15, w = W * 0.5 * f + 20, h = H * 0.62 * f + 20;
    x.strokeStyle = k % 2 ? th.tileA : th.tileB;
    x.globalAlpha = 0.12 + k * 0.05;
    x.lineWidth = 2;
    x.strokeRect(vx - w, vy - h * 0.55, w * 2, h);
  }
  x.globalAlpha = 1; x.shadowBlur = 0;
  tunnelCanvas = c; tunnelKey = e + '|' + W + 'x' + H;
}

function drawTunnel(g, s, e, reduce, dt) {
  const key = e + '|' + W + 'x' + H;
  if (!tunnelCanvas || tunnelKey !== key) buildTunnel(e);
  const t = s.songTime || 0;
  const pulse = reduce ? 0 : Math.max(0, 1 - ((t * 2) % 1)) * 0.06 + (s.hitFlash || 0) * 0.05;
  const par = reduce ? 0 : Math.sin(t * 0.25) * 6;
  ctx.save();
  ctx.drawImage(tunnelCanvas, par, 0, W, H);
  if (pulse > 0) { ctx.globalAlpha = pulse; ctx.fillStyle = THEMES[e].tileB; ctx.fillRect(0, 0, W, H); }
  ctx.restore();
  if (!reduce) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const st of streaks) {
      st.y += st.v * dt; if (st.y > 1.1) { st.y = -0.1; st.x = Math.random(); }
      ctx.globalAlpha = 0.45;
      ctx.strokeStyle = st.h > 0.5 ? THEMES[e].tileA : THEMES[e].tileB;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(st.x * W, st.y * H); ctx.lineTo(st.x * W, (st.y + st.l) * H); ctx.stroke();
    }
    ctx.fillStyle = C.hexffffff;
    for (const d of dust) {
      d.y -= d.v * dt; if (d.y < -0.02) { d.y = 1.02; d.x = Math.random(); }
      ctx.globalAlpha = 0.5;
      ctx.beginPath(); ctx.arc(d.x * W, d.y * H, d.r, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
  }
  // silhouette / artwork behind the tiles (existing board image, subtle)
  drawBoardBackdrop(g);
}

// Notched ("techno") tile path.
function notchPath(c, x, y, w, h, n) {
  c.beginPath();
  c.moveTo(x + n, y); c.lineTo(x + w - n, y); c.lineTo(x + w, y + n);
  c.lineTo(x + w, y + h - n); c.lineTo(x + w - n, y + h); c.lineTo(x + n, y + h);
  c.lineTo(x, y + h - n); c.lineTo(x, y + n); c.closePath();
}

function drawTiles(g, s, e, reduce) {
  const T = UI.tile;
  const spawnAhead = spawnAheadTime(s);
  const t = s.songTime, off = s.timeOffset || 0;
  const pxPerSec = g.hitLineY / spawnAhead;
  const laneW = (g.halfAtHit * 2) / laneCount;
  const tw = Math.max(24, laneW - T.lanePadding);
  const th0 = H * T.heightPct;
  const notch = Math.min(T.cornerCut, tw * 0.22);

  const n = s.activeTile;
  if (!n) return;

  const delta = (n.time + off) - t;
  if (delta > spawnAhead) return;

  const p0 = 1 - delta / spawnAhead;
  const wave = p0 >= 0 && p0 <= 1 ? Math.sin(Math.PI * p0) : 0;
  const m = n.tileMotion || { ease: 0, sway: 0 };
  const lenPx = n.length > 0 ? n.length * pxPerSec : 0;
  const bottom = g.hitLineY * (p0 + (m.ease || 0) * wave);
  const top = bottom - th0 - lenPx;
  if (bottom < -th0 * 0.5 || top > H) return;

  const cx = g.centerX + laneNorm(n.lane) * g.halfAtHit + (m.sway || 0) * laneW * wave;
  const x = cx - tw / 2;
  const h = bottom - top;
  let alpha = Math.max(0, Math.min(1, (spawnAhead - delta) / 0.10));
  if (n.missed) alpha *= 0.6;
  if (s.tilePhase === 'HIT/MISS PROCESSED' || s.tilePhase === 'REMOVE') {
    const dur = s.tileRemoveDur || tileRemovalTime(s);
    alpha *= Math.max(0, Math.min(1, (s.tileRemoveAt - t) / dur));
  }
  if (alpha <= 0) return;

  ctx.save();
  ctx.globalAlpha = alpha;
  const gr = ctx.createLinearGradient(0, top, 0, bottom);
  gr.addColorStop(0, UI.colors.tileA);
  gr.addColorStop(1, UI.colors.tileB);
  if (!reduce && !n.missed) {
    ctx.shadowBlur = T.shadowBlur + 8;
    ctx.shadowColor = UI.colors.tileB;
  }
  ctx.fillStyle = gr;
  notchPath(ctx, x, top, tw, h, notch);
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.lineWidth = T.borderWidth;
  ctx.strokeStyle = UI.colors.tileBorder;
  notchPath(ctx, x, top, tw, h, notch);
  ctx.stroke();

  ctx.fillStyle = UI.colors.dot;
  ctx.beginPath();
  ctx.arc(cx, top + T.dotTop, T.dotRadius, 0, 6.2832);
  ctx.fill();

  if (n.holding && n.length > 0) {
    const frac = Math.max(0, Math.min(1, 1 - (n.holdT || 0) / n.length));
    ctx.fillStyle = 'rgba(255,255,255,0.30)';
    const fh = (h - 6) * frac;
    notchPath(ctx, x + 4, bottom - 3 - fh, tw - 8, Math.max(2, fh), notch * 0.6);
    ctx.fill();
  }
  ctx.restore();
}

// Every correct press shows "Perfect"; a miss shows "Miss".
const RATING_TEXT = { perfect: 'Perfect', great: 'Perfect', good: 'Perfect', miss: 'Miss' };
const RATING_COL = { perfect: UI.colors.perfect, great: UI.colors.great, good: UI.colors.good, miss: UI.colors.miss };

function drawHitRipples(g, s, e, reduce) {
  if (reduce) return;
  const t = s.songTime;
  for (const p of s.judgePops) {
    if (p.rating === 'miss') continue;
    const age = t - p.time;
    if (age < 0 || age > 0.45) continue;
    const k = age / 0.45;
    const l = leftHanded ? laneCount - 1 - p.lane : p.lane;
    const cx = g.centerX + (-1 + (2 * l + 1) / laneCount) * g.halfAtHit;
    ctx.save();
    ctx.globalAlpha = (1 - k) * 0.8;
    ctx.strokeStyle = RATING_COL[p.rating]; ctx.lineWidth = 4 * (1 - k) + 1;
    ctx.beginPath(); ctx.ellipse(cx, g.hitLineY, 18 + k * 70, 8 + k * 26, 0, 0, 6.2832); ctx.stroke();
    ctx.restore();
  }
}

function drawJudgeText(g, s, e) {
  const t = s.songTime;
  const p = s.judgePops[s.judgePops.length - 1];
  if (!p) return;
  const J = UI.judgement;
  const age = t - p.time;
  const pop = J.popMs / 1000, hold = J.holdMs / 1000, fade = J.fadeMs / 1000;
  const total = pop + hold + fade;
  if (age < 0 || age > total) return;

  let sc = 1, a = 1;
  if (age < pop) { const k = age / pop; sc = 1.3 - 0.3 * k; a = Math.min(1, k * 3); }
  else if (age < pop + hold) { sc = 1; a = 1; }
  else { const k = (age - pop - hold) / fade; sc = 1; a = Math.max(0, 1 - k); }

  const cx = g.centerX, cy = H * J.y;
  const reduce = s.settings && s.settings.reduceEffects;
  const col = RATING_COL[p.rating] || UI.colors.perfect;
  const txt = RATING_TEXT[p.rating] || '';

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(sc, sc);

  // Golden starburst + glow behind "Perfect"
  if (!reduce && p.rating === 'perfect') {
    const starAlpha = qualityLevel === 'performance' ? 0 : qualityLevel === 'balanced' ? a * 0.2 : a * 0.38;
    if (starAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = starAlpha;
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, J.rayLen * 1.25);
      glow.addColorStop(0, 'rgba(' + J.rayRgb + ',0.5)');
      glow.addColorStop(1, 'rgba(' + J.rayRgb + ',0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(0, 0, J.rayLen * 1.25, 0, 6.2832); ctx.fill();
      ctx.fillStyle = 'rgba(' + J.rayRgb + ',0.5)';
      for (let i = 0; i < J.starburst; i++) {
        const a2 = (i / J.starburst) * Math.PI * 2;
        const len = J.rayLen * (i % 2 ? 0.62 : 1);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a2) * 5, Math.sin(a2) * 5);
        ctx.lineTo(Math.cos(a2 - 0.1) * len, Math.sin(a2 - 0.1) * len);
        ctx.lineTo(Math.cos(a2 + 0.1) * len, Math.sin(a2 + 0.1) * len);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
  }

  ctx.transform(1.04, 0, -0.18, 1, 0, 0);   // italic skew
  ctx.font = 'italic 900 ' + J.size + 'px "Outfit", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = a;
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(10,6,30,0.85)';
  ctx.strokeText(txt, 0, 0);

  if (p.rating === 'perfect') {
    // light metallic gradient
    const mg = ctx.createLinearGradient(0, -J.size / 2, 0, J.size / 2);
    mg.addColorStop(0, C.hexffffff);
    mg.addColorStop(0.5, C.hexe9e9ee);
    mg.addColorStop(1, C.hex9aa0a6);
    if (!reduce) { ctx.shadowColor = 'rgba(255,255,255,0.85)'; ctx.shadowBlur = 20; }
    ctx.fillStyle = mg;
    ctx.fillText(txt, 0, 0);
  } else {
    if (!reduce) { ctx.shadowColor = col; ctx.shadowBlur = 20; }
    ctx.fillStyle = col;
    ctx.fillText(txt, 0, 0);
  }
  ctx.restore();
}

function noteScreenPos(g, lane, p) {
  const norm = laneNorm(lane);
  const x = g.centerX + norm * g.halfAtHit;
  const y = g.horizonY + (g.hitLineY - g.horizonY) * p;
  return { x, y };
}

function drawSustainsAndNotes(g, s) {
  const spawnAhead = spawnAheadTime(s);
  const t = s.songTime;
  const off = s.timeOffset || 0;
  const laneW = (g.halfAtHit * 2) / laneCount;

  // sustains first (behind notes)
  for (const n of s.chart.notes) {
    if (n.length <= 0) continue;
    const startDelta = (n.time + off) - t;
    const endDelta = (n.time + n.length + off) - t;
    if (startDelta > spawnAhead || endDelta < -spawnAhead * 0.5) continue;
    const sStart = scaleAt(startDelta, spawnAhead);
    const sEnd = scaleAt(endDelta, spawnAhead);
    const pStart = noteScreenPos(g, n.lane, sStart);
    const pEnd = noteScreenPos(g, n.lane, sEnd);
    const w = laneW * 0.62;
    const color = LANE_COLORS[n.lane];
    ctx.save();
    ctx.globalAlpha = n.judged && !n.holding ? 0.25 : 0.85;
    ctx.fillStyle = color;
    ctx.shadowBlur = 12;
    ctx.shadowColor = LANE_GLOW[n.lane];
    ctx.beginPath();
    ctx.moveTo(pStart.x - w / 2, pStart.y);
    ctx.lineTo(pStart.x + w / 2, pStart.y);
    ctx.lineTo(pEnd.x + w / 2, pEnd.y);
    ctx.lineTo(pEnd.x - w / 2, pEnd.y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // next-2 lookahead: slightly brighter so players can read ahead
  const upcoming = [];
  for (const n of s.chart.notes) {
    if (!n.judged && !n.missed) { upcoming.push(n); if (upcoming.length >= 2) break; }
  }
  const preview = new Set(upcoming);

  // notes
  for (const n of s.chart.notes) {
    if (n.missed) continue;
    const delta = (n.time + off) - t;
    if (delta > spawnAhead) continue;
    if (n.judged && !n.holding) {
      if (delta < -0.12) continue;
    }
    if (delta < -spawnAhead * 0.5) continue;
    const p = scaleAt(delta, spawnAhead);
    const pos = noteScreenPos(g, n.lane, p);
    const grow = 1 + 0.04 * Math.min(1, Math.max(0, p)); // tiles grow as they near the line
    // "Wall tiles": tall portrait bricks — clearly taller than wide.
    const tw = laneW * 0.72 * grow;
    const th = Math.max(42, laneW * 1.6) * grow;
    const color = LANE_COLORS[n.lane];
    const appear = Math.max(0, Math.min(1, p / 0.12));
    const isPreview = preview.has(n);

    ctx.save();
    if (n.hit && !n.missed) {
      ctx.globalAlpha = n.holding ? 0.9 : Math.max(0, 1 - (-delta) * 6);
      if (ctx.globalAlpha <= 0) { ctx.restore(); continue; }
    } else {
      ctx.globalAlpha = appear;
    }

    // trail
    const trailGrad = ctx.createLinearGradient(pos.x, pos.y - th * 2, pos.x, pos.y);
    trailGrad.addColorStop(0, 'rgba(255,255,255,0)');
    trailGrad.addColorStop(1, color);
    ctx.fillStyle = trailGrad;
    ctx.globalAlpha *= 0.22;
    ctx.fillRect(pos.x - tw / 2, pos.y - th * 2, tw, th * 2);
    ctx.globalAlpha = n.hit && !n.missed ? Math.max(0, 1 - (-delta) * 6) : appear;

    // glass tile: dark core + colored inner edge + inner glow
    ctx.shadowBlur = 14 + (isPreview ? 10 : 0);
    ctx.shadowColor = LANE_GLOW[n.lane];
    ctx.fillStyle = 'rgba(9,13,20,0.86)';
    roundRect(ctx, pos.x - tw / 2, pos.y - th / 2, tw, th, Math.min(tw, th) * 0.24);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 3;
    ctx.strokeStyle = color;
    ctx.stroke();

    const ig = ctx.createLinearGradient(0, pos.y - th / 2, 0, pos.y + th / 2);
    ig.addColorStop(0, hexA(color, isPreview ? 0.50 : 0.36));
    ig.addColorStop(0.55, hexA(color, 0.06));
    ig.addColorStop(1, hexA(color, 0));
    ctx.fillStyle = ig;
    roundRect(ctx, pos.x - tw / 2 + 2, pos.y - th / 2 + 2, tw - 4, th - 4, Math.min(tw, th) * 0.18);
    ctx.fill();

    // brick seam (wall-tile look)
    ctx.strokeStyle = hexA(color, 0.4);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pos.x - tw / 2 + 4, pos.y);
    ctx.lineTo(pos.x + tw / 2 - 4, pos.y);
    ctx.stroke();
    ctx.globalAlpha = n.hit && !n.missed ? Math.max(0, 1 - (-delta) * 6) : appear;

    // hold drain fill
    if (n.holding && n.length > 0) {
      const frac = Math.max(0, Math.min(1, 1 - (n.holdT || 0) / n.length));
      ctx.globalAlpha = appear;
      ctx.fillStyle = hexA(color, 0.45);
      const fh = th * frac;
      roundRect(ctx, pos.x - tw / 2 + 3, pos.y + th / 2 - fh, tw - 6, Math.max(2, fh), Math.min(tw, th) * 0.18);
      ctx.fill();
    }
    ctx.restore();
  }
}

function hexA(hex, a) {
  const h = hex.replace('#', '');
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

function roundRect(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function drawHitLine(g, s, e) {
  const { hitLineY, halfAtHit, centerX } = g;
  const flash = Math.max(s.hitFlash, 0);
  ctx.save();
  ctx.shadowBlur = 20 + flash * 20;
  ctx.shadowColor = flash > 0.1 ? C.hexffffff : UI.colors.cyan;
  ctx.strokeStyle = flash > 0.1 ? C.hexffffff : UI.colors.cyan;
  ctx.lineWidth = UI.frame.hitLineWidth + flash * 3;
  ctx.beginPath();
  ctx.moveTo(centerX - halfAtHit, hitLineY);
  ctx.lineTo(centerX + halfAtHit, hitLineY);
  ctx.stroke();
  ctx.restore();

  // Touch pads (phones): one visible pad per lane below the hit line.
  if (touchMode && s) drawTouchPads(g, s, e);
}

// Input hints: on a computer, show the key for each lane under the hit line.
// On a phone, show one short hint during the countdown: tap the moving tile.
function drawInputHints(g, s) {
  if (touchMode) {
    if (s.phase !== 'countdown') return;
    const text = i18n.t('tapHint');
    ctx.save();
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = Math.min(g.W - 32, ctx.measureText(text).width + 36);
    const y = g.hitLineY + 26;
    ctx.fillStyle = 'rgba(6,10,22,0.72)';
    roundRect(ctx, g.centerX - w / 2, y - 17, w, 34, 17);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(150,220,255,0.6)';
    roundRect(ctx, g.centerX - w / 2, y - 17, w, 34, 17);
    ctx.stroke();
    ctx.fillStyle = C.hexffffff;
    ctx.fillText(text, g.centerX, y + 1);
    ctx.restore();
    return;
  }
  if (!keyLabels) return;
  const y = Math.min(g.hitLineY + 26, g.H - g.safeBottom - 20);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < laneCount; i++) {
    const dispLane = leftHanded ? laneCount - 1 - i : i;
    const cx = (dispLane + 0.5) * g.laneW;
    const label = keyLabels[i];
    if (!label) continue;
    const down = (s.laneFlash && s.laneFlash[i]) || 0;
    const w = Math.min(g.laneW - 14, 52);
    const h = 28;
    ctx.globalAlpha = 0.72 + 0.28 * Math.min(1, down);
    ctx.fillStyle = 'rgba(6,10,22,0.7)';
    roundRect(ctx, cx - w / 2, y - h / 2, w, h, 9);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = hexA(LANE_COLORS[i], 0.55 + 0.45 * Math.min(1, down));
    roundRect(ctx, cx - w / 2, y - h / 2, w, h, 9);
    ctx.stroke();
    ctx.fillStyle = C.hexffffff;
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText(String(label).toUpperCase(), cx, y + 1);
  }
  ctx.restore();
}

function drawTouchPads(g, s, e) {
  const { hitLineY, halfAtHit, centerX } = g;
  const padH = Math.max(52, H * 0.09);
  const gap = 8;
  const padW = (halfAtHit * 2 - gap * (laneCount + 1)) / laneCount;
  const y = Math.min(hitLineY + 14, H - padH - 8);
  ctx.save();
  for (let i = 0; i < laneCount; i++) {
    const dispLane = leftHanded ? laneCount - 1 - i : i;
    const x = centerX - halfAtHit + gap + dispLane * (padW + gap);
    const down = s.laneFlash ? s.laneFlash[i] : 0;
    const color = LANE_COLORS[i];
    ctx.globalAlpha = 0.16 + 0.5 * down;
    ctx.fillStyle = hexA(color, 0.5);
    roundRect(ctx, x, y, padW, padH, 12);
    ctx.fill();
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 2;
    ctx.strokeStyle = color;
    roundRect(ctx, x, y, padW, padH, 12);
    ctx.stroke();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = C.hexffffff;
    ctx.font = `800 ${Math.max(14, padH * 0.34)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(dispLane + 1), x + padW / 2, y + padH / 2);
  }
  ctx.restore();
}

function drawJudgePops(g, s) {
  // Judge text popups (GOOD/PERFECT/MISS) removed from the board by request —
  // hit feedback is now audio-only (see js/audio.js playRating). This stub is
  // kept so any legacy call sites stay safe.
  return;
}

// Shorten text with an ellipsis so it never reaches the centred score.
function fitText(text, maxWidth) {
  const str = String(text || '');
  if (ctx.measureText(str).width <= maxWidth) return str;
  let out = str;
  while (out.length > 1 && ctx.measureText(out + '\u2026').width > maxWidth) out = out.slice(0, -1);
  return out.trimEnd() + '\u2026';
}

function drawHUD(g, s, e) {
  const HUD = UI.hud;

  // Score text + its measured width first, so the top-left block can be kept clear of it.
  const target = Math.round((s.score || 0) + (s.sustainScore || 0));
  if (target < scoreShown) scoreShown = target;
  scoreShown += (target - scoreShown) * Math.min(1, lastDt * (1000 / UI.score.countMs));
  if (Math.abs(target - scoreShown) < 0.5) scoreShown = target;
  const scoreText = String(Math.round(scoreShown)).padStart(UI.score.digits, '0');
  const scoreFont = `800 ${UI.score.size}px "Outfit", system-ui, sans-serif`;
  ctx.save();
  ctx.font = scoreFont;
  const scoreW = ctx.measureText(scoreText).width;
  ctx.restore();
  const leftMaxW = Math.max(40, W / 2 - scoreW / 2 - HUD.x - 10);

  // ---- top-left: title, artist • difficulty, autoplay, hearts ----
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = UI.colors.text;
  ctx.font = `800 ${HUD.titleSize}px "Outfit", system-ui, sans-serif`;
  ctx.shadowBlur = 8;
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.fillText(fitText(s.song ? s.song.title : '', leftMaxW), HUD.x, HUD.titleY);
  ctx.shadowBlur = 0;

  ctx.fillStyle = UI.colors.textMuted;
  ctx.font = `500 ${HUD.artistSize}px "Inter", system-ui, sans-serif`;
  const artist = (s.song ? s.song.artist : 'ISHEMA Ensemble') || 'ISHEMA Ensemble';
  const diffLabel = s.diffSettings ? s.diffSettings.label : '';
  ctx.fillText(fitText(artist + '  •  ' + diffLabel, leftMaxW), HUD.x, HUD.artistY);

  if (s.autoplay) {
    ctx.fillStyle = UI.colors.cyanBright;
    ctx.font = `800 ${HUD.autoplaySize}px "Outfit", system-ui, sans-serif`;
    ctx.fillText('AUTOPLAY', HUD.x, HUD.autoplayY);
  }

  // hearts: filled = lives remaining, dim outline = lost
  const maxLives = s.livesMax || 5;
  for (let i = 0; i < maxLives; i++) {
    const hx = HUD.x + 7 + i * HUD.heartGap;
    const alive = i < (s.lives || 0);
    drawHeart(hx, HUD.heartsY - 5, HUD.heartSize, alive);
  }
  ctx.restore();

  // ---- top centre: score + multiplier ----
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = UI.colors.text;
  ctx.font = scoreFont;
  ctx.shadowBlur = 8;
  ctx.shadowColor = UI.colors.scoreGlow;
  ctx.fillText(scoreText, W / 2, UI.score.y);
  ctx.shadowBlur = 0;
  ctx.fillStyle = s.starActive ? UI.colors.star : UI.colors.text;
  ctx.font = `800 ${UI.score.multiplierSize}px "Outfit", system-ui, sans-serif`;
  ctx.fillText('x' + (s.multiplier || 1), W / 2, UI.score.multiplierY);
  ctx.restore();

  // no-fail / fps indicators
  if (s.settings && s.settings.noFail) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '600 10px "Inter", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('NO FAIL', UI.hud.x, H - 12);
    ctx.restore();
  }
  if (s.settings && s.settings.showFPS) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '600 10px monospace';
    ctx.textAlign = 'right';
    ctx.fillText((s.fps || 0) + ' FPS', W - 16, H - 12);
    ctx.restore();
  }
}

function drawHeart(x, y, size, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, size * 0.32);
  ctx.bezierCurveTo(-size * 0.05, size * 0.05, -size * 0.55, 0, -size * 0.5, -size * 0.32);
  ctx.bezierCurveTo(-size * 0.46, -size * 0.72, -size * 0.08, -size * 0.62, 0, -size * 0.28);
  ctx.bezierCurveTo(size * 0.08, -size * 0.62, size * 0.46, -size * 0.72, size * 0.5, -size * 0.32);
  ctx.bezierCurveTo(size * 0.55, 0, size * 0.05, size * 0.05, 0, size * 0.32);
  ctx.closePath();
  if (filled) {
    ctx.fillStyle = UI.colors.heart;
    ctx.shadowBlur = 8;
    ctx.shadowColor = UI.colors.heart;
    ctx.fill();
  } else {
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = UI.colors.heartLost;
    ctx.stroke();
  }
  ctx.restore();
}

function drawCombo(g, s, e) {
  if (!s.combo) return;
  const C = UI.combo;
  const bump = 1 + 0.25 * Math.max(0, Math.min(1, s.comboFlash || 0));
  ctx.save();
  ctx.translate(W / 2, H * C.y);
  ctx.scale(bump, bump);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = UI.colors.combo;
  ctx.font = `900 ${C.size}px "Outfit", system-ui, sans-serif`;
  ctx.shadowBlur = 18;
  ctx.shadowColor = UI.colors.comboGlow;
  ctx.fillText(String(s.combo), 0, 0);
  ctx.restore();
}

function drawMeters(g, s, e) {
  const R = UI.rock;

  // ROCK meter (vertical, right side, inside the frame)
  const frac = Math.max(0, Math.min(1, (s.rock != null ? s.rock : R.start) / 100));
  const h = R.bottom - R.top;
  let col = UI.colors.rock;
  if (frac < R.dangerPct) col = UI.colors.rockDanger;
  else if (frac < R.midPct) col = UI.colors.rockMid;

  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  roundRect(ctx, R.x, R.top, R.width, h, R.width / 2);
  ctx.fill();
  if (frac > 0.001) {
    const fh = Math.max(R.width, h * frac);
    ctx.fillStyle = col;
    if (frac < R.dangerPct) {
      const pulse = 0.55 + 0.45 * Math.sin(performance.now() / 110);
      ctx.globalAlpha = 0.65 + 0.35 * pulse;
      ctx.shadowBlur = 14 * pulse;
      ctx.shadowColor = UI.colors.rockDanger;
    }
    roundRect(ctx, R.x, R.top + (h - fh), R.width, fh, R.width / 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.font = `700 ${R.labelSize}px "Outfit", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('ROCK', R.labelX, R.labelY);
  ctx.restore();

  // STAR gauge (horizontal pill, right aligned under the meter)
  const S = UI.star;
  const sf = Math.max(0, Math.min(1, (s.starPower || 0) / 100));
  ctx.save();
  ctx.fillStyle = 'rgba(10,8,26,0.65)';
  roundRect(ctx, S.x, S.y, S.width, S.height, S.height / 2);
  ctx.fill();
  if (sf > 0.001) {
    const full = sf >= 0.999;
    if (full) {
      const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 140);
      ctx.shadowBlur = 16 * pulse;
      ctx.shadowColor = UI.colors.star;
      ctx.globalAlpha = 0.85 + 0.15 * pulse;
    }
    ctx.fillStyle = UI.colors.star;
    roundRect(ctx, S.x, S.y, Math.max(S.height, S.width * sf), S.height, S.height / 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.fillStyle = C.hexffffff;
  ctx.font = `800 ${S.labelSize}px "Outfit", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('STAR', S.x + S.width / 2, S.y + S.height / 2 + 0.5);
  ctx.restore();
}

function drawProgressBar(g, s) {
  const P = UI.progress;
  ctx.save();
  ctx.fillStyle = P.track;
  ctx.fillRect(0, 0, W, P.height);
  ctx.fillStyle = P.fill;
  ctx.shadowBlur = 10;
  ctx.shadowColor = P.fill;
  ctx.fillRect(0, 0, W * Math.max(0, Math.min(1, s.progress || 0)), P.height);
  ctx.restore();
}

function drawCountdown(g, s) {
  const n = Math.ceil(-s.songTime);
  if (n <= 0) return;
  const reduce = typeof document !== 'undefined' && document.body && document.body.classList.contains('reduce-fx');
  const cx = W / 2;
  const cy = H * 0.42;
  const pulse = reduce ? 1 : 1 + Math.sin(performance.now() / 180) * 0.03;
  const radius = Math.min(W, H) * 0.16 * pulse;
  const fraction = 1 - ((-s.songTime % 1) + 1) % 1;
  ctx.save();
  ctx.lineWidth = Math.max(4, H * 0.007);
  ctx.strokeStyle = withAlpha(C.hexffffff, 0.18);
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = ACCENT[theme] || C.hex22d3ee;
  ctx.lineCap = 'round';
  ctx.shadowBlur = 18;
  ctx.shadowColor = ctx.strokeStyle;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fraction);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = 0.95;
  ctx.fillStyle = C.hexffffff;
  ctx.shadowBlur = 30;
  ctx.font = `900 ${Math.max(80, H * 0.25)}px Outfit, system-ui, sans-serif`;
  ctx.fillText(String(n), cx, cy);
  ctx.shadowBlur = 0;
  ctx.font = `700 ${Math.max(13, H * 0.024)}px Outfit, system-ui, sans-serif`;
  ctx.fillText(i18n.t('getReady'), cx, cy + radius + H * 0.055);
  ctx.restore();
}

function drawPausedOverlay(g, s) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/* ---------- editor rendering ---------- */
export function drawEditor(view) {
  const { waveform, notes, viewStart, viewEnd, hoverTime, bpm, snap, selectedLane } = view;
  drawLetterbox();
  ctx.save();
  applyStageTransform();
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  ctx.fillStyle = C.hex0a0c10;
  ctx.fillRect(0, 0, W, H);
  const topPad = 40;
  const bottomPad = 60;
  const laneH = (H - topPad - bottomPad) / 5;
  // lanes
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(0, topPad + i * laneH, W, laneH);
    ctx.fillStyle = LANE_COLORS[i];
    ctx.globalAlpha = 0.5;
    ctx.fillRect(0, topPad + i * laneH, 4, laneH);
    ctx.globalAlpha = 1;
  }
  // waveform
  if (waveform) {
    const span = viewEnd - viewStart;
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = C.hex4ade80;
    ctx.beginPath();
    const mid = H / 2;
    const step = 2;
    for (let px = 0; px < W; px += step) {
      const t = viewStart + (px / W) * span;
      const v = waveform.sample(t);
      const y = mid - v * (H * 0.22);
      if (px === 0) ctx.moveTo(px, y); else ctx.lineTo(px, y);
    }
    ctx.stroke();
    ctx.restore();
  }
  // beat grid
  if (bpm) {
    const beat = 60 / bpm;
    const span = viewEnd - viewStart;
    const sub = 1 / snap;
    const stepT = beat * sub;
    let t = Math.ceil(viewStart / stepT) * stepT;
    for (; t < viewEnd; t += stepT) {
      const x = ((t - viewStart) / span) * W;
      const isBar = Math.abs((t / (beat * 4)) - Math.round(t / (beat * 4))) < 1e-6;
      ctx.strokeStyle = isBar ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.07)';
      ctx.beginPath();
      ctx.moveTo(x, topPad);
      ctx.lineTo(x, H - bottomPad);
      ctx.stroke();
    }
  }
  // notes
  const span = viewEnd - viewStart;
  for (const n of notes) {
    if (n.time < viewStart - 1 || n.time > viewEnd + 1) continue;
    const x = ((n.time - viewStart) / span) * W;
    const y = topPad + n.lane * laneH;
    const h = laneH * 0.5;
    ctx.fillStyle = LANE_COLORS[n.lane];
    ctx.fillRect(x - 4, y + (laneH - h) / 2, 8, h);
    if (n.length > 0) {
      const x2 = ((n.time + n.length - viewStart) / span) * W;
      ctx.globalAlpha = 0.5;
      ctx.fillRect(x, y + laneH / 2 - 3, x2 - x, 6);
      ctx.globalAlpha = 1;
    }
  }
  // cursor
  const cx = ((hoverTime - viewStart) / span) * W;
  ctx.strokeStyle = C.hex06b6d4;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, topPad);
  ctx.lineTo(cx, H - bottomPad);
  ctx.stroke();
  // playhead
  if (view.playhead != null) {
    const px = ((view.playhead - viewStart) / span) * W;
    ctx.strokeStyle = C.hexf9e300;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, H);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawIdle(dt = 0.016) {
  stopNeonVideo();
  activeTileRect = null;
  const g = geom();
  const reduce = typeof document !== 'undefined' && document.body && document.body.classList.contains('reduce-fx');
  const info = neonBeatInfo(null);
  particles.update(dt);
  drawLetterbox();
  ctx.save();
  applyStageTransform();
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  drawNeonBackdrop(g, null, reduce);
  drawNeonEqualizer(g, { songTime: 0, engine: { beatDuration: 0.5 } }, true);
  drawNeonTopWaves(g, null, true);
  drawNeonFloatNotes(g, null, reduce);
  drawNeonLanes(g, null, reduce, info);
  drawNeonPads(g, { laneFlash: [] }, reduce, info);
  drawNeonBottomWaves(g, null, true);
  particles.draw(ctx);
  ctx.restore();
}

/* ---------- tile feedback (called from the hit/miss callbacks) ---------- */
let fxReduce = false;
// Gameplay look: no hit burst and no miss burst on the board. Kept as no-ops
// so callers do not need to change.
export function laneHitFx() {}
export function laneMissFx() {}

export function getSize() { return { W, H }; }
