#!/usr/bin/env python3
with open('js/render.js','r') as f:
    lines = f.readlines()

# DrawGrid function to insert
drawGrid_func = '''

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
'''

# Insert drawGrid function after the geom function's closing brace
# The geom function ends at line 236 (0-indexed: 235) with '  };'
# I want to insert after line 236, before the blank line 237

# Build new lines list
new_lines = lines[:236+1] + [drawGrid_func] + lines[236+1:]

with open('js/render.js','w') as f:
    f.writelines(new_lines)
print('drawGrid inserted, total lines:', len(new_lines))