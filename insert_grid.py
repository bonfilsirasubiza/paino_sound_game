with open('js/render.js','r') as f:
    content = f.read()

# Insert drawGrid function after the geom closing }};
# The pattern is: "}\n\n// Seconds a tile takes..."
old = "}\n\n// Seconds a tile takes..."
grid_func = """}

// ============================================================
// Step 1: Synthwave perspective grid background
// Draws neon lines converging to a vanishing point near center (50% x, 34% y).
// ---------------------------------------------------------------------------
function drawGrid() {
  ctx.save();
  ctx.lineWidth = GRID_LINE_WIDTH;
  const cx = W / 2;
  const cy = H * VANISHING_POINT_Y;
  // Horizontal lines converging to vanishing point
  for (let i = 0; i <= 20; i++) {
    const y = H * (0.05 + i * 0.045); // start near top, go down
    const progress = i / 20;
    const opacity = GRID_OPACITY * (1 - progress);
    const colorIdx = Math.floor(progress * (GRID_COLORS.length - 1));
    const color = GRID_COLORS[colorIdx];
    ctx.strokeStyle = color;
    ctx.globalAlpha = opacity;
    // Calculate x extent at this y using perspective
    const scale = y / (H * VANISHING_POINT_Y);
    const leftX = cx - (W / 2) * (1 - scale);
    const rightX = cx + (W / 2) * (1 - scale);
    ctx.beginPath();
    ctx.moveTo(leftX, y);
    ctx.lineTo(rightX, y);
    ctx.stroke();
  }
  // Optional: faint vertical accent lines
  for (let i = 0; i <= 5; i++) {
    const x = W * (0.25 + i * 0.15);
    ctx.strokeStyle = 'rgba(255,10,255,0.2)';
    ctx.globalAlpha = GRID_OPACITY * 0.3;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  ctx.restore();
}

// Seconds a tile takes to travel from the top of the board to the hit line.
"""

new_content = content.replace(old, grid_func)
if new_content != content:
    with open('js/render.js','w') as f:
        f.write(new_content)
    print('drawGrid inserted successfully')
else:
    print('Pattern not found - trying alternative')
    # Try matching with different whitespace
    old2 = "}\r\n\r\n// Seconds a tile takes from the top"
    if old2 in content:
        new_content2 = content.replace(old2, grid_func)
        with open('js/render.js','w') as f:
            f.write(new_content2)
        print('drawGrid inserted with CRLF')
    else:
        # Just append drawGrid before the TRAVEL_BASE line
        marker = "// Seconds a tile takes from the top of the board to the hit line."
        idx = content.find(marker)
        if idx >= 0:
            # Insert before the marker
            before = content[:idx]
            after = content[idx:]
            new_content = before + grid_func + after
            with open('js/render.js','w') as f:
                f.write(new_content)
            print('drawGrid inserted before marker')
        else:
            print('Could not find insertion point, appending to end')
            # Append before the last lines
            end_marker = "export function getSize"
            idx2 = content.find(end_marker)
            if idx2 >= 0:
                before2 = content[:idx2]
                after2 = content[idx2:]
                new_content2 = before2 + grid_func + "\n\n" + after2
                with open('js/render.js','w') as f:
                    f.write(new_content2)
                print('drawGrid appended before getSize')