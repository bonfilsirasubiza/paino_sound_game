// UI-STEPS screenshot set: Home, Isomero and the board across both looks,
// every mood, and rw/en. Writes to screenshots/ui-steps/.
// Usage: node tools/screenshots_ui_steps.mjs [baseUrl]
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'screenshots', 'ui-steps');
const base = process.argv[2] || 'http://127.0.0.1:8000/index.html';

const CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
];
function findChrome() {
  for (const c of CANDIDATES) { try { if (fs.existsSync(c)) return c; } catch {} }
  try {
    const out = execSync('where chrome 2>NUL || which google-chrome', { shell: true }).toString().split(/\r?\n/)[0].trim();
    if (out) return out;
  } catch {}
  return null;
}
const chromePath = findChrome();
if (!chromePath) { console.error('No Chrome/Edge found.'); process.exit(2); }

const port = parseInt(process.env.SHOTS_PORT || '9721', 10);
const userDir = path.join(process.env.TEMP || '/tmp', 'ishema_uisteps_' + Date.now());
const chrome = spawn(chromePath, [
  '--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + userDir,
  '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--no-sandbox',
  '--remote-allow-origins=*', '--disable-extensions', '--mute-audio',
  '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling',
  '--window-size=1280,900', 'about:blank'
], { stdio: 'ignore' });

let ws = null, msgId = 0;
const pending = new Map();
function send(method, params = {}) {
  const id = ++msgId;
  return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitForEndpoint() {
  for (let i = 0; i < 300; i++) { try { const r = await fetch(`http://127.0.0.1:${port}/json/version`); if (r.ok) return; } catch {} await sleep(200); }
  throw new Error('Chrome endpoint not reachable');
}

const MOODS = ['nezerewe', 'ituje', 'imbaraga', 'nitonze', 'mbabaye'];
const screen = (s) => `window.__gapeti.ui.${s}()`;

const JOBS = [];
for (const look of ['ijoro', 'umucyo']) {
  for (const lang of ['rw', 'en']) {
    JOBS.push({ name: `home-${look}-${lang}-540x960`, w: 540, h: 960, scale: 2, wait: 900,
      url: base + `?appearance=${look}&lang=${lang}`, eval: "window.__gapeti.ui.showScreen('menu-main')" });
  }
  JOBS.push({ name: `library-${look}-rw-540x960`, w: 540, h: 960, scale: 2, wait: 1200,
    url: base + `?appearance=${look}&lang=rw`, eval: screen('goLibrary') });
}
JOBS.push({ name: 'home-ijoro-rw-1280x720', w: 1280, h: 720, scale: 1, wait: 900,
  url: base + '?appearance=ijoro&lang=rw', eval: "window.__gapeti.ui.showScreen('menu-main')" });
for (const m of MOODS) {
  JOBS.push({ name: `home-mood-${m}-540x960`, w: 540, h: 960, scale: 2, wait: 900,
    url: base + `?appearance=ijoro&lang=rw&mood=${m}`, eval: "window.__gapeti.ui.showScreen('menu-main')" });
}
JOBS.push({ name: 'board-ijoro-rw-540x960', w: 540, h: 960, scale: 2, wait: 6500,
  url: base + '?autoplay=1&song=0&diff=normal&appearance=ijoro&lang=rw' });
JOBS.push({ name: 'board-umucyo-rw-540x960', w: 540, h: 960, scale: 2, wait: 6500,
  url: base + '?autoplay=1&song=0&diff=normal&appearance=umucyo&lang=rw' });

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  await waitForEndpoint();
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const page = targets.find((t) => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id); pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error))); else resolve(msg.result);
    }
  };
  await send('Page.enable');
  await send('Runtime.enable');

  let n = 0;
  for (const job of JOBS) {
    await send('Emulation.setDeviceMetricsOverride', { width: job.w, height: job.h, deviceScaleFactor: job.scale, mobile: job.w < 800 });
    await send('Page.navigate', { url: job.url });
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      try { const r = await send('Runtime.evaluate', { expression: '!!window.__gapetiReady', returnByValue: true }); if (r.result && r.result.value) break; } catch {}
      await sleep(150);
    }
    await sleep(job.wait);
    if (job.eval) { await send('Runtime.evaluate', { expression: job.eval, returnByValue: true }); await sleep(600); }
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    const file = path.join(OUT, job.name + '.png');
    fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
    n++;
    console.log('wrote', path.relative(ROOT, file));
  }
  console.log(`\n${n} screenshots written to screenshots/ui-steps/`);
}

main().catch((e) => { console.error('ui-steps shots error:', e.message); process.exitCode = 3; })
  .finally(() => {
    try { ws && ws.close(); } catch {}
    try { chrome.kill(); } catch {}
    setTimeout(() => { try { fs.rmSync(userDir, { recursive: true, force: true }); } catch {} process.exit(process.exitCode || 0); }, 300);
  });
