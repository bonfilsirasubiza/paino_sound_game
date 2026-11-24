# AUDIT.md — ISHEMA Piano Beatz

Evidence-based audit of the existing project (before this overhaul). Every claim below was checked by reading the code and running the test harness against `http://127.0.0.1:8000/index.html` (headless Chrome, `tools/headless_test.mjs`).

## How it was tested
- `tools/selftest.js` → **18/18 pass, 0 console errors**
- `tools/selftest_g.js` → **9/9 pass, 0 console errors**
- `tools/validate_all.js` → **15 songs, allOk:true, 0 errors**
- `tools/selftest_autoplay_all.js` → **60/60 (15 songs × 4 difficulties), allPass:true, 0 errors**
- `tools/selftest_net.js` → externalCount 0 (app makes no network calls)
- Store screenshots captured via `tools/screenshots.mjs`

## WORKING (verified)
- Boot with `python -m http.server 8000`; canvas + ES-module SPA; no console errors.
- Full en/rw i18n through `t()`; Kinyarwanda default; `i18n:change` rebuilds screens.
- Library: 15 original generated Rwandan demo songs, search, genre filter, tabs (all/rwandan/other/favorites), 10 s preview.
- Import Folder (webkitdirectory + drag/drop), ID3, dedupe, chunked analyzer, 4 auto-generated difficulties per song, manual BPM/offset, IndexedDB persistence.
- Editor: waveform/timeline, snap, place/delete, live record, `.chart` (Clone Hero) import, export JSON.
- Gameplay engine (5-lane "Guitar" style): audio-time sync, sustains + chords, Perfect/Good/Miss windows, combo ×1–×4, rock meter, Star Power, No Fail, countdown, pause/resume (audio suspend), auto-pause on blur.
- Coins/shop, local leaderboard, artist partner page, sharing/referral, PWA (manifest + versioned SW + update toast), calibration + offset.
- Themes neon/rwanda; settings persistence + migration.

## BROKEN / MISMATCH (verified)
- **Prompt bug list does not reproduce.** No title "ALSO", no "Romanian Folk Music Festival"/"Sri Lanka" buttons, no raw keys (modeLives etc.), no "U"-only covers, not 3 songs (15), no stray nonsense labels. These premises are stale.
- **No 4-lane "Tiles" mode.** Only the 5-lane Guitar highway. Prompt requires a 4-lane vertical Tiles mode as default.
- **No slide/double/drag-path tile types.** Only taps (short notes) and sustains (holds) + chords.
- **Perspective highway, not a flat vertical board.** (Partially fixed in the uncommitted work: board is now straight vertical, 5 lanes.)
- **No mascot, mood engine, emotion system, achievements, daily wheel, daily rewards, revive, practice mode, tutorial, skins, events.**
- **No featured-artist category / attach-my-file flow / free-music category.**
- **No network images or CC music** (correct: app is fully offline; none bundled).
- **No i18n key checker, no chart playability validator, no release license checker.**
- **No `AUDIT.md`; `PLAN.md` describes the old 3-demo 5-lane game and is out of date.**
- `docs/03-ux-ui.md` exists (prompt calls it `docs/03_DESIGN_SYSTEM.md` — filename mismatch only).

## MISSING vs PROMPT (to build)
Phase 1/1B Tiles mode; tile types + reactions + preview; difficulty unlock; playability validator; levels/XP/ranks; daily challenge; events; skins; practice; ghost line; first-launch flow.
Phase 2 featured.json + attach flow; free-music category; menu music; `check_release.py`.
Phase 3/3B design system refresh, motion/emotion/mascot modules, animated boards.
Phase 4 licensed background photos (network) — legal/feasibility risk; fallback = generated art.
Phase 5 business stubs (PurchaseProvider/AdProvider/AuthProvider), store kit, release checker.
Phase 6 full test matrix, AFTER screenshots, FINAL_REPORT.

## CONSTRAINTS / ENVIRONMENT
- Stack: plain HTML/CSS/JS, Canvas 2D, Web Audio. No frameworks, no build. Offline PWA.
- ffmpeg **not installed** → no audio trimming (free-music trimming must use generated/short tracks).
- Playwright not installed; using existing CDP harness (`tools/headless_test.mjs`).
- Network downloads of licensed media are legally risky and unverifiable here → Phase 4 images/music fall back to **original generated art/audio**, documented in CREDITS.md.

## LEGAL STANDING
- No copyrighted audio/lyrics/album art/artist photos are bundled. All 15 demo songs are generated in-browser. Keep it that way.
