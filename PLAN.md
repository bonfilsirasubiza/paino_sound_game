# PLAN.md - Rwandan Guitar Hero Clone (rhythm game)

## Overview
Build a complete, polished Guitar Hero / Clone Hero style rhythm game for the web browser, themed around Rwandan music, using only plain HTML, CSS, JavaScript (ES modules), Canvas API, and Web Audio API. No frameworks, no build tools, no external libraries. Runs with `python -m http.server 8000`. All data stays local (no uploads).

## Architecture
### High-level
- Single-page app (index.html) loads ES modules from js/
- Game loop driven by `requestAnimationFrame` (render) and audio-time-based scheduling (game logic) using `AudioContext.currentTime` + chart offset + calibration
- Web Audio API generates 3 demo songs and hit/miss SFX; loads user audio files (File/ArrayBuffer) and decodes via `AudioContext.decodeAudioData`
- IndexedDB (via `indexedDB` API) stores library (songs, charts, tags, covers, best scores), settings
- Modules communicate via events/simple state objects

### Sync strategy
- Never use frame count for note timing. Compute spawn/hit positions from `audioCtx.currentTime`. 
- Chart time in seconds (native format). 
- Offset: `chart.offset + calibration.offset` applied.
- Scheduler pre-spawns notes in lookahead window (e.g. 2–3s ahead) to avoid underruns.

### Rendering
- 2D Canvas with `devicePixelRatio` scaling. Highway rendered with slight 3D perspective (transform/warp). 
- Object pooling for notes, particles, trails. Only draw visible objects (frustum culling by Y/time).
- 60 FPS target, low GC.

### Data model (native chart)
```json
{
  "title": "string",
  "artist": "string",
  "genre": "string",
  "bpm": number,
  "offset": number,
  "audio": "string|object",
  "notes": [
    {"time": number, "lane": 0, "length": number}
  ]
}
```
Lanes 0-4: green(0), red(1), yellow(2), blue(3), orange(4).

### File layout
```
index.html
css/
  style.css
js/
  main.js        # bootstrap, routes/screens, global state
  audio.js       # Web Audio, SFX, decode, preview, autoplay
  chart.js       # chart loading/parse/save, native + .chart parser
  game.js        # game state, timing, scoring, hit detection, scheduler
  input.js       # keyboard, touch, gamepad, remap, calibration
  render.js      # canvas rendering, highway, notes, effects
  ui.js          # menus, screens, DOM UI
  library.js     # index.json load, scan, import folder/dragdrop, tags, ID3
  analyzer.js    # BPM/offset detection, auto-chart generation (chunked)
  editor.js      # chart editor (waveform/timeline, tools, snap)
  storage.js     # IndexedDB + localStorage
  i18n.js        # Kinyarwanda/English
  particles.js   # particles, trails, effects
  utils.js       # helpers, pooling, math
tools/
  make_index.py
songs/
  index.json
  rwanda/        # user music (empty)
README.md
PLAN.md
```

## Phases and Checklist

### PHASE A: Core engine (skeleton + bootstrap) - DONE
- [x] index.html with ES modules, canvas, UI containers, no external refs
- [x] css/style.css base (responsive, themes, layout)
- [x] js/utils.js (clamp, lerp, timeToY, pooling, ID generation)
- [x] js/main.js (app init, screen router, first-click unlock AudioContext)
- [x] js/audio.js (AudioContext, master/musiceffects volumes, decode, resume on gesture)
- [x] js/chart.js (native format load/save, validate)
- [x] js/game.js (game state, countdown 3-2-1, timing model, hit windows constants)
- [x] js/input.js (key defaults A,S,D,F,G, remap, touch, gamepad)
- [x] js/render.js (canvas setup DPR, clear, basic highway, note draw placeholder)
- [x] js/ui.js (screens: Main, Play, Library, Import, Editor, Settings, Calibration, HowToPlay, Pause, Results)
- [x] js/storage.js (localStorage settings, IndexedDB skeleton)
- [x] js/i18n.js (en/rw)
- [x] Basic app boots, no console errors, can navigate menus

### PHASE B: Audio and demo songs - DONE
- [x] js/audio.js SFX: hit, miss using oscillators (distinct tones)
- [x] Generate 3 ORIGINAL Rwanda-inspired demo songs with Web Audio (ingoma drums: low/high, shakers, handclaps, pentatonic melody). Each >=120 notes.
- [x] Create hand-made charts for all 3 (>=120 notes each), native format
- [x] Embed/demo data or generate on-the-fly; playable immediately with no external files
- [x] songs/index.json includes demo entries (demos always available; index.json for scanned files)
- [x] Audio sync verified with simple playback

