import re

with open('js/render.js','r') as f:
    content = f.read()

# Find the draw function and modify it to include new drawing calls
# The key insertion point is after "drawGrid();" in the draw function

# First, let me add the drawFrame function. I'll insert it before the draw function.
drawFuncStart = "function draw(gameState, dt = 0.016)"
drawFrame_func = "\n\n// ============================================================\n// Step 2: Play area frame\n// Draws a glowing cyan neon border around the play area.\n// ---------------------------------------------------------------------------\nfunction drawFrame() {\n  const g = geom();\n  const accent = ACCENT_CYAN;\n  ctx.save();\n  ctx.lineWidth = 2;\n  ctx.strokeStyle = accent;\n  ctx.shadowBlur = 12;\n  ctx.shadowColor = accent;\n  const top = g.playTopY;\n  const bottom = g.playBottomY;\n  const left = W * FRAME_MARGIN_RATIO;\n  const right = W - W * FRAME_MARGIN_RATIO;\n  ctx.beginPath();\n  ctx.moveTo(left, top);\n  ctx.lineTo(right, top);\n  ctx.lineTo(right, bottom);\n  ctx.lineTo(left, bottom);\n  ctx.closePath();\n  ctx.stroke();\n  ctx.beginPath();\n  ctx.lineWidth = 1;\n  ctx.strokeStyle = 'rgba(0,245,212,0.15)';\n  ctx.moveTo(left + 2, top + 2);\n  ctx.lineTo(right - 2, top + 2);\n  ctx.lineTo(right - 2, bottom - 2);\n  ctx.lineTo(left + 2, bottom - 2);\n  ctx.closePath();\n  ctx.stroke();\n  ctx.restore()\n}\n\n"

// Insert drawFrame before the draw function
if drawFuncStart in content:
    content = content.replace(drawFuncStart, drawFrame_func + drawFuncStart)
    print("Added drawFrame function")
else:
    print("drawFuncStart not found")

# Now add the drawTiles function before the draw function too
drawTiles_func = "\n\n// ============================================================\n// Step 3: Draw falling tiles (chamfered octagons)\n// ---------------------------------------------------------------------------\nfunction drawTiles(g, s) {\n  const spawnAhead = spawnAheadTime(s);\n  const t = s.songTime;\n  const off = s.timeOffset || 0;\n  const laneW = (g.playWidth / 2) / laneCount;\n  for (const n of s.chart.notes) {\n    if (n.missed) continue;\n    const delta = (n.time + off) - t;\n    if (delta > spawnAhead) continue;\n    if (n.judged && !n.holding) {\n      if (delta < -0.12) continue;\n    }\n    if (delta < -spawnAhead * 0.5) continue;\n    const p = scaleAt(delta, spawnAhead);\n    const pos = noteScreenPos(g, n.lane, p);\n    const grow = 1 + 0.04 * Math.min(1, Math.max(0, p));\n    const tileW = g.playWidth * NOTE_WIDTH_RATIO;\n    const tileH = g.playHeight * NOTE_HEIGHT_RATIO;\n    const tw = tileW * grow;\n    const th = tileH * grow;\n    const corner = Math.min(tw, th) * 0.18;\n    const laneColors = ['#06ffff', '#ff0afl', '#ff2d95', '#0affff'];\n    const color = laneColors[n.lane % laneCount] || '#06ffff';\n    ctx.save();\n    ctx.globalAlpha = n.hit && !n.missed ? Math.max(0, 1 - (-delta) * 6) : 1;\n    if (ctx.globalAlpha <= 0) { ctx.restore(); continue; }\n    const x = pos.x;\n    const y = pos.y;\n    ctx.fillStyle = color;\n    ctx.beginPath();\n    ctx.moveTo(x + corner, y);\n    ctx.lineTo(x + tw - corner, y);\n    ctx.quadraticCurveTo(x + tw, y, x + tw, y + corner);\n    ctx.lineTo(x + tw, y + th - corner);\n    ctx.quadraticCurveTo(x + tw, y + th, x + tw - corner, y + th);\n    ctx.lineTo(x + corner, y + th);\n    ctx.quadraticCurveTo(x, y + th, x, y + th - corner);\n    ctx.lineTo(x, y + corner);\n    ctx.quadraticCurveTo(x, y, x + corner, y);\n    ctx.closePath();\n    ctx.fill();\n    ctx.lineWidth = 2;\n    ctx.strokeStyle = '#ffffff';\n    ctx.shadowBlur = 8;\n    ctx.shadowColor = '#ff2d95';\n    ctx.stroke();\n    ctx.shadowBlur = 0;\n    const dotRadius = Math.min(tw, th) * 0.08;\n    ctx.fillStyle = '#ffffff';\n    ctx.beginPath();\n    ctx.arc(x, y - Math.min(tw, th) * 0.15, dotRadius, 0, Math.PI * 2);\n    ctx.fill();\n    ctx.restore();\n  }\n}\n"

# Insert drawTiles before draw function
if drawFuncStart in content:
    # Actually, we already added drawFrame, so let's add drawTiles after it
    # Find the line after drawFrame
    pass

# Instead of complex insertion, let me just modify the draw function body
# to include all the new drawing calls.

# The key change: replace the draw function's inner calls
# Current: drawBoardBackdrop(g);\n  // Step 1: synthwave perspective grid\n  drawGrid();
# New: drawBoardBackdrop(g);\n  // Step 1: synthwave perspective grid\n  drawGrid();\n  drawFrame();\n  drawTiles(g, s);\n  drawProgressBar();\n  drawHUD();\n  drawScore();\n  drawCombo();\n  drawJudgements();\n  drawRockMeter();\n  drawStarGauge();

# Find the exact target string in the draw function
target = "  drawBoardBackdrop(g);\n  // Step 1: synthwave perspective grid\n  drawGrid();"
replacement = "  drawBoardBackdrop(g);\n  // Step 1: synthwave perspective grid\n  drawGrid();\n  drawFrame();\n  drawTiles(g, s);\n  drawProgressBar();\n  drawHUD();\n  drawScore();\n  drawCombo();\n  drawJudgements();\n  drawRockMeter();\n  drawStarGauge();"

if target in content:
    content = content.replace(target, replacement)
    print("Replaced draw function calls")
else:
    print("Target not found, trying alternative")
    # Try just finding drawGrid and inserting after it
    idx = content.find("drawGrid();")
    if idx >= 0:
        # Insert after drawGrid()
        after = content[idx:idx+len("drawGrid();")]
        new_after = after + "\n  drawFrame();\n  drawTiles(g, s);\n  drawProgressBar();\n  drawHUD();\n  drawScore();\n  drawCombo();\n  drawJudgements();\n  drawRockMeter();\n  drawStarGauge();"
        content = content[:idx+len("drawGrid();")] + new_after[len("drawGrid();"):]
        print("Inserted after drawGrid")
    else:
        print("Could not find drawGrid either")

# Write the modified content back
with open('js/render.js','w') as f:
    f.write(content)
print("Done writing render.js")