with open('js/render.js','r') as f:
    content = f.read()

# Add drawFrame function before the draw function
# Find the draw function start
draw_func_start = "function draw(gameState, dt = 0.016)"
idx = content.find(draw_func_start)
if idx == -1:
    print("draw function not found")
else:
    # DrawFrame function
    drawFrame_func = "\n\n// ============================================================\n// Step 2: Play area frame\n// Draws a glowing cyan neon border around the play area.\n// ---------------------------------------------------------------------------\nfunction drawFrame() {\n  const g = geom();\n  const accent = ACCENT_CYAN;\n  ctx.save();\n  ctx.lineWidth = 2;\n  ctx.strokeStyle = accent;\n  ctx.shadowBlur = 12;\n  ctx.shadowColor = accent;\n  const top = g.playTopY;\n  const bottom = g.playBottomY;\n  const left = W * FRAME_MARGIN_RATIO;\n  const right = W - W * FRAME_MARGIN_RATIO;\n  ctx.beginPath();\n  ctx.moveTo(left, top);\n  ctx.lineTo(right, top);\n  ctx.lineTo(right, bottom);\n  ctx.lineTo(left, bottom);\n  ctx.closePath();\n  ctx.stroke();\n  ctx.beginPath();\n  ctx.lineWidth = 1;\n  ctx.strokeStyle = 'rgba(0,245,212,0.15)';\n  ctx.moveTo(left + 2, top + 2);\n  ctx.lineTo(right - 2, top + 2);\n  ctx.lineTo(right - 2, bottom - 2);\n  ctx.lineTo(left + 2, bottom - 2);\n  ctx.closePath();\n  ctx.stroke();\n  ctx.restore()\n}\n"
    
    # Insert drawFrame before the draw function
    new_content = content[:idx] + drawFrame_func + content[idx:]
    with open('js/render.js','w') as f:
        f.write(new_content)
    print("drawFrame added, length:", len(new_content))
"