### PHASE C: Library and import - DONE
- [x] songs/index.json structure + tools/make_index.py (scan songs/rwanda for MP3/WAV/OGG/M4A, title/artist from "Artist - Title.ext" or ID3 fallback, write index)
- [x] js/library.js load songs/index.json + entries
- [x] Import Folder (webkitdirectory, multiple), drag & drop many files
- [x] ID3 parser (title, artist, album, cover art) basic, fallback cleaned filename
- [x] Skip undecodable, list failures; progress bar one song at a time
- [x] Save to IndexedDB (songs, charts, tags, covers, best scores), avoid duplicates (title+fileSize)
- [x] Tag song or whole folder as "Rwandan"; filter tabs All/Rwandan/Other/Favorites; search; genre filter; song cards; 10s preview
- [x] Play Random Rwandan, Play All (playlist) with shuffle/repeat, auto-next after results

### PHASE D: Analyzer and auto-charts - DONE
- [x] js/analyzer.js BPM detection (energy peaks/beat tracking), beat offset
- [x] Auto-generate Easy/Normal/Hard/Expert charts with lane patterns, chords, sustains; louder sections -> more notes
- [x] Manual BPM/offset correction + regenerate
- [x] Chunked processing (no UI freeze), works on imported audio
- [x] Charts saved per difficulty

### PHASE E: Chart editor - DONE
- [x] js/editor.js waveform + timeline UI, play/pause/seek, place/delete notes, live recording during playback
- [x] Sustain length, beat-grid snap (1/1,1/2,1/4,1/8)
- [x] BPM/offset controls, export chart.json, save to library
- [x] Parse Clone Hero .chart (Song, SyncTrack, Easy/Medium/Hard/Expert Single) -> native

### PHASE F: Gameplay, UI, themes, languages - DONE
- [x] js/game.js full: hit detection with Perfect 50ms, Good 100ms, Miss >150ms; stray keys reduce life slightly
- [x] Sustains + chords, scoring Perfect100 Good50, combo x1–x4, rock meter, No Fail, Star Power (fill on streak, Space, double score)
- [x] 3-2-1 countdown, Pause (Escape), audio suspend/resume, auto-pause on focus loss
- [x] js/audio.js volumes music/SFX
- [x] Calibration screen (tap to beat) + manual offset slider
- [x] Difficulties Easy/Normal/Hard/Expert affect density/speed/windows/life drain; note speed 1-10
- [x] Screens complete: Main, Library, Import, Editor, Settings, Calibration, HowToPlay, Pause, Results (grades S/A/B/C/D/F, 1-5 stars, New Best)
- [x] Visuals: dark stage, light beams, neon lanes/notes/trails, hit flash, particles, lane highlight, combo fire, optional screen shake
- [x] Rwanda theme (blue/yellow/green) + neon; Kinyarwanda/English; keyboard nav, contrast
- [x] Settings saved (localStorage), key remap, left-handed, FPS toggle, reduce effects
- [x] Export/Import Library JSON (charts/tags/settings/scores, no audio)
- [x] Edge cases: invalid files, empty charts, short songs, end, retries, resize, audio blocked until first click

### PHASE G: Polish and testing - DONE
- [x] Autoplay debug (?autoplay=1) hits every note perfectly; verified sync/scoring/combo/star power/results on all 3 demo songs (480/480, 636/636, 639/639 perfect, 0 miss, grade S, star power full)
- [x] Generated 20 test audio files (in-memory WAV), imported folder, verified progress, BPM detection (within 0.7 BPM), 4 diffs, Rwandan tab, sync, scores saved, persists in IndexedDB
- [x] Tested pause/resume (audio suspend preserves songTime), remap, sustains, chords, playlist (random Rwandan, all, shuffle, repeat), theme/lang, editor export, .chart import, invalid-file handling
- [x] Console error check via headless harness (tools/headless_test.mjs): 0 errors on boot and across all suites
- [x] README.md complete with instructions
- [x] Final review pass, all PLAN items ticked, summary

## Testing plan
- Unit-like sanity per module after phase
- Integration per phase end
- Full regression at G
- Memory: no leaks on retries/imports (pooling verified)

## Definition of Done
- [x] Every item in PLAN.md ticked and verified
- [x] python -m http.server 8000 works, plays 3 demo songs immediately, no extra files needed (verified 3 demos full-combo)
- [x] No console errors, no broken buttons (headless: 0 errors across all suites; 18/18 + 9/9 tests pass)
- [x] README.md complete (run, controls, add Rwandan songs, tagging, fix BPM, editor, calibration, troubleshooting)
- [x] Summary at end as required
