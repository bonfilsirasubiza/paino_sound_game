# ISHEMA Piano Beatz — Project Documentation

## Overview

**ISHEMA Piano Beatz** is a complete, self-contained rhythm game for the web, themed around Rwandan music. Built with **plain HTML, CSS and JavaScript (ES modules)**, using the **Canvas API** and **Web Audio API** — no frameworks, no build step, no external libraries, no network calls.

Everything (library, charts, tags, scores, coins) is stored locally in the browser. No files are uploaded. The app works fully offline after first load and is installable as a PWA.

> **Ishema** means "pride/glory" in Kinyarwanda, and **injyana** is the ordinary word for "melody/rhythm". The in-app product name is **ISHEMA Piano Beatz**.

---

## User Interface (UI) State

The UI is managed by `js/ui.js` and consists of multiple screens that are shown/hidden via `showScreen(id)`. All UI strings are internationalized via `js/i18n.js` (English + Kinyarwanda, Kinyarwanda default).

### 1. Main Menu (Home)
- **Top bar**: level/chip with XP progress ring, coin balance (count-up animation), daily reward streak, mood chip, music mute toggle
- **Wordmark**: "ISHEMA" / "PIANO BEATZ"
- **Mascot**: Peeks beside the center card; speaks greeting and mood-based phrases
- **Center card**: Shows current song (cover art/letter, title, artist, BPM), best score stars, difficulty toggle (Lives / Classic), Tangira button to start song
- **Feature grid (2×3)**: Quick-access cards for Library, Shop, Leaderboard, Achievements, Daily Challenge, Settings
- **Footer**: App version, "More" and "Credits" buttons

### 2. Library (Isomero)
- **Header**: Back button, game title, mood chip, search bar, genre dropdown, sort dropdown
- **Tabs (animated underline + counts)**: All / Featured Artists / Rwandan / Other / Favorites
- **"Made for your mood" row**: Recommendations based on player's chosen mood
- **Song grid (scards)**: Each card shows:
  - Cover art (or initial letter with gradient)
  - Genre icon
  - "RW" ribbon for Rwandan songs
  - Favorite heart button (☆/♡)
  - Lock overlay if song is locked
  - Mood match tag if BPM fits player's mood profile
  - BPM chip, energy bar (3 levels), difficulty dots (easy/hard/normal/expert)
  - Title/artist meta, star rating display
- **Detail bar** (right side): Song info, difficulty selection buttons, Start button, Preview (10s), Practice (no-fail), Open in Editor, Analyze (BPM/offset), Share, Favorites tag, Unlock button

### 3. Settings
- **Tile speed** (1–5, default 2): Scales note travel time on board
- **Music volume** & **SFX volume** (0–1 sliders)
- **Audio offset** (ms, -300 to +300)
- **Gameplay toggles**: No Fail, Left-handed, Show FPS, Reduce Effects, Screen Shake
- **Theme color mode**: Neon / Rwanda / Ocean / Sunset / Violet
- **Board background**: Default (theme gradient) / White / Dark blue
- **Language**: English / Kinyarwanda
- **Appearance panel**:
  - Mode: Auto (follows OS dark/light) / Ijoro (dark) / Umucyo (light)
  - Accent: 8 colors (teal, violet, gold, coral, green, blue, magenta, sky)
  - Colorblind / High contrast toggle
  - Reduce motion toggle
  - Text size: 90 / 100 / 110 / 120%
  - Dyslexic font toggle
- **Key remap**: All 5 lanes + Star Power + Pause — press a key to remap
- **Library export/import**: JSON backup/transfer of songs, charts, tags, settings, scores
- **Account**: Player name (stub), referral code display, redeem code entry
- **Game mode**: Lives (Ubuzima, 3 hearts) / Classic (1 miss ends run)

### 4. Game Screen (HUD)
Rendered on Canvas 2D in `js/render.js`:
- **Highway**: Vertical top-to-bottom board with 4 or 5 lanes (left-handed mode mirrors lanes)
- **Lane dividers**: Pulse with beat (sinus-based animation)
- **Touch pads**: Visible tap pads below hit line on phones
- **Tiles/Notes**: Glass-style dark core with colored inner edge; grow 4% near hit line
- **Sustains (holds)**: Dark core with drain fill animation
- **Hit line**: Pulsing glowing line with shadow; flash on hit
- **HUD elements** (top-left): Score (large), song title/artist, difficulty label
- **HUD elements** (top-center): Combo multiplier (x1–x4), autoplay badge
- **HUD elements** (right side): Rock meter (vertical), Star Power bar (fills as you hit notes), No Fail indicator
- **HUD elements** (bottom-left): Lives hearts (Ubuzima mode) or classic indicator
- **HUD elements** (bottom-center): Combo flash (fire effect at ×30+)

