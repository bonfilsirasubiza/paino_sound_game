# 01 — Product Vision

> **Note on provenance.** The original planning PDF
> *"Igenamigambi ry'Umukino w'Indirimbo Nyarwanda"* was not present in this
> repository when the release pass was carried out. This document set (01–07)
> was reconstructed from `PLAN.md` and the release brief so the build has a
> traceable specification. Anything that could not be verified is marked
> **[NEEDS REVIEW]** and collected in `NEEDS_REVIEW_RW.md`.

## Product

**INJYANA TILES** — a Rwandan rhythm game. Five falling "tiles" travel down a
highway; the player taps/keys the lane in time with the melody. The aesthetic
is built on **imigongo** (geometric painted-panel) motifs and **Intore** dance
energy, with the Rwandan flag palette (blue, yellow, green) available as a
theme.

The product name used everywhere in the shipped build is **INJYANA TILES**
(`CONFIG.appName`). The historical engine/repo name is "Gapeti"; some internal
identifiers (e.g. `gapeti_settings_v1`) retain that name for storage-backwards
compatibility and must **not** be renamed without a migration.

## Goals

1. Give a first-time player a fun, working rhythm game **within seconds**, with
   no download and no account.
2. Celebrate Rwandan music and create a channel for **local artists** to be
   featured and share revenue.
3. Run **fully offline**, on low-end Android phones, with a tiny footprint
   (app shell well under 3 MB, no external requests at runtime).
4. Provide an honest, clearly-labelled **monetization** path (coin packs,
   remove-ads) that can later be wired to MTN MoMo / Airtel Money / Play
   Billing without rewriting the UI.

## Target market

- Primary: smartphone users in Rwanda and the Rwandan diaspora.
- Language: **Kinyarwanda first**, English second.
- Devices: mid/low-end Android, portrait first; desktop as a bonus.

## Non-goals (this release)

- No real payments, no accounts/cloud, no online leaderboards, no ads SDK.
  These are stubbed and listed on the in-app **Vuba aha / Roadmap** screen.

## Success signals (local, private metrics)

The app records a small, **on-device only** analytics log
(`progress.recordEvent`) and computes retention day-1 / day-7 / day-30
(`progress.getRetention`). Nothing is uploaded. See doc 07.

## Known deviation

The very first plan sketch described a **4-lane** tiles game. The shipped
engine is a **5-lane** highway (green/red/yellow/blue/orange), inherited from
the existing Gapeti engine, because the extra lane gives better charting for
melodic Rwandan music. This is a deliberate deviation, tracked in
`TRACEABILITY.md`.
