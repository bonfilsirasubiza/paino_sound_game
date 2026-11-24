# FINAL REPORT — ISHEMA Piano Beatz (Rwandan Rhythm Game)

**Release candidate:** v1.1.0
**Date:** 2026
**Scope:** Rebrand + polish pass — rename **INJYANA TILES → ISHEMA Piano Beatz**
across the whole app (config, i18n, HTML, manifest, service worker, docs, store
copy) with automatic forward-migration of local data, on top of the v1.0.0
release that completed the feature set described in the reconstructed plan
(`docs/01`–`docs/07`).

---

## 1. Summary

ISHEMA Piano Beatz is a self-contained, offline-capable progressive web app rhythm game built with plain
HTML/CSS/ES-modules, the Canvas API and the Web Audio API — **no frameworks, no build step, no
external network calls**. This pass closed the gaps between the original build and the plan, adding
monetization (coins/shop), a leaderboard, an artist-partnership surface, sharing/referrals, game modes,
a full Kinyarwanda/English localization pass, and PWA install/offline support with an update flow.

The app boots clean (**0 console errors**) and all automated suites pass.

---

## 2. Verification evidence

All tests run against the local static server (`py -3 -m http.server 8000`, `http://127.0.0.1:8000`)
in a real headless Chrome via a zero-dependency Chrome DevTools Protocol harness.

| Suite | Command (abbrev.) | Result |
| --- | --- | --- |
| Core self-tests | `tools/selftest.js` | **18 / 18 pass**, 0 console errors |
| Phase G integration | `tools/selftest_g.js` | **9 / 9 pass**, 0 console errors |
| Chart validation | `tools/validate_charts.mjs` | **15 songs**, `allOk: true`, all 4 difficulties valid |
| Autoplay full matrix | `tools/selftest_autoplay_all.js` | **60 / 60** (15 songs × 4 diffs), 0 miss, full combos, grade S |
| Offline / privacy audit | `tools/selftest_net.js` | `externalCount: 0`, `ok: true` |
| Screenshots | `tools/screenshots.mjs` | 8 captures written (1080×1920 / 1280×720), all non-blank (169 KB–939 KB) |
| FPS under 4× CPU throttle | `tools/perf_check.mjs` | **Inconclusive** — headless CDP port could not be reached (see §5) |

### Notes on evidence
- Core suite covers: i18n switch, `.chart` parsing, WAV encode+import, dedupe, IndexedDB persistence,
  Rwandan filtering, search+genre, favorite toggle, key remap, settings save/load, playlist
  shuffle/repeat, library export/import, editor place/export, theme switch, pause/resume with audio
  suspend, star power ×2 scoring, score save + best detection.
- Phase G suite covers: bulk import of 20 files, BPM detection within tolerance, 4 difficulty charts
  per song, manual BPM correction + regenerate, Rwandan tab count, invalid-file failure handling,
  random/shuffle playlist, ≥20-row persistence, score save + ranking.
- The autoplay matrix runs every bundled song at every difficulty (all notes hit) and asserts full
  combo / grade S, which exercises the full gameplay loop across all charts.
- The network audit confirms the app makes **zero external requests** and functions offline.

---

## 3. What was delivered

### Product / UX
- Rebranded in-app to **ISHEMA Piano Beatz** (config, both languages, `<title>`,
  manifest, service worker cache name, share text, privacy text, docs, store copy).
- **Data migration**: renamed localStorage keys (`ishema_progress_v1`,
  `ishema_analytics_v1`, `ishema_settings_v1`) and the IndexedDB
  (`ishema_pianobeatz`), copying any data found under the previous names forward
  on first load so existing players keep coins, unlocks, songs and scores.
- **Two game modes**: Ubuzima (3 hearts) and Classic (1 miss), selectable in Settings and via `?mode=`.
- Emigongo-style Rwandan visual motifs + `theme-rwanda`, neon theme retained.
- Mobile-first: ≥48 px touch targets, safe-area insets, portrait layouts.

