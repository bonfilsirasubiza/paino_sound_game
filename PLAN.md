# PLAN.md — ISHEMA Piano Beatz overhaul checklist

Tick an item only after it is tested. `AUDIT.md` holds the evidence-based baseline.

## Safety / setup
- [x] Backup commit before overhaul (`c93fa44`)
- [x] BEFORE screenshots in `screenshots/before/`
- [x] `AUDIT.md` written from real testing
- [x] Rebuild `PLAN.md` (this file)

## Phase 0 — Rename & clean
- [x] Rename to "ISHEMA Piano Beatz"/"ISHEMA" across code, docs, i18n, manifest, SW, share, export names (done pre-overhaul)
- [x] IndexedDB/localStorage key rename + migration (done pre-overhaul)
- [x] `tools/check_i18n.mjs`: reports missing/undefined + unused (en/rw parity OK; unused advisory)
- [ ] `NEEDS_REVIEW_RW.md` complete list (exists; verify)
- [x] Confirm prompt's bug list is absent (see AUDIT.md) — no action needed, documented only

## Phase 1 — Core gameplay (Tiles)
- [~] 4-lane Tiles mode is now the DEFAULT (`laneCount` engine, collision-safe fold). Remaining: hit zone ~78%, centered max 520 px, slide/double/drag tile types
- [ ] Tile types: tap, hold, double, slide (2–3 lane), drag-path
- [ ] Combo ×1–×4, Melody Points, 3-star goals, progress bar with 40/70/100% markers, 3-2-1 countdown, pause + resume countdown, auto-pause on hide
- [ ] Rules: Classic (miss ends) / Lives (3 hearts); difficulty windows per docs/02, tighter on Expert
- [ ] Difficulties Byoroshye/Hagati/Bikomeye/Inzobere; Expert unlock after 3★ Hard
- [ ] Human-playability validator + fix failing charts
- [ ] Tap sound = melody note (inanga pluck + soft kick); haptics (Perfect, slide)
- [x] Guitar mode (5-lane) kept as a selectable mode (`settings.laneMode`); both modes autoplay 60/60
- [ ] Progression: level/XP/ranks, daily challenge, monthly event tokens, skins, practice mode + speed w/o pitch, ghost line
- [ ] Calibration + offset; first-launch flow (language, calibration, tutorial)

## Phase 1B — Vertical board
- [x] Vertical top-to-bottom board, tiles fall in time (commit `c93fa44`)
- [x] Glowing beat-pulsing lane dividers, theme-colored frame
- [x] Glass tiles with shape icons (color-blind), grow 4% near hit line
- [~] Hold drain fill done; slide chevrons / double bridge / Tangira+golden finale remain
- [x] Reactions: Perfect fire sparks, Good ice shards, miss red burst, hold trail, lane light-up
- [x] Next-2 preview brighter; (tilt camera optional still todo)
- [ ] Speed = base(diff) × (BPM/100)^0.5 × setting; spawn = hit − (hitY+h)/speed; tempo surge easing

## Phase 2 — Songs
- [x] `songs/featured.json` (6 entries) + library Featured strip; attach-my-file = existing import flow (IndexedDB local)
- [x] `tools/make_index.py` present (no `songs/rwanda/` audio bundled — nothing to match)
- [~] Free/original music category (all demos are synthesized originals); menu music loop still todo
- [x] `tools/check_release.py` fails on unlicensed media — proven fail + pass (`--selftest`); `songs/credits.json` + `CREDITS.md`
- [ ] Menu music loop with mute + fade + cache-first

## Phase 3 — UI redesign
- [~] Home (STEP 1) + Isomero/Library (STEP 2) redesigned; Game board (STEP 3) in progress; Results/Settings/Shop/Leaderboard per docs/03 remain
- [~] Ijoro/Umucyo looks + 8 accent colours (appearance model) done; legacy Neon/Rwanda render themes kept for the board; Umuriro n'Urubura remain
- [ ] Animated boards: Leaderboard, Achievements, Daily Rewards, Stats, Lucky wheel
- [x] Reduce effects + prefers-reduced-motion respected (`.reduce-fx`, motion.setReducedMotion)

