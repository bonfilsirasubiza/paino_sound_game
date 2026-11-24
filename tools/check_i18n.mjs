// i18n checker: fails when a translation key is missing, when languages
// disagree, or when a t('key') references a key that is not defined.
// Also reports keys that appear unused (advisory: dynamic t() calls exist).
// Usage: node tools/check_i18n.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

async function loadI18n() {
  const file = path.join(ROOT, 'js', 'i18n.js');
  const code = fs.readFileSync(file, 'utf8');
  const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
  return import(url);
}

function walk(dir) {
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) {
      if (name === 'node_modules' || name === 'screenshots' || name === 'icons') continue;
      out.push(...walk(p));
    } else if (/\.(js|mjs|html)$/.test(name)) {
      out.push(p);
    }
  }
  return out;
}

const ignoreUsed = new Set([
  // difficulty labels resolved dynamically via i18n.t(results.difficulty)
  'easy', 'normal', 'hard', 'expert'
]);

async function main() {
  const i18n = await loadI18n();
  const langs = i18n.allLanguages();
  const errors = [];
  const warnings = [];

  // 1. language parity
  const base = langs.includes('en') ? 'en' : langs[0];
  const baseKeys = new Set(i18n.getKeys(base));
  for (const lang of langs) {
    if (lang === base) continue;
    const keys = new Set(i18n.getKeys(lang));
    const missingInLang = [...baseKeys].filter((k) => !keys.has(k));
    const extraInLang = [...keys].filter((k) => !baseKeys.has(k));
    for (const k of missingInLang) errors.push(`missing "${k}" in [${lang}] (present in [${base}])`);
    for (const k of extraInLang) errors.push(`extra "${k}" in [${lang}] (absent in [${base}])`);
  }

  // 2. static scan of t('key') usages
  const files = walk(ROOT);
  const used = new Set();
  const dynamicT = [];
  const re = /\bt\(\s*(?:'([^']+)'|"([^"]+)"|`([^`]+)`)?/g;
  for (const f of files) {
    if (f.includes(path.sep + 'tools' + path.sep)) continue;
    const text = fs.readFileSync(f, 'utf8');
    let m;
    while ((m = re.exec(text))) {
      const key = m[1] || m[2] || m[3];
      if (key && /^[A-Za-z0-9_]+$/.test(key)) used.add(key);
      else if (!key) dynamicT.push(path.relative(ROOT, f));
    }
  }

  // 3. used but undefined
  for (const k of used) {
    if (!baseKeys.has(k)) errors.push(`t() references undefined key "${k}"`);
  }

  // 4. defined but unused (advisory)
  for (const k of baseKeys) {
    if (!used.has(k) && !ignoreUsed.has(k)) warnings.push(`unused key "${k}"`);
  }

  console.log(`i18n languages: ${langs.join(', ')} (base ${base}, ${baseKeys.size} keys)`);
  console.log(`static t() keys referenced: ${used.size}`);
  if (dynamicT.length) console.log(`files with dynamic t() calls: ${[...new Set(dynamicT)].join(', ')}`);
  if (warnings.length) {
    console.log(`\nWARN (${warnings.length}):`);
    for (const w of warnings) console.log('  ' + w);
  }
  if (errors.length) {
    console.log(`\nFAIL (${errors.length}):`);
    for (const e of errors) console.log('  ' + e);
    process.exit(1);
  }
  console.log('\ni18n OK: no missing/undefined keys, languages in parity.');
}

main().catch((e) => { console.error('check_i18n error:', e.message); process.exit(2); });
