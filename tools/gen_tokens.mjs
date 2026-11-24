import fs from 'node:fs';

const norm = (h) => {
  let v = h.replace('#', '');
  if (v.length === 3) v = v.split('').map((c) => c + c).join('');
  return v.toLowerCase();
};

const sources = [
  'css/ishema-ui.css',
  'js/main.js',
  'js/ui.js',
  'js/game.js',
  'js/render.js',
  'js/audio.js',
  'js/chart.js',
  'js/library.js',
  'js/input.js',
  'js/editor.js',
  'js/analyzer.js',
  'js/progress.js',
  'js/motion.js',
  'js/auth.js',
  'js/config.js',
  'js/appearance.js',
  'js/i18n.js',
  'js/storage.js',
  'js/utils.js',
  'js/ui-config.js',
  'js/mascot.js',
  'js/emotion.js',
  'js/share.js',
  'js/artists.js',
  'js/purchase.js',
  'js/ads.js',
  'js/particles.js',
  'js/validate.js'
];

const set = new Set();
const cssText = fs.readFileSync('css/tokens.css', 'utf8');
for (const m of cssText.matchAll(/--hex-([0-9a-f]{6})\s*:\s*#[0-9a-fA-F]{3,8}/g)) set.add(m[1]);
for (const rel of sources) {
  if (!fs.existsSync(rel)) continue;
  const text = fs.readFileSync(rel, 'utf8');
  for (const m of text.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) set.add(norm(m[0]));
}
for (const h of [
  '#17b9c9', '#04202a', '#8a7bf2', '#160d33', '#e2a83a', '#2a1c02', '#f0715e', '#2b0d08',
  '#3cb371', '#04231a', '#5a9cf5', '#061733', '#e0559f', '#2c0620', '#4fc3e8', '#04212b',
  '#f2a24a', '#ef6b5a', '#2fb6b6', '#6fb7e8', '#d4469b', '#dbe6ff', '#9b8fd6', '#e0a6bd',
  '#002395', '#00a650', '#f9e300', '#ffffff'
]) set.add(norm(h));

let out = ':root {\n';
out += '  color-scheme: dark;\n';
out += '  --bg: #050608;\n  --surface: #0b1020;\n  --surface-raised: #10161f;\n';
out += '  --text: #eaf2ff;\n  --text-muted: #a9b0c8;\n';
out += '  --ink: var(--text);\n  --ink-dim: var(--text-muted);\n';
out += '  --panel-bg: var(--surface);\n  --menu-bg: var(--surface-raised);\n';
out += '  --accent: #22d3ee;\n  --accent-2: #8a7bf2;\n';
out += '  --success: #22c55e;\n  --warning: #f59e0b;\n  --danger: #ef4444;\n  --focus: #3ee0f5;\n';
out += '  --space-0: 0px;\n  --space-1: 4px;\n  --space-2: 8px;\n  --space-3: 12px;\n';
out += '  --space-4: 16px;\n  --space-5: 20px;\n  --space-6: 24px;\n  --space-8: 32px;\n';
out += '  --space-10: 40px;\n  --space-12: 48px;\n  --space-16: 64px;\n';
out += '  --radius-xs: 6px;\n  --radius-sm: 10px;\n  --radius-md: 14px;\n';
out += '  --radius-lg: 20px;\n  --radius-xl: 28px;\n  --radius-pill: 999px;\n';
out += '  --elev-0: none;\n  --elev-1: 0 2px 8px rgba(0,0,0,0.24);\n';
out += '  --elev-2: 0 8px 24px rgba(0,0,0,0.32);\n  --elev-3: 0 18px 48px rgba(0,0,0,0.42);\n';
out += '  --blur-sm: 8px;\n  --blur-md: 18px;\n  --blur-lg: 32px;\n';
out += '  --dur-instant: 80ms;\n  --dur-fast: 160ms;\n  --dur-base: 240ms;\n';
out += '  --dur-slow: 400ms;\n  --dur-page: 240ms;\n';
out += '  --ease-out: cubic-bezier(0.22,1,0.36,1);\n';
out += '  --ease-in-out: cubic-bezier(0.65,0,0.35,1);\n';
out += '  --ease-spring: cubic-bezier(0.34,1.56,0.64,1);\n';
out += '  --z-base: 0;\n  --z-bg: 1;\n  --z-board: 2;\n  --z-screen: 10;\n';
out += '  --z-hud: 20;\n  --z-sheet: 60;\n  --z-toast: 70;\n  --z-modal: 80;\n  --z-boot: 100;\n';
out += '  --fs-caption: calc(11px * var(--textscale,1));\n';
out += '  --fs-small: calc(12px * var(--textscale,1));\n';
out += '  --fs-label: calc(13px * var(--textscale,1));\n';
out += '  --fs-body: calc(14px * var(--textscale,1));\n';
out += '  --fs-base: calc(16px * var(--textscale,1));\n';
out += '  --fs-title: calc(18px * var(--textscale,1));\n';
out += '  --fs-screen: calc(22px * var(--textscale,1));\n';
out += '  --fs-hero: calc(28px * var(--textscale,1));\n';
out += '  --fs-grade: calc(34px * var(--textscale,1));\n';
out += '  --fs-display: calc(40px * var(--textscale,1));\n';
out += '  --tap-min: 48px;\n  --tap-gap: 8px;\n  --shell-top: calc(var(--tap-min) + var(--space-2) + env(safe-area-inset-top));\n  --shell-bottom: calc(var(--tap-min) + var(--space-4) + var(--space-1) + env(safe-area-inset-bottom));\n';
out += '  --font-head: Outfit, Inter, system-ui, sans-serif;\n';
out += '  --font-body: Inter, system-ui, sans-serif;\n';
out += '  --font-access: Atkinson Hyperlegible, Inter, system-ui, sans-serif;\n';
out += '  --accent-1: #17b9c9;\n  --accent-2: #8a7bf2;\n  --accent-3: #e2a83a;\n  --accent-4: #f0715e;\n';
out += '  --accent-5: #3cb371;\n  --accent-6: #5a9cf5;\n  --accent-7: #e0559f;\n  --accent-8: #4fc3e8;\n';
out += '  --mood: #2fb6b6;\n  --mood-2: #6fb7e8;\n';
for (const h of [...set].sort()) out += '  --hex-' + h + ': #' + h + ';\n';
out += '}\n\n';
out += 'html[data-mode="umucyo"] {\n  color-scheme: light;\n  --bg: #FBF7EF;\n  --surface: #ffffff;\n  --surface-raised: #f6f8ff;\n';
out += '  --text: #1B2340;\n  --text-muted: #626a84;\n  --focus: #07566b;\n}\n\n';
out += 'html[data-contrast="high"] {\n  --text-muted: var(--text);\n  --ink-dim: var(--ink);\n  --surface: var(--bg);\n  --surface-raised: var(--bg);\n  --panel-bg: var(--bg);\n  --menu-bg: var(--bg);\n  --focus: var(--accent);\n}\n\n';
out += 'html[data-font="dyslexic"] {\n  --font-body: var(--font-access);\n  --font-head: var(--font-access);\n}\n\n';
out += 'html[data-colorblind="on"] {\n  --success: #3b82f6;\n  --warning: #f59e0b;\n  --danger: #f97316;\n}\n\n';
out += '[data-accent-set="rwanda"] { --accent-1: #002395; --accent-2: #f9e300; --accent-3: #00a650; --accent-4: #17b9c9; --accent-5: #8a7bf2; --accent-6: #e2a83a; --accent-7: #f0715e; --accent-8: #3cb371; }\n';
out += '[data-accent-set="fire"] { --accent-1: #ef4444; --accent-2: #f97316; --accent-3: #f59e0b; --accent-4: #f2a24a; --accent-5: #ef6b5a; --accent-6: #ff7a8a; --accent-7: #e11d48; --accent-8: #f5c451; }\n';
out += '[data-accent-set="ice"] { --accent-1: #22d3ee; --accent-2: #5a9cf5; --accent-3: #6fb7e8; --accent-4: #dbe6ff; --accent-5: #4fc3e8; --accent-6: #8a7bf2; --accent-7: #9b8fd6; --accent-8: #dde6ff; }\n\n';
for (const [id, a, b] of [
  ['nezerewe', '#f2a24a', '#ef6b5a'],
  ['ituje', '#2fb6b6', '#6fb7e8'],
  ['imbaraga', '#d4469b', '#f2a24a'],
  ['nitonze', '#5a9cf5', '#dbe6ff'],
  ['mbabaye', '#9b8fd6', '#e0a6bd']
]) out += 'body[data-mood="' + id + '"] { --mood: ' + a + '; --mood-2: ' + b + '; --mood-color: var(--mood); --mood-color2: var(--mood-2); }\n';

fs.writeFileSync('css/tokens.css', out);

let jsOut = 'export const C = {\n';
for (const h of [...set].sort()) jsOut += '  hex' + h + ': \'#' + h + '\',\n';
jsOut += '};\n\n';
jsOut += 'export const K = {\n';
jsOut += '  bg: C.hex050608,\n  surface: C.hex0b1020,\n  surfaceRaised: C.hex10161f,\n';
jsOut += '  text: C.hexeaf2ff,\n  textMuted: C.hexa9b0c8,\n';
jsOut += '  ink: C.hexeaf2ff,\n  inkDim: C.hexa9b0c8,\n';
jsOut += '  panelBg: C.hex0b1020,\n  menuBg: C.hex10161f,\n';
jsOut += '  accent: C.hex22d3ee,\n  accent2: C.hex8a7bf2,\n';
jsOut += '  success: C.hex22c55e,\n  warning: C.hexf59e0b,\n  danger: C.hexef4444,\n  focus: C.hex3ee0f5,\n';
jsOut += '  mood: C.hex2fb6b6,\n  mood2: C.hex6fb7e8,\n';
jsOut += '  white: C.hexffffff,\n  black: C.hex000000\n';
jsOut += '};\n';
fs.writeFileSync('js/tokens.js', jsOut);

let cssRaw = fs.readFileSync('css/ishema-ui.css', 'utf8');
const cssReplaced = cssRaw.replace(/#[0-9a-fA-F]{3,8}\b/g, (m) => 'var(--hex-' + norm(m) + ')');
if (cssReplaced !== cssRaw) fs.writeFileSync('css/ishema-ui.css', cssReplaced);

let changed = 0;
for (const rel of sources.filter((s) => s.startsWith('js/'))) {
  if (!fs.existsSync(rel)) continue;
  let text = fs.readFileSync(rel, 'utf8');
  const before = text;
  text = text.replace(/(['"])(#[0-9a-fA-F]{3,8})\1/g, (_all, _quote, hex) => 'C.hex' + norm(hex));
  if (/C\.hex/.test(text) && !/from '\.\/tokens\.js'/.test(text)) {
    text = "import { C } from './tokens.js';\n" + text;
  }
  if (text !== before) {
    fs.writeFileSync(rel, text);
    changed++;
  }
}

console.log('tokens: css=' + set.size + ' js=' + jsOut.split('\n').length + ' lines, js files changed=' + changed);
