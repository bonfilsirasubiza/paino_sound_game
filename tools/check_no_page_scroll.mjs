import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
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

const port = parseInt(process.env.SCROLL_PORT || '9646', 10);
const userDir = path.join(process.env.TEMP || '/tmp', 'ishema_scroll_' + Date.now());
const chrome = spawn(chromePath, [
  '--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + userDir,
  '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--no-sandbox',
  '--remote-allow-origins=*', '--disable-extensions', '--mute-audio',
  '--disable-background-timer-throttling', '--window-size=1280,900', 'about:blank'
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

const SIZES = [
  { w: 360, h: 640 }, { w: 360, h: 800 }, { w: 412, h: 915 }, { w: 768, h: 1024 }, { w: 1280, h: 720 }
];
const STATES = [
  ['home', 'window.__ishema.ui.goMain()'],
  ['library', 'window.__ishema.ui.goLibrary()'],
  ['import', 'window.__ishema.ui.goImport()'],
  ['settings', 'window.__ishema.ui.goSettings()'],
  ['calibration', 'window.__ishema.ui.goCalibration()'],
  ['how-to-play', 'window.__ishema.ui.goHowToPlay()'],
  ['shop', 'window.__ishema.ui.goShop()'],
  ['roadmap', 'window.__ishema.ui.goRoadmap()'],
  ['leaderboard', 'window.__ishema.ui.goLeaderboard()'],
  ['artist', 'window.__ishema.ui.goArtist()'],
  ['team', 'window.__ishema.ui.goTeam()'],
  ['privacy', 'window.__ishema.ui.goPrivacy()'],
  ['achievements', 'window.__ishema.ui.goAchievements()'],
  ['daily', 'window.__ishema.ui.goDailyReward()'],
  ['stats', 'window.__ishema.ui.goStats()']
];
const EXPR = `(() => {
  const doc = document.documentElement;
  const body = document.body;
  const active = document.querySelector('.screen.active');
  const content = active && active.firstElementChild;
  const bar = document.querySelector('.app-topbar');
  const nav = document.querySelector('.app-bottomnav');
  return JSON.stringify({
    innerH: window.innerHeight,
    docH: doc.scrollHeight,
    bodyH: body.scrollHeight,
    activeH: active ? Math.ceil(active.getBoundingClientRect().height) : -1,
    activeId: active ? active.id : '',
    barOn: document.body.dataset.shell === 'on',
    barBottom: bar ? Math.ceil(bar.getBoundingClientRect().bottom) : -1,
    navTop: nav && !nav.hidden ? Math.floor(nav.getBoundingClientRect().top) : Number.MAX_SAFE_INTEGER,
    contentTop: content ? Math.floor(content.getBoundingClientRect().top) : -1,
    contentBottom: content ? Math.ceil(content.getBoundingClientRect().bottom) : -1
  });
})()`;

async function main() {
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

  let bad = 0;
  for (const s of SIZES) {
    await send('Emulation.setDeviceMetricsOverride', { width: s.w, height: s.h, deviceScaleFactor: 1, mobile: s.w < 800 });
    await send('Page.navigate', { url: base });
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      try { const r = await send('Runtime.evaluate', { expression: '!!window.__ishemaReady', returnByValue: true }); if (r.result && r.result.value) break; } catch {}
      await sleep(150);
    }
    const failures = [];
    for (const [name, nav] of STATES) {
      await send('Runtime.evaluate', { expression: nav, returnByValue: true });
      for (let i = 0; i < 20; i++) {
        const ready = await send('Runtime.evaluate', { expression: "!!(document.querySelector('.screen.active') && document.querySelector('.screen.active').firstElementChild)", returnByValue: true });
        if (ready.result && ready.result.value) break;
        await sleep(100);
      }
      const r = await send('Runtime.evaluate', { expression: EXPR, returnByValue: true });
      const info = JSON.parse(r.result.value);
      const overflow = Math.max(info.docH, info.bodyH, info.activeH) - info.innerH;
      if (overflow > 1) failures.push(`${name}:${overflow}px(doc=${info.docH},body=${info.bodyH},active=${info.activeH})`);
      if (info.barOn && (info.contentTop < info.barBottom - 1 || info.contentBottom > info.navTop + 1)) {
        failures.push(`${name}:overlap(top=${info.contentTop}/${info.barBottom},bottom=${info.contentBottom}/${info.navTop})`);
      }
    }
    const ok = failures.length === 0;
    if (!ok) bad++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${String(s.w + 'x' + s.h).padEnd(9)} states=${STATES.length}${ok ? '' : ' ' + failures.join(' ')}`);
  }
  console.log(bad ? `\nNO-PAGE-SCROLL FAILED at ${bad} size(s).` : '\nNO-PAGE-SCROLL OK at all sizes.');
  process.exitCode = bad ? 1 : 0;
}

main().catch((e) => { console.error('no-page-scroll error:', e.message); process.exitCode = 3; })
  .finally(() => {
    try { ws && ws.close(); } catch {}
    try { chrome.kill(); } catch {}
    setTimeout(() => { try { fs.rmSync(userDir, { recursive: true, force: true }); } catch {} process.exit(process.exitCode || 0); }, 300);
  });
