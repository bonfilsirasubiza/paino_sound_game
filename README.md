# ISHEMA Piano Beatz — Rwandan Rhythm Game (Guitar Hero / Clone Hero style)

A complete, self-contained, **installable** rhythm game for the web, themed around Rwandan music.
Built with **plain HTML, CSS and JavaScript (ES modules)**, the **Canvas API** and the
**Web Audio API** — no frameworks, no build step, no external libraries, no network calls.
Everything (library, charts, tags, scores, coins) is stored locally in your browser. No files are uploaded.

> **Ishema** means "pride/glory" in Kinyarwanda, and **injyana** is the ordinary
> word for "melody/rhythm". The in-app product name is **ISHEMA Piano Beatz**.
> The game previously shipped as **"INJYANA TILES"**; renaming it also renamed
> the local storage / IndexedDB keys, and the app **migrates old data forward**
> automatically on first load (see `js/storage.js`, `js/progress.js`, doc 07).

---

## Quick start

```bash
cd <project-folder>   # e.g. your local clone of this repo
py -3 -m http.server 8000
```

Then open <http://localhost:8000/> in a modern browser (Chrome / Edge / Firefox).
> Any static server works. A server is required because the app uses ES modules.
> Using `python`/`python3` also works if available — on Windows the `py` launcher is the reliable one.

On first click/tap the AudioContext unlocks (browsers require a user gesture before audio).
You are then greeted by the main menu (in **Kinyarwanda by default**) with **15 original
Rwandan-inspired demo songs** that are synthesized live with Web Audio — nothing to download,
immediately playable.

---

## Controls

| Action | Default key |
| --- | --- |
| Pink lane | `A` |
| Purple lane | `S` |
| Blue lane | `D` |
| Cyan lane | `F` |
| Star Power | `Space` |
| Pause | `Esc` |
| Lane tap (touch / mouse) | on-screen lane pads |

- The neon board has **4 equal lanes and one active tile at a time**.
- Each new tile uses a random lane that is different from the previous tile.
- Tile height follows beat spacing. Long tiles marked **HOLD** need press and hold; release early and the tile counts as a miss.
- Import Music has a single-file **Upload Audio File** button. It detects BPM and first beat, shows them, and lets you correct both before regenerating charts.
- Bindings are **remappable** for the 4 lanes in **Settings → Key bindings**.
- Touch and mouse play work on phones/tablets and computers.

**Scoring:** Perfect 100, Great 75, Good 50, Miss 0 (scaled by difficulty). Combo multiplier up to ×4 (every 10 notes).
**Star Power** fills as you hit tiles; press `Space` when full to double scoring for a few seconds.
- Tile timing comes from the song BPM and first-beat offset. A song without these values cannot be played until they are added in the Editor.

### Game modes
- **Ubuzima (Lives)** — start with **3 hearts**; a miss costs a heart. Lose all three and the song fails.
- **Classic** — **one miss and you fail**. Maximum tension.

The **rock meter** reflects your performance but does *not* by itself end the run — failure is
governed by the selected mode. (This is an intentional design deviation from the original sketch;
see `docs/02-game-design.md` and `TRACEABILITY.md`.)

---

## Menus

- **Play** — jump straight into a random Rwandan track.
- **Library** — browse, search, filter, preview, tag and start songs.
- **Play All** — plays the current filtered list as a playlist (shuffle / repeat in Settings, auto-next after results).
- **Shop** — spend coins on packs, **Remove Ads** and unlocks (see *Coins & Shop*).
- **Leaderboard** — your local high scores per song/difficulty.
- **Achievements / Daily Reward / Stats** — local progression, a 7-day claim calendar and play statistics.
- **Artist Partner** — spotlight Rwandan artists and how to get featured.
- **Import** — import a folder or drag & drop files.
- **Editor** — build or fix charts.
- **Settings** — difficulty, **game mode**, note speed, volumes, offsets, key bindings, theme, language,
  No Fail, FPS, effects, **player name**, **referral code**, **redeem code**, links to **Privacy** and **Roadmap**, plus a VIP footer.
- **Calibration** — tap-to-the-beat tool plus a manual offset slider.
- **How to Play** — a quick in-app guide.
- **Privacy** — the in-app privacy policy (EN + RW).

---

## Coins, Shop, Sharing & Referral

- Earn **coins** by finishing songs, getting **full combos**, and beating your best.
- Spend coins in the **Shop**:
  - **Song packs** (Small / Medium / Large / Huge) — unlock bundled content.
  - **Remove Ads** — one-time, no-interruption purchase.
  - **Momo / Airtel** payment buttons (mock provider in this build — no real charge; see `js/purchase.js`).
