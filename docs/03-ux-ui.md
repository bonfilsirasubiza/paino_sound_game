# 03 — UX / UI

## Screens

Main, Library, Import, Editor, Settings, Calibration, How to Play, **Shop**,
**Roadmap ("Vuba aha")**, **Leaderboard**, **Artist / Partner**, **Privacy**
(all added this release), plus in-game HUD, Pause and Results.

## Mobile-first rules

- **Portrait first** (`manifest` locks `portrait-primary`).
- **Tap targets ≥ 48 px**: all buttons enforce `min-height: 48px`
  (`css/style.css`).
- **Safe areas**: screens, the HUD pause button, the bottom sheet and the
  update toast respect `env(safe-area-inset-*)` (notches / home indicator).
- The HUD keeps the **bottom 30 % clear** during play — the pause button is
  top-right; the toast is only used on menus.
- Touch lane pads plus keyboard and gamepad.

## Theming & cultural identity

- Board **color modes**: **Neon**, **Rwanda** (blue/yellow/green flag palette),
  **Ocean**, **Sunset**, **Violet** (Settings → Color mode).
- **Board style**: **Classic** (free-fall highway) or **Tiles** (one tile at a time),
  selectable in Settings → Appearance. Tiles reduces simultaneous chords to single
  tiles with a minimum gap based on difficulty travel time.
- **Imigongo** motifs: a chevron strip on every panel, and diagonal imigongo
  panels behind the highway in the Rwanda theme (pure CSS gradients — zero
  image weight).
- **Intore** energy informs the rhythm framing and the demo song "Intore".

## Internationalisation

- **Kinyarwanda is the default language**; English is a toggle in Settings.
- All new strings exist in both `en` and `rw` (see `js/i18n.js`). A reviewer
  should proof-read the Kinyarwanda — see `NEEDS_REVIEW_RW.md`.

## Accessibility

- Semantic buttons with `aria`/`title` where useful, visible focus rings
  (`:focus-visible`), keyboard navigation across all menus, WCAG-minded
  contrast, `prefers-reduced` effects toggle (“Reduce Effects”), `Show FPS`.

## New UI components (this release)

Coin pill, mode toggle + hint, locked song card + lock badge, shop pack grid,
shop rows, payment-method buttons, leaderboard table, artist grid + bottom
sheet, privacy body, update toast, share row, run-mode tag, per-run coin line,
board style toggle (Classic/Tiles). All styled in `css/style.css`.
