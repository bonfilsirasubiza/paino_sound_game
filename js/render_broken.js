import * as particles from './particles.js';
import { CONFIG } from './config.js';

const LANE_COLORS = ['#22c55e', '#ef4444', '#f59e0b', '#3b82f6', '#a855f7'];
const LANE_GLOW = ['#4ade80', '#f87171', '#fbbf24', '#60a5fa', '#c084fc'];

// --- Neon synthwave theme constants (easy to change) ---
const BG_COLOR = '#0a0a1e';       // dark purple-black
const FRAME_COLOR = '#00f5d4';    // neon cyan
const ACCENT_CYAN = '#06ffff';
const ACCENT_MAGENTA = '#ff0afl';
const ACCENT_PINK = '#ff2d95';
const TEXT_WHITE = '#e0e0e0';
const TEXT_GRAY = '#aaa';
const SCORE_GLOW = 'rgba(6,255,255,0.6)';
const COMBO_GLOW = 'rgba(245,166,35,0.5)';
const JUDGE_PERFECT_COLOR = '#f0f0f0';
const JUDGE_GOOD_COLOR = '#a8f0a8';
const JUDGE_MISS_COLOR = '#ff5f5f';

// --- Perspective grid ---
const GRID_COLORS = ['#ff0afl', '#0affff', '#ff29ce']; // magenta, cyan, pink
const VANISHING_POINT_X = 0.5; // 50% of width
const VANISHING_POINT_Y = 0.34; // 34% of height
const GRID_LINE_WIDTH = 1;
const GRID_OPACITY = 0.6;

// --- Layer order constants ---
const LAYER_BACKGROUND = 0;
const LAYER_GRID = 1;
const LAYER_PARTICLES = 2;
const LAYER_FRAME = 3;
const LAYER_NOTES = 4;
const LAYER_HIT_EFFECTS = 5;
const LAYER_ROCK_METER = 6;
const LAYER_STAR_GAUGE = 7;
const LAYER_COMBO = 8;
const LAYER_JUDGEMENT = 9;
const LAYER_HUD = 10;

// --- Sizing constants (relative to screen width/height) ---
const FRAME_TOP_RATIO = 0.02;      // frame starts 2% from top
const FRAME_BOTTOM_RATIO = 0.87; // frame ends at 87% height
const FRAME_MARGIN_RATIO = 0.06; // 6% margins
const PROGRESS_BAR_HEIGHT_RATIO = 0.006; // 4-6px at 1080p
const NOTE_WIDTH_RATIO = 0.19;   // 19% of screen width
const NOTE_HEIGHT_RATIO = 0.21;  // 21% of screen height
const HIT_LINE_HEIGHT_RATIO = 3; // px, absolute-ish
const SCORE_FONT_RATIO = 0.026;  // ~28px at 1080p (0.026 * W)
const COMBO_FONT_RATIO = 0.033;  // ~36px at 1080p
const HEART_SIZE_RATIO = 0.015;  // hearts
const ROCK_METER_WIDTH_RATIO = 0.05; // 5% of width
const STAR_GAUGE_HEIGHT_RATIO = 0.02; // 2% of height
const STAR_LABEL_FONT_RATIO = 0.008; // 10px at 1080p

export { BG_COLOR, FRAME_COLOR, ACCENT_CYAN, ACCENT_MAGENTA, ACCENT_PINK, TEXT_WHITE, TEXT_GRAY, SCORE_GLOW, COMBO_GLOW, JUDGE_PERFECT_COLOR, JUDGE_GOOD_COLOR, JUDGE_MISS_COLOR, GRID_COLORS, VANISHING_POINT_X, VANISHING_POINT_Y, GRID_LINE_WIDTH, GRID_OPACITY, LAYER_BACKGROUND, LAYER_GRID, LAYER_PARTICLES, LAYER_FRAME, LAYER_NOTES, LAYER_HIT_EFFECTS, LAYER_ROCK_METER, LAYER_STAR_GAUGE, LAYER_COMBO, LAYER_JUDGEMENT, LAYER_HUD, FRAME_TOP_RATIO, FRAME_BOTTOM_RATIO, FRAME_MARGIN_RATIO, PROGRESS_BAR_HEIGHT_RATIO, NOTE_WIDTH_RATIO, NOTE_HEIGHT_RATIO, HIT_LINE_HEIGHT_RATIO, SCORE_FONT_RATIO, COMBO_FONT_RATIO, HEART_SIZE_RATIO, ROCK_METER_WIDTH_RATIO, STAR_GAUGE_HEIGHT_RATIO, STAR_LABEL_FONT_RATIO };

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


