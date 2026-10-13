# Gapeti — Rwandan Rhythm Game (Guitar Hero / Clone Hero style)

A complete, self-contained rhythm game for the web, themed around Rwandan music.
Built with **plain HTML, CSS and JavaScript (ES modules)**, the **Canvas API** and the
**Web Audio API** — no frameworks, no build step, no external libraries, no network calls.
Everything (library, charts, tags, scores) is stored locally in your browser. No files are uploaded.

---

## Quick start

```bash
cd C:\Users\kevine\Documents\Gapeti_sound_game
py -m http.server 8000
```

Then open <http://localhost:8000/> in a modern browser (Chrome / Edge / Firefox).
> Any static server works. A server is required because the app uses ES modules.
> Using `python`/`python3` also works if available — on Windows the `py` launcher is the reliable one.

On first click/tap the AudioContext unlocks (browsers require a user gesture before audio).
You are then greeted by the main menu with **three original Rwandan-inspired demo songs** that
are synthesized live with Web Audio — nothing to download, immediately playable.

---

## Controls

| Action | Default key |
| --- | --- |
| Green lane | `A` |
| Red lane | `S` |
| Yellow lane | `D` |
| Blue lane | `F` |
| Orange lane | `G` |
| Star Power | `Space` |
| Pause | `Esc` |
| Strums / all lanes (touch) | on-screen lane pads |

- All bindings are **remappable** in **Settings → Key bindings**.
- **Left-handed** mode mirrors the highway (Settings).
- Touch play works on phones/tablets; a connected gamepad is also supported.

**Scoring:** Perfect 100, Good 50. Combo multiplier up to ×4 (every 10 notes).
**Star Power** fills as you hit notes; press `Space` when full to double scoring for a few seconds.
The **rock meter** drains on misses — empty it and you fail (unless **No Fail** is enabled).

---

## Menus

- **Play** — jump straight into a random Rwandan track.
- **Library** — browse, search, filter, preview, tag and start songs.
- **Play All** — plays the current filtered list as a playlist (shuffle / repeat in Settings, auto-next after results).
- **Import** — import a folder or drag & drop files.
- **Editor** — build or fix charts.
- **Settings** — difficulty, note speed, volumes, offsets, key bindings, theme, language, No Fail, FPS, effects.
- **Calibration** — tap-to-the-beat tool plus a manual offset slider.
- **How to Play** — a quick in-app guide.

---

## Adding your own Rwandan songs

### Option A — Import in the game (recommended)
1. Open **Import**.
2. Choose a folder (or drag files in). Supported: `MP3, WAV, OGG, M4A, FLAC, AAC, OPUS`.
3. Tick **Tag as Rwandan** to put them in the Rwandan tab.
4. Press import. Files are processed one at a time with a progress bar. Each song is:
   - decoded, read for ID3 tags (title / artist / album / embedded cover) with a cleaned-filename fallback,
   - analyzed for **BPM and beat offset**,
   - auto-charted into **Easy / Normal / Hard / Expert**,
   - saved to IndexedDB (survives refresh), de-duplicated by title + file size.

### Option B — Drop files in a folder on disk
1. Put audio into `songs/rwanda/` (recommended name: `Artist - Title.mp3`).
2. Rebuild the index:
   ```bash
   py tools/make_index.py
   ```
3. Refresh the page. Songs from `songs/index.json` appear in the library.

> Please only use music you have the right to use. The bundled demo songs are original
> Web Audio synthesizer compositions (no copyrighted material).

---

## Tagging, filtering and search

- Filter tabs: **All / Rwandan / Other / Favorites**.
- Search by title or artist; filter by genre (`Afrobeat, Gakondo, Hip hop, Gospel, Traditional, Other`).
- Select a song to open its detail bar: **Start**, **Preview** (10s), **Favorite** (☆), **Tag/Untag Rwandan**, **Open in Editor**, **Analyze**, and **manual BPM/offset correction**.
- Tag a whole folder as Rwandan at import time, or toggle individual songs later.

---

## Fixing BPM / offset and auto-charts

If the auto-detected tempo or first-beat offset is off:

1. Select the song in the **Library**.
2. In the detail bar set the corrected **BPM** and **Offset (ms)**, then press **↻ Apply & Regenerate**.
   The four difficulties are re-generated against the corrected timing.

BPM detection is energy/onset-autocorrelation based and is typically accurate to within ~1 BPM on
steady tracks; complex or rubato pieces may need this manual correction.

---

## The chart editor

Open a song from the Library → **Open in Editor**.

