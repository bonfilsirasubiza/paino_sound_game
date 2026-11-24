with open('js/render.js','r') as f:
    content = f.read()

# Find the geom function and add drawGrid after it
# The geom function ends with:
#   starY: H * 0.73,
#   heartsY: topMargin + 20,
#   autoplayY: topMargin + 78,
# };
//
// We want to add drawGrid function after the geom function's closing };

# Let's find the geom function's closing pattern and insert after it
# Strategy: replace the closing "};" of geom plus the next few lines with geom + drawGrid

# Actually, let's use a different approach: just append drawGrid at the end of the file
# or find a good insertion point.

# Let me just add drawGrid at the very end of the file, before the last few lines
# Or better: insert after the "}; // end of geom" pattern

# Let's find where geom ends and what follows
import re

# Search for the pattern of geom ending
match = re.search(r'(\}\);)\n(\s*heartsY:)', content)
if match:
    print("Found pattern at", match.start(), match.end())
    print("Context:", repr(content[match.start()-20:match.end()+20]))
else:
    # Try simpler search
    idx = content.rfind("autoplayY: topMargin + 78,")
    if idx >= 0:
        print("Found autoplayY at", idx)
        # Show what's around it
        print("Context:", repr(content[idx-80:idx+80]))
    else:
        print("Pattern not found")
        # Just show last 20 lines
        lines = content.split('\n')
        for i, line in enumerate(lines[-20:], len(lines)-19):
            print(f"{i}: {line[:80]}")
PYEOF