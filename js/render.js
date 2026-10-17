import * as particles from './particles.js';
import * as input from './input.js';
import { CONFIG } from './config.js';

const LANE_COLORS = ['#22c55e', '#ef4444', '#f59e0b', '#3b82f6', '#a855f7'];
const LANE_GLOW = ['#4ade80', '#f87171', '#fbbf24', '#60a5fa', '#c084fc'];
const LANE_KEYS = ['A', 'S', 'D', 'F', 'G'];

let canvas, ctx;
let dpr = Math.max(1, window.devicePixelRatio || 1);
let W = 0, H = 0;
let theme = 'neon';
let leftHanded = false;
let laneCount = 4; // 'tiles' = 4 lanes (default), 'guitar' = 5
let beams = [];

// Background scenery (a person silhouette) drawn behind the lanes. Bundled
// locally; if it fails to load we draw a procedural silhouette instead.
let boardImg = null;
let boardImgTried = false;

// A "slapper" mallet that bobs with the music and slams down on each hit.
const slapper = { x: 0, targetX: 0, slam: 0, lane: 0, ready: false, t: 0 };

function ensureBoardImg() {
  if (boardImgTried) return;
  boardImgTried = true;
  const src = CONFIG && CONFIG.boardBgImage;
  if (!src || typeof Image === 'undefined') return;
  try {
    const img = new Image();
    img.onload = () => { boardImg = img; };
    img.onerror = () => { boardImg = null; };
    img.src = src;
  } catch (e) { boardImg = null; }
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
  theme = t === 'rwanda' ? 'rwanda' : 'neon';
  if (typeof document !== 'undefined') {
    document.body.classList.toggle('theme-rwanda', theme === 'rwanda');
  }
}
export function setLeftHanded(v) { leftHanded = v; }
export function getTheme() { return theme; }
export function setLanes(n) { laneCount = (n === 5) ? 5 : 4; }
export function getLanes() { return laneCount; }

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

const ACCENT = { neon: '#06b6d4', rwanda: '#00a650' };
const ACCENT2 = { neon: '#a855f7', rwanda: '#f9e300' };
const STAGE_A = { neon: '#0b1020', rwanda: '#031a4d' };
const STAGE_B = { neon: '#050608', rwanda: '#02060f' };

function geom() {
  // Vertical board: lanes are straight, top-to-bottom columns (no perspective).
  const hitLineY = H - Math.max(70, Math.min(110, H * 0.14));
  const halfAtHit = Math.min(W * 0.44, 360);
  return { hitLineY, horizonY: 0, halfAtHit, halfAtHorizon: halfAtHit, centerX: W / 2 };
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
  const e = theme === 'rwanda' ? 'rwanda' : 'neon';
  if (s && s.laneCount) laneCount = s.laneCount;
  const g = geom();

  // stage background
  const grad = ctx.createRadialGradient(g.centerX, H * 0.55, H * 0.1, g.centerX, H * 0.55, H * 0.9);
  grad.addColorStop(0, STAGE_A[e]);
  grad.addColorStop(1, STAGE_B[e]);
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
    drawJudgePops(g, s);
  } else {
    particles.draw(ctx);
  }
  drawSlapper(g, s, dt, reduce);

  if (s && (s.phase === 'playing' || s.phase === 'countdown' || s.phase === 'paused')) {
    drawHUD(g, s, e);
    if (s.phase === 'countdown') drawCountdown(g, s);
    if (s.phase === 'paused') drawPausedOverlay(g, s);
  }
}

