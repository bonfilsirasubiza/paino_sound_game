// Accessibility contrast checker (no deps).
// Parses the colour tokens from css/ui-steps.css + css/style.css and the accent
// and mood palettes from js/appearance.js + js/emotion.js, then verifies WCAG
// contrast for every theme (Ijoro/Umucyo, normal + high-contrast), every accent
// and every mood. Exits non-zero if any text pair is below 4.5:1.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { ensureContrast } = await import(pathToFileURL(path.join(ROOT, 'js/contrast.js')).href);
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function parseHex(h) {
  h = h.trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function parseColor(str) {
  str = str.trim();
  let m = str.match(/^#([0-9a-fA-F]{3,8})$/);
  if (m) { const [r, g, b] = parseHex('#' + m[1]); return { r, g, b, a: 1 }; }
  m = str.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const p = m[1].split(',').map((s) => parseFloat(s));
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  return null;
}
function over(fg, bg) {
  const a = fg.a === undefined ? 1 : fg.a;
  return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 };
}
function lum(c) {
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
}
function ratio(a, b) { const la = lum(a), lb = lum(b); const hi = Math.max(la, lb), lo = Math.min(la, lb); return (hi + 0.05) / (lo + 0.05); }

// Extract a token block for a given selector from a stylesheet.
function block(css, selector) {
  const re = new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}');
  const m = css.match(re);
  return m ? m[1] : '';
}
function vars(blockText) {
  const out = {};
  const re = /--([\w-]+)\s*:\s*([^;]+);/g;
  let m;
  while ((m = re.exec(blockText))) out[m[1]] = m[2].trim();
  return out;
}

const ui = read('css/ui-steps.css') + '\n' + (fs.existsSync(path.join(ROOT, 'css/style.css')) ? read('css/style.css') : '');

const themes = {
  ijoro: { ...vars(block(ui, 'html[data-mode="ijoro"]')), ...vars(block(ui, ':root')) },
  umucyo: { ...vars(block(ui, 'html[data-mode="umucyo"]')), ...vars(block(ui, ':root')) }
};
// high-contrast overrides
Object.assign(themes.ijoro, vars(block(ui, 'html[data-contrast="high"][data-mode="ijoro"]')));
Object.assign(themes.umucyo, vars(block(ui, 'html[data-contrast="high"][data-mode="umucyo"]')));

const appearance = read('js/appearance.js');
const accents = [...appearance.matchAll(/\{\s*id:\s*'([^']+)',\s*label:\s*'[^']*',\s*c:\s*'(#[0-9a-fA-F]{3,8})',\s*ink:\s*'(#[0-9a-fA-F]{3,8})'/g)]
  .map((m) => ({ id: m[1], c: m[2], ink: m[3] }));

const emotion = read('js/emotion.js');
const moods = [...emotion.matchAll(/^\s*(\w+):\s*\{\s*color:\s*'(#[0-9a-fA-F]{3,8})'/gm)]
  .map((m) => ({ id: m[1], c: m[2] }));

const TEXT_MIN = 4.5;
const UI_MIN = 3.0;
const failures = [];
const rows = [];

function check(label, fg, bg, min) {
  const r = ratio(fg, bg);
  const ok = r >= min;
  rows.push({ label, ratio: r.toFixed(2), need: min, ok });
  if (!ok) failures.push(`${label} = ${r.toFixed(2)}:1 (need ${min})`);
}

for (const [name, t] of Object.entries(themes)) {
  const bg = parseColor(t.bg);
  const ink = parseColor(t.ink || t.text);
  const dim = parseColor(t['ink-dim'] || t.ink);
  check(`${name}: ink / bg`, ink, bg, TEXT_MIN);
  check(`${name}: ink-dim / bg`, over(dim, bg), bg, TEXT_MIN);
  const panel = over(parseColor(t['panel-bg'] || 'rgba(0,0,0,0)'), bg);
  check(`${name}: ink / panel`, ink, panel, TEXT_MIN);
  const menu = over(parseColor(t['menu-bg'] || 'rgba(0,0,0,0)'), bg);
  check(`${name}: ink / menu`, ink, menu, TEXT_MIN);
  for (const a of accents) {
    const ac = parseColor(a.c);
    check(`${name}: accent-ink(${a.id}) / accent`, parseColor(a.ink), ac, TEXT_MIN);
    check(`${name}: accent-strong(${a.id}) / bg`, parseColor(ensureContrast(a.c, t.bg, TEXT_MIN)), bg, TEXT_MIN);
  }
  for (const m of moods) {
    check(`${name}: mood-strong(${m.id}) / bg`, parseColor(ensureContrast(m.c, t.bg, UI_MIN)), bg, UI_MIN);
  }
}

console.log('=== CONTRAST REPORT ===');
for (const r of rows) console.log(`${r.ok ? 'ok  ' : 'FAIL'}  ${r.ratio.padStart(5)}:1 (>=${r.need})  ${r.label}`);
console.log(`\nthemes=${Object.keys(themes).join(',')} accents=${accents.length} moods=${moods.length} pairs=${rows.length}`);
if (failures.length) {
  console.error('\nCONTRAST FAILURES:');
  failures.forEach((f) => console.error('  ' + f));
  process.exit(1);
}
console.log('contrast OK: all pairs meet WCAG AA.');