export function init(c) {
  canvas = c;
  ctx = canvas.getContext('2d', { alpha: true });
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  initBeams();
  ensureBoardImg();
}

export function getCanvas() { return canvas; }

function resize() {
  dpr = Math.max(1, window.devicePixelRatio || 1);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.floor(W * dpr);
  canvas.height = Math.floor(H * dpr);
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

export function setTheme(t) {
  theme = THEMES[t] ? t : 'neon';
  if (typeof document !== 'undefined') {
    document.body.classList.toggle('theme-rwanda', theme === 'rwanda');
  }
}
export function setLeftHanded(v) { leftHanded = v; }
export function getTheme() { return theme; }
export function setLanes(n) { laneCount = (n === 5) ? 5 : 4; }
export function getLanes() { return laneCount; }
export function setBoardStyle(style) { boardStyle = style; }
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
  neon:   { accent: '#06b6d4', accent2: '#a855f7', stageA: '#0b1020', stageB: '#050608', hue: 190, divider: '150,220,255', horizon: '6,182,212',   bodyTop: 'rgba(6,182,212,0.10)',  bodyBot: 'rgba(168,85,247,0.12)' },
  rwanda: { accent: '#00a650', accent2: '#f9e300', stageA: '#031a4d', stageB: '#02060f', hue: 150, divider: '249,227,0',   horizon: '249,227,0',   bodyTop: 'rgba(0,35,149,0.20)',   bodyBot: 'rgba(0,166,80,0.14)' },
  ocean:  { accent: '#0ea5e9', accent2: '#2dd4bf', stageA: '#04263a', stageB: '#010a14', hue: 200, divider: '125,211,252', horizon: '14,165,233',  bodyTop: 'rgba(14,165,233,0.12)', bodyBot: 'rgba(45,212,191,0.10)' },
  sunset: { accent: '#f97316', accent2: '#ec4899', stageA: '#2b0f1a', stageB: '#0d0509', hue: 25,  divider: '253,186,116', horizon: '249,115,22',  bodyTop: 'rgba(249,115,22,0.12)', bodyBot: 'rgba(236,72,153,0.10)' },
  violet: { accent: '#a855f7', accent2: '#6366f1', stageA: '#1a0f2e', stageB: '#070312', hue: 270, divider: '216,180,254', horizon: '168,85,247',  bodyTop: 'rgba(168,85,247,0.12)', bodyBot: 'rgba(99,102,241,0.10)' }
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
  white:    { a: '#f6f8ff', b: '#e6ecfb', ink: '#101828', divider: '40,60,110', horizon: '90,120,200', bodyTop: 'rgba(30,50,110,0.10)', bodyBot: 'rgba(60,90,180,0.14)' },
  darkblue: { a: '#07204f', b: '#02081c', ink: '#eaf2ff', divider: '150,190,255', horizon: '90,150,255', bodyTop: 'rgba(40,90,200,0.14)', bodyBot: 'rgba(20,50,140,0.18)' }
};
export function setBoardBg(mode) {
  boardBg = BOARD_BG[mode] ? mode : 'default';
}