- Waveform timeline with play / pause / seek.
- Place and delete notes on the 5 lanes; drag to set **sustain** length.
- **Beat-grid snap** (1/1, 1/2, 1/4, 1/8) and editable **BPM / offset**.
- **Live record** while the song plays.
- **Export** the chart as `chart.json`, or **Save to Library** for the current difficulty.
- **Import `.chart`** — parses Clone Hero/Phase Shift `.chart` files (`[Song]`, `[SyncTrack]`,
  `Easy/Medium/Hard/ExpertSingle`) into the native format.

Native chart format:

```json
{
  "title": "Song", "artist": "Artist", "genre": "Traditional",
  "bpm": 120, "offset": 0.0,
  "notes": [ { "time": 1.25, "lane": 0, "length": 0.5 } ]
}
```
Lanes: `0` green, `1` red, `2` yellow, `3` blue, `4` orange. Times are in seconds.

---

## Calibration & audio sync

Note timing is derived from the audio clock (`AudioContext.currentTime`), never from frame counts.

- **Calibration screen**: tap along to the metronome to measure your device latency, or set the offset manually.
- **Settings** also expose **Audio offset (ms)** and **Calibration offset (ms)**.
- The final timing is `chart.offset + audioOffset + calibrationOffset`.
- If audio feels blocked, click/tap the page once — browsers suspend audio until a gesture.

---

## Settings reference

- Difficulty: **Easy / Normal / Hard / Expert** (affects note density, note speed, hit windows and life drain).
- Note speed 1–10, Music / SFX volume, Audio & Calibration offset.
- Key bindings (remap all 5 lanes + Star Power + Pause).
- Left-handed mode, theme (**Neon** / **Rwanda**), language (**English** / **Kinyarwanda**).
- Toggles: No Fail, Show FPS, Reduce Effects, Screen Shake, Shuffle, Repeat.

Settings are saved to `localStorage`; library, charts and scores to **IndexedDB**.

---

## Backup / transfer

- **Export Library JSON** — exports songs metadata + charts + tags + settings + scores (no audio).
- **Import Library JSON** — restores them on another machine.

---

## Debug / automation URL params

Append to the URL (useful for testing):

| Param | Effect |
| --- | --- |
| `?autoplay=1` | Auto-play: hits every note perfectly (no input needed). |
| `&song=0` | Start demo index 0 immediately (`song=0|1|2`, or a library song id). |
| `&diff=expert` | Difficulty: `easy|normal|hard|expert`. |
| `&nofail=1` | Disable failing. |
| `&speed=5` | Note speed 1–10. |
| `&theme=rwanda` | Theme. |
| `&lang=rw` | Language (`en|rw`). |

Example: `http://localhost:8000/?autoplay=1&song=0&diff=expert`

---

## Troubleshooting

- **No sound** — click/tap the page once to unlock audio; check Music Volume and your system output.
- **Notes feel early/late** — run **Calibration**, or adjust Audio/Calibration offset in Settings.
- **A song won't import** — unsupported codec or corrupt file; it is listed as a failed file and skipped.
- **Charts look wrong** — correct BPM/offset in the Library detail bar and press **Apply & Regenerate**, or fine-tune in the Editor.
- **Page is blank** — make sure you are serving over `http://` (ES modules do not work from `file://`).
- **Big imports feel slow** — decoding/analysis runs one song at a time to keep the UI responsive; progress is shown.

---

## Project layout

```
index.html            entry point (loads js/main.js)
css/style.css         styling, themes, layout
js/
  main.js             bootstrap, settings, screen routing, main loop
  audio.js            Web Audio engine, SFX, demo synthesis, decode
  chart.js            native chart model, difficulty derivation, .chart parser
  game.js             gameplay: timing, hit detection, scoring, star power
  input.js            keyboard / touch / gamepad, remap
  render.js           canvas rendering: highway, notes, effects
  ui.js               all screens and DOM UI
  library.js          library, import, ID3, filters, preview, playlist
  analyzer.js         BPM/offset detection + auto-chart generation
  editor.js           waveform/timeline chart editor
  storage.js          IndexedDB + localStorage
  i18n.js             English / Kinyarwanda
  particles.js        particle / effect pooling
  utils.js            helpers
tools/
  make_index.py       scan songs/rwanda -> songs/index.json
  headless_test.mjs   zero-dependency Chrome DevTools Protocol test harness
songs/
  index.json          optional scanned-file index
  rwanda/             drop your own music here
```

## Testing

A dependency-free headless harness drives a real Chrome/Edge and reports console errors:

```bash
node tools/headless_test.mjs "http://127.0.0.1:8000/index.html" --wait 5000 \
  --eval "import('/tools/selftest.js').then(m=>m.run())"
```

Test modules under `tools/` cover boot, i18n, import/ID3/dedupe, BPM detection, difficulty
generation, playlist, editor, pause/resume, star power, persistence, score ranking and full-song
autoplay. Exit code `0` = no console errors.