## UI STEPS (Home / Isomero / board)
- [x] Type scale + vendored OFL fonts (Outfit/Inter/Atkinson Hyperlegible), offline
- [x] Appearance model: Ijoro/Umucyo/auto, 8 accents, text size, dyslexic font, colour-blind, high-contrast, reduce motion + Settings panel
- [x] Home redesigned; **no scroll** at 360×640, 360×800, 412×915, 768×1024, 1280×720 (`tools/check_home_noscroll.mjs`)
- [x] Isomero redesigned: tabs + counts, search/sort/genre, "Made for your mood" row, `.scard` grid (stars, heart, lock, mood-match, energy, difficulty dots), sticky detail bar
- [x] Board travel-time spec: Byoroshye 2.6s / Hagati 2.2s / Bikomeye 1.9s / Inzobere 1.6s; Speed 1–5 (default 2) 1.3× either way; tempo surge clamped to ≤15%
- [x] Player mood from own choice + gameplay only (no camera/mic/sensors); stated in Settings + privacy
- [x] WCAG AA contrast checker (`tools/check_contrast.mjs`) — 432 pairs pass
- [x] UI-steps screenshots (14) in `screenshots/ui-steps/` (Ijoro+Umucyo, every mood, rw/en)
- [x] Home center-card compacted; all cards restyled to a white+violet theme with per-card emotion + entrance/idle animations
- [x] Board backdrop: original **offline** person silhouette (`assets/bg/person.svg`, `CONFIG.boardBgImage`) + a beat-synced "slapper" mallet (`js/render.js`)
- [ ] Licensed board *photo* backgrounds (intentionally none bundled; silhouette is original)

## Phase 3B — Motion / emotion / interaction
- [x] `js/motion.js`, `js/emotion.js`, `js/mascot.js` (flat `js/` to match repo)
- [~] Count-ups (score) + pops done; staggers/skeletons/SVG icons remain
- [~] Mood engine drives mascot face + lines; crowd sounds / mood color still todo
- [~] Haptics (Perfect) done; interactive home mascot done; ripples/carousel remain

## Phase 4 — Images
- [~] Generated gradient covers exist (`coverFor`/`coverGrad`); original board silhouette (`assets/bg/person.svg`); `CREDITS.md` done; full imigongo motif set + dedicated Credits screen remain

## Phase 5 — Business stubs & store
- [x] PurchaseProvider + AdProvider + AuthProvider stubs; coin packs; VIP; rewarded-ad mock (all offline)
- [x] Sharing/referral + roadmap (pre-overhaul); local analytics export (privacy screen)
- [x] Store kit + store-listing (rw/en) + privacy/deploy docs (pre-overhaul)

## Phase 6 — Testing
- [x] i18n checker passes (en/rw parity, 0 missing/undefined)
- [x] Autoplay all songs/difficulties: 60/60 in both 4-lane (Tiles) and 5-lane (Guitar), 0 errors
- [ ] Simulated human taps ±30 ms
- [ ] Attach flow + `check_release.py` (fail/pass)
- [ ] Navigation, offline reload, reduced motion, migration
- [~] Perf 4× CPU throttle at 360×800: tool hardened (occlusion/renderer flags + 360×800); measures ~12 FPS headless (software renderer — environment-limited, see FINAL_REPORT)
- [ ] Motion/interaction/mood tests
- [~] AFTER screenshots done for UI steps (`screenshots/ui-steps/`); 3 themes × 2 langs set still todo

## UI overhaul phases (U0–U6)
- [x] U0 baseline: 41-state inventory (`UI_INVENTORY.md`) + 205 screenshots at 5 sizes in `screenshots/all-before/`
- [x] U1 foundation: `css/tokens.css`, token guard, 432-pair contrast guard, bundled OFL fonts, Ijoro/Umucyo/auto, 8 accents + Rwanda/Fire/Ice sets, mood tints, reduced-motion and accessibility tokens
- [x] U2 shared shell: top bar + 5-item bottom nav, localized titles, empty-state component, no-scroll and shell-navigation selftests
- [x] U3 Home + Isomero/Library: shell-safe insets, unified featured row grid, 12 states with no page-level scroll or shell overlap at all 5 viewports
- [x] U4 Game board + results: audio-timed countdown ring, pause speed control, win/fail result treatments, 60/60 autoplay preserved
- [x] U5 Shop/leaderboard/settings/privacy plus real achievements, 7-day reward and stats screens, all localized and interactive
- [ ] U6 final polish: all 41 states captured after, i18n/docs/credits/traceability updated, full interaction/accessibility/offline test run

## Definition of Done
- [ ] Every item ticked with evidence; no console errors, dead buttons, raw keys or foreign text
- [ ] Runs offline, installable PWA
- [ ] No copyrighted media; credits complete; `check_release.py` enforced
- [ ] Docs updated; commit if git available
