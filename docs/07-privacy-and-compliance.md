# 07 — Privacy, Data & Compliance

See also the user-facing `PRIVACY_POLICY.md` (shown in-app under
**Settings → Privacy Policy**).

## Data the app stores (all on-device)

| Data | Where | Purpose |
| --- | --- | --- |
| Settings | `localStorage` | preferences |
| Coins, unlocks, ads-removed, VIP, referral, account stub | `localStorage` (`ishema_progress_v1`) | progression |
| Local analytics event log (≤500 entries) | `localStorage` (`ishema_analytics_v1`) | retention counts |
| Library, charts, tags, covers, best scores | `IndexedDB` (`ishema_pianobeatz`) | the game itself |

**Nothing is uploaded.** There is no server, no account system and no
third-party SDK.

> **Rebrand migration.** Renaming the app to *ISHEMA Piano Beatz* changed the
> local storage and IndexedDB key names. On first load the app copies any data
> found under the previous pre-rebrand keys (the earlier *Injyana Tiles* and
> original-prototype key names, kept in code as split strings only) into the new
> keys, so existing players keep their coins, unlocks, songs and scores. The
> migration is best-effort and never blocks startup.

## Network

- The app makes **no cross-origin / external requests at runtime**.
- The only same-origin fetch is `./songs/index.json` (the optional scanned-file
  index), which is wrapped in try/catch and optional.
- `CONFIG.allowRuntimeNetwork = false` documents the intent; the release check
  is `tools/selftest_net.js`.
- The **service worker** only caches same-origin app assets and ignores
  cross-origin requests entirely.

## Permissions

No camera, microphone, location, contacts or storage-permission prompts. File
**access is user-initiated** (Import folder / drag & drop) and stays local.

## Children / minors

No accounts, no chat, no ads, no data collection, no external links except
`mailto:` and share intents the user triggers. Suitable for a general audience.

## Payments

Mock only in this release; **no payment data is collected or processed**.

## Compliance checklist before publishing

- [ ] Replace the placeholder partner email (`CONFIG.partnerEmail`).
- [ ] Publish the privacy policy at a stable public URL and link it from the
      store listing.
- [ ] Confirm every bundled song is original (it is — Web Audio synthesis) or
      licensed, with `ARTIST_AGREEMENT_CHECKLIST.md` signed.
- [ ] Confirm no external requests: run `tools/selftest_net.js`.
- [ ] Confirm the app works offline (airplane mode / DevTools offline).
- [ ] Provide a data-deletion path: clearing site data / uninstalling erases
      everything (documented).
- [ ] If real payments are added: re-review privacy, add the terms of service
      and refunds policy, and keep PCI scope out of the app.
