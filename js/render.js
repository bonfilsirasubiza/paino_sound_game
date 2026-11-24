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
let W = 0, H = 0;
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
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  initBeams();
  ensureBoardImg();
  ensurePhotoImg();
}

export function getCanvas() { return canvas; }

// Layout the 430x860 stage inside the window: contain by height, centre it,
// and leave the sides for the blurred backdrop.
function resize() {
  dpr = Math.max(1, window.devicePixelRatio || 1);
  const winW = window.innerWidth;
  const winH = window.innerHeight;
  const scale = Math.min(winW / STAGE_W, winH / STAGE_H);
  const w = STAGE_W * scale;
  const h = STAGE_H * scale;
  stageCss = { x: (winW - w) / 2, y: (winH - h) / 2, w, h, scale };
  W = STAGE_W;
  H = STAGE_H;
  canvas.width = Math.floor(winW * dpr);
  canvas.height = Math.floor(winH * dpr);
  canvas.style.width = winW + 'px';
  canvas.style.height = winH + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Keep DOM overlays (pause button, HUD) inside the stage.
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.style.setProperty('--stage-top', Math.round(stageCss.y) + 'px');
    root.style.setProperty('--stage-right', Math.round(winW - stageCss.x - stageCss.w) + 'px');
    root.style.setProperty('--stage-left', Math.round(stageCss.x) + 'px');
    root.style.setProperty('--stage-bottom', Math.round(winH - stageCss.y - stageCss.h) + 'px');
    root.style.setProperty('--stage-width', Math.round(stageCss.w) + 'px');
    root.style.setProperty('--stage-height', Math.round(stageCss.h) + 'px');
  }
}

// Map CSS client pixels (touch/mouse) into the logical 430x860 stage.
function clientToStage(x, y) {
  return {
    x: (x - stageCss.x) / stageCss.scale,
    y: (y - stageCss.y) / stageCss.scale
  };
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
export function setLanes(n) { laneCount = (n === 5) ? 5 : 4; }
export function getLanes() { return laneCount; }
export function setBoardStyle(style) { boardStyle = style === 'tiles' ? 'tiles' : 'classic'; }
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
  // Vertical board: lanes are straight, top-to-bottom columns (no perspective).
  const hitLineY = H - Math.max(70, Math.min(110, H * 0.14));
  const halfAtHit = Math.min(W * 0.44, 360);
  return { W, H, hitLineY, horizonY: 0, halfAtHit, halfAtHorizon: halfAtHit, centerX: W / 2 };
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
  const g = geom();
  const lx = clientToStage(x, 0).x;
  const norm = (lx - g.centerX) / g.halfAtHit;
  if (norm < -1.05 || norm > 1.05) return -1;
  let lane = Math.floor(((Math.max(-1, Math.min(0.999, norm)) + 1) / 2) * laneCount);
  if (leftHanded) lane = laneCount - 1 - lane;
  return Math.max(0, Math.min(laneCount - 1, lane));
}

export function draw(gameState, dt = 0.016) {
  particles.update(dt);
  lastDt = dt;
  const s = gameState;
  const e = theme;
  if (s && s.laneCount) laneCount = s.laneCount;
  const g = geom();
  const reduce = s && s.settings ? s.settings.reduceEffects : false;
  fxReduce = !!reduce;

  // Section A: blurred, dimmed backdrop fills the wide-screen letterbox area.
  drawLetterbox();

  ctx.save();
  applyStageTransform();
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();

  // Section B: photo + purple overlay + vignette + synthwave grid + bokeh.
  drawStageBackground(g, s, e, reduce, dt);

  const tiles = !!(s && s.boardStyle === 'tiles' && (s.phase === 'playing' || s.phase === 'countdown' || s.phase === 'paused'));
  if (!tiles && !reduce) drawBeams(dt, e);

  // Section C: play-area frame and lane separators.
  drawHighway(g, e, s);
  drawLaneHighlights(g, s);

  if (s && (s.phase === 'playing' || s.phase === 'countdown')) {
    // Section G/H: tiles painted from the audio clock.
    if (tiles) drawTiles(g, s, e, reduce); else drawSustainsAndNotes(g, s);
    drawHitLine(g, s, e);
    if (tiles) drawHitRipples(g, s, e, reduce);
    particles.draw(ctx);
  } else {
    particles.draw(ctx);
  }

  if (s && (s.phase === 'playing' || s.phase === 'countdown' || s.phase === 'paused')) {
    // Section O layer order: meters -> combo -> judgement -> HUD -> progress.
    drawMeters(g, s, e);
    drawCombo(g, s, e);
    drawJudgeText(g, s, e);
    drawHUD(g, s, e);
    drawProgressBar(g, s);
    if (s.phase === 'countdown') drawCountdown(g, s);
    if (s.phase === 'paused') drawPausedOverlay(g, s);
  }
  ctx.restore();
}