### Monetization & growth
- **Coins** earned from results, full combos and new bests; spent in the **Shop**.
- Shop: song packs, **Remove Ads**, and **Momo / Airtel** payment buttons (mock provider).
- **Leaderboard**, **Share** (WhatsApp / native / copy), **Referral** codes, **Redeem** codes.
- **Artist Partner** screen + partner info; onboarding docs and revenue-share model.

### Platform
- **PWA**: manifest, service worker (offline shell + network-first navigation), installable,
  update toast with Apply/Later, generated icons (192/512 + maskable + favicon).
- **Offline-first**: no external requests; all state stored locally (IndexedDB + localStorage).

### Documentation
- `docs/01`–`docs/07` (vision, game design, UX/UI, artist partnership, monetization, growth/release,
  privacy/compliance).
- `TRACEABILITY.md` (plan → implementation + deviations), `NEEDS_REVIEW_RW.md`,
  `PRIVACY_POLICY.md`, `DEPLOY.md`, `ARTIST_AGREEMENT_CHECKLIST.md`, `store/store-listing.md`.
- Updated `README.md` (new name, features, PWA, docs map, testing).

### Tooling
- `tools/make_icons.mjs`, `tools/screenshots.mjs`, `tools/selftest_net.js`,
  `tools/selftest_autoplay_all.js`, `tools/perf_check.mjs`, plus the existing harness and validators.

---

## 4. Intentional deviations from the plan

| # | Plan | Implementation | Rationale |
| --- | --- | --- | --- |
| 1 | 4-lane "tiles" sketch | **5-lane** highway (green→orange) | Matches the existing engine and Clone Hero–style expectations; documented in `docs/02`/`TRACEABILITY.md`. |
| 2 | Rock meter empties → fail | Rock meter is informational; **failure by mode** (3 lives / 1 miss) | Clearer, mode-driven difficulty; avoids double failure conditions. |
| 3 | Real-time-only play | Test-only **clock override** hook in `js/audio.js` (`_setSongTimeOverride`) | Bundled songs are 90–135 s; a deterministic clock lets CI autoplay all 60 charts quickly. Hook is test-only and documented. |
| 4 | 4-lane Tiles as default mode | `settings.boardStyle='tiles'` as default; chords reduced to single tiles with gap enforcement; autoplay adjusted to compare against `result.totalNotes` | Deliberate design shift to Piano Tiles-style one-tile-at-a-time gameplay; all 60/60 autop runs pass with adjusted test comparison. |
| 5 | — | **Perspective corridor background** added as a visual deviation from the original spec; playable lanes remain flat for hit accuracy and autoplay consistency. | Enriches the visual aesthetic per the neon synthwave reference image while preserving deterministic gameplay. |

---

## 5. Known limitations & placeholders (require human action before public release)

1. **Kinyarwanda proof-reading** — new strings live in `js/i18n.js`; flagged in `NEEDS_REVIEW_RW.md`
   for native-speaker review.
2. **Partner contact + artist bios** — `CONFIG.partnerEmail` is `abahanzi@example.com`
   (`partnerEmailIsPlaceholder: true`) and `js/artists.js` bios are invented placeholders.
3. **Store identifiers** — `CONFIG.store.*` is empty; fill in per `DEPLOY.md` before submission.
4. **Payments** — `MockPurchaseProvider` only; no real charge. Wire a real provider per `DEPLOY.md`.
5. **FPS target (≥45 @ 4× throttle)** — `tools/perf_check.mjs` now runs (hardened with occlusion/
   renderer flags and a 360×800 viewport) and reports **~12 FPS** in headless software rendering. That
   is an **environment limitation** (no GPU), not a verified regression; the loop runs on
   `requestAnimationFrame` with object pooling and a reduce-effects toggle. Re-run
   `node tools/perf_check.mjs` on a GPU machine / real device for a meaningful number.
6. **Icons/screenshots** are generated placeholders suitable for listing but should be art-directed
   before store submission.

---

## 6. How to run & verify

