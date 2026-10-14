// Store/marketing screenshots via the Chrome DevTools Protocol.
// Requires the app to be served (default http://127.0.0.1:8000/index.html).
// Usage: node tools/screenshots.mjs [baseUrl]
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'screenshots');
const base = process.argv[2] || 'http://127.0.0.1:8000/index.html';

const CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium-browser',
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

const port = 9800 + Math.floor(Math.random() * 150);
const userDir = path.join(process.env.TEMP || '/tmp', 'injyana_shots_' + Date.now());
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
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForEndpoint() {
  for (let i = 0; i < 300; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/json/version`); if (r.ok) return; } catch {}
    await sleep(200);
  }
  throw new Error('Chrome endpoint not reachable');
}

const JOBS = [
  { name: 'game-1080x1920',      w: 540,  h: 960, scale: 2, wait: 6500,
    url: base + '?autoplay=1&song=0&diff=normal&theme=rwanda&lang=rw' },
  { name: 'main-1080x1920',      w: 540,  h: 960, scale: 2, wait: 900, url: base + '?theme=rwanda&lang=rw',
    eval: "window.__gapeti.ui.showScreen('menu-main')" },
  { name: 'library-1080x1920',   w: 540,  h: 960, scale: 2, wait: 1200, url: base + '?theme=rwanda&lang=rw',
    eval: "window.__gapeti.ui.goLibrary()" },
  { name: 'shop-1080x1920',      w: 540,  h: 960, scale: 2, wait: 900, url: base + '?theme=rwanda&lang=rw',
    eval: "window.__gapeti.ui.goShop()" },
  { name: 'artist-1080x1920',    w: 540,  h: 960, scale: 2, wait: 900, url: base + '?theme=rwanda&lang=rw',
    eval: "window.__gapeti.ui.goArtist()" },
  { name: 'leaderboard-1080x1920', w: 540, h: 960, scale: 2, wait: 900, url: base + '?theme=rwanda&lang=rw',
    eval: "window.__gapeti.ui.goLeaderboard()" },
  { name: 'main-en-neon-1080x1920', w: 540, h: 960, scale: 2, wait: 900, url: base + '?theme=neon&lang=en',
    eval: "window.__gapeti.ui.showScreen('menu-main')" },
  { name: 'desktop-main-1280x720', w: 1280, h: 720, scale: 1, wait: 900, url: base + '?theme=rwanda&lang=rw',
    eval: "window.__gapeti.ui.showScreen('menu-main')" }
];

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
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    }
  };
  await send('Page.enable');
  await send('Runtime.enable');

  for (const job of JOBS) {
    await send('Emulation.setDeviceMetricsOverride', {
      width: job.w, height: job.h, deviceScaleFactor: job.scale, mobile: job.w < 800
    });
    await send('Page.navigate', { url: job.url });
    // wait for app readiness
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      try {
        const r = await send('Runtime.evaluate', { expression: '!!window.__gapetiReady', returnByValue: true });
        if (r.result && r.result.value) break;
      } catch {}
      await sleep(150);
    }
    await sleep(job.wait);
    if (job.eval) {
      await send('Runtime.evaluate', { expression: job.eval, returnByValue: true });
      await sleep(600);
    }
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    const buf = Buffer.from(shot.data, 'base64');
    const file = path.join(OUT, job.name + '.png');
    fs.writeFileSync(file, buf);
    console.log('wrote', path.relative(ROOT, file), buf.length, 'bytes');
  }
}

main().catch((e) => { console.error('Screenshots error:', e.message); })
  .finally(() => {
    try { ws && ws.close(); } catch {}
    try { chrome.kill(); } catch {}
    setTimeout(() => { try { fs.rmSync(userDir, { recursive: true, force: true }); } catch {} process.exit(0); }, 300);
  });
