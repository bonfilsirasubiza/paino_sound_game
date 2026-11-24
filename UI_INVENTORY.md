# UI Inventory — ISHEMA Piano Beatz

Baseline captured before the all-pages UI overhaul. Screenshots follow `screenshots/all-before/<size>/<state>.png` with sizes `360x640`, `360x800`, `412x915`, `768x1024`, `1280x720`.

Status key: **plain** = works but visually basic, **inconsistent** = works but off-system, **broken** = reachable but defective, **missing** = requested state has no real implementation, **ok** = already close to the target.

Work order: P0 = highest reachability/impact, P1 = core progression, P2 = secondary and edge states.

| Order | State / screen | Route / trigger | Status | Baseline note |
|---:|---|---|---|---|
| P0-01 | Splash / boot | startup `#boot` | plain | Wordmark and bar only, no motion or accessibility copy. |
| P0-02 | First launch | startup `body.first-visit` | missing | No dedicated language/accessibility/tutorial flow. |
| P0-03 | Mood check-in | Home mood chip → `openMoodSheet()` | inconsistent | Sheet works but no palette preview, mascot or apply-on-every-page proof. |
| P0-04 | Home | `goMain()` / `#menu-main` | ok | No-scroll verified; still uses mixed card treatments. |
| P0-05 | More sheet | Home footer → `openMoreSheet()` | plain | Plain list; inconsistent item density and icons. |
| P0-06 | Isomero / Library | `goLibrary()` / `#menu-library` | ok | Strong baseline; detail bar and cards need unified tokens. |
| P0-07 | Song info sheet | Library card long-press / detail bar | inconsistent | Embedded bar, not a reusable sheet; no ghost run. |
| P0-08 | Difficulty sheet | Library difficulty control | missing | No animated sheet; control is inline. |
| P0-09 | Unlock sheet | locked song → Shop toast | broken | Only a toast + Shop redirect, no celebration/price sheet. |
| P0-10 | Playing board | `goHud()` / canvas | inconsistent | One-tile music-driven gameplay works; board needs shared tokens/background. |
| P0-11 | Countdown | canvas `drawCountdown()` | plain | Numeric overlay only. |
| P0-12 | Pause | `goPause()` / `#pause-menu` | inconsistent | Works; speed control and resume countdown not integrated. |
| P0-13 | Revive | no implementation | missing | No 5 s ring or mascot encouragement. |
| P0-14 | Results | `showResults()` / `#results` | ok | Score/stars exist; needs confetti, count-up, coins and gentle states. |
| P1-01 | Settings | `goSettings()` / `#menu-settings` | inconsistent | Mixed section styles; sub-panels inline. |
| P1-02 | Settings → Sound | inline section | plain | Needs grouped glass section and live preview. |
| P1-03 | Settings → Gameplay | inline section | plain | Needs shared controls and assist options. |
| P1-04 | Settings → Appearance/Accessibility | inline appearance panel | inconsistent | Controls exist; needs live preview and consistent naming. |
| P1-05 | Settings → Language | inline toggle | plain | Needs segmented control and review note. |
| P1-06 | Settings → Data/Privacy | inline rows | plain | Needs confirm sheet and privacy links. |
| P1-07 | Settings → About | inline rows | plain | Needs attribution cards. |
| P1-08 | Shop | `goShop()` / `#menu-shop` | inconsistent | Cards exist; mock purchase rows need unified component. |
| P1-09 | Daily Reward | Home daily chip → `goDailyReward()` / `#menu-daily` | ok | 7-day calendar, localized claim state and coin reward added in U5. |
| P1-10 | Lucky Wheel | no implementation | missing | No spin physics or tick sound. |
| P1-11 | Leaderboard | `goLeaderboard()` / `#menu-leaderboard` | ok | Rows work; no podium, rank arrows or scroll-to-self. |
| P1-12 | Achievements | Home card → `goAchievements()` / `#menu-achievements` | ok | Dedicated localized list with six achievement checks added in U5. |
| P1-13 | Stats | More sheet → `goStats()` / `#menu-stats` | ok | Local progress cards and activity bars added in U5. |
| P1-14 | Skins | no implementation | missing | No mini-board preview. |
| P1-15 | Events | no implementation | missing | No token progress screen. |
| P2-01 | Partner | `goArtist()` / `#menu-artist` | inconsistent | Grid + sheet work; needs consistent cards and credits. |
| P2-02 | Roadmap | `goRoadmap()` / `#menu-roadmap` | plain | Timeline is static. |
| P2-03 | How to Play | `goHowToPlay()` / `#menu-howtoplay` | plain | Text-only; no swipeable animated cards. |
| P2-04 | Tutorial | no implementation | missing | Reuse How-to-Play cards with mascot pointer. |
| P2-05 | Calibration | `goCalibration()` / `#menu-calibration` | plain | Functional; no animated beat ring or result summary. |
| P2-06 | Import | `goImport()` / `#menu-import` | plain | Works; no drop zone/progress ring/skipped list. |
| P2-07 | Chart Editor | `openEditor(song)` / `#menu-editor` | inconsistent | Functional canvas; handles too small. |
| P2-08 | Credits | `goCreditsSheet()` | inconsistent | Sheet only, no dedicated screen or attribution cards. |
| P2-09 | Privacy | `goPrivacy()` / `#menu-privacy` | plain | Readable but plain; needs component styling. |
| P2-10 | Error state | `showToast()` / native confirm | broken | No dedicated retry state. |
| P2-11 | Offline state | service worker + network test | missing | No visible offline banner/state. |
| P2-12 | Empty state | Library empty filters | plain | Text-only; no mascot guide. |

Baseline capture manifest: `tools/capture_all.mjs --out screenshots/all-before` (205 images).
Post-overhaul capture manifest: `tools/capture_all.mjs --out screenshots/all-after` (205 images).

Post-overhaul status: the shared shell, tokens, localization, no-scroll layout and visual system were applied to every reachable state. U5 replaced the Daily Reward, Achievements and Stats stubs with real localized screens. Revive, Lucky Wheel, Skins, Events and tutorial remain roadmap/stub states and are still marked as such above.

Impact rationale: Home, Library and gameplay are the highest-traffic paths; Settings/Shop/Leaderboard are next because they control progression and accessibility; social/about/tooling screens follow; missing progression states are added with the shared components so they inherit the system instead of becoming one-offs.