- **Share** a song or result via **WhatsApp**, the native share sheet, or **Copy link**.
- **Referral** — share your referral code; **redeem codes** on-device (once per device).

> Payments use a **MockPurchaseProvider**. Wiring a real mobile-money / store payment provider is a
> deployment step documented in `DEPLOY.md`; no card data or personal data is ever sent anywhere in this build.

---

## Install & offline (PWA)

ISHEMA Piano Beatz is a **Progressive Web App**:

- `manifest.webmanifest` — fullscreen, portrait-primary, maskable icons, Kinyarwanda locale.
- `sw.js` — cache-first app shell, network-first navigation, **works fully offline** after first load.
- An **update toast** appears when a new build is available (Apply / Later).
- Install via the browser's "Install app" / "Add to Home screen" prompt.

---

## Adding your own Rwandan songs

### Option A — Import in the game (recommended)
1. Open **Import**.
2. Choose a folder (or drag files in). Supported: `MP3, WAV, OGG, M4A, FLAC, AAC, OPUS` and video `MP4, M4V, MOV, WEBM, OGV` (the audio track is used for notes; video plays behind the board).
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
   py -3 tools/make_index.py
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
- **Game mode**: **Ubuzima (3 lives)** or **Classic (1 miss)**.
- Note speed 1–10, Music / SFX volume, Audio & Calibration offset.
- Key bindings (remap all 5 lanes + Star Power + Pause).
- Left-handed mode, board **Color mode** (**Neon** / **Rwanda** / **Ocean** / **Sunset** / **Violet**), language (**English** / **Kinyarwanda**).
- **Player name**, **referral code** (copy), **redeem code** entry.
- Toggles: No Fail, Show FPS, Reduce Effects, Screen Shake, Shuffle, Repeat.

Settings are saved to `localStorage`; library, charts, scores and progress to **IndexedDB**.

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
| `&song=0` | Start demo index 0 immediately (or a library song id). |
| `&diff=expert` | Difficulty: `easy|normal|hard|expert`. |
| `&mode=lives` | Game mode: `lives` (Ubuzima, 3 hearts) or `classic` (1 miss). |
| `&nofail=1` | Disable failing. |
| `&speed=5` | Note speed 1–10. |
| `&theme=rwanda` | Board color mode (`neon|rwanda|ocean|sunset|violet`). |
| `&lang=rw` | Language (`en|rw`). |

Example: `http://localhost:8000/?autoplay=1&song=0&diff=expert&theme=neon`

---

## Troubleshooting

- **No sound** — click/tap the page once to unlock audio; check Music Volume and your system output.
- **Notes feel early/late** — run **Calibration**, or adjust Audio/Calibration offset in Settings.
- **A song won't import** — unsupported codec or corrupt file; it is listed as a failed file and skipped.
- **Charts look wrong** — correct BPM/offset in the Library detail bar and press **Apply & Regenerate**, or fine-tune in the Editor.
- **Page is blank** — make sure you are serving over `http://` (ES modules do not work from `file://`).
- **Big imports feel slow** — decoding/analysis runs one song at a time to keep the UI responsive; progress is shown.
- **App won't update** — accept the in-app **update toast**, or clear site data to force a fresh service worker.

---

## Project layout

