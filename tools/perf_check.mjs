// FPS check under 4x CPU throttling (target: >= 45 FPS).
// Usage: node tools/perf_check.mjs [baseUrl]
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const base = process.argv[2] || 'http://127.0.0.1:8000/index.html';
const CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
];
function findChrome() {
  for (const c of CANDIDATES) { try { if (fs.existsSync(c)) return c; } catch {} }
  try { return execSync('where chrome 2>NUL', { shell: true }).toString().split(/\r?\n/)[0].trim() || null; } catch { return null; }
}
const chromePath = findChrome();
if (!chromePath) { console.error('No Chrome found'); process.exit(2); }

const port = 9950 + Math.floor(Math.random() * 40);
const userDir = path.join(process.env.TEMP || '/tmp', 'ishema_perf_' + Date.now());
const chrome = spawn(chromePath, [
  '--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + userDir,
  '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--no-sandbox',
  '--remote-allow-origins=*', '--mute-audio', '--autoplay-policy=no-user-gesture-required',
  '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding', '--disable-features=CalculateNativeWinOcclusion',
  '--window-size=360,800', 'about:blank'
], { stdio: 'ignore' });

let ws = null, msgId = 0; const pending = new Map();
const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++msgId; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  for (let i = 0; i < 300; i++) { try { const r = await fetch(`http://127.0.0.1:${port}/json/version`); if (r.ok) break; } catch {} await sleep(200); }
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const page = targets.find((t) => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); } };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 1, mobile: true });
  await send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await send('Page.navigate', { url: base + '?autoplay=1&song=0&diff=expert&theme=neon' });
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    try { const r = await send('Runtime.evaluate', { expression: '!!window.__ishemaReady', returnByValue: true }); if (r.result && r.result.value) break; } catch {}
    await sleep(150);
  }
  await sleep(4000); // let the song get into play phase
  const r = await send('Runtime.evaluate', {
    expression: `new Promise((res)=>{let n=0;const t0=performance.now();let done=false;function finish(){if(done)return;done=true;const e=performance.now()-t0;res({fps:+(n/(e/1000)).toFixed(1),frames:n,ms:+e.toFixed(0)});}function f(){n++;if(performance.now()-t0<4000&&!done)requestAnimationFrame(f);else finish();}requestAnimationFrame(f);setTimeout(finish,6000);})`,
    awaitPromise: true, returnByValue: true
  });
  const out = r.result.value;
  console.log('=== PERF CHECK (4x CPU throttle) ===');
  console.log(JSON.stringify(out, null, 2));
  console.log('Target >= 45 FPS:', out.fps >= 45 ? 'PASS' : 'BELOW TARGET');
}
main().catch((e) => console.error('perf error:', e.message)).finally(() => { try { ws && ws.close(); } catch {} try { chrome.kill(); } catch {} setTimeout(() => { try { fs.rmSync(userDir, { recursive: true, force: true }); } catch {} process.exit(0); }, 300); });
