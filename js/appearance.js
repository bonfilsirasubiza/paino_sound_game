import { C } from './tokens.js';
// ---------------------------------------------------------------------------
// Appearance: personal look & feel (theme, accent, accessibility).
// Applied live to <html> via data attributes / CSS custom properties and
// persisted through the normal settings store. No network, no sensors.
// ---------------------------------------------------------------------------

// 8 accent swatches. `c` is the base; `soft` is a low-alpha wash for surfaces.
export const ACCENTS = [
  { id: 'teal',    labelKey: 'accentTeal',    c: C.hex17b9c9, ink: C.hex04202a },
  { id: 'violet',  labelKey: 'accentViolet',  c: C.hex8a7bf2, ink: C.hex160d33 },
  { id: 'gold',    labelKey: 'accentGold',    c: C.hexe2a83a, ink: C.hex2a1c02 },
  { id: 'coral',   labelKey: 'accentCoral',   c: C.hexf0715e, ink: C.hex2b0d08 },
  { id: 'green',   labelKey: 'accentGreen',   c: C.hex3cb371, ink: C.hex04231a },
  { id: 'blue',    labelKey: 'accentBlue',    c: C.hex0755e8, ink: C.hexffffff },
  { id: 'magenta', labelKey: 'accentMagenta', c: C.hexe0559f, ink: C.hex2c0620 },
  { id: 'sky',     labelKey: 'accentSky',     c: C.hex4fc3e8, ink: C.hex04212b }
];

export const ACCENT_SETS = [
  { id: 'classic', labelKey: 'accentSetClassic' },
  { id: 'rwanda', labelKey: 'accentSetRwanda' },
  { id: 'fire', labelKey: 'accentSetFire' },
  { id: 'ice', labelKey: 'accentSetIce' }
];

const ACCENT_SET_COLORS = {
  classic: {
    teal: C.hex17b9c9, violet: C.hex8a7bf2, gold: C.hexe2a83a, coral: C.hexf0715e,
    green: C.hex3cb371, blue: C.hex0755e8, magenta: C.hexe0559f, sky: C.hex4fc3e8
  },
  rwanda: {
    teal: C.hex002395, violet: C.hexf9e300, gold: C.hex00a650, coral: C.hex17b9c9,
    green: C.hex8a7bf2, blue: C.hexe2a83a, magenta: C.hexf0715e, sky: C.hex3cb371
  },
  fire: {
    teal: C.hexef4444, violet: C.hexf97316, gold: C.hexf59e0b, coral: C.hexf2a24a,
    green: C.hexef6b5a, blue: C.hexff7a8a, magenta: C.hexe11d48, sky: C.hexf5c451
  },
  ice: {
    teal: C.hex22d3ee, violet: C.hex5a9cf5, gold: C.hex6fb7e8, coral: C.hexdbe6ff,
    green: C.hex4fc3e8, blue: C.hex8a7bf2, magenta: C.hex9b8fd6, sky: C.hexdde6ff
  }
};

import { hexToRgb, ensureReadable, luminance } from './contrast.js';

export const MODES = ['auto', 'ijoro', 'umucyo']; // ijoro = dark, umucyo = light
export const MODE_BG = { ijoro: C.hex0a1024, umucyo: C.hexeaf4ff };
export const TEXT_SIZES = [90, 100, 110, 120];

export const DEFAULTS = {
  mode: 'umucyo',
  accentSet: 'classic',
  accent: 'blue',
  colorblind: false,
  highContrast: false,
  reduceMotion: false,
  textSize: 100,
  dyslexic: false
};

let current = { ...DEFAULTS };
let getBoot = () => ({ preserve: false });

function darkMQ() {
  return (typeof window !== 'undefined' && window.matchMedia)
    ? window.matchMedia('(prefers-color-scheme: dark)') : null;
}

export function resolvedMode() {
  if (current.mode !== 'auto') return current.mode;
  const mq = darkMQ();
  return mq && mq.matches ? 'ijoro' : 'umucyo';
}

function accentSetColors() {
  return ACCENT_SET_COLORS[current.accentSet] || ACCENT_SET_COLORS.classic;
}
function inkFor(color) {
  return luminance(hexToRgb(color)) > 0.42 ? C.hex04202a : C.hexffffff;
}
export function accentColor(id) {
  const set = accentSetColors();
  return set[id] || set.teal;
}
export function accentInk(id) {
  const base = ACCENTS.find((x) => x.id === id) || ACCENTS[0];
  if ((current.accentSet || 'classic') === 'classic') return base.ink;
  return inkFor(accentColor(id));
}
// Contrast-safe accent for drawing on top of the page background (icons,
// rings, borders, accent text). In light mode the base accent is too pale, so
// it is darkened until it reaches WCAG AA against the background.
export function accentStrong(id) {
  return ensureReadable(accentColor(id), MODE_BG[resolvedMode()] || MODE_BG.ijoro, 4.6);
}

export function getAppearance() { return { ...current }; }

export function apply(patch) {
  if (patch) current = { ...current, ...patch };
  if (typeof document === 'undefined') return getAppearance();
  const el = document.documentElement;
  const mode = resolvedMode();
  el.dataset.mode = mode;                 // 'ijoro' | 'umucyo'
  el.dataset.accent = current.accent;
  el.dataset.accentSet = current.accentSet || 'classic';
  el.dataset.contrast = current.highContrast ? 'high' : 'normal';
  el.dataset.colorblind = current.colorblind ? 'on' : 'off';
  el.dataset.font = current.dyslexic ? 'dyslexic' : 'default';
  el.style.setProperty('--accent', accentColor(current.accent));
  el.style.setProperty('--accent-ink', accentInk(current.accent));
  el.style.setProperty('--accent-strong', accentStrong(current.accent));
  const { r, g, b } = hexToRgb(accentColor(current.accent));
  el.style.setProperty('--accent-rgb', `${r}, ${g}, ${b}`);
  const scale = (current.textSize || 100) / 100;
  el.style.setProperty('--textscale', String(scale));
  document.body && document.body.classList.toggle('reduce-fx', current.reduceMotion);

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', mode === 'umucyo' ? C.hexfbf7ef : C.hex0a1024);
  return getAppearance();
}

// React to the OS theme when in "auto" mode.
export function watch() {
  const mq = darkMQ();
  if (!mq) return;
  const onChange = () => { if (current.mode === 'auto') apply(); };
  if (mq.addEventListener) mq.addEventListener('change', onChange);
  else if (mq.addListener) mq.addListener(onChange);
}

export function reduceMotionOn() { return !!current.reduceMotion; }