```
index.html            entry point (loads js/main.js)
manifest.webmanifest  PWA manifest
sw.js                 service worker (offline shell + update)
css/style.css         styling, themes, layout, mobile safe-areas
js/
  main.js             bootstrap, settings, screen routing, main loop, PWA setup
  config.js           app name/version, store & partner config, feature flags
  audio.js            Web Audio engine, SFX, demo synthesis, decode
  chart.js            native chart model, difficulty derivation, .chart parser
  game.js             gameplay: timing, hit detection, scoring, star power, modes/lives
  input.js            keyboard / touch / gamepad, remap
  render.js           canvas rendering: highway, notes, effects, backdrop silhouette + slapper, hearts HUD
  ui.js               all screens and DOM UI (Home, Isomero, shop, leaderboard, artist, privacy, roadmap)
  ui/card.js          reusable home/feature icon cards + quick-actions popover
  appearance.js       Ijoro/Umucyo look, accent colours, text size, a11y options
  contrast.js         WCAG contrast helpers (used at runtime + by tools/check_contrast.mjs)
  library.js          library, import, ID3, filters, preview, playlist
  analyzer.js         BPM/offset detection + auto-chart generation
  editor.js           waveform/timeline chart editor
  storage.js          IndexedDB + localStorage
  i18n.js             English / Kinyarwanda (all strings)
  purchase.js         MockPurchaseProvider (coins / packs / remove-ads)
  progress.js         coins, unlocks, referral, retention
  share.js            WhatsApp / native share / copy link
  artists.js          partner artist cards + PARTNER_INFO
  particles.js        particle / effect pooling
  utils.js            helpers
tools/
  make_index.py       scan songs/rwanda -> songs/index.json
  headless_test.mjs   zero-dependency Chrome DevTools Protocol test harness
  validate_charts.mjs validate charts in a real headless browser
  validate_all.js     combined validation
  selftest.js         in-page self-test suite (24 checks)
  selftest_g.js       Phase G integration suite (import/BPM/charts, 9 checks)
  selftest_net.js     offline / no-external-request audit
  selftest_autoplay_all.js  autoplay every song x difficulty
  make_icons.mjs      generate PWA + store icons (zero-dep PNG encoder)
  screenshots.mjs     capture store screenshots via CDP
  screenshots_ui_steps.mjs  Home/Isomero/board set -> screenshots/ui-steps/
  check_contrast.mjs  WCAG AA contrast across every theme, accent and mood
  check_home_noscroll.mjs   assert Home fits without scrolling at 5 viewports
  check_no_page_scroll.mjs assert 12 shelled states fit without page scroll or shell overlap
  perf_check.mjs      FPS probe under CPU throttling (best-effort)
assets/fonts/         vendored OFL fonts (Outfit, Inter, Atkinson Hyperlegible)
assets/bg/            board backdrop fallback art (person.jpg, CC0)
songs/
  index.json          optional scanned-file index
  rwanda/             drop your own music here
icons/                generated PWA icons (192/512 + maskable + favicon)
store/                store assets (icon-512, feature graphic, listing)
screenshots/          generated store screenshots
docs/                 01–07: vision, design, UX/UI, artist, monetization, growth, privacy
```

## Documentation

| File | Contents |
| --- | --- |
| `docs/01-product-vision.md` | Vision, audience, goals (reconstructed from the plan) |
| `docs/02-game-design.md` | Core loop, modes, scoring, difficulty, deviations |
| `docs/03-ux-ui.md` | Screens, navigation, accessibility, 48px targets, safe areas |
| `docs/04-artist-partnership.md` | Artist onboarding, revenue share, agreement |
| `docs/05-monetization.md` | Coins, packs, remove-ads, mobile money, roadmap |
| `docs/06-growth-and-release.md` | Referrals, retention, release/store checklist |
| `docs/07-privacy-and-compliance.md` | Data handling, minors, store compliance |
| `TRACEABILITY.md` | Plan → implementation mapping + intentional deviations |
| `UI_INVENTORY.md` | 41-state UI inventory with before/after screenshot manifests |
| `NEEDS_REVIEW_RW.md` | Kinyarwanda strings flagged for native proof-read |
| `PRIVACY_POLICY.md` / `DEPLOY.md` / `ARTIST_AGREEMENT_CHECKLIST.md` | Publishable policies & runbooks |
| `store/store-listing.md` | Store description, keywords, screenshots plan |

## Testing

Run the complete dependency-free verification suite (starts a local server if needed):

```bash
node tools/run_all.mjs
```

It checks token safety, contrast, precache, en/rw parity, chart validity, the 24-check in-page
self-test, 60-run autoplay, network/offline behavior, Home no-scroll, no-page-scroll for 15 shelled
states, and visual regression deltas. Individual tools can still be run directly:

```bash
node tools/headless_test.mjs "http://127.0.0.1:8000/index.html" --wait 8000 \
  --eval "import('/tools/selftest.js').then(m=>m.run())"
node tools/headless_test.mjs "http://127.0.0.1:8000/index.html" --wait 8000 \
  --eval "import('/tools/selftest_g.js').then(m=>m.run())"
node tools/headless_test.mjs "http://127.0.0.1:8000/index.html" --wait 8000 \
  --eval "import('/tools/validate_all.js').then(m=>m.run())"
node tools/headless_test.mjs "http://127.0.0.1:8000/index.html" --wait 8000 \
  --eval "import('/tools/selftest_autoplay_all.js').then(m=>m.run())"
node tools/headless_test.mjs "http://127.0.0.1:8000/index.html" --wait 8000 \
  --eval "import('/tools/selftest_net.js').then(m=>m.run())"
node tools/check_no_page_scroll.mjs "http://127.0.0.1:8000/index.html"
node tools/visual_check.mjs --url "http://127.0.0.1:8000/index.html"
```

`run_all.mjs` exits non-zero on any failed check. See `FINAL_REPORT.md` for the UI overhaul evidence.

## Legal & licensing

- Bundled demo songs are **original Web Audio synthesis**; no copyrighted recordings are shipped.
- Only import music you have the right to use. See `ARTIST_AGREEMENT_CHECKLIST.md` for partnering.
- Privacy: `PRIVACY_POLICY.md` (also available in-app, EN + RW).
