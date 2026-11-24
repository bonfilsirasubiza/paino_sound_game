#!/usr/bin/env python3
import re

with open('js/render.js','r') as f:
    content = f.read()

# 1. Add drawFrame function after the geom function's closing
# The geom function ends with "};\n" followed by a blank line
# Let me find a good insertion point

# Actually, let me just add the drawFrame function before the draw function
# Find the draw function
draw_func_start = "function draw(gameState, dt = 0.016)"
idx = content.find(draw_func_start)
print("draw function at", idx)

# Insert drawFrame function before the draw function
drawFrame_func = """// ============================================================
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
  // Draw the frame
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
    const tileW = g.playWidth * NOTE_WIDTH_RATIO;
    const tileH = g.playHeight * NOTE_HEIGHT_RATIO;
    const tw = tileW * grow;
    const th = tileH * grow;
    const corner = Math.min(tw, th) * 0.18;
    const laneColors = ['#06ffff', '#ff0afl', '#ff2d95', '#0affff'];
    const color = laneColors[n.lane % laneCount] || '#06ffff';
    ctx.save();
    ctx.globalAlpha = n.hit && !n.missed ? Math.max(0, 1 - (-delta) * 6) : 1;
    if (ctx.globalAlpha <= 0) { ctx.restore(); continue; }
    const x = pos.x;
    const y = pos.y;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + corner, y);
    ctx.lineTo(x + tw - corner, y);
    ctx.quadraticCurveTo(x + tw, y, x + tw, y + corner);
    ctx.lineTo(x + tw, y + th - corner);
    ctx.quadraticCurveTo(x + tw, y + th, x + tw - corner, y + th);
    ctx.lineTo(x + corner, y + th);
    ctx.quadraticCurveTo(x, y + th, x, y + th - corner);
    ctx.lineTo(x, y + corner);
    ctx.quadraticCurveTo(x, y, x + corner, y);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.shadowBlur = 8;
    ctx.shadowColor = '#ff2d95';
    ctx.stroke();
    ctx.shadowBlur = 0;
    const dotRadius = Math.min(tw, th) * 0.08;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y - Math.min(tw, th) * 0.15, dotRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// ============================================================
// Step 4: Top progress bar
// ---------------------------------------------------------------------------
function drawProgressBar() {
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(0, 0, W, PROGRESS_BAR_HEIGHT_RATIO * H);
  ctx.fillStyle = ACCENT_CYAN;
  const progress = s.progress || 0;
  ctx.fillRect(0, 0, W * progress, PROGRESS_BAR_HEIGHT_RATIO * H);
}

// ============================================================
// Step 5: Top-left HUD (song title, artist, AUTOPLAY, hearts)
// ---------------------------------------------------------------------------
function drawHUD() {
  const top = geom();
  ctx.fillStyle = TEXT_WHITE;
  ctx.font = `bold ${Math.max(12, W * 0.014)}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText(s.song ? s.song.title : '', 18, top.heartsY - 20);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = `normal ${Math.max(10, W * 0.012)}px system-ui, sans-serif`;
  ctx.fillText((s.song ? s.song.artist : '') + ' • ' + (s.diffSettings ? s.diffSettings.label : ''), 18, top.heartsY - 2);
  if (s.autoplay) {
    ctx.fillStyle = ACCENT_CYAN;
    ctx.font = `bold ${Math.max(10, W * 0.012)}px system-ui, sans-serif`;
    ctx.fillText('AUTOPLAY', 18, top.autoplayY);
  }
  ctx.fillStyle = '#ff6b7a';
  for (let i = 0; i < 3; i++) {
    const heartSize = Math.max(10, H * HEART_SIZE_RATIO);
    if (i < (s.lives || 0)) {
      ctx.save();
      ctx.translate(30 + i * (heartSize + 4), top.heartsY + 4);
      ctx.fillText('♥', 0, 0);
      ctx.restore();
    }
  }
}

// ============================================================
// Step 6: Top-center score
// ---------------------------------------------------------------------------
function drawScore() {
  ctx.textAlign = 'center';
  ctx.shadowBlur = 10;
  ctx.shadowColor = SCORE_GLOW;
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.max(24, W * SCORE_FONT_RATIO)}px system-ui, sans-serif`;
  const scoreStr = String(Math.round(s.score + s.sustainScore)).padStart(6, '0');
  ctx.fillText(scoreStr, W / 2, top.scoreY);
  ctx.shadowBlur = 0;
  ctx.font = `bold ${Math.max(12, W * 0.014)}px system-ui, sans-serif`;
  ctx.fillText('x2', W / 2, top.scoreY + 30);
}

// ============================================================
// Step 7: Combo counter
// ---------------------------------------------------------------------------
function drawCombo() {
  if (s.combo < 5) return;
  ctx.textAlign = 'center';
  ctx.shadowBlur = 8;
  ctx.shadowColor = COMBO_GLOW;
  ctx.fillStyle = '#F5A623';
  ctx.font = `bold ${Math.max(30, W * COMBO_FONT_RATIO)}px system-ui, sans-serif`;
  ctx.fillText(String(s.combo), g.playCenterX, g.comboY);
  ctx.shadowBlur = 0;
}

// ============================================================
// Step 8: Judgement text
// ---------------------------------------------------------------------------
function drawJudgements() {
  if (!s.judgePops || s.judgePops.length === 0) return;
  const now = s.songTime;
  for (const pop of s.judgePops) {
    const age = now - pop.time;
    if (age > pop.duration) continue;
    const progress = 1 - age / pop.duration;
    const scale = 1.2 - 0.2 * (1 - progress);
    const opacity = progress;
    let color = TEXT_WHITE;
    if (pop.type === 'Perfect') color = JUDGE_PERFECT_COLOR;
    else if (pop.type === 'Good') color = JUDGE_GOOD_COLOR;
    else if (pop.type === 'Miss') color = JUDGE_MISS_COLOR;
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.fillStyle = color;
    ctx.font = `italic ${Math.max(18, W * 0.02)}px serif`;
    ctx.scale(scale, scale);
    ctx.fillText(pop.text, g.judgementY, g.judgementY + 20);
    ctx.restore();
  }
}

// ============================================================
// Step 9: ROCK meter
// ---------------------------------------------------------------------------
function drawRockMeter() {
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
// Step 10: STAR gauge
// ---------------------------------------------------------------------------
function drawStarGauge() {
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

// Keep existing roundRect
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

// Now modify the draw() function to call all new functions
// Find the draw function and replace its body to include the new calls

# The draw function currently starts with:
# function draw(gameState, dt = 0.016) {
#   particles.update(dt);
#   const s = gameState;
#   const e = theme;
#   if (s && s.laneCount) laneCount = s.laneCount;
#   const g = geom();
#
#   // stage background
#   ...
#
# I need to add the new drawing calls after drawGrid() in the draw function.
# Let me find the exact location and insert.

# The draw function has: drawBoardBackdrop(g);\n  // Step 1: synthwave perspective grid\n  drawGrid();
# I need to add the other draws after drawGrid()

insert_target = "  drawBoardBackdrop(g);\n  // Step 1: synthwave perspective grid\n  drawGrid();"
replace_with = "  drawBoardBackdrop(g);\n  // Step 1: synthwave perspective grid\n  drawGrid();\n  drawFrame();\n  drawTiles(g, s);\n  drawProgressBar();\n  drawHUD();\n  drawScore();\n  drawCombo();\n  drawJudgements();\n  drawRockMeter();\n  drawStarGauge();"

if insert_target in content:
    content = content.replace(insert_target, replace_with)
    print("Successfully updated draw function")
else:
    print("Target pattern not found, trying alternative")
    # Try finding just the drawGrid call
    idx = content.find("drawGrid();")
    if idx >= 0:
        print("Found drawGrid at", idx)
        # Check what's around it
        start = max(0, idx - 50)
        end = min(len(content), idx + 50)
        print("Context:", repr(content[start:end]))