### 5. Other Screens
- **Import**: Folder/drag-drop import with progress bar, ID3 tag reading, BPM/auto-chart generation, Rwandan tagging
- **Editor**: Waveform timeline, place/delete notes, sustain length, beat-grid snap, live record, export `.chart`, import Clone Hero charts
- **Results**: Score, accuracy, max combo, perfect/good/miss counts, grade (S/F), stars (1–5), coins earned, Save/Share
- **Pause**: Resume/Restart/Quit to menu
- **Calibration**: Tap-to-the-beat tool + manual offset slider
- **How to Play**: Quick in-app guide
- **Shop**: Spend coins on song packs (Small/Medium/Large/Huge), Remove Ads (mock), Momo/Airtel (coming soon)
- **Leaderboard**: Local high scores per song/difficulty
- **Artist Partner**: Spotlight Rwandan artists
- **Privacy**: In-app privacy policy (EN + RW)
- **Roadmap**: Future plans
- **More sheet**: Editor, Import, Roadmap, How to Play, Artist Partner, Team, Calibration, Favorites, Privacy

---

## Logic & Game State State

Game state is managed by `js/game.js` via a `createState()` object with the following core properties:

### Phase Cycle
- `idle` → `countdown` → `playing` → `results` / `paused`
- Countdown: 3...2...1...go (audio-driven, not frame-count)
- Auto-pause on blur/context loss

### Difficulty Settings (`DIFF_SETTINGS`)
Each difficulty has `windowScale`, `drain`, `speedMul`, `rockGain`:
- **Easy**: windowScale 1.45, drain 0.45, speedMul 0.85, rockGain 1.4
- **Normal**: windowScale 1.2, drain 0.75, speedMul 1.0, rockGain 1.15
- **Hard**: windowScale 1.0, drain 1.05, speedMul 1.15, rockGain 1.0
- **Expert**: windowScale 0.85, drain 1.45, speedMul 1.3, rockGain 0.9

### Hit Windows (BASE_WINDOWS, scaled by difficulty windowScale)
- **Perfect**: 0.05s (50ms base, scaled)
- **Good**: 0.10s (100ms base, scaled)
- **Miss**: 0.15s (150ms base, scaled)

### Game Modes
- **Lives (Ubuzima)**: Start with 3 hearts; miss costs one life. Lose all 3 → fail. Pending fail after 3rd miss.
- **Classic**: One miss and the run ends immediately.

### Scoring
- Perfect = 100 points, Good = 50 points
- Combo multiplier: ×1 every 10 notes, max ×4
- Star Power: Fills as you hit notes; press Space when full to double scoring for ~8 seconds
- Rock meter: Drains over time per difficulty; hitting notes replenishes it. In Classic mode, rock ≤ 0 also triggers fail (intentional deviation).
- Full combo = 0 misses + no fail

### State Object Key Properties
- `phase`: idle | countdown | playing | paused | results
- `song`: current song object
- `difficulty`: easy | normal | hard | expert
- `chart`: normalized chart with notes array
- `laneCount`: 4 (tiles) or 5 (guitar)
- `gameMode`: lives | classic
- `lives`: current lives (3 or 1)
- `livesMax`: 3 (lives) or 1 (classic)
- `score`: accumulated score (includes sustain)
- `combo`: current combo count
- `maxCombo`: peak combo achieved
- `perfect`/`good`/`miss`: judgment counters
- `multiplier`: current combo multiplier (1–4)
- `rock`: rock meter (0–100)
- `starPower`: 0–100 fills for star power activation
- `starActive`: whether star power is currently active
- `starTimer`: duration remaining in star power
- `judgePops`: queue of judge popups (audio-only feedback)
- `laneFlash`: per-lane flash state (0–1) for highlight animation
- `hitFlash`/`missFlash`: hit/miss flash intensity
- `shake`: screen shake intensity
- `comboFlash`: combo flash intensity
- `fps`: current FPS counter
- `songTime`: audio clock time (from Web AudioContext)
- `progress`: song progress 0–1 (songTime / duration)
- `totalNotes`: total notes in chart
- `hitsJudged`: total notes judged
- `sustainScore`: score from holding notes
- `newBest`: whether this run set a new best score
- `starUsed`: whether star power was already used in this run
- `countdownValue`: current countdown number
- `pendingFail`: pending fail flag (lives mode) / classic miss immediate fail

