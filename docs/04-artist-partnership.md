# 04 — Artist Partnership ("Hanga indirimbo yawe")

## Purpose

Give Rwandan artists and rights holders a clear, honest way to have their music
featured in ISHEMA Piano Beatz, with a **revenue-share** model.

## In-app surface

- **Main menu → “Hanga indirimbo yawe”** (also reachable from the Roadmap
  screen) opens the **Artist / Partner** screen (`js/ui.js` `buildArtist`).
- The screen shows: a bilingual pitch, the revenue-share headline
  (`PARTNER_INFO.revenueShare = "50/50"`), the **contact email**, and the list
  of **bundled artists** as cards.
- Each **artist card** (`js/artists.js`) lists that artist’s bundled songs and
  opens a **bottom sheet** with a short bio, style and song list.
- The same card is reachable from a song’s detail bar in the Library
  (**Artist card** button).

## Data

Artist cards are **data-only**, derived from the bundled original demo songs in
`DEMO_CONFIGS`; no audio or images are bundled. Bios/styles/colours live in
`js/artists.js` (`BIOS`) so a real label can replace them.

## Contact

`CONFIG.partnerEmail` is a **placeholder** (`abahanzi@example.com`) and is
flagged by `CONFIG.partnerEmailIsPlaceholder = true`. The Partner screen shows a
red warning while it is a placeholder. **Replace before publishing** (see
`DEPLOY.md`).

## Agreement

Terms for actually signing an artist are in `ARTIST_AGREEMENT_CHECKLIST.md`
(revenue split, rights, attribution, takedown/removal, payment method).
