import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = process.argv[2] || 'http://127.0.0.1:8000/index.html';
const headless = (expr) => ['tools/headless_test.mjs', base, '--wait', '8000', '--eval', expr];

const checks = [
  { name: 'tokens', args: ['tools/check_tokens.mjs'], ok: (out) => /token OK/.test(out) },
  { name: 'contrast', args: ['tools/check_contrast.mjs'], ok: (out) => /contrast OK/.test(out) },
  { name: 'precache', args: ['tools/check_precache.mjs'], ok: (out) => /precache OK/.test(out) },
  { name: 'i18n', args: ['tools/check_i18n.mjs'], ok: (out) => /i18n OK/.test(out) },
  { name: 'charts', args: headless("import('/tools/validate_all.js').then(m=>m.run())"), ok: (out) => /"allOk": true/.test(out) },
  { name: 'selftest', args: headless("import('/tools/selftest.js').then(m=>m.run())"), ok: (out) => {
    const m = out.match(/"passed":\s*(\d+)[\s\S]*?"total":\s*(\d+)/);
    return /Errors: 0/.test(out) && !!m && Number(m[1]) === Number(m[2]);
  } },
  { name: 'autoplay', args: headless("import('/tools/selftest_autoplay_all.js').then(m=>m.run())"), ok: (out) => /"allPass": true/.test(out) },
  { name: 'network', args: headless("import('/tools/selftest_net.js').then(m=>m.run())"), ok: (out) => /"ok": true/.test(out) },
  { name: 'home-noscroll', args: ['tools/check_home_noscroll.mjs', base], ok: (out) => /HOME NO-SCROLL OK/.test(out) },
  { name: 'no-page-scroll', args: ['tools/check_no_page_scroll.mjs', base], ok: (out) => /NO-PAGE-SCROLL OK/.test(out) },
  { name: 'visual', args: ['tools/visual_check.mjs', '--url', base], ok: (out) => /=== DIFFERENCES ===/.test(out) && !/\bFAIL\b/.test(out) }
];

async function ensureServer() {
  try {
    const r = await fetch(base);
    if (r.ok) return null;
  } catch {}
  const child = spawn('python', ['-m', 'http.server', '8000', '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 250));
    try { const r = await fetch(base); if (r.ok) return child; } catch {}
  }
  child.kill();
  throw new Error('static server did not start');
}

function run(args) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, args, { cwd: ROOT });
    let out = '';
    p.stdout.on('data', (d) => { out += d.toString(); });
    p.stderr.on('data', (d) => { out += d.toString(); });
    p.on('close', (code) => resolve({ code, out }));
  });
}

async function main() {
  const server = await ensureServer();
  const failures = [];
  for (const check of checks) {
    const { code, out } = await run(check.args);
    const pass = code === 0 && check.ok(out);
    console.log(`${pass ? 'PASS' : 'FAIL'} ${check.name}`);
    if (!pass) {
      failures.push(check.name);
      console.log(out.trim().split(/\r?\n/).slice(-8).join('\n'));
    }
  }
  if (server) server.kill();
  console.log(failures.length ? `\nFAILED: ${failures.join(', ')}` : `\nALL ${checks.length} CHECKS PASSED`);
  process.exitCode = failures.length ? 1 : 0;
}

main().catch((e) => { console.error('run_all error:', e.message); process.exitCode = 3; });
