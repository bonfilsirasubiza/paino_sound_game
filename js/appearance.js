// ---------------------------------------------------------------------------
// Appearance: personal look & feel (theme, accent, accessibility).
// Applied live to <html> via data attributes / CSS custom properties and
// persisted through the normal settings store. No network, no sensors.
// ---------------------------------------------------------------------------

// 8 accent swatches. `c` is the base; `soft` is a low-alpha wash for surfaces.
export const ACCENTS = [
  { id: 'teal',    label: 'Teal',    c: '#17b9c9', ink: '#04202a' },
  { id: 'violet',  label: 'Violet',  c: '#8a7bf2', ink: '#160d33' },
  { id: 'gold',    label: 'Gold',    c: '#e2a83a', ink: '#2a1c02' },
  { id: 'coral',   label: 'Coral',   c: '#f0715e', ink: '#2b0d08' },
  { id: 'green',   label: 'Green',   c: '#3cb371', ink: '#04231a' },
  { id: 'blue',    label: 'Blue',    c: '#5a9cf5', ink: '#061733' },
  { id: 'magenta', label: 'Magenta', c: '#e0559f', ink: '#2c0620' },
  { id: 'sky',     label: 'Sky',     c: '#4fc3e8', ink: '#04212b' }
];

import { hexToRgb, ensureContrast } from './contrast.js';

export const MODES = ['auto', 'ijoro', 'umucyo']; // ijoro = dark, umucyo = light
export const MODE_BG = { ijoro: '#0A1024', umucyo: '#FBF7EF' };
export const TEXT_SIZES = [90, 100, 110, 120];

export const DEFAULTS = {
  mode: 'auto',
  accent: 'teal',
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

export function accentColor(id) {
  const a = ACCENTS.find((x) => x.id === id) || ACCENTS[0];
  return a.c;
}
export function accentInk(id) {
  const a = ACCENTS.find((x) => x.id === id) || ACCENTS[0];
  return a.ink;
}
// Contrast-safe accent for drawing on top of the page background (icons,
// rings, borders, accent text). In light mode the base accent is too pale, so
// it is darkened until it reaches WCAG AA against the background.
export function accentStrong(id) {
  return ensureContrast(accentColor(id), MODE_BG[resolvedMode()] || MODE_BG.ijoro, 4.5);
}

export function getAppearance() { return { ...current }; }

export function apply(patch) {
  if (patch) current = { ...current, ...patch };
  if (typeof document === 'undefined') return getAppearance();
  const el = document.documentElement;
  const mode = resolvedMode();
  el.dataset.mode = mode;                 // 'ijoro' | 'umucyo'
  el.dataset.accent = current.accent;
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
  if (meta) meta.setAttribute('content', mode === 'umucyo' ? '#FBF7EF' : '#0A1024');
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
