# ISHEMA Piano Beatz — Store Listing

Ready-to-paste copy for Google Play (and a PWA/App Store variant).

## App name
ISHEMA Piano Beatz

## Short description (≤ 80 chars)
Kina injyana Nyarwanda: kanda uturamesho mu njyana — Rwandan rhythm, offline.

## Full description

ISHEMA Piano Beatz ni umukino w'indirimbo Nyarwanda! Kanda uturamesho (tiles)
ugiye mu njyana, uhuze urukurikirane, wongere amanota — ukinishe indirimbo 15
z'u Rwanda zavugwe muri porogaramu ubwayo, nta kwihuza kuri interineti.

- **Kanda uturamesho** ku njyana, mu nzira eshanu (green, red, yellow, blue,
  orange).
- **Ubwoko 4 bw'urugero**: Easy, Normal, Hard, Expert.
- **Uburyo bubiri**: Ubuzima (ubuzima 3) na Classic (gukubura rimwe birangiza).
- **Indirimbo 15 z'u Rwanda** (Traditional, Afrobeat, Gakondo, Gospel),
  zose ni izacu (original).
- **Star Power, combo, amanota n'uducer i** — kora amanota, fungura indirimbo
  nshya.
- **Shyiramo indirimbo zawe** (MP3/WAV/OGG/M4A/FLAC) — porogaramu izarangiza
  ikiyapa mu nzira enye.
- **Kina utari kuri interineti** (offline), nta konti isabwa.
- **Sangiza** amanota yawe kuri WhatsApp, Instagram na TikTok.
- **Abahanzi**: "Hanga indirimbo yawe" — twandikire tugushyire mu mukino.

ISHEMA Piano Beatz runs fully on your device: no account, no ads, and no data
collection. Play 15 original Rwandan songs, import your own music, and share
your score. Kinyarwanda first, English too.

## Category
Games → Music (Alt: Games → Rhythm)

## Tags / keywords
rhythm, music, Rwandan, Kinyarwanda, Rwanda, tiles, offline, igitaramo, injyana,
indirimbo, afrobeat, inanga, ingoma

## Content rating
Everyone / 3+. No ads, no user-generated content sharing, no data collection.

## Contact
Replace the placeholder email in `js/config.js` (`partnerEmail`).

## Privacy policy URL
Host `PRIVACY_POLICY.md` as HTML at a stable public URL. Required by Play.

## Assets
| Asset | File | Size |
| --- | --- | --- |
| App icon (Play) | `store/icon-512.png` | 512×512 PNG |
| Feature graphic | `store/feature-graphic-1024x500.png` | 1024×500 PNG |
| Phone screenshots | `screenshots/*.png` | 1080×1920 PNG |
| PWA icons | `icons/icon-192.png`, `icons/icon-512.png`, `icons/maskable-*.png` | 192/512 |

Generate/refresh with:

```bash
node tools/make_icons.mjs
node tools/screenshots.mjs        # requires the local server on :8000
```

## What's new (v1.1.0)
Rebranded to **ISHEMA Piano Beatz**. Same 15 Rwandan songs, 4 difficulties,
Ubuzima & Classic modes, coins/unlocks, shop (demo), local leaderboard, referral,
artist partnership page, offline PWA, Kinyarwanda + English. Existing progress is
migrated automatically.
