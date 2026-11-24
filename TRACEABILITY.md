# Traceability — Plan → Build

Maps the release brief / reconstructed docs (01–07) to the shipped code. Every
row is verifiable by opening the cited file.

## Core & branding

| Requirement | Status | Where |
| --- | --- | --- |
| Playable rhythm game, no build step, ES modules | ✅ | `index.html`, `js/*.js` |
| App name **ISHEMA Piano Beatz** | ✅ | `CONFIG.appName`, `i18n.gameTitle`, `<title>`, manifest |
| Kinyarwanda default, English toggle | ✅ | `js/main.js` `DEFAULT_SETTINGS.language='rw'`, `js/i18n.js` |
| 15 bundled original songs | ✅ | `js/audio.js` `DEMO_CONFIGS` |
| Charts tied to the melody | ✅ | `js/chart.js` (melody→lane derivation) |
| Offline / no external network | ✅ | `sw.js`, `CONFIG.allowRuntimeNetwork=false`, `tools/selftest_net.js` |

## Game design (doc 02)

| Requirement | Status | Where |
| --- | --- | --- |
| Ubuzima (3 lives) & Classic (1 miss) modes | ✅ | `js/game.js` `startSong`/`registerMiss`/`update` |
| Hearts HUD for lives/classic | ✅ | `js/render.js` |
| Mode chosen from Main + Settings | ✅ | `js/ui.js` `buildMain`, `buildSettings` |
| Coins earned per run | ✅ | `js/progress.js` `grantRunReward`, `js/main.js` `handleEnd` |
| Results show mode + coins + share | ✅ | `js/ui.js` `showResults` |
| Locked songs blocked with Shop redirect | ✅ | `js/main.js` `handleStartGame`, `js/ui.js` lock badge |

## UX / UI (doc 03)

| Requirement | Status | Where |
| --- | --- | --- |
| Tap targets ≥ 48 px | ✅ | `css/style.css` `.btn` |
| Safe-area insets | ✅ | `css/style.css` |
| Screen + sheet + update toast | ✅ | `index.html`, `css/style.css`, `js/ui.js` |
| Imigongo / Intore motifs | ✅ | `css/style.css` (`theme-rwanda`, panel chevrons) |
| New screens (Shop/Roadmap/Leaderboard/Artist/Privacy) | ✅ | `index.html`, `js/ui.js` |

## Artist partnership (doc 04)

| Requirement | Status | Where |
| --- | --- | --- |
| Artist cards from bundled songs | ✅ | `js/artists.js` `getArtistCards` |
| Bottom-sheet artist detail | ✅ | `js/ui.js` `openArtistSheet` |
| Revenue share + bilingual pitch | ✅ | `js/artists.js` `PARTNER_INFO` |
| Contact email (placeholder flagged) | ✅ | `js/config.js`, `js/ui.js` `buildArtist` |
| Agreement checklist | ✅ | `ARTIST_AGREEMENT_CHECKLIST.md` |

## Monetization (doc 05)

| Requirement | Status | Where |
| --- | --- | --- |
| Provider interface + mock (no network) | ✅ | `js/purchase.js` |
| Coin packs + Remove Ads | ✅ | `js/config.js`, `js/ui.js` `buildShop` |
| MoMo / Airtel shown as coming soon | ✅ | `PAYMENT_METHODS`, `js/ui.js` |
| Mock status made explicit to users | ✅ | `i18n.mockPurchaseNotice` |

## Growth & release (doc 06)

| Requirement | Status | Where |
| --- | --- | --- |
| Referral ("Tumira inshuti"), once/device | ✅ | `js/progress.js` `redeemReferral` |
| Share: native / WhatsApp / copy | ✅ | `js/share.js` |
| Local leaderboard | ✅ | `js/progress.js` `getLocalLeaderboard`, `js/ui.js` |
| PWA installable + offline + update toast | ✅ | `manifest.webmanifest`, `sw.js`, `js/main.js` `setupPWA` |
| Store assets + listing | ✅ | `/store`, `/screenshots`, `store/store-listing.md`, `tools/make_icons.mjs`, `tools/screenshots.mjs` |
| Roadmap screen | ✅ | `js/ui.js` `buildRoadmap`, `i18n.roadmapItems` |
| Retention day1/7/30 (local) | ✅ | `js/progress.js` `getRetention` |

## Privacy (doc 07)

| Requirement | Status | Where |
| --- | --- | --- |
| On-device only, no uploads | ✅ | `js/progress.js`, `js/storage.js` |
| In-app privacy policy (rw+en) | ✅ | `js/ui.js` `PRIVACY_RW`/`PRIVACY_EN`, `PRIVACY_POLICY.md` |
| No external requests at runtime | ✅ | `tools/selftest_net.js` |
| Data-deletion documented | ✅ | `PRIVACY_POLICY.md` |