// Phone/touch mode: draws visible tap pads below the hit line so players know
// where to touch (input maps touches to lanes by x-position on the canvas).
let touchMode = false;
export function setTouchMode(on) { touchMode = !!on; }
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
  // New layout: frame with margins, progress bar at top, play area below.
  const hitLineY = H - Math.max(70, Math.min(110, H * 0.14));
  // New: frame starts at top margin, ends at 87% height, with 6% side margins
  const topMargin = H * FRAME_TOP_RATIO;
  const bottomMargin = H * (1 - FRAME_BOTTOM_RATIO);
  const sideMarginW = W * FRAME_MARGIN_RATIO;
  const playWidth = W - sideMarginW * 2;
  const playHeight = H * FRAME_BOTTOM_RATIO - topMargin;

  return {
    hitLineY,
    centerX: W / 2,
    // Play area center (where notes fall)
    playCenterX: W / 2,
    playTopY: topMargin,
    playBottomY: H - bottomMargin,
    playWidth,
    playHeight,
    laneCount,
    // Progress bar at very top
    progressBarY: 0,
    progressBarHeight: PROGRESS_BAR_HEIGHT_RATIO * H,
    // Score position (top-center)
    scoreY: topMargin / 2,
    // Combo position (center of play area)
    comboY: topMargin + playHeight * 0.33,
    // Judgement text position (upper middle, about 15% from top)
    judgementY: topMargin + playHeight * 0.15,
    // ROCK meter right side (28% to 68% of screen height)
    rockTopY: H * 0.28,
    rockBottomY: H * 0.68,
    // STAR gauge (just below ROCK meter, about 73% from top)
    starY: H * 0.73,
    // Hearts/lives position (top-left)
    heartsY: topMargin + 20,
    // Autoplay badge position
    autoplayY: topMargin + 78,
  };
}



// ============================================================
// Step 1: Synthwave perspective grid background
// Draws neon lines converging to a vanishing point near center (50% x, 34% y).
// ---------------------------------------------------------------------------
function drawGrid() {
  ctx.save();
  ctx.lineWidth = GRID_LINE_WIDTH;
  const cx = W / 2;
  const cy = H * VANISHING_POINT_Y;
  for (let i = 0; i <= 20; i++) {
    const y = H * (0.05 + i * 0.045);
    const progress = i / 20;
    const opacity = GRID_OPACITY * (1 - progress);
    const colorIdx = Math.floor(progress * (GRID_COLORS.length - 1));
    const color = GRID_COLORS[colorIdx];
    ctx.strokeStyle = color;
    ctx.globalAlpha = opacity;
    const scale = y / (H * VANISHING_POINT_Y);
    const leftX = cx - (W / 2) * (1 - scale);
    const rightX = cx + (W / 2) * (1 - scale);
    ctx.beginPath();
    ctx.moveTo(leftX, y);
    ctx.lineTo(rightX, y);
    ctx.stroke();
  }
  ctx.restore();
}
export const TRAVEL_BASE = { easy: 2.6, normal: 2.2, hard: 1.9, expert: 1.6 };

// Seconds a tile takes to travel from the top of the board to the hit line.
// Speed 1..5 (default 2) scales travel 1.3x slower .. 1.3x faster.
export function travelTimeFor(diff, noteSpeed) {
  const base = TRAVEL_BASE[diff] || TRAVEL_BASE.normal;
  const f = Math.pow(1.3, (3 - (noteSpeed || 2)) / 2);
  return base * f;
}

function spawnAheadTime(s) {
  const diff = (s && s.difficulty) || 'normal';
  const speed = s && s.settings ? (s.settings.noteSpeed || 2) : 2;
  let t = travelTimeFor(diff, speed);
  // Optional tempo surge shortens travel by at most 15% (eased).
  const surge = (s && s.tempoSurge) || 1;
  t = Math.max(t * 0.85, t * surge);
  return t;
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
  const g = geom();
  const norm = (x - g.centerX) / g.halfAtHit;
  if (norm < -1.05 || norm > 1.05) return -1;
  let lane = Math.floor(((Math.max(-1, Math.min(0.999, norm)) + 1) / 2) * laneCount);
  if (leftHanded) lane = laneCount - 1 - lane;
  return Math.max(0, Math.min(laneCount - 1, lane));
}

