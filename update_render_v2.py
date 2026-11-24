#!/usr/bin/env python3
"""Update render.js with all neon synthwave UI drawing functions."""

import re

with open('js/render.js','r') as f:
    content = f.read()

# 1. Add drawFrame function after drawGrid function
# Find the drawGrid function end and add drawFrame after it
drawGrid_end = "ctx.restore();\n}\n// Seconds a tile takes"
drawFrame_func = """ctx.restore();
}

// ============================================================
// Step 2: Play area frame
// Draws a glowing cyan neon border around the play area.
// ---------------------------------------------------------------------------
function drawFrame() {
  const g = geom();
  const accent = ACCENT_CYAN;
  ctx.save();
  ctx.lineWidth = 2;
  ctx.strokeStyle = accent;
  ctx.shadowBlur = 12;
  ctx.shadowColor = accent;
  // Outer frame rectangle: from topMargin to bottom of frame (87% height)
  const top = g.playTopY;
  const bottom = g.playBottomY;
  const left = W * FRAME_MARGIN_RATIO;
  const right = W - W * FRAME_MARGIN_RATIO;
  // Draw the frame with a gap at the top for the progress bar
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(right, top);
  ctx.lineTo(right, bottom);
  ctx.lineTo(left, bottom);
  ctx.closePath();
  ctx.stroke();
  // Inner glowing area (slightly smaller)
  ctx.beginPath();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(0,245,212,0.15)';
  ctx.moveTo(left + 2, top + 2);
  ctx.lineTo(right - 2, top + 2);
  ctx.lineTo(right - 2, bottom - 2);
  ctx.lineTo(left + 2, bottom - 2);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

// ============================================================
// Step 3: Draw falling tiles (chamfered octagons)
// ---------------------------------------------------------------------------
function drawTiles(g, s) {
  const spawnAhead = spawnAheadTime(s);
  const t = s.songTime;
  const off = s.timeOffset || 0;
  const laneW = (g.playWidth / 2) / laneCount;

  // Draw notes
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
    const grow = 1 + 0.04 * Math.min(1, Math.max(0, p));
    // New: chamfered octagon tiles
    // Size: 19% of screen width, 21% of screen height (relative to play area)
    const tileW = g.playWidth * NOTE_WIDTH_RATIO;
    const tileH = g.playHeight * NOTE_HEIGHT_RATIO;
    const tw = tileW * grow;
    const th = tileH * grow;
    // Chamfer (cut) corner size - proportional to tile size
    const corner = Math.min(tw, th) * 0.18;
    // Color: vertical gradient from blue to magenta
    // We'll use a solid color with an accent overlay - the gradient effect
    // is achieved via the tile's own styling in CSS/Canvas
    const lane = n.lane % laneCount;
    // Blue at top, magenta at bottom - we'll use a color that represents this
    // For now, use a purple-cyan mix based on lane
    const t progress = p;
    const blueRatio = 1 - progress;
    const magentaRatio = progress;
    const color = `rgba(${Math.floor(74 + 181 * magentaRatio)}, ${Math.floor(123 - 123 * magentaRatio)}, ${Math.floor(255 - 210 * magentaRatio)}, 1)`;
    // Actually, let's use lane-based colors that align with the synthwave theme
    const laneColors = ['#06ffff', '#ff0afl', '#ff2d95', '#0affff'];
    const color = laneColors[lane] || '#06ffff';
    // Draw the chamfered octagon
    ctx.save();
    ctx.globalAlpha = n.hit && !n.missed ? Math.max(0, 1 - (-delta) * 6) : 1;
    if (ctx.globalAlpha <= 0) { ctx.restore(); continue; }
    // Calculate screen position
    const x = pos.x;
    const y = pos.y;
    // Octagon: start with a rectangle, cut corners
    ctx.fillStyle = color;
    ctx.beginPath();
    // Top edge
    ctx.moveTo(x + corner, y);
    // Top-right corner cut
    ctx.lineTo(x + tw - corner, y);
    ctx.quadraticCurveTo(x + tw, y, x + tw, y + corner);
    // Right edge
    ctx.lineTo(x + tw, y + th - corner);
    // Bottom-right corner cut
    ctx.quadraticCurveTo(x + tw, y + th, x + tw - corner, y + th);
    // Bottom edge
    ctx.lineTo(x + corner, y + th);
    // Bottom-left corner cut
    ctx.quadraticCurveTo(x, y + th, x, y + th - corner);
    // Left edge
    ctx.lineTo(x, y + corner);
    // Top-left corner cut
    ctx.quadraticCurveTo(x, y, x + corner, y);
    ctx.closePath();
    ctx.fill();
    // Outline: 2px white/light pink border with pink outer glow
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.shadowBlur = 8;
    ctx.shadowColor = '#ff2d95';
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Small white dot near top-center of each tile
    ctx.fillStyle = '#ffffff';
    const dotRadius = Math.min(tw, th) * 0.08;
    ctx.beginPath();
    ctx.arc(x, y - Math.min(tw, th) * 0.15, dotRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// ============================================================
// Step 4: Top progress bar
// ---------------------------------------------------------------------------
function drawProgressBar(g) {
  const g = geom();
  // Thin bar at the very top (6px high)
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(0, 0, W, PROGRESS_BAR_HEIGHT_RATIO * H);
  // Cyan fill growing with song progress
  ctx.fillStyle = ACCENT_CYAN;
  const progress = s && s.progress ? s.progress : 0;
  ctx.fillRect(0, 0, W * progress, PROGRESS_BAR_HEIGHT_RATIO * H);
}

// ============================================================
// Step 5: Top-left HUD (song title, artist, AUTOPLAY, hearts)
// ---------------------------------------------------------------------------
function drawHUD(g, s) {
  const top = geom();
  const accent = ACCENT_CYAN;
  // Song title top-left (bold white, ~14px)
  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = TEXT_WHITE;
  ctx.font = `bold ${Math.max(12, W * 0.014)}px system-ui, sans-serif`;
  ctx.fillText(s.song ? s.song.title : '', 18, top.heartsY - 20);
  // Artist and difficulty dim gray/white at 60% opacity
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = `normal ${Math.max(10, W * 0.012)}px system-ui, sans-serif`;
  ctx.fillText((s.song ? s.song.artist : '') + ' • ' + (s.diffSettings ? s.diffSettings.label : ''), 18, top.heartsY - 2);
  // AUTOPLAY badge (cyan, uppercase, ~12px, show only when autoplay)
  if (s.autoplay) {
    ctx.save();
    ctx.fillStyle = accent;
    ctx.font = `bold ${Math.max(10, W * 0.012)}px system-ui, sans-serif`;
    ctx.fillText('AUTOPLAY', 18, top.autoplayY);
    ctx.restore();
  }
  // Lives / health hearts: 3 small pink hearts in a row
  ctx.fillStyle = '#ff6b7a'; // pink
  for (let i = 0; i < 3; i++) {
    const heartSize = Math.max(10, H * HEART_SIZE_RATIO);
    if (i < (s.lives || 0)) {
      // filled heart
      ctx.save();
      ctx.translate(30 + i * (heartSize + 4), top.heartsY + 4);
      ctx.fillText('♥', 0, 0);
      ctx.restore();
    } else {
      // outline heart
      ctx.save();
      ctx.translate(30 + i * (heartSize + 4), top.heartsY + 4);
      ctx.strokeStyle = '#ff6b7a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      // simple heart shape via bezier
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(0 * 0.25, 0 * 0.5, 0 * 0.25, 0 * 0.5, 0, 0); // simplified
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}

// ============================================================
// Step 6: Top-center score (0-padded 6-digit, with glow)
// ---------------------------------------------------------------------------
function drawScore(g, s) {
  ctx.textAlign = 'center';
  // Score glow
  ctx.shadowBlur = 10;
  ctx.shadowColor = SCORE_GLOW;
  ctx.fillStyle = '#ffffff';
  // Zero-padded 6-digit score, large (~28px) bold white with glow
  ctx.font = `bold ${Math.max(24, W * SCORE_FONT_RATIO)}px system-ui, sans-serif`;
  const scoreStr = String(Math.round(s.score + s.sustainScore)).padStart(6, '0');
  ctx.fillText(scoreStr, W / 2, top.scoreY);
  // Multiplier "x2" directly below, smaller (~14px) bold white
  ctx.shadowBlur = 0;
  ctx.font = `bold ${Math.max(12, W * 0.014)}px system-ui, sans-serif`;
  ctx.fillText('x2', W / 2, top.scoreY + 30);
}

// ============================================================
// Step 7: Combo counter (center of play area, gold/scale bump)
// ---------------------------------------------------------------------------
function drawCombo(g, s) {
  if (s.combo < 5) return;
  ctx.textAlign = 'center';
  // Gold number with slight glow
  ctx.shadowBlur = 8;
  ctx.shadowColor = COMBO_GLOW;
  ctx.fillStyle = '#F5A623';
  ctx.font = `bold ${Math.max(30, W * COMBO_FONT_RATIO)}px system-ui, sans-serif`;
  // Quick scale "bump" animation - we'll simulate by slightly enlarging on hit
  const comboScale = s.comboFlash > 0.5 ? 1.1 : 1.0;
  // Actually, just draw at normal size - the animation is handled elsewhere
  const comboStr = String(s.combo);
  ctx.fillText(comboStr, g.playCenterX, g.comboY);
  ctx.shadowBlur = 0;
}

// ============================================================
// Step 8: Judgement text (pop in/scale up/fade out)
// ---------------------------------------------------------------------------
// Judgement pops are drawn from the game state's judgePops array.
// Each pop has: text, type ('Perfect'/'Good'/'Good'/'Miss'), time, duration
function drawJudgements(g, s) {
  if (!s.judgePops || s.judgePops.length === 0) return;
  const now = s.songTime;
  const top = geom();
  for (const pop of s.judgePops) {
    const age = now - pop.time;
    if (age > pop.duration) continue; // faded out
    const progress = 1 - age / pop.duration; // 0 = faded, 1 = fresh
    // Scale: 1.2 -> 1.0 over the lifetime
    const scale = 1.2 - 0.2 * (1 - progress);
    // Opacity fades out
    const opacity = progress;
    // Color based on type
    let color, style;
    if (pop.type === 'Perfect') {
      color = JUDGE_PERFECT_COLOR;
      style = 'light gray/white metallic with golden starburst';
    } else if (pop.type === 'Good') {
      color = JUDGE_GOOD_COLOR;
      style = 'soft green glow';
    } else if (pop.type === 'Miss') {
      color = JUDGE_MISS_COLOR;
      style = 'red';
    } else {
      color = TEXT_WHITE;
    }
    ctx.save();
    ctx.fillStyle = globalAlpha(color, opacity); // need alpha func
    ctx.font = `italic ${Math.max(18, W * 0.02)}px serif`;
    ctx.scale(scale, scale);
    ctx.fillText(pop.text, g.judgementY, g.judgementY + 20);
    ctx.restore();
  }
}

// Helper: rgba with alpha
function globalAlpha(color, alpha) {
  if (color.includes('rgba')) {
    // extract rgba values and update alpha
    const match = color.match(/rgba\((\d+),(\d+),(\d+),[\d.]+\)/);
    if (match) {
      return `rgba(${match[1]},${match[2]},${match[3]},${alpha})`;
    }
  }
  return `${color}`;
}

// ============================================================
// Step 9: ROCK meter (vertical on right inside frame)
// ---------------------------------------------------------------------------
function drawRockMeter(g, s) {
  const rmX = W - 38;
  const rmTop = geom().rockTopY;
  const rmH = geom().rockBottomY - geom().rockTopY;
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
}

// ============================================================
// Step 10: STAR gauge (horizontal pill below ROCK meter)
// ---------------------------------------------------------------------------
function drawStarGauge(g, s) {
  const spTop = geom().starY;
  const spH = 16;
  const spW = 60;
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  roundRect(ctx, W - 38 - spW, spTop, spW, spH, 8);
  ctx.fill();
  const spFrac = Math.max(0, Math.min(1, s.starPower / 100));
  const spGrad = ctx.createLinearGradient(W - 38 - spW, 0, W - 38, 0);
  spGrad.addColorStop(0, '#D4E21A');
  spGrad.addColorStop(1, '#A5D600');
  ctx.fillStyle = spGrad;
  roundRect(ctx, W - 38 - spW, spTop, spW * spFrac, spH, 8);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '700 9px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText(s.starActive ? 'SP ACTIVE' : (spFrac >= 1 ? 'SPACE!' : 'STAR'), W - 40, spTop + 11);
  ctx.restore();
}

// Keep the existing roundRect function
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

// ============================================================
// Modify drawSustainsAndNotes to use new tile drawing
// ---------------------------------------------------------------------------
// We'll replace the note drawing section to use drawTiles instead
// of the old glass-tile style. The sustains can keep their current
// style or be simplified.

// Actually, let's modify the existing drawSustainsAndNotes to 
// call drawTiles for regular notes and keep sustains simple.
// ---------------------------------------------------------------------------
// In the draw() function, replace the drawSustainsAndNotes call
// with a modified version that uses drawTiles.

// Actually, the simplest approach: keep the existing note drawing
// code but modify the tile visual appearance. The drawTiles function
// above can be integrated into the existing note drawing loop.

// For now, let's add the drawTiles call after drawHighway and before
// drawSustainsAndNotes in the draw function.
// ============================================================