## UI STEPS (Home / Isomero / board)

| Requirement | Status | Where |
| --- | --- | --- |
| Home / Isomero / board redesign | ✅/🟡 | `js/ui.js` `buildMain`/`buildLibrary`; board in `js/render.js` |
| No-scroll Home at 5 viewports | ✅ | `css/ishema-ui.css`, `tools/check_home_noscroll.mjs` |
| Global type scale + offline fonts | ✅ | `assets/fonts/*`, `css/ishema-ui.css` |
| Ijoro/Umucyo + 8 accents + a11y options | ✅ | `js/appearance.js`, `js/ui.js` `buildAppearancePanel` |
| WCAG AA contrast for every theme/accent/mood | ✅ | `js/contrast.js`, `tools/check_contrast.mjs` |
| Player mood from choice + gameplay only | ✅ | `js/emotion.js`, `js/progress.js`, privacy text |
| Board travel-time spec (2.6/2.2/1.9/1.6 s; speed 1–5) | ✅ | `js/render.js` `travelTimeFor`, `js/main.js` |
| Compact Home center-card + white/violet card theme | ✅ | `css/ishema-ui.css` (`--card-bg`/`--card-fill`), `js/ui.js` `buildMain` |
| Per-card emotion + entrance/idle animations | ✅ | `js/ui/card.js` `createCard`, `js/ui.js` home grid moods, `css/ishema-ui.css` `cardemote` |
| Board backdrop person image (offline) | ✅ | `assets/bg/person.jpg`, `js/config.js` `boardBgImage`, `js/render.js` `drawBoardBackdrop` |
| Board "slapper" mallet synced to hits | ✅ | `js/render.js` `drawSlapper` + `laneHitFx` |
| UI-steps screenshots | ✅ | `screenshots/ui-steps/`, `tools/screenshots_ui_steps.mjs` |

## UI overhaul U0–U6 (v1.9.4)

| Requirement | Status | Where |
| --- | --- | --- |
| 41-state inventory + before/after captures | ✅ | `UI_INVENTORY.md`, `screenshots/all-before/`, `screenshots/all-after/`, `tools/capture_all.mjs` |
| Central tokens, safe-area shell insets, token guard | ✅ | `css/tokens.css`, `js/tokens.js`, `tools/gen_tokens.mjs`, `tools/check_tokens.mjs`, `css/ishema-ui.css` |
| Localized shared top bar + 5-item bottom nav | ✅ | `js/ui.js` `buildShell`/`syncShell`/`SHELL_TITLES`, `js/i18n.js` |
| Shell-safe no-page-scroll across 15 states × 5 sizes | ✅ | `tools/check_no_page_scroll.mjs`, `tools/check_home_noscroll.mjs` |
| One-tile sequential gameplay preserved | ✅ | `js/game.js`, `js/render.js`, `tools/selftest_autoplay_all.js` |
| Countdown ring, pause speed, win/fail results | ✅ | `js/render.js` `drawCountdown`, `js/ui.js`, `css/ishema-ui.css` |
| Achievements, 7-day daily reward, stats screens | ✅ | `js/ui.js` `buildAchievements`/`buildDailyReward`/`buildStats`, `js/progress.js` |
| en/rw parity, contrast, precache and offline audit | ✅ | `tools/check_i18n.mjs`, `tools/check_contrast.mjs`, `tools/check_precache.mjs`, `tools/selftest_net.js` |
| Repeatable full verification runner | ✅ | `tools/run_all.mjs`, `FINAL_REPORT.md` §10 |
| Licensed media only | ✅ | `songs/credits.json`, `CREDITS.md`, `tools/check_release.py` (fail/pass proven) |

## Known deviations / gaps

1. **4-lane Tiles is now the default** (`settings.boardStyle='tiles'`); 5-lane **Guitar** is a
   selectable mode. Both fold charts collision-safely and autoplay 60/60. *(Deliberate.)*
2. **Rock-meter fail removed.** The meter no longer fails the player; modes
   govern failure (see doc 02). *(Deliberate.)*
3. **Perspective corridor background** added as a visual deviation from the
   original spec; the playable lanes remain flat for hit accuracy and
   autoplay consistency. *(Deliberate.)*
4. **Referral is local-only** — abuse-protection needs a backend. *(Roadmap.)*
5. **Placeholder partner email** must be replaced before publishing.
   *([NEEDS REVIEW].)*
6. **Kinyarwanda wording** should be proof-read — `NEEDS_REVIEW_RW.md`.
7. The original planning PDF and any assets it referenced were **not present**
   in the repo; docs 01–07 are reconstructions. *(Transparent.)*