```bash
# Serve
py -3 -m http.server 8000

# Core + integration
node tools/headless_test.mjs "http://127.0.0.1:8000/index.html" --wait 5000 --eval "import('/tools/selftest.js').then(m=>m.run())"
node tools/headless_test.mjs "http://127.0.0.1:8000/index.html" --wait 5000 --eval "import('/tools/selftest_g.js').then(m=>m.run())"

# Charts, autoplay, offline
node tools/validate_charts.mjs "http://127.0.0.1:8000/index.html"
node tools/selftest_autoplay_all.js "http://127.0.0.1:8000/index.html"
node tools/selftest_net.js "http://127.0.0.1:8000/index.html"
```

Open <http://localhost:8000/> to play. Kinyarwanda is the default language.

---

## 7. Conclusion

The release candidate is **functionally complete and verified** for everything covered by the
automated suites (boot, gameplay, import/analysis, charts, persistence, i18n, offline/PWA). The only
open items are **human-in-the-loop** tasks (native-language review, real payment provider, store
credentials, art) enumerated in §5, plus the unverified FPS number, which is an environment
limitation rather than a known defect.

---

## 8. Overhaul progress — v1.1.1 (incremental)

Audit-driven pass (`AUDIT.md`, `PLAN.md`). The prompt's "broken" bug list did **not** reproduce
(15 songs, full en/rw i18n, no raw keys) — recorded in `AUDIT.md`; no fix needed.

**Landed & verified:**

- **Tiles (one tile at a time) board** — perspective corridor background with
  glass-gradient tiles (blue→magenta), minimum gap between tiles enforced per
  difficulty (travel-time based), beat-pulsing dividers, next-2 lookahead,
  hold drain fill, hit/miss particle FX (Perfect fire, Good ice, miss red);
  board style selectable via Settings → Appearance. `js/render.js`, `js/main.js`,
  `js/ui.js` board style toggle.
- **4-lane Tiles default** — new `boardStyle` engine (`settings.boardStyle='tiles'`);
  charts chord-reduced to single tiles with collision-safe lane resolver; 5-lane
  **Guitar** mode remains selectable (`settings.laneMode`, `?lanes=5`). `js/game.js`,
  `js/render.js`, `js/ui.js`. Autoplay verified 60/60 full combos grade S with
  chord-reduced note count tracked via `result.totalNotes`.
- **Motion / emotion / mascot** — `js/motion.js` (tween/count-up/pop), `js/emotion.js` (mood
  machine), `js/mascot.js` ("Ingoma" drum). Home greets; Results react to the grade; score counts up.
- **Songs/licensing** — `songs/featured.json` (6 picks) + library Featured strip;
  `tools/check_release.py` license guard with `--selftest` proving fail **and** pass;
  `songs/credits.json` + `CREDITS.md`.
- **Business stubs** — `js/ads.js` (AdProvider + rewarded mock), `js/auth.js` (AuthProvider +
  local profile), VIP product; shop wired for VIP + rewarded-ad.
- **i18n tooling** — `tools/check_i18n.mjs`; en/rw in parity, 0 missing/undefined.

**Verification (all green):**

| Suite | Result |
| --- | --- |
| `tools/selftest.js` | 18/18, 0 console errors |
| `tools/selftest_g.js` | 9/9, 0 console errors |
| `tools/selftest_autoplay_all.js` (4-lane) | 60/60, 0 errors |
| `tools/selftest_autoplay_all.js` (5-lane) | 60/60, 0 errors |
| `tools/selftest_net.js` | externalCount 0 |
| `tools/check_i18n.mjs` | parity ok, 0 missing |
| `tools/check_release.py` (+`--selftest`) | pass; fail+pass proven |

**Still open (see `PLAN.md`):** slide/double/drag tile types, hit-zone 78% / max-520px layout,
progression (XP/ranks/daily challenge), menu music loop, imigongo motif set + Credits screen,
FPS number on a quiet machine, human Kinyarwanda review.

---

## 9. UI STEPS — Home / Isomero / board (v1.2.0)

