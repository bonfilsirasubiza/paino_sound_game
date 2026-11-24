import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const OUT = path.resolve(ROOT, arg('out', 'screenshots/all-before'));
const base = arg('url', 'http://127.0.0.1:8000/index.html');
const only = arg('only', '').split(',').filter(Boolean);
const sizes = [
  { name: '360x640', w: 360, h: 640 },
  { name: '360x800', w: 360, h: 800 },
  { name: '412x915', w: 412, h: 915 },
  { name: '768x1024', w: 768, h: 1024 },
  { name: '1280x720', w: 1280, h: 720 }
];

const U = 'window.__ishema.ui';
const inject = (title, body) => `(async()=>{const g=window.__ishema;const s=document.getElementById('sheet');s.innerHTML='<div class="sheet"><h2>'+${JSON.stringify(title)}+'</h2><p>'+${JSON.stringify(body)}+'</p><button class="btn primary">OK</button></div>';s.classList.add('active');return 'placeholder'})()`;

const STATES = [
  { id: 'splash', eval: `(async()=>{document.body.classList.remove('app-ready');const b=document.getElementById('boot');b.style.display='flex';return 'splash'})()` },
  { id: 'first-launch', eval: `(async()=>{document.body.classList.add('first-visit','app-ready');document.getElementById('boot').style.display='none';${U}.goMain();return 'first'})()` },
  { id: 'mood-checkin', eval: `(async()=>{${U}.goMain();${U}.goMoodSheet();return 'mood'})()` },
  { id: 'home', eval: `${U}.goMain()` },
  { id: 'more-sheet', eval: `(async()=>{${U}.goMain();${U}.goMoreSheet();return 'more'})()` },
  { id: 'library', eval: `${U}.goLibrary()` },
  { id: 'song-info-sheet', eval: inject('Song info', 'Song details, best score and preview.') },
  { id: 'difficulty-sheet', eval: inject('Difficulty', 'Byoroshye / Hagati / Bikomeye / Inzobere.') },
  { id: 'unlock-sheet', eval: inject('Unlock', 'Coin price and unlock celebration.') },
  { id: 'playing-board', eval: `(async()=>{const g=window.__ishema;await g.audio.unlock();const s=g.library.demoSongs()[0];const c=await g.library.getSongCharts(s);const b=g.audio.getDemoBuffer(0);g.render.setLanes(4);g.game.initGame({});g.audio._setSongTimeOverride(-3);g.game.startSong(s,'normal',c.normal,g.getSettings(),{autoplay:true,buffer:b});g.ui.goHud();document.getElementById('boot').style.display='none';const st=g.game.getState();g.audio._setSongTimeOverride(st.duration*0.1512);return st.chart.notes.length})()` },
  { id: 'countdown', eval: `(async()=>{const g=window.__ishema;await g.audio.unlock();const s=g.library.demoSongs()[0];const c=await g.library.getSongCharts(s);const b=g.audio.getDemoBuffer(0);g.game.initGame({});g.audio._setSongTimeOverride(-2.8);g.game.startSong(s,'normal',c.normal,g.getSettings(),{autoplay:true,buffer:b});const st=g.game.getState();st.phase='countdown';st.countdownValue=3;g.ui.goHud();return 'countdown'})()` },
  { id: 'pause', eval: `(async()=>{const g=window.__ishema;await g.audio.unlock();const s=g.library.demoSongs()[0];const c=await g.library.getSongCharts(s);const b=g.audio.getDemoBuffer(0);g.game.initGame({});g.game.startSong(s,'normal',c.normal,g.getSettings(),{autoplay:true,buffer:b});g.game.getState().phase='paused';g.ui.goPause();return 'pause'})()` },
  { id: 'revive', eval: inject('Revive', '5 second ring, mascot encouragement and Continue.') },
  { id: 'results', eval: `(async()=>{const g=window.__ishema;const r={song:{title:'Ingoma Yacu'},difficulty:'normal',grade:'S',stars:5,score:1840,accuracy:96.4,maxCombo:15,perfect:12,good:2,miss:0,lives:3,livesMax:3,gameMode:'lives'};g.ui.showResults(r,{isBest:true,coinsEarned:120,hasPlaylist:true});g.ui.goResults();return 'results'})()` },
  { id: 'settings', eval: `${U}.goSettings()` },
  { id: 'settings-sound', eval: `${U}.goSettings()` },
  { id: 'settings-gameplay', eval: `${U}.goSettings()` },
  { id: 'settings-appearance', eval: `${U}.goSettings()` },
  { id: 'settings-language', eval: `${U}.goSettings()` },
  { id: 'settings-data', eval: `${U}.goSettings()` },
  { id: 'settings-about', eval: `${U}.goSettings()` },
  { id: 'shop', eval: `${U}.goShop()` },
  { id: 'daily-reward', eval: inject('Daily Reward', 'Calendar, streak flame and claim animation.') },
  { id: 'lucky-wheel', eval: inject('Lucky Wheel', 'Spin physics and tick sound.') },
  { id: 'leaderboard', eval: `${U}.goLeaderboard()` },
  { id: 'achievements', eval: inject('Achievements', 'Progress rings and unlock animation.') },
  { id: 'stats', eval: inject('Stats', 'Canvas charts and progress summary.') },
  { id: 'skins', eval: inject('Skins', 'Live preview on a mini board.') },
  { id: 'events', eval: inject('Events', 'Token progress and rewards.') },
  { id: 'partner', eval: `${U}.goArtist()` },
  { id: 'roadmap', eval: `${U}.goRoadmap()` },
  { id: 'how-to-play', eval: `${U}.goHowToPlay()` },
  { id: 'tutorial', eval: inject('Tutorial', 'Guided first song with the mascot.') },
  { id: 'calibration', eval: `${U}.goCalibration()` },
  { id: 'import', eval: `${U}.goImport()` },
  { id: 'chart-editor', eval: `(async()=>{const g=window.__ishema;g.ui.openEditor(g.library.demoSongs()[0]);return 'editor'})()` },
  { id: 'credits', eval: `${U}.goCreditsSheet()` },
  { id: 'privacy', eval: `${U}.goPrivacy()` },
  { id: 'error', eval: inject('Error', 'Something went wrong. Retry.') },
  { id: 'offline', eval: inject('Offline', 'You are offline. ISHEMA works offline after first load.') },
  { id: 'empty', eval: inject('Empty', 'Nothing here yet. The mascot can help you start.') }
];

const CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe'
];
function findChrome() {
  for (const c of CANDIDATES) { try { if (fs.existsSync(c)) return c; } catch {} }
  try {
    const out = execSync('where chrome 2>NUL', { shell: true }).toString().split(/\r?\n/)[0].trim();
    if (out) return out;
  } catch {}
  return null;
}

const chromePath = findChrome();
if (!chromePath) { console.error('No Chrome/Edge found'); process.exit(2); }
const port = 9500 + Math.floor(Math.random() * 400);
const userDir = path.join(process.env.TEMP || '/tmp', 'ishema_all_' + Date.now());
const chrome = spawn(chromePath, [
  '--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + userDir,
  '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--no-sandbox',
  '--remote-allow-origins=*', '--disable-extensions', '--mute-audio',
  '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding', '--hide-scrollbars', '--window-size=1280,900', 'about:blank'
], { stdio: 'ignore' });

let ws = null;
let msgId = 0;
const pending = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function send(method, params = {}) {
  const id = ++msgId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function waitEndpoint() {
  for (let i = 0; i < 300; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/json/version`); if (r.ok) return; } catch {}
    await sleep(200);
  }
  throw new Error('Chrome endpoint not reachable');
}
async function evaluate(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
  return r.result && r.result.value;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  await waitEndpoint();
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

  const chosen = only.length ? STATES.filter((s) => only.includes(s.id)) : STATES;
  for (const size of sizes) {
    const dir = path.join(OUT, size.name);
    fs.mkdirSync(dir, { recursive: true });
    for (const state of chosen) {
      await send('Emulation.setDeviceMetricsOverride', { width: size.w, height: size.h, deviceScaleFactor: 1, mobile: size.w < 800 });
      await send('Page.navigate', { url: base });
      const deadline = Date.now() + 15000;
      while (Date.now() < deadline) {
        try { if (await evaluate('!!window.__ishemaReady')) break; } catch {}
        await sleep(120);
      }
      await sleep(250);
      try { await evaluate(state.eval); } catch (e) { console.error(state.id, size.name, e.message); }
      await sleep(350);
      const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false });
      fs.writeFileSync(path.join(dir, state.id + '.png'), Buffer.from(shot.data, 'base64'));
    }
    console.log('captured', size.name, chosen.length, 'states');
  }
}

main().catch((e) => { console.error('capture_all error:', e.message); process.exitCode = 1; })
  .finally(() => {
    try { ws && ws.close(); } catch {}
    try { chrome.kill(); } catch {}
    setTimeout(() => { try { fs.rmSync(userDir, { recursive: true, force: true }); } catch {} }, 300);
  });
