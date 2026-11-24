import { C } from './tokens.js';
// ---------------------------------------------------------------------------
// UI / gameplay tuning for the portrait synthwave board.
// EVERY visual and gameplay number lives here so it can be tweaked in one place.
// Sizes are in the 430x860 reference space (see UI.stage); render.js maps that
// space onto the screen and scales it to fit.
// ---------------------------------------------------------------------------

export const UI = {
  // Reference portrait space. All coordinates below are in these units.
  stage: { width: 430, height: 860 },

  colors: {
    bg: C.hex0a0618,
    overlay: 'rgba(22, 6, 46, 0.30)',
    vignette: 'rgba(3, 0, 12, 0.85)',
    cyan: C.hex06b6d4,
    cyanBright: C.hex22d3ee,
    magenta: C.hexff2dce,
    purple: C.hex8b5cf6,
    pink: C.hexff5fa8,
    tileA: C.hex4a7bff,
    tileB: C.hexff4fa3,
    tileBorder: C.hexffffff,
    dot: C.hexffffff,
    text: C.hexffffff,
    textMuted: 'rgba(255,255,255,0.60)',
    scoreGlow: 'rgba(255,255,255,0.55)',
    combo: C.hexf5a623,
    comboGlow: 'rgba(245,166,35,0.65)',
    rock: C.hex2ecc55,
    rockMid: C.hexf5a623,
    rockDanger: C.hexff3b3b,
    star: C.hexd4e21a,
    heart: C.hexf472b6,
    heartLost: 'rgba(255,95,168,0.22)',
    perfect: C.hexf2f2f2,
    great: C.hex6be8c8,
    good: C.hex8b9bff,
    miss: C.hexff5f6e,
    gold: C.hexffcd50
  },

  // Perspective grid (section B)
  grid: {
    colors: [C.hexff2dce, C.hex19c8f0, C.hex8b5cf6],
    vanishX: 0.5,
    vanishY: 0.34,
    horizonLines: 18,
    verticalRays: 16,
    lineWidth: 1.2,
    opacity: 0.55
  },

  // Play area frame (section C) — fractions of the reference stage.
  frame: {
    top: 0.0,
    bottom: 0.87,       // hit line sits on this edge
    marginX: 0.06,
    borderWidth: 2,
    fill: 'rgba(10,8,26,0.42)',
    laneLine: 'rgba(255,255,255,0.08)',
    hitLineWidth: 3
  },

  progress: { height: 5, track: 'rgba(6,182,212,0.16)', fill: C.hex06b6d4 },

  // Top-left HUD (section E)
  hud: {
    x: 18,
    titleY: 35,
    titleSize: 12.5,
    artistY: 56,
    artistSize: 12,
    autoplayY: 78,
    autoplaySize: 12,
    heartsY: 102,
    heartSize: 10,
    heartGap: 19
  },

  // Score + multiplier (section F)
  score: {
    y: 52,
    size: 28,
    digits: 6,
    multiplierY: 79,
    multiplierSize: 14,
    countMs: 200
  },

  // Tiles (section G)
  tile: {
    lanePadding: 11,      // total horizontal padding inside a lane
    heightPct: 0.21,      // of stage height
    cornerCut: 12,
    borderWidth: 2,
    dotRadius: 3,
    dotTop: 11.5,
    shadowBlur: 18
  },

  // Tile motion (section H): reference pixels per second.
  scroll: { pxPerSec: 520 },

  // Judgement text (section K)
  judgement: {
    y: 0.159,             // fraction of stage height
    size: 48,
    popMs: 120,
    holdMs: 400,
    fadeMs: 200,
    starburst: 12,
    rayLen: 60,
    rayRgb: '255,205,80'
  },

  // Combo counter (section L)
  combo: {
    y: 0.3256,
    size: 36,
    bumpMs: 120
  },

  // ROCK meter (section M) — reference coordinates.
  rock: {
    labelX: 392,
    labelY: 233,
    labelSize: 10,
    x: 382,
    width: 20,
    top: 240,
    bottom: 585,
    start: 50,
    perfect: 3,
    great: 2,
    good: 1,
    miss: -8,
    midPct: 0.33,
    dangerPct: 0.15
  },

  // STAR gauge (section N)
  star: {
    x: 322,
    y: 619,
    width: 60,
    height: 16,
    labelSize: 10,
    perfect: 2,
    great: 1,
    duration: 8
  },

  // Input windows in seconds (before difficulty scaling) + scoring (section I).
  windows: { perfect: 0.050, great: 0.100, good: 0.150 },
  points: { perfect: 100, great: 70, good: 40, miss: 0 },
  multiplierSteps: [0, 10, 20, 30],   // combo thresholds for x1..x4
  lives: 3
};

export default UI;
