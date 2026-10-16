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

## Known deviations / gaps

1. **4-lane → 5-lane.** The earliest sketch said 4 lanes; the engine is 5-lane.
   Accepted for better melodic charting. *(Deliberate.)*
2. **Rock-meter fail removed.** The meter no longer fails the player; modes
   govern failure (see doc 02). *(Deliberate.)*
3. **Referral is local-only** — abuse-protection needs a backend. *(Roadmap.)*
4. **Placeholder partner email** must be replaced before publishing.
   *([NEEDS REVIEW].)*
5. **Kinyarwanda wording** should be proof-read — `NEEDS_REVIEW_RW.md`.
6. The original planning PDF and any assets it referenced were **not present**
   in the repo; docs 01–07 are reconstructions. *(Transparent.)*
