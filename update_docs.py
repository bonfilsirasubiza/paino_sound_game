import os

docs_path = 'docs/02-game-design.md'
with open(docs_path, 'r', encoding='utf-8') as f:
    content = f.read()

new_section = '''## Board style
Two board styles are available:
- **Classic** (the default setting): free-fall highway lanes; all simultaneous
  notes (chords) are judged together.
- **Tiles (one by one)**: each tile falls independently. Simultaneous chords
  are reduced to a single tile per time step; a minimum gap between consecutive
  tiles ensures exactly one tile is the "active" tile at any moment. The gap is
  derived from the difficulty travel time so dense sections compress within the
  song span while preserving rhythm. The current default is `tiles`; the setting
  can be changed in the Appearance panel.

'''

marker = 'Four difficulties (Easy/Normal/Hard/Expert) adjust note'
if marker in content:
    content = content.replace(marker, new_section + marker, 1)
    with open(docs_path, 'w', encoding='utf-8') as f:
        f.write(content)
    print('Inserted board style section into', docs_path)
else:
    print('Marker not found in', docs_path)