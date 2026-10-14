// Zero-dependency headless Chrome test harness using the DevTools Protocol.
// Usage: node tools/headless_test.mjs [url] [--eval "<js expression>"] [--wait ms]
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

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
  for (const c of CANDIDATES) {
    try { if (fs.existsSync(c)) return c; } catch {}
  }
  try {
    const out = execSync('where chrome 2>NUL || which google-chrome', { shell: true }).toString().split(/\r?\n/)[0].trim();
    if (out) return out;
  } catch {}
  return null;
}

const args = process.argv.slice(2);
const url = args.find((a) => !a.startsWith('--')) || 'http://127.0.0.1:8000/index.html';
function getArg(name, def) {
  const i = args.indexOf('--' + name);
  if (i >= 0 && args[i + 1]) return args[i + 1];
  return def;
}
const evalScript = getArg('eval', null);
const waitMs = parseInt(getArg('wait', '2500'), 10);
const port = parseInt(getArg('port', String(9400 + Math.floor(Math.random() * 500))), 10);

const chromePath = findChrome();
if (!chromePath) {
  console.error('No Chrome/Edge found. Skipping headless test.');
  process.exit(2);
}

const userDir = path.join(process.env.TEMP || '/tmp', 'gapeti_chrome_' + Date.now());
const chrome = spawn(chromePath, [
  '--headless=new',
  '--remote-debugging-port=' + port,
  '--user-data-dir=' + userDir,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-gpu',
  '--no-sandbox',
  '--remote-allow-origins=*',
  '--disable-extensions',
  '--mute-audio',
  '--autoplay-policy=no-user-gesture-required',
  '--disable-background-timer-throttling',
  '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding',
  '--disable-features=CalculateNativeWinOcclusion',
  '--window-size=1280,800',
  'about:blank'
], { stdio: 'ignore' });

const errors = [];
const logs = [];
let ws = null;
let msgId = 0;
const pending = new Map();

function send(method, params = {}) {
  const id = ++msgId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function waitForEndpoint() {
  for (let i = 0; i < 200; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) return await res.json();
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Chrome endpoint not reachable');
}

async function main() {
  await waitForEndpoint();
  let targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  let page = targets.find((t) => t.type === 'page');
  if (!page) throw new Error('No page target');
  ws = new WebSocket(page.webSocketDebuggerUrl);

  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });

  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
      return;
    }
    if (msg.method === 'Runtime.consoleAPICalled') {
      const type = msg.params.type;
      const text = msg.params.args.map((a) => a.value !== undefined ? a.value : (a.description || a.type)).join(' ');
      logs.push({ type, text });
      if (type === 'error') errors.push('console.error: ' + text);
      if (type === 'warning' && /error/i.test(text)) errors.push('console.warn: ' + text);
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      errors.push('exception: ' + (d.exception ? (d.exception.description || d.exception.value) : d.text));
    }
    if (msg.method === 'Log.entryAdded') {
      const e = msg.params.entry;
      if (e.level === 'error') errors.push('log.error: ' + e.text + (e.url ? ' @ ' + e.url : ''));
      logs.push({ type: 'log:' + e.level, text: e.text });
    }
  };

  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  await send('Page.navigate', { url });
  await new Promise((r) => setTimeout(r, Math.min(waitMs, 1500)));

  // Wait until the app signals readiness (or timeout).
  const deadline = Date.now() + Math.max(6000, waitMs);
  while (Date.now() < deadline) {
    try {
      const r = await send('Runtime.evaluate', { expression: 'typeof window.__gapeti', returnByValue: true });
      if (r.result && r.result.value === 'object') break;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  await new Promise((r) => setTimeout(r, 400));

  let evalResult = null;
  if (evalScript) {
    try {
      const r = await send('Runtime.evaluate', { expression: evalScript, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) {
        const d = r.exceptionDetails;
        evalResult = 'EVAL_EXCEPTION: ' + (d.exception ? (d.exception.description || d.exception.value) : d.text);
      } else {
        evalResult = r.result ? r.result.value : null;
      }
    } catch (e) {
      evalResult = 'EVAL_ERROR: ' + e.message;
    }
  }

  console.log('=== HEADLESS TEST REPORT ===');
  console.log('URL:', url);
  console.log('Errors:', errors.length);
  errors.forEach((e) => console.log('  [ERR] ' + e));
  if (evalResult !== null) {
    console.log('Eval result:');
    console.log(typeof evalResult === 'string' ? evalResult : JSON.stringify(evalResult, null, 2));
  }

  try { ws.close(); } catch {}
  try { chrome.kill(); } catch {}
  try { fs.rmSync(userDir, { recursive: true, force: true }); } catch {}
  process.exit(errors.length ? 1 : 0);
}

main().catch((e) => {
  console.error('Harness error:', e.message);
  try { chrome.kill(); } catch {}
  process.exit(3);
});
