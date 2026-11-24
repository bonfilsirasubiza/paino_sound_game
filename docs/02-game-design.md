# 02 — Game Design

## Core loop

Menu → pick a song & difficulty → 3-2-1 countdown → hit the falling tiles in
time → results (grade, stars, coins) → retry/next/menu.

Charts are **derived from the melody**: `chart.js` reads the synthesized /
decoded audio and places notes where the melody and rhythm land, so "tiles are
tied to the melody". Four difficulties (Easy/Normal/Hard/Expert) adjust note
density, speed, hit windows and drain.

## Board style

Two board styles are available:

- **Classic** (the default setting): free-fall highway lanes; all simultaneous
  notes (chords) are judged together.
- **Tiles (one by one)**: each tile falls independently. Simultaneous chords
  are reduced to a single tile per time step; a minimum gap between consecutive
  tiles ensures exactly one tile is the "active" tile at any moment. The gap is
  derived from the difficulty travel time so dense sections compress within the
  song span while preserving rhythm. The current default is `tiles`; the setting
  can be changed in the Appearance panel.

## Timing model

- Timing is driven by `AudioContext.currentTime`, never frame counts.
- Effective note time = `chart.offset + audioOffset(ms)/1000 + calibrationOffset(ms)/1000`.
- Hit windows scale per difficulty (`DIFF_SETTINGS[diff].windowScale`):
  **Perfect 50 ms, Good 100 ms, Miss > 150 ms** (base values).
- 2–3 s look-ahead spawn window; object pooling; frustum culling.

## Scoring

- Perfect = 100, Good = 50.
- Combo multiplier ×1–×4 (steps every 10 notes).
- Sustains add hold score; chords score per-note.
- **Star Power** fills on a hit streak; press `Space` when full for 8 s of
  double scoring.
- Grade **S/A/B/C/D/F** from accuracy (Perfect=1, Good=0.5); **1–5 stars** from
  accuracy thresholds. Failing yields grade F / 0 stars.

## Game modes (added this release)

Selected on the Main menu and in Settings; also `?mode=classic|lives`.

| Mode | i18n key | Rule |
| --- | --- | --- |
| **Ubuzima** (default) | `modeLives` | 3 lives. Each miss removes one heart. At 0 the run ends. HUD shows hearts. |
| **Classic** | `modeClassic` | A single miss ends the run. HUD shows 1 heart. |

> **Behaviour change.** Before this release, the **rock meter** emptying caused
> a fail. With the new modes, the meter is a visual/score aid and no longer
> fails the player; failing is governed by lives (Ubuzima) or a single miss
> (Classic). `No Fail` disables failing in both modes and in autoplay.

## Results & rewards

- Results screen shows grade, stars, score, accuracy, max combo, counts, the
  active mode, and **coins earned** for the run.
- Coins: `stars × coinsPerStar + perfect × coinsPerPerfect`, capped
  (`CONFIG.coinRewardCap`), ×2 for VIP (stub). See doc 05.
- **Share** buttons (WhatsApp / Instagram / TikTok / native) share a result
  sentence with a link. See doc 06.

## Content

15 bundled original demo songs across 7 in-house "artists" (see doc 04),
spanning Traditional / Afrobeat / Gakondo / Gospel feels. Users can import
their own audio (MP3/WAV/OGG/M4A/FLAC/AAC/OPUS) and the analyzer auto-charts it.

## Debug / automation params

`?autoplay=1`, `&song=0|id`, `&diff=easy|normal|hard|expert`, `&nofail=1`,
`speed=1..10`, `&theme=neon|rwanda|ocean|sunset|violet`, `&lang=en|rw`, `&mode=classic|lives`.

## Edge cases handled

Invalid/undecodable imports, empty charts, very short songs, end-of-song,
retries, resize/orientation, audio blocked until first gesture, focus loss
auto-pause.