export function draw(gameState, dt = 0.016) {
  particles.update(dt);
  const s = gameState;
  const e = theme;
  if (s && s.laneCount) laneCount = s.laneCount;
  const g = geom();

  // stage background
  const sc = stageColors(e);
  const grad = ctx.createRadialGradient(g.centerX, H * 0.55, H * 0.1, g.centerX, H * 0.55, H * 0.9);
  grad.addColorStop(0, sc.a);
  grad.addColorStop(1, sc.b);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  const reduce = s && s.settings ? s.settings.reduceEffects : false;

  drawBoardBackdrop(g);
  if (!reduce) drawBeams(dt, e);
  drawHighway(g, e, s);
  drawLaneHighlights(g, s);

  if (s && (s.phase === 'playing' || s.phase === 'countdown')) {
    drawSustainsAndNotes(g, s);
    drawHitLine(g, s, e);
    particles.draw(ctx);
  } else {
    particles.draw(ctx);
  }

  if (s && (s.phase === 'playing' || s.phase === 'countdown' || s.phase === 'paused')) {
    drawHUD(g, s, e);
    if (s.phase === 'countdown') drawCountdown(g, s);
    if (s.phase === 'paused') drawPausedOverlay(g, s);
  }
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
    ctx.fillStyle = '#ffffff';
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
  const { hitLineY, horizonY, halfAtHit, halfAtHorizon, centerX } = g;
  const shakeX = s && s.shake ? (Math.random() - 0.5) * s.shake : 0;
  const shakeY = s && s.shake ? (Math.random() - 0.5) * s.shake : 0;

  ctx.save();
  ctx.translate(shakeX, shakeY);

  // highway body
  const tp = boardTheme();
  const bodyGrad = ctx.createLinearGradient(0, horizonY, 0, hitLineY);
  bodyGrad.addColorStop(0, tp.bodyTop);
  bodyGrad.addColorStop(1, tp.bodyBot);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(centerX - halfAtHorizon, horizonY);
  ctx.lineTo(centerX + halfAtHorizon, horizonY);
  ctx.lineTo(centerX + halfAtHit, hitLineY);
  ctx.lineTo(centerX - halfAtHit, hitLineY);
  ctx.closePath();
  ctx.fill();

  // lane dividers pulse with the beat
  const bpm = (s && s.chart && s.chart.bpm) ? s.chart.bpm : 0;
  const beatT = (s && typeof s.songTime === 'number') ? s.songTime : (performance.now() / 1000);
  const pulse = bpm ? (0.5 + 0.5 * Math.sin(beatT * (bpm / 60) * Math.PI * 2)) : 0.5;
  for (let i = 0; i <= laneCount; i++) {
    const norm = -1 + (i / laneCount) * 2;
    const xTop = centerX + norm * halfAtHorizon;
    const xBot = centerX + norm * halfAtHit;
    ctx.strokeStyle = `rgba(${tp.divider},${0.07 + 0.12 * pulse})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(xTop, horizonY);
    ctx.lineTo(xBot, hitLineY);
    ctx.stroke();
  }

  // lane tint strips
  for (let i = 0; i < laneCount; i++) {
    const n0 = -1 + (i / laneCount) * 2;
    const n1 = -1 + ((i + 1) / laneCount) * 2;
    const c = LANE_COLORS[i];
    ctx.globalAlpha = 0.06;
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(centerX + n0 * halfAtHorizon, horizonY);
    ctx.lineTo(centerX + n1 * halfAtHorizon, horizonY);
    ctx.lineTo(centerX + n1 * halfAtHit, hitLineY);
    ctx.lineTo(centerX + n0 * halfAtHit, hitLineY);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // glowing edges
  ctx.shadowBlur = 18;
  ctx.shadowColor = ACCENT[e];
  ctx.strokeStyle = ACCENT[e];
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(centerX - halfAtHorizon, horizonY);
  ctx.lineTo(centerX - halfAtHit, hitLineY);
  ctx.moveTo(centerX + halfAtHorizon, horizonY);
  ctx.lineTo(centerX + halfAtHit, hitLineY);
  ctx.stroke();
  ctx.shadowBlur = 0;

  // horizon glow
  const hg = ctx.createLinearGradient(0, horizonY - 20, 0, horizonY + 20);
  hg.addColorStop(0, 'rgba(255,255,255,0)');
  hg.addColorStop(0.5, `rgba(${tp.horizon},0.35)`);
  hg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hg;
  ctx.fillRect(centerX - halfAtHorizon, horizonY - 20, halfAtHorizon * 2, 40);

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
    ctx.globalAlpha = 0.35 * f;
    ctx.fillStyle = LANE_GLOW[i];
    ctx.shadowBlur = 24 * f;
    ctx.shadowColor = LANE_GLOW[i];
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
  ctx.shadowColor = flash > 0.1 ? '#ffffff' : ACCENT[e];
  ctx.strokeStyle = flash > 0.1 ? '#ffffff' : ACCENT[e];
  ctx.lineWidth = 3 + flash * 3;
  ctx.beginPath();
  ctx.moveTo(centerX - halfAtHit, hitLineY);
  ctx.lineTo(centerX + halfAtHit, hitLineY);
  ctx.stroke();
  ctx.restore();

  // Touch pads (phones): one visible pad per lane below the hit line.
  if (touchMode && s) drawTouchPads(g, s, e);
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
    ctx.fillStyle = '#ffffff';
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

function drawHUD(g, s, e) {
  const accent = ACCENT[e];
  // progress bar
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(0, 0, W, 6);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, W * (s.progress || 0), 6);

  // score top center
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = `800 ${Math.max(26, W * 0.045)}px system-ui, sans-serif`;
  ctx.shadowBlur = 12;
  ctx.shadowColor = accent;
  ctx.fillText(String(Math.round(s.score + s.sustainScore)).padStart(6, '0'), W / 2, 52);
  ctx.restore();

  // multiplier
  if (s.multiplier > 1) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = s.starActive ? '#f9e300' : '#fff';
    ctx.font = `700 ${Math.max(14, W * 0.02)}px system-ui, sans-serif`;
    ctx.fillText('x' + s.multiplier, W / 2, 78);
    ctx.restore();
  }

  // song info top-left
  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = `600 ${Math.max(12, W * 0.014)}px system-ui, sans-serif`;
  ctx.fillText(s.song ? s.song.title : '', 18, 34);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = `500 ${Math.max(11, W * 0.012)}px system-ui, sans-serif`;
  ctx.fillText((s.song ? s.song.artist : '') + '  •  ' + (s.diffSettings ? s.diffSettings.label : ''), 18, 54);
  ctx.restore();

  // Ubuzima lives / Classic rule indicator
  if (s.gameMode === 'lives' || s.gameMode === 'classic') {
    ctx.save();
    ctx.textAlign = 'left';
    ctx.font = `${Math.max(14, W * 0.018)}px system-ui, sans-serif`;
    let hearts = '';
    for (let i = 0; i < (s.livesMax || 1); i++) hearts += i < (s.lives || 0) ? '\u2665 ' : '\u2661 ';
    ctx.fillStyle = (s.lives || 0) <= 1 ? '#ef4444' : '#f472b6';
    ctx.fillText(hearts.trim(), 18, s.autoplay ? 100 : 78);
    ctx.restore();
  }

  // combo center
  if (s.combo >= 5) {
    ctx.save();
    ctx.textAlign = 'center';
    const fire = s.settings.reduceEffects ? '' : '🔥';
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = s.comboFlash > 0.4 ? '#fff' : '#fbbf24';
    ctx.font = `900 ${Math.max(34, W * 0.06)}px system-ui, sans-serif`;
    ctx.shadowBlur = 18;
    ctx.shadowColor = '#f97316';
    ctx.fillText(String(s.combo), W / 2, H * 0.34);
    if (s.combo >= 30) {
      ctx.font = `700 ${Math.max(14, W * 0.02)}px system-ui, sans-serif`;
      ctx.fillText('ON FIRE ' + fire, W / 2, H * 0.34 + 30);
    }
    ctx.restore();
  }

  // rock meter (right side vertical)
  const rmX = W - 38;
  const rmTop = H * 0.28;
  const rmH = H * 0.4;
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  roundRect(ctx, rmX - 10, rmTop, 20, rmH, 10);
  ctx.fill();
  const rockFrac = Math.max(0, Math.min(1, s.rock / 100));
  const rockColor = rockFrac > 0.5 ? '#22c55e' : rockFrac > 0.25 ? '#f59e0b' : '#ef4444';
  ctx.fillStyle = rockColor;
  const rh = rmH * rockFrac;
  roundRect(ctx, rmX - 10, rmTop + (rmH - rh), 20, rh, 10);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = '600 10px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('ROCK', rmX, rmTop - 8);
  ctx.restore();

  // star power bar (right side, above rock)
  const spTop = H * 0.72;
  const spH = 16;
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  roundRect(ctx, rmX - 70, spTop, 60, spH, 8);
  ctx.fill();
  const spFrac = Math.max(0, Math.min(1, s.starPower / 100));
  const spGrad = ctx.createLinearGradient(rmX - 70, 0, rmX - 10, 0);
  spGrad.addColorStop(0, '#f9e300');
  spGrad.addColorStop(1, '#06b6d4');
  ctx.fillStyle = spGrad;
  roundRect(ctx, rmX - 70, spTop, 60 * spFrac, spH, 8);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '700 9px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText(s.starActive ? 'SP ACTIVE' : (spFrac >= 1 ? 'SPACE!' : 'STAR'), rmX - 40, spTop + 11);
  ctx.restore();

  // no fail indicator
  if (s.settings.noFail) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '600 11px system-ui';
    ctx.textAlign = 'left';
    ctx.fillText('NO FAIL', 18, H - 16);
    ctx.restore();
  }

  // FPS
  if (s.settings.showFPS) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '600 12px monospace';
    ctx.textAlign = 'right';
    ctx.fillText((s.fps || 0) + ' FPS', W - 16, H - 16);
    ctx.restore();
  }

  // autoplay badge
  if (s.autoplay) {
    ctx.save();
    ctx.fillStyle = '#22d3ee';
    ctx.font = '700 12px system-ui';
    ctx.textAlign = 'left';
    ctx.fillText('AUTOPLAY', 18, 78);
    ctx.restore();
  }
}

function drawCountdown(g, s) {
  const n = Math.ceil(-s.songTime);
  if (n <= 0) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = '#fff';
  ctx.shadowBlur = 30;
  ctx.shadowColor = ACCENT[theme];
  ctx.font = `900 ${Math.max(80, H * 0.25)}px system-ui, sans-serif`;
  ctx.fillText(String(n), W / 2, H * 0.45);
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
  ctx.fillStyle = '#0a0c10';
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
    ctx.strokeStyle = '#4ade80';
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
  ctx.strokeStyle = '#06b6d4';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, topPad);
  ctx.lineTo(cx, H - bottomPad);
  ctx.stroke();
  // playhead
  if (view.playhead != null) {
    const px = ((view.playhead - viewStart) / span) * W;
    ctx.strokeStyle = '#f9e300';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, H);
    ctx.stroke();
  }
}

export function drawIdle(dt = 0.016) {
  const e = theme;
  const g = geom();
  const sc = stageColors(e);
  const grad = ctx.createRadialGradient(g.centerX, H * 0.55, H * 0.1, g.centerX, H * 0.55, H * 0.9);
  grad.addColorStop(0, sc.a);
  grad.addColorStop(1, sc.b);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  drawBoardBackdrop(g);
  drawBeams(dt, e);
  drawHighway(g, e, null);
  particles.update(dt);
  particles.draw(ctx);
}

/* ---------- tile feedback (called from the hit/miss callbacks) ----------
   Kept as no-ops on purpose: the board stays clean (no spark/particle
   circles flying around) and only the song audio is heard while playing. */
export function laneHitFx() {}

export function laneMissFx() {}

export function getSize() { return { W, H }; }