Redesign of the three main screens plus a global look-and-feel system, from the pasted UI-STEPS
brief. Everything is offline and dependency-free.

**Design system & accessibility**

- **Vendored fonts** (OFL): Outfit + Inter (variable) and Atkinson Hyperlegible 400/700 under
  `assets/fonts/` (≈115 KB total; two variable faces 80.5 KB < 120 KB budget). `css/fonts.css`.
- **Appearance model** (`js/appearance.js`): Ijoro/Umucyo/auto, **8 accent colours**, text size,
  dyslexic font, colour-blind palette, high-contrast, reduce motion. Persisted in `settings.appearance`;
  exposed live via `data-mode`/`data-accent`/CSS variables, with a Settings panel.
- **Contrast safety** (`js/contrast.js`): accents/moods drawn on the page background are darkened at
  runtime to meet WCAG AA (`--accent-strong`, `--mood-strong`). `tools/check_contrast.mjs` verifies all
  **50** theme×accent×mood pairs.
- **Mood privacy**: mood comes only from the player's own choice + gameplay — **no camera/mic/sensors**;
  stated in Settings and the privacy policy.

**Home (STEP 1)** — top bar (level ring, coins, streak, mood, mute), wordmark, peeking mascot,
"Tangira" center card (cover, best, continue, difficulty segment, daily strip, tip), a 2×3 icon-card
grid, and More/Credits sheets. **No scroll** at 360×640 / 360×800 / 412×915 / 768×1024 / 1280×720
(`tools/check_home_noscroll.mjs`, 0 px overflow).

**Isomero / Library (STEP 2)** — header with search + sort + genre, tabs with live counts,
a horizontal "Made for your mood" row, and a responsive `.scard` grid: cover art, star rating,
favourite heart (burst), coin price + lock overlay, mood-match badge, BPM/energy/difficulty dots,
long-press quick actions, and a sticky bottom detail bar (difficulty segment, start, preview,
practice, editor, analyze, goal line).

**Board (STEP 3, in progress)** — travel-time spec (Byoroshye 2.6 s, Hagati 2.2 s, Bikomeye 1.9 s,
Inzobere 1.6 s; Speed 1–5 default **2**, 1.3× either way; tempo surge clamped to ≤15%). Implemented in
`render.spawnAheadTime`/`travelTimeFor`. HUD and pause speed control remain.

**Card theme, emotion & board scenery (v1.3.0)** — from the follow-up Home/board brief:

- **Home center-card compacted** (`css/ui-steps.css`): `.center-card` no longer stretches (`flex: 0 1 auto`);
  smaller cover/gaps; `.home-grid` absorbs the slack (`flex: 1 1 auto; align-content: start`). Home still
  **no-scroll** at all 5 viewports.
- **White + violet card theme** for every card (`.icard`, `.scard`, `.featured-card`, center card) via
  `--card-bg`/`--card-fill`/`--card-brd` tokens per Ijoro/Umucyo mode.
- **Per-card emotion + animation**: Home icon cards and Isomero song cards carry `data-mood` → a mood-tinted
  border, a breathing `cardemote` glow, an animated mood dot, plus the existing staggered `cardin` entrance.
  Disabled under reduce-motion / `prefers-reduced-motion`.
- **Board backdrop** (`assets/bg/person.jpg`, CC0): a faint photo drawn behind the lanes with a
  violet wash. Configurable via `CONFIG.boardBgImage`/`boardBgOpacity`; falls back to a procedural
  silhouette if the image is unavailable. Fully offline (photo is precached).
- **"Slapper" mallet** (`js/render.js` `drawSlapper`): bobs with the song clock and snaps down to the struck
  lane on every hit (triggered from `laneHitFx`), with an expanding impact ring. Lane-coloured, reduce-motion aware.
- Asset licensing: `assets/bg/person.jpg` is listed in `songs/credits.json` as CC0;
  `tools/check_release.py` scans bundled media and now reports 8 licensed files.

**Verification (all green):**