### Note Judgment Flow
1. `onLaneDown(lane)` → finds candidate note near current songTime
2. `judgeNote(note, t)`: computes diff = |noteTime − songTime|, assigns rating:
   - **Perfect** if diff ≤ BASE_WINDOWS.perfect × windowScale
   - **Good** otherwise (up to miss window)
3. Updates: hit/judged flags, score, combo, multiplier, rock meter, star power
4. If note has `length > 0`: sets `holding = true`, `holdT = 0`
5. `registerMiss(note)`: called when note is missed (t > nt + miss window)
   - Increments miss counter, resets combo to 0
   - Lives mode: lose one life; if lives ≤ 0 → pendingFail
   - Classic: set pendingFail = true (immediate fail at update cycle end)

### Star Power
- Fills per judgment: Perfect = 3.0, Good = 1.7 (per addStarPower call)
- Activates when starPower ≥ 100 and not already active
- Press Space to toggle on/off; timer counts down from 8 seconds
- While active: score multiplier ×2, rock gain doubled
- `activateStar()` called from keydown (Space key)

### Drain & Rock Meter
- `updateDrain(dt)`: rock -= drain × 3 × dt per frame (autoplay skips this)
- Rock replenished by `rockGain` on judgments (per DIFF_SETTINGS)
- Rock ≤ 0 in "meter" mode triggers fail (not used in default modes; rock meter is UI-only feedback)

### Auto-Play
- `autoplay: true` in opts → every note is hit perfectly at the exact time
- `autoplayStep(t)` iterates all notes and calls `judgeNote` at the right time
- Audio still plays; sound effects can be suppressed via `reduceEffects`

### Results & Scoring
- `buildResults()` computes: accuracy, score, maxCombo, grade, stars
- Grade: S (≥95%), A (≥90%), B (≥80%), C (≥70%), D (≥60%), F (<60% or fail)
- Stars: 5 (≥95%), 4 (≥88%), 3 (≥78%), 2 (≥65%), 1 (below 65%)
- Coins earned: `computeRunReward` × VIP multiplier (2× if VIP)
- XP gain: stars × 20 + perfects (capped at 60), then `addXp(gain)`
- Daily play tracked locally

### Data Persistence
- **localStorage**: settings, progress (coins, unlocks, referral, mood, XP, lastSongId)
- **IndexedDB**: library (songs + charts + tags), scores (best per song/difficulty)
- **Legacy migration**: on first load, old `injyana_progress_v1` keys are copied forward
- **Per-song best score**: stored per `(songId, difficulty)` pair; new run beats old if score higher

---

## Audio & Visual Tech Stack

### Audio
- **Web Audio API** for all sound synthesis and playback
- 15 original Rwandan demo songs synthesized live (no downloaded audio files)
- `audio.js` engine: music track, SFX (perfect/good/miss/star power), demo synthesis
- AudioContext unlocks on first user gesture (pointerdown or keydown)
- Volume control: musicVolume, sfxVolume
- Audio offset & calibration offset applied to all note timing

### Rendering
- **Canvas 2D** for all visuals
- Five color themes (neon, rwanda, ocean, sunset, violet) with full palette
- Appearance system: mode (auto/ijoro/umucyo), 8 accents, colorblind/high-contrast, reduce motion, text size, dyslexic font
- Vertical board: straight vertical columns, no perspective
- Beats: pulsing lane dividers, beat-synus background motion
- Tiles: glass-style with color-inner edge, grow near hit line, trails, hold drain fill
- Particles: small effect packets pooled and updated each frame
- HUD: score, combo, rock meter, star power, lives, FPS, autoplay badge

### Touch & Input
- **Keyboard**: default A/S/D/F/G lanes, Space star power, Esc pause (all remappable)
- **Touch/pointer**: canvas pointer events map taps to lanes by X position; visible touch pads in phone mode
- **Gamepad**: 5 face buttons map to lanes, button 9 = star power, supports polling
- **Left-handed mode**: mirrors lane order (render + input)

### Storage
- **localStorage**: settings object, progress cache (coins, owned songs, referral, mood, XP, etc.)
- **IndexedDB**: library metadata + charts + tags + best scores (persists across refreshes)
- **No network calls at runtime**: `allowRuntimeNetwork: false` asserted by tests

---

## Key Configurations