// ---------------------------------------------------------------------------
// Board backdrop: a soft person silhouette behind the lanes, tinted with a
// violet wash to match the card theme. Uses the bundled image when available
// and a procedural silhouette otherwise (fully offline).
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
    const h = Math.min(H * 0.86, H);
    const w = h * (iw / ih);
    ctx.globalAlpha = op;
    ctx.drawImage(boardImg, cx - w / 2, bottom - h + H * 0.02, w, h);
  } else {
    drawFallback();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// The "slapper": a mallet that bobs with the music and snaps down to the hit
// line each time a note is struck. Purely visual; reduces to a gentle bob when
// effects are reduced.
// ---------------------------------------------------------------------------
function drawSlapper(g, s, dt, reduce) {
  const { hitLineY, centerX } = g;
  const centerLaneX = centerX;
  if (!slapper.ready) { slapper.x = centerLaneX; slapper.targetX = centerLaneX; slapper.ready = true; }

  // time base: prefer the song clock, fall back to wall clock for the idle screen
  const time = (s && typeof s.time === 'number') ? s.time : (performance.now() / 1000);

  // ease the mallet toward the lane it last struck
  const k = Math.min(1, dt * 12);
  slapper.x += (slapper.targetX - slapper.x) * k;
  // decay the slam impulse
  slapper.slam = Math.max(0, slapper.slam - dt / 0.28);

  const restY = hitLineY - 74;
  const bobAmp = reduce ? 3 : 9;
  const bob = Math.sin(time * 5.2) * bobAmp;
  const y = restY + bob + slapper.slam * 70;

  const lane = Math.max(0, Math.min(laneCount - 1, slapper.lane));
  const col = LANE_COLORS[lane] || '#8a7bf2';
  const glow = LANE_GLOW[lane] || '#c084fc';

  ctx.save();
  // shaft
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(4, W * 0.012);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(slapper.x, y - 46);
  ctx.lineTo(slapper.x, y - 8);
  ctx.stroke();
  // head
  const headR = Math.max(10, W * 0.028);
  ctx.beginPath();
  ctx.fillStyle = col;
  ctx.shadowColor = glow;
  ctx.shadowBlur = reduce ? 0 : 16;
  ctx.arc(slapper.x, y, headR, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.arc(slapper.x - headR * 0.3, y - headR * 0.3, headR * 0.34, 0, Math.PI * 2);
  ctx.fill();

  // impact ring at the hit line when slamming
  if (slapper.slam > 0.35 && !reduce) {
    const ip = (slapper.slam - 0.35) / 0.65;
    ctx.globalAlpha = Math.max(0, 1 - (1 - ip));
    ctx.strokeStyle = glow;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(slapper.x, hitLineY, 14 + (1 - ip) * 40, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawBeams(dt, e) {
  const baseHue = theme === 'rwanda' ? 150 : 190;
  for (const b of beams) {
    b.angle += b.speed * dt * 0.35;
    if (b.angle > Math.PI * 0.85) b.angle = Math.PI * 0.15;
    const ox = W / 2 + Math.sin(b.angle + b.x * 3) * W * 0.4;
    const spread = b.width * W * 0.5;
    const grd = ctx.createLinearGradient(ox, 0, ox, H);
    const hue = theme === 'rwanda' ? baseHue + b.hue * 60 : baseHue + b.hue * 120;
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
  const bodyGrad = ctx.createLinearGradient(0, horizonY, 0, hitLineY);
  if (e === 'rwanda') {
    bodyGrad.addColorStop(0, 'rgba(0,35,149,0.20)');
    bodyGrad.addColorStop(1, 'rgba(0,166,80,0.14)');
  } else {
    bodyGrad.addColorStop(0, 'rgba(6,182,212,0.10)');
    bodyGrad.addColorStop(1, 'rgba(168,85,247,0.12)');
  }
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
    ctx.strokeStyle = `rgba(${e === 'rwanda' ? '249,227,0' : '150,220,255'},${0.07 + 0.12 * pulse})`;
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
  hg.addColorStop(0.5, e === 'rwanda' ? 'rgba(249,227,0,0.35)' : 'rgba(6,182,212,0.35)');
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
    const tw = laneW * 0.86 * grow;
    const th = Math.max(16, laneW * 0.5) * grow;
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
    const trailGrad = ctx.createLinearGradient(pos.x, pos.y - th * 4, pos.x, pos.y);
    trailGrad.addColorStop(0, 'rgba(255,255,255,0)');
    trailGrad.addColorStop(1, color);
    ctx.fillStyle = trailGrad;
    ctx.globalAlpha *= 0.22;
    ctx.fillRect(pos.x - tw / 2, pos.y - th * 4, tw, th * 4);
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
    roundRect(ctx, pos.x - tw / 2 + 2, pos.y - th / 2 + 2, tw - 4, th - 4, Math.min(tw, th) * 0.2);
    ctx.fill();

    // shape icon (color-blind aid)
    ctx.fillStyle = color;
    ctx.globalAlpha *= 0.95;
    drawShape(ctx, pos.x, pos.y, Math.min(tw, th) * 0.22, n.lane);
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

  function drawShape(c, x, y, r, lane) {
    if (lane === 0) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.closePath(); c.fill(); return; }
    const sides = lane === 1 ? 4 : lane === 2 ? 3 : lane === 3 ? 5 : 6;
    const rot = lane === 1 ? Math.PI / 4 : -Math.PI / 2;
    c.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = rot + (i / sides) * Math.PI * 2;
      const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath();
    c.fill();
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

  // lane key labels
  const laneW = (halfAtHit * 2) / laneCount;
  for (let i = 0; i < laneCount; i++) {
    const dispLane = leftHanded ? laneCount - 1 - i : i;
    const x = centerX - halfAtHit + laneW * (dispLane + 0.5);
    ctx.save();
    ctx.globalAlpha = 0.35 + s.laneFlash[i] * 0.5;
    ctx.fillStyle = '#fff';
    ctx.font = `600 ${Math.max(11, Math.min(18, laneW * 0.28))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const bindings = input.getBindings();
    ctx.fillText(input.keyLabel(bindings[i]), x, hitLineY + 32);
    ctx.restore();
  }
}

function drawJudgePops(g, s) {
  const { hitLineY, centerX } = g;
  const now = s.songTime;
  ctx.save();
  ctx.textAlign = 'center';
  for (const p of s.judgePops) {
    const age = now - p.time;
    if (age < 0 || age > 0.7) continue;
    const alpha = Math.max(0, 1 - age / 0.7);
    const y = hitLineY - 80 - age * 55;
    let text = 'GOOD', color = '#fbbf24';
    if (p.rating === 'perfect') { text = 'PERFECT'; color = '#22d3ee'; }
    else if (p.rating === 'miss') { text = 'MISS'; color = '#ef4444'; }
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.shadowBlur = 12;
    ctx.shadowColor = color;
    ctx.font = `800 ${Math.max(16, H * 0.028)}px system-ui, sans-serif`;
    ctx.fillText(text, centerX, y);
  }
  ctx.restore();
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
  ctx.shadowColor = ACCENT[theme === 'rwanda' ? 'rwanda' : 'neon'];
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
  const e = theme === 'rwanda' ? 'rwanda' : 'neon';
  const g = geom();
  const grad = ctx.createRadialGradient(g.centerX, H * 0.55, H * 0.1, g.centerX, H * 0.55, H * 0.9);
  grad.addColorStop(0, STAGE_A[e]);
  grad.addColorStop(1, STAGE_B[e]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  drawBoardBackdrop(g);
  drawBeams(dt, e);
  drawHighway(g, e, null);
  drawSlapper(g, null, dt, false);
  particles.update(dt);
  particles.draw(ctx);
}

/* ---------- tile feedback (called from the hit/miss callbacks) ---------- */
export function laneHitFx(lane, rating) {
  const g = geom();
  const laneW = (g.halfAtHit * 2) / laneCount;
  const dispLane = leftHanded ? laneCount - 1 - lane : lane;
  const x = g.centerX - g.halfAtHit + laneW * (dispLane + 0.5);
  const y = g.hitLineY;
  // swing the slapper to this lane and slam it down
  slapper.lane = lane;
  slapper.targetX = x;
  slapper.slam = 1;
  slapper.ready = true;
  if (rating === 'perfect') {
    particles.emit(x, y, 16, '#ffd166', 260, 0.5);   // fire sparks
    particles.emit(x, y, 8, LANE_GLOW[lane], 200, 0.5);
  } else {
    particles.emit(x, y, 12, '#bfe9ff', 200, 0.45);   // ice shards
  }
}

export function laneMissFx(lane) {
  const g = geom();
  const laneW = (g.halfAtHit * 2) / laneCount;
  const dispLane = leftHanded ? laneCount - 1 - lane : lane;
  const x = g.centerX - g.halfAtHit + laneW * (dispLane + 0.5);
  particles.emit(x, g.hitLineY, 10, '#ef4444', 180, 0.4);
}

export function getSize() { return { W, H }; }
