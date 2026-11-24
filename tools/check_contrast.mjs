import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { ensureReadable, luminance } = await import(pathToFileURL(path.join(ROOT, 'js/contrast.js')).href);
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function parseHex(h) {
  h = String(h).trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 };
}
function parseColor(str, tokens = {}) {
  str = String(str || '').trim();
  let m = str.match(/^var\(--([\w-]+)(?:,\s*([^)]*))?\)$/);
  if (m) return parseColor(tokens[m[1]] || m[2] || '', tokens);
  m = str.match(/^#([0-9a-fA-F]{3,8})$/);
  if (m) return parseHex('#' + m[1]);
  m = str.match(/^rgba?\(([^)]+)\)$/);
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
function ratio(a, b) {
  const la = luminance(a), lb = luminance(b);
  const hi = Math.max(la, lb), lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

function block(css, selector) {
  const re = new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}');
  const m = css.match(re);
  return m ? m[1] : '';
}
function vars(text) {
  const out = {};
  const re = /--([\w-]+)\s*:\s*([^;]+);/g;
  let m;
  while ((m = re.exec(text))) out[m[1]] = m[2].trim();
  return out;
}

const ui = read('css/tokens.css');
const root = vars(block(ui, ':root'));
const tokenJs = read('js/tokens.js');
const hexTokens = {};
for (const m of tokenJs.matchAll(/hex([0-9a-f]{6})\s*:\s*'(#[0-9a-fA-F]{3,8})'/g)) hexTokens[m[1]] = m[2];
const appearance = read('js/appearance.js');
const accents = [];
for (const line of appearance.split(/\r?\n/)) {
  const m = line.match(/id:\s*'([^']+)',\s*labelKey:\s*'[^']*',\s*c:\s*C\.(hex[0-9a-f]+),\s*ink:\s*C\.(hex[0-9a-f]+)/);
  if (m) accents.push({ id: m[1], c: hexTokens[m[2].slice(3)], ink: hexTokens[m[3].slice(3)] });
}
const moods = [];
for (const m of ui.matchAll(/body\[data-mood="([^"]+)"\]\s*\{([^}]*)\}/g)) {
  const v = vars(m[2]);
  moods.push({ id: m[1], c: v.mood, c2: v['mood-2'] });
}
const accentSets = [];
for (const m of ui.matchAll(/\[data-accent-set="([^"]+)"\]\s*\{([^}]*)\}/g)) {
  const v = vars(m[2]);
  accentSets.push({ id: m[1], colors: Array.from({ length: 8 }, (_x, i) => v['accent-' + (i + 1)]) });
}

const modes = ['ijoro', 'umucyo'];
const contrastModes = ['normal', 'high'];
const colorblindModes = ['off', 'on'];
const TEXT_MIN = 4.5;
const UI_MIN = 3.0;
const failures = [];
const rows = [];

function check(label, fg, bg, min) {
  if (!fg || !bg) {
    failures.push(`${label} unresolved colour fg=${JSON.stringify(fg)} bg=${JSON.stringify(bg)}`);
    return;
  }
  const r = ratio(fg, bg);
  const ok = r >= min;
  rows.push({ label, ratio: r.toFixed(2), need: min, ok });
  if (!ok) failures.push(`${label} = ${r.toFixed(2)}:1 (need ${min})`);
}

for (const mode of modes) {
  for (const contrastMode of contrastModes) {
    for (const cb of colorblindModes) {
      const varsFor = {
        ...root,
        ...vars(block(ui, `html[data-mode="${mode}"]`)),
        ...(contrastMode === 'high' ? vars(block(ui, 'html[data-contrast="high"]')) : {}),
        ...(cb === 'on' ? vars(block(ui, 'html[data-colorblind="on"]')) : {})
      };
      const bg = parseColor(varsFor.bg, varsFor);
      const ink = parseColor(varsFor.ink, varsFor);
      const dim = parseColor(varsFor['ink-dim'], varsFor);
      const label = `${mode}/${contrastMode}/cb-${cb}`;
      check(`${label}: ink / bg`, ink, bg, TEXT_MIN);
      check(`${label}: ink-dim / bg`, over(dim, bg), bg, TEXT_MIN);
      const panel = over(parseColor(varsFor['panel-bg'] || 'rgba(0,0,0,0)', varsFor), bg);
      const menu = over(parseColor(varsFor['menu-bg'] || 'rgba(0,0,0,0)', varsFor), bg);
      check(`${label}: ink / panel`, ink, panel, TEXT_MIN);
      check(`${label}: ink / menu`, ink, menu, TEXT_MIN);
      for (const a of accents) {
        const ac = parseColor(a.c, varsFor);
        check(`${label}: accent-ink(${a.id}) / accent`, parseColor(a.ink, varsFor), ac, TEXT_MIN);
        const strong = ensureReadable(a.c, varsFor.bg.includes('var') ? root.bg : varsFor.bg, 4.6);
        check(`${label}: accent-strong(${a.id}) / bg`, parseColor(strong, varsFor), bg, TEXT_MIN);
      }
      for (const set of accentSets) {
        for (let i = 0; i < set.colors.length; i++) {
          const strong = ensureReadable(set.colors[i], varsFor.bg.includes('var') ? root.bg : varsFor.bg, 3.1);
          check(`${label}: accent-set(${set.id})[${i + 1}] / bg`, parseColor(strong, varsFor), bg, UI_MIN);
        }
      }
      for (const m of moods) {
        for (const [key, value] of [['mood', m.c], ['mood-2', m.c2]]) {
          const strong = ensureReadable(value, varsFor.bg.includes('var') ? root.bg : varsFor.bg, 3.1);
          check(`${label}: ${m.id}:${key} / bg`, parseColor(strong, varsFor), bg, UI_MIN);
        }
      }
    }
  }
}

console.log('=== CONTRAST REPORT ===');
for (const r of rows) console.log(`${r.ok ? 'ok  ' : 'FAIL'}  ${r.ratio.padStart(5)}:1 (>=${r.need})  ${r.label}`);
console.log(`modes=${modes.join(',')} contrast=normal,high colorblind=off,on accents=${accents.length} sets=${accentSets.length} moods=${moods.length} pairs=${rows.length}`);
if (failures.length) {
  console.error('\nCONTRAST FAILURES:');
  failures.forEach((f) => console.error('  ' + f));
  process.exit(1);
}
console.log('contrast OK: all token pairs meet WCAG AA/UI thresholds.');
