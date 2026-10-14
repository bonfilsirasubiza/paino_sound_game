# 06 — Growth, Distribution & Roadmap

## Referral — "Tumira inshuti"

- Each device gets a local referral code (`progress.getMyReferralCode()`,
  prefix `INJ`, e.g. `INJ4821`).
- A friend enters your code in **Settings → Account** → **Redeem**: the
  redeemer gets `CONFIG.referralReward` (**30**) coins. Enforced **once per
  device** and a code can’t be your own (`js/progress.js` `redeemReferral`).
- Copy/share the code with one tap.

> This is **local-only** validation (no server). A production referral program
> needs a backend to prevent abuse — noted in the Roadmap and
> `NEEDS_REVIEW_RW.md`.

## Sharing

`js/share.js`:

- **Native Web Share** when available (`shareNative`).
- **WhatsApp** deep link (`wa.me`).
- **Instagram / TikTok** — no web share intent exists, so we copy the link and
  prompt the user to paste it (`copyLink`).
- Share text is prepared for both a **result** (`resultShareText`) and a
  **song** (`shareSongText`), in the current language.
- The shared link is the current page (`CONFIG.shareBaseUrl`); once published,
  set `CONFIG.store.*` and point the base URL at the store listing.

## Store distribution

- Installable **PWA** (`manifest.webmanifest`, `sw.js`, PNG + maskable icons).
- Offline-first service worker; cache-first shell, network-first navigation,
  and an **"update available"** toast when a new `sw.js` is deployed.
- Android: package the PWA (Bubblewrap / Trusted Web Activity) or a WebView
  wrapper; Play Store assets in `/store`.
- iOS: Safari "Add to Home Screen"; App Store submission is on the Roadmap.

See `DEPLOY.md` for the release steps and `store/store-listing.md` for copy.

## Sponsorship

Brands can sponsor the game or pay for featured placement; artists can pay for
promotion. This is surfaced on the Roadmap screen (`sponsorTitle` /
`sponsorText`) with the same partner contact.

## Roadmap (shown in-app as "Vuba aha")

1. Accounts & cloud sync (local stub ready today).
2. MTN MoMo and Airtel Money payments (mock already shown in the Shop).
3. Online leaderboards (a **local** leaderboard ships today).
4. VIP subscription with exclusive packs.
5. More featured artists via revenue share.
6. iPhone release via the App Store.

## Retention metrics

`progress.getRetention()` computes day-1 / day-7 / day-30 return from an
on-device play log; `getAnalyticsCounts()` summarises local events. No data
leaves the device (doc 07).
