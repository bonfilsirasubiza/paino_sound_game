import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
const scanned = [];

const files = [
  'index.html',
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
  'js/score-sync.js',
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
  'js/beat-sync.js',
  'js/neon-engine.js',
  'js/three-chance.js',
  'js/validate.js',
  ...fs.readdirSync('css', { withFileTypes: true }).filter((e) => e.isFile() && /^ui-[a-z]+\.css$/.test(e.name) && e.name !== 'ui-steps.css').map((e) => 'css/' + e.name)
];

for (const rel of files) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) continue;
  const src = fs.readFileSync(full, 'utf8');
  scanned.push(rel);
  const lines = src.split(/\r?\n/);
  lines.forEach((line, i) => {
    const n = i + 1;
    if (/theme-color/.test(line)) return;
    const hex = line.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
    if (hex.length) failures.push(`${rel}:${n} raw color ${hex.join(',')}`);
    const font = line.match(/(?:font-size\s*:\s*|fontSize\s*:\s*['"]?)[0-9.]+px/g) || [];
    if (font.length) failures.push(`${rel}:${n} raw font size ${font.join(',')}`);
  });
}

console.log(`=== TOKEN REPORT === scanned=${scanned.length} files=${scanned.join(' ')}`);
if (failures.length) {
  console.error('TOKEN FAILURES:');
  failures.slice(0, 200).forEach((f) => console.error('  ' + f));
  if (failures.length > 200) console.error(`  ... ${failures.length - 200} more`);
  process.exit(1);
}
console.log(`token OK: no raw colors or px font sizes outside css/tokens.css (${failures.length} failures).`);
