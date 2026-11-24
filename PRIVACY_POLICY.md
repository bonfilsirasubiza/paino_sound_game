# Privacy Policy — ISHEMA Piano Beatz

_Last updated: release draft. This is a good-faith draft, not legal advice;
have it reviewed before publishing._

## Summary

ISHEMA Piano Beatz runs **entirely on your device**. It does **not** collect,
transmit, sell or share personal data. No account is required and the game
makes **no external network requests** while you play.

## What is stored, and where

Everything is stored locally in your browser and stays on your device:

- **Preferences** (settings, language, theme, key bindings) — `localStorage`.
- **Progress** (coins, unlocked songs, ads-removed flag, VIP flag, optional
  local guest profile, referral code) — `localStorage`.
- **Local usage counters** (a bounded event log used only to compute day-1 /
  day-7 / day-30 self-retention, and other anonymous counters) — `localStorage`.
- **Your library** (imported songs, generated charts, tags, covers, best
  scores) — `IndexedDB`.

Nothing in the above is uploaded anywhere.

## Network

- The app makes no cross-origin or external requests at runtime.
- A single optional **same-origin** request loads `songs/index.json`, a local
  file listing any songs you placed on disk; if it is missing, the game still
  works.
- The **service worker** caches app files for offline use and ignores all
  cross-origin requests.

## Permissions

We do not request camera, microphone, location, contacts or notifications. File
access happens only when **you** choose to import music, and those files remain
on your device.

## Payments

In this release the Shop is a **simulation**: no real payment is taken and **no
payment data** (card numbers, PINs, phone numbers for billing) is collected or
processed.

## Children

No accounts, chat, ads or data collection. Suitable for a general audience.

## Your control / deletion

You can erase everything at any time:

- **Browser:** clear site data / storage for this site, or uninstall the PWA.
- **In-game:** Settings → Reset restores defaults (and you can clear site data
  to remove progress).

Once erased, it cannot be recovered because we never had a copy.

## Changes

If this policy changes (for example, when real payments or optional accounts are
added), the update will be described here and in-app.

## Contact

See the in-app **Artist / Partner** page for the maintainer contact email.
(Replace the placeholder before publishing — see `DEPLOY.md`.)