// Physical-coordinate blurred backdrop behind the centred portrait stage.
function drawLetterbox() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const winW = canvas.width / dpr;
  const winH = canvas.height / dpr;
  ctx.fillStyle = C.hex05030c;
  ctx.fillRect(0, 0, winW, winH);
  if (photoImg && photoImg.width) {
    const scale = Math.max(winW / photoImg.width, winH / photoImg.height);
    const w = photoImg.width * scale, h = photoImg.height * scale;
    ctx.save();
    try { ctx.filter = 'blur(20px) brightness(0.4)'; } catch (err) { /* no filter */ }
    ctx.globalAlpha = 0.85;
    ctx.drawImage(photoImg, (winW - w) / 2, (winH - h) / 2, w, h);
    ctx.restore();
  }
  ctx.fillStyle = 'rgba(16,4,38,0.55)';
  ctx.fillRect(0, 0, winW, winH);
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

const RATING_TEXT = { perfect: 'Perfect', great: 'Great', good: 'Good', miss: 'Miss' };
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

function drawHUD(g, s, e) {
  const HUD = UI.hud;

  // ---- top-left: title, artist • difficulty, autoplay, hearts ----
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = UI.colors.text;
  ctx.font = `800 ${HUD.titleSize}px "Outfit", system-ui, sans-serif`;
  ctx.shadowBlur = 8;
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.fillText(s.song ? s.song.title : '', HUD.x, HUD.titleY);
  ctx.shadowBlur = 0;

  ctx.fillStyle = UI.colors.textMuted;
  ctx.font = `500 ${HUD.artistSize}px "Inter", system-ui, sans-serif`;
  const artist = (s.song ? s.song.artist : 'ISHEMA Ensemble') || 'ISHEMA Ensemble';
  const diffLabel = s.diffSettings ? s.diffSettings.label : '';
  ctx.fillText(artist + '  •  ' + diffLabel, HUD.x, HUD.artistY);

  if (s.autoplay) {
    ctx.fillStyle = UI.colors.cyanBright;
    ctx.font = `800 ${HUD.autoplaySize}px "Outfit", system-ui, sans-serif`;
    ctx.fillText('AUTOPLAY', HUD.x, HUD.autoplayY);
  }

  // hearts: filled = lives remaining, dim outline = lost
  const maxLives = s.livesMax || 3;
  for (let i = 0; i < maxLives; i++) {
    const hx = HUD.x + 7 + i * HUD.heartGap;
    const alive = i < (s.lives || 0);
    drawHeart(hx, HUD.heartsY - 5, HUD.heartSize, alive);
  }
  ctx.restore();

  // ---- top centre: score + multiplier ----
  const target = Math.round((s.score || 0) + (s.sustainScore || 0));
  if (target < scoreShown) scoreShown = target;
  scoreShown += (target - scoreShown) * Math.min(1, lastDt * (1000 / UI.score.countMs));
  if (Math.abs(target - scoreShown) < 0.5) scoreShown = target;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = UI.colors.text;
  ctx.font = `800 ${UI.score.size}px "Outfit", system-ui, sans-serif`;
  ctx.shadowBlur = 8;
  ctx.shadowColor = UI.colors.scoreGlow;
  ctx.fillText(String(Math.round(scoreShown)).padStart(UI.score.digits, '0'), W / 2, UI.score.y);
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
  const e = theme;
  const g = geom();
  drawLetterbox();
  ctx.save();
  applyStageTransform();
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  drawStageBackground(g, null, e, false, dt);
  drawBeams(dt, e);
  drawHighway(g, e, null);
  particles.update(dt);
  particles.draw(ctx);
  ctx.restore();
}

/* ---------- tile feedback (called from the hit/miss callbacks) ----------
   Kept as no-ops on purpose: the board stays clean (no spark/particle
   circles flying around) and only the song audio is heard while playing. */
let fxReduce = false;
export function laneHitFx(lane, rating) {
  if (!ctx || fxReduce) return;
  const g = geom();
  const l = leftHanded ? laneCount - 1 - lane : lane;
  const x = g.centerX + (-1 + (2 * l + 1) / laneCount) * g.halfAtHit;
  const th = THEMES[theme] || THEMES.neon;
  particles.emit(x, g.hitLineY, rating === 'perfect' ? 18 : 11, rating === 'perfect' ? C.hexfde047 : th.tileA, 230, 0.5);
}

export function laneMissFx() {}

export function getSize() { return { W, H }; }