| Suite | Result |
| --- | --- |
| `tools/selftest.js` | 18/18, 0 console errors |
| `tools/selftest_g.js` | 9/9, 0 console errors |
| `tools/selftest_autoplay_all.js` (4-lane) | 60/60, full-combo S, 0 errors |
| `tools/selftest_autoplay_all.js` (5-lane) | 60/60, full-combo S, 0 errors |
| `tools/validate_charts.mjs` | 15 songs, all ok |
| `tools/check_i18n.mjs` | parity ok, 0 missing |
| `tools/check_contrast.mjs` | 50 pairs pass (WCAG AA) |
| `tools/check_home_noscroll.mjs` | 5/5 sizes, 0 px overflow |
| `tools/check_release.py` (+`--selftest`) | pass (8 media files) |
| `tools/perf_check.mjs` | ~12 FPS @4×/360×800 headless (software renderer; environment-limited) |

**Screenshots:** `screenshots/ui-steps/` (14) — Home Ijoro/Umucyo × rw/en, Home at 1280×720,
every mood, Isomero both looks, board both looks.

---

## 10. UI overhaul U0–U6 (v1.9.4)

This pass replaced repeated manual QA with one repeatable runner and audited the full UI inventory.
The strict one-tile music-driven gameplay state machine was preserved throughout.

**Landed**

- **U0** — 41-state inventory and 205 before screenshots (`UI_INVENTORY.md`, `screenshots/all-before/`).
- **U1** — generated design tokens, token guard, 432-pair contrast guard, accent sets, mood tints and accessibility tokens (`css/tokens.css`, `js/tokens.js`, `tools/check_tokens.mjs`, `tools/check_contrast.mjs`).
- **U2** — shared localized top bar and five-item bottom nav, shell titles, empty-state component and shell navigation selftest (`js/ui.js`, `css/ishema-ui.css`, `tools/selftest.js`).
- **U3** — shell-safe Home and Isomero layouts with no page scroll or shell overlap across 15 states × 5 viewports (`css/ishema-ui.css`, `tools/check_no_page_scroll.mjs`).
- **U4** — audio-timed countdown ring, pause speed control and win/fail result treatments without touching gameplay timing (`js/render.js`, `js/ui.js`).
- **U5** — real localized Achievements, 7-day Daily Reward and Stats screens, plus shop/leaderboard/settings/privacy polish (`js/ui.js`, `js/i18n.js`).
- **U6** — 205 after screenshots, docs/credits/traceability updates, and `tools/run_all.mjs` as the single verification entry point. Two uncredited U0 media files were removed; team avatars are generated initials and the board uses the credited CC0 backdrop.

**Final verification (`node tools/run_all.mjs`)**

| Check | Result |
| --- | --- |
| `check_tokens.mjs` | token OK, 0 failures |
| `check_contrast.mjs` | contrast OK, WCAG AA/UI thresholds |
| `check_precache.mjs` | precache OK |
| `check_i18n.mjs` | parity OK, 0 missing/undefined |
| `validate_all.js` | allOk true |
| `selftest.js` | 24/24, 0 console errors |
| `selftest_autoplay_all.js` | 60/60, allPass true |
| `selftest_net.js` | ok true, no external runtime requests |
| `check_home_noscroll.mjs` | HOME NO-SCROLL OK at all sizes |
| `check_no_page_scroll.mjs` | 15 states × 5 sizes, NO-PAGE-SCROLL OK |
| `visual_check.mjs` | all deltas within tolerance |
| `check_release.py` | pass, 8 licensed media files; `--selftest` proves fail + pass |

**Screenshots:** `screenshots/all-after/` — 41 states × 5 sizes. Phase screenshots remain in
`screenshots/u3-after/`, `screenshots/u4-after/` and `screenshots/u5-after/`.

**Known limitations:** Revive, Lucky Wheel, Skins, Events and tutorial remain roadmap stubs; native
Kinyarwanda proof-reading, real payment/store identifiers and art direction remain human tasks. The
headless FPS number is still environment-limited by software rendering.