### Default Settings (js/main.js:17-40)
```js
{
  bindings: ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG'],
  starKey: 'Space',
  pauseKey: 'Escape',
  noteSpeed: 2,
  appearance: { mode: 'auto', accent: 'teal', colorblind: false, highContrast: false, reduceMotion: false, textSize: 100, dyslexic: false },
  musicVolume: 0.8, sfxVolume: 0.7, audioOffset: 0, calibrationOffset: 0,
  noFail: false, leftHanded: false, theme: 'neon', boardBg: 'default',
  language: 'rw', showFPS: false, reduceEffects: false, screenShake: true,
  difficulty: 'normal', gameMode: 'lives', laneMode: 'tiles', shuffle: false, repeat: false
}
```

### Travel Time (render.js:159-167)
- Base times per difficulty: Easy 2.6s, Normal 2.2s, Hard 1.9s, Expert 1.6s
- Note speed 1–5 scales travel 1.3× slower (speed=1) to 1.3× faster (speed=5)
- Formula: `base × 1^((3-speed)/2)`

### Themes (render.js:107-113)
Each theme defines: accent, accent2, stageA, stageB, hue, divider, horizon, bodyTop, bodyBot

### Appearance (appearance.js:21-33)
Modes: auto (follows OS), ijoro (dark: #0A1024), umucyo (light: #FBF7EF)
8 accents with matching ink colors; text sizes: 90/100/110/120%

---

## Screens & Navigation Flow

```
main menu (home)
    → library (isomero)
    → import
    → editor
    → settings
        → appearance sub-panel
        → key remap
    → calibration
    → how to play
    → pause (during game)
    → results (after game)
    → shop
    → leaderboard
    → artist partner
    → privacy
    → roadmap
    → more sheet → editor | import | roadmap | howToPlay | artistPartner | team | calibration | favorites | privacyPolicy
```

Language change (`i18n:change` event) rebuilds all visible screens.

---

## Constraints & Environment

- **Stack**: Plain HTML/CSS/JS, Canvas 2D, Web Audio API. No frameworks, no build step, no external libraries.
- **Offline first**: PWA with service worker (`sw.js`) — cache-first app shell, works fully offline after first load.
- **No network at runtime**: Asserted by `tools/selftest_net.js`; zero external requests.
- **PWA installable**: `manifest.webmanifest` (fullscreen, portrait-primary, maskable icons, Kinyarwanda locale).
- **Service worker**: `sw.js` — update toast appears when new build available.
- **Browser support**: Modern browsers that support ES modules, Canvas 2D, Web Audio, IndexedDB, and service workers.
- **Audio unlock**: Browsers require a user gesture (click/tap) before AudioContext can start.
- **File:// not supported**: ES modules require `http://` server (e.g., `python -m http.server 8000`).

---

## Documentation References

| Doc File | Contents |
|---|---|
| `docs/01-product-vision.md` | Vision, audience, goals |
| `docs/02-game-design.md` | Core loop, modes, scoring, difficulty, deviations |
| `docs/03-ux-ui.md` | Screens, navigation, accessibility, 48px targets, safe areas |
| `docs/04-artist-partnership.md` | Artist onboarding, revenue share, agreement |
| `docs/05-monetization.md` | Coins, packs, remove-ads, mobile money, roadmap |
| `docs/06-growth-and-release.md` | Referrals, retention, release/store checklist |
| `docs/07-privacy-and-compliance.md` | Data handling, minors, store compliance |
| `TRACEABILITY.md` | Plan → implementation mapping + intentional deviations |
| `FINAL_REPORT.md` | Latest full verification log |

---

## Testing

### Self-Test Suites (run with Python HTTP server on port 8000)
- **18-check self-test**: `tools/headless_test.mjs` — core functionality
- **9-check Phase G**: `tools/headless_test.mjs` — import/BPM/charts
- **Chart validation**: `tools/validate_charts.mjs`
- **Autoplay all**: 60 runs (15 songs × 4 difficulties) — `tools/selftest_autoplay_all.js`
- **Offline audit**: `tools/selftest_net.js` — verifies zero network calls

All tests must exit with code 0 (no console errors). See `FINAL_REPORT.md` for latest results.

---

## Legal & Compliance

- No copyrighted audio/lyrics/album art/artist photos bundled. All 15 demo songs are generated in-browser.
- Only import music you have the right to use.
- Privacy policy available in-app (EN + RW).
- Data never leaves the device (localStorage + IndexedDB only).
- Check `PRIVACY_POLICY.md` and `DEPLOY.md` for deployment requirements.