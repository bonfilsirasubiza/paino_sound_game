import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const version = (sw.match(/CACHE_VERSION\s*=\s*'([^']+)'/) || [])[1] || '';
const list = sw.match(/const PRECACHE\s*=\s*\[([\s\S]*?)\];/);
const entries = list ? [...list[1].matchAll(/'([^']+)'/g)].map((m) => m[1]) : [];
const missing = entries.filter((entry) => !fs.existsSync(path.join(ROOT, entry.replace(/^\.\//, ''))));

console.log(`=== PRECACHE REPORT === version=${version} entries=${entries.length} missing=${missing.length}`);
if (missing.length) {
  missing.forEach((f) => console.error('  MISSING ' + f));
  process.exit(1);
}
console.log('precache OK');
