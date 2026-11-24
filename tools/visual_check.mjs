// Visual verification helper: captures a 430x860 autoplay screenshot and
// compares it against a reference PNG by decoding both and measuring elements.
//
// Usage:
//   node tools/visual_check.mjs --measure-only screenshots/game.png
//   node tools/visual_check.mjs --out screenshots/current-430.png --setup-file tools/_setup.js
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe'
];
function findChrome() {
  for (const c of CANDIDATES) { try { if (fs.existsSync(c)) return c; } catch {} }
  try {
    const out = execSync('where chrome 2>NUL || which google-chrome', { shell: true }).toString().split(/\r?\n/)[0].trim();
    if (out) return out;
  } catch {}
  return null;
}

/* ---------------- PNG decode (8-bit, non-interlaced) ---------------- */
function paeth(a, b, c) {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}
export function decodePNG(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a png');
  let off = 8, w = 0, h = 0, ct = 0, bd = 0, interlace = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off); const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); bd = data[8]; ct = data[9]; interlace = data[12]; }
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (bd !== 8 || interlace !== 0) throw new Error('unsupported png (bitDepth=' + bd + ' interlace=' + interlace + ')');
  const bpp = ct === 6 ? 4 : ct === 2 ? 3 : ct === 4 ? 2 : 1;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * bpp;
  const out = new Uint8Array(h * stride);
  let pos = 0;
  for (let y = 0; y < h; y++) {
    const ft = raw[pos++];
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[y * stride + x - bpp] : 0;
      const b = y > 0 ? out[(y - 1) * stride + x] : 0;
      const c = (x >= bpp && y > 0) ? out[(y - 1) * stride + x - bpp] : 0;
      let v = raw[pos++];
      if (ft === 1) v += a; else if (ft === 2) v += b;
      else if (ft === 3) v += (a + b) >> 1; else if (ft === 4) v += paeth(a, b, c);
      out[y * stride + x] = v & 255;
    }
  }
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0, j = 0; i < w * h; i++, j += bpp) {
    if (bpp >= 3) { rgba[i * 4] = out[j]; rgba[i * 4 + 1] = out[j + 1]; rgba[i * 4 + 2] = out[j + 2]; }
    else { rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = out[j]; }
    rgba[i * 4 + 3] = bpp === 4 ? out[j + 3] : bpp === 2 ? out[j + 1] : 255;
  }
  return { w, h, rgba };
}

/* ---------------- element measurement ---------------- */
const CLR = {
  cyan:    (r, g, b) => b > 140 && g > 110 && r < 130 && b > r + 60 && g > r + 30,
  magenta: (r, g, b) => r > 150 && b > 120 && g < 130 && r > g + 70,
  green:   (r, g, b) => g > 130 && r < 130 && b < 130 && g > r + 50,
  orange:  (r, g, b) => r > 175 && g > 100 && g < 205 && b < 100 && r > b + 110,
  ygreen:  (r, g, b) => r > 150 && g > 150 && b < 120 && Math.abs(r - g) < 80,
  pink:    (r, g, b) => r > 180 && b > 80 && g < 160 && r > g + 70 && b > g + 20,
  tblue:   (r, g, b) => b > 165 && b > r + 60 && r < 150 && g < 190,
  tpink:   (r, g, b) => r > 165 && b > 85 && b < 230 && g < 150 && r > g + 80,
  white:   (r, g, b) => r > 195 && g > 195 && b > 195,
  gold:    (r, g, b) => r > 170 && g > 130 && b < 130 && r > b + 70,
  dark:    (r, g, b) => r < 30 && g < 30 && b < 40
};
function bbox(img, x0, y0, x1, y1, pred) {
  const { w, rgba } = img; let minx = 1e9, miny = 1e9, maxx = -1, maxy = -1, count = 0;
  x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(w, x1 | 0); y1 = Math.min(img.h, y1 | 0);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * w + x) * 4;
    if (pred(rgba[i], rgba[i + 1], rgba[i + 2])) {
      count++; if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y;
    }
  }
  return count ? { x: minx, y: miny, w: maxx - minx + 1, h: maxy - miny + 1, count } : null;
}
function px(img, x, y) { const i = (y * img.w + x) * 4; return [img.rgba[i], img.rgba[i + 1], img.rgba[i + 2]]; }
function components(img, x0, y0, x1, y1, pred, minArea) {
  const { w } = img; const N = img.w * img.h; const seen = new Uint8Array(N); const out = [];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = y * w + x; if (seen[i]) continue;
    if (!pred(...px(img, x, y))) { seen[i] = 1; continue; }
    let minx = x, maxx = x, miny = y, maxy = y, area = 0; const stack = [i]; seen[i] = 1;
    while (stack.length) {
      const j = stack.pop(); const jx = j % w, jy = (j / w) | 0; area++;
      if (jx < minx) minx = jx; if (jx > maxx) maxx = jx; if (jy < miny) miny = jy; if (jy > maxy) maxy = jy;
      for (const k of [j - 1, j + 1, j - w, j + w]) {
        if (k < 0 || k >= N || seen[k]) continue;
        const kx = k % w;
        if (kx < x0 || kx >= x1 || (k / w | 0) < y0 || (k / w | 0) >= y1) continue;
        if (Math.abs(kx - jx) > 1) continue;
        seen[k] = 1; if (pred(...px(img, kx, (k / w) | 0))) stack.push(k);
      }
    }
    if (area >= minArea) out.push({ x: minx, y: miny, w: maxx - minx + 1, h: maxy - miny + 1, area });
  }
  return out;
}
function avg(img, x0, y0, x1, y1) {
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const p = px(img, x, y); r += p[0]; g += p[1]; b += p[2]; n++; }
  return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
}
function rowClusters(img, x0, x1, y0, y1, pred, minPix = 1) {
  const rows = [];
  for (let y = y0; y < y1; y++) {
    let c = 0; for (let x = x0; x < x1; x++) { const p = px(img, x, y); if (pred(...p)) c++; }
    if (c >= minPix) rows.push(y);
  }
  const groups = [];
  for (const y of rows) {
    const last = groups[groups.length - 1];
    if (last && y - last.y1 <= 2) last.y1 = y; else groups.push({ y0: y, y1: y });
  }
  return groups;
}
function colClusters(img, y0, y1, x0, x1, pred, minPix = 1) {
  const cols = [];
  for (let x = x0; x < x1; x++) {
    let c = 0; for (let y = y0; y < y1; y++) { const p = px(img, x, y); if (pred(...p)) c++; }
    if (c >= minPix) cols.push(x);
  }
  const groups = [];
  for (const x of cols) {
    const last = groups[groups.length - 1];
    if (last && x - last.x1 <= 2) last.x1 = x; else groups.push({ x0: x, x1: x });
  }
  return groups;
}
export function measure(img) {
  const m = {};
  m.size = [img.w, img.h];

  // progress bar (top)
  let fill = 0; while (fill < img.w && CLR.cyan(...px(img, fill, 2))) fill++;
  let barH = 0; for (let y = 0; y < 15; y++) {
    let c = 0; for (let x = 0; x < 120; x++) if (CLR.cyan(...px(img, x, y))) c++;
    if (c > 40) barH++; else break;
  }
  m.progress = { fillW: fill, height: barH, color: px(img, Math.max(1, Math.min(fill - 1, img.w - 1)), 2) };

  // frame edges + hit line
  const row = [];
  for (let y = 720; y < 780; y++) {
    let c = 0; for (let x = 25; x < 406; x++) if (CLR.cyan(...px(img, x, y))) c++;
    row.push([y, c]);
  }
  const best = row.reduce((a, b) => (b[1] > a[1] ? b : a));
  m.hitLine = { y: best[0], cyanPx: best[1] };
  let frameLeft = null, frameRight = null;
  for (let x = 18; x < 48; x++) { let c = 0; for (let y = 320; y < 680; y++) if (CLR.cyan(...px(img, x, y))) c++; if (c > 300) { frameLeft = x; break; } }
  for (let x = 412; x >= 380; x--) { let c = 0; for (let y = 320; y < 680; y++) if (CLR.cyan(...px(img, x, y))) c++; if (c > 300) { frameRight = x; break; } }
  m.frame = { left: frameLeft, right: frameRight, hitLine: m.hitLine.y };

  // black strip
  m.blackStrip = { y740: avg(img, 5, 742, 30, 746), y800: avg(img, 100, 795, 300, 805), y850: avg(img, 100, 845, 300, 855) };

  // HUD text clusters (left side)
  m.hudTitle = bbox(img, 10, 20, 160, 38, CLR.white);
  const muted = (r, g, b) => r > 110 && g > 110 && b > 110 && (Math.max(r, g, b) - Math.min(r, g, b)) < 60;
  m.hudArtist = bbox(img, 10, 38, 160, 56, muted);
  m.autoplay = bbox(img, 10, 60, 160, 88, (r, g, b) => b >= 180 && g >= 160 && r < 130);
  m.hearts = bbox(img, 5, 78, 125, 112, CLR.pink);

  // score + multiplier (strict white core to ignore bloom)
  m.score = bbox(img, 150, 28, 280, 58, (r, g, b) => r > 235 && g > 235 && b > 235);
  m.multiplier = bbox(img, 195, 58, 238, 86, CLR.white);

  // judgement (neutral metallic text)
  const neutral = (r, g, b) => (r + g + b) > 300 && (Math.max(r, g, b) - Math.min(r, g, b)) < 70;
  m.perfect = bbox(img, 125, 100, 335, 180, neutral);
  m.starburst = bbox(img, 125, 100, 335, 180, CLR.gold);

  // combo
  m.combo = bbox(img, 0, 250, 430, 315, (r, g, b) => r > 200 && g > 120 && b < 90);

  // ROCK meter + label
  m.rockBar = bbox(img, 372, 225, 412, 600, CLR.green);
  m.rockLabel = bbox(img, 360, 205, 425, 242, muted);
  if (m.rockBar) {
    const fh = m.rockBar.h; m.rockBar.fillMath = { barTop: 240, barBottom: 585, greenTop: m.rockBar.y, greenBottom: m.rockBar.y + m.rockBar.h - 1, frac: +(fh / (585 - 240)).toFixed(3) };
  }

  // STAR pill
  m.starFill = bbox(img, 315, 612, 390, 642, CLR.ygreen);
  m.starLabel = bbox(img, 330, 615, 380, 640, CLR.white);
  m.starPill = m.starFill ? { x: 322, y: 619, w: 60, h: 16 } : null;

  // tiles: bright saturated row runs in the first lane
  const bright = (r, g, b) => Math.max(r, g, b) > 110 && (Math.max(r, g, b) - Math.min(r, g, b)) > 24;
  const laneRows = [];
  for (let y = 20; y < 750; y++) {
    let c = 0; for (let x = 25; x < 120; x++) if (bright(...px(img, x, y))) c++;
    if (c > 50) laneRows.push(y);
  }
  const groups = [];
  for (const y of laneRows) {
    const last = groups[groups.length - 1];
    if (last && y - last.y1 <= 4) last.y1 = y; else groups.push({ y0: y, y1: y });
  }
  m.tilesLeftLane = groups.filter((g) => g.y1 - g.y0 + 1 >= 40).map((g) => {
    let x0 = null, x1 = null;
    for (let x = 25; x < 122; x++) {
      let c = 0; for (let y = g.y0; y <= g.y1; y++) if (bright(...px(img, x, y))) c++;
      if (c >= (g.y1 - g.y0 + 1) * 0.4) { if (x0 === null) x0 = x; x1 = x; }
    }
    return { top: g.y0, bottom: g.y1, h: g.y1 - g.y0 + 1, x: x0, w: x1 != null ? x1 - x0 + 1 : null };
  });
  const tblue = bbox(img, 25, 60, 120, 750, CLR.tblue);
  const tpink = bbox(img, 25, 60, 120, 750, CLR.tpink);
  m.tileColors = { blue: tblue, pink: tpink, topPx: tblue ? px(img, tblue.x + 3, tblue.y + 3) : null, midPx: tpink ? px(img, tpink.x + 3, tpink.y + 3) : null };

  // grid colours present in the play area
  m.grid = {
    magenta: bbox(img, 40, 170, 390, 540, CLR.magenta)?.count || 0,
    cyan: bbox(img, 40, 170, 390, 540, CLR.cyan)?.count || 0
  };
  return m;
}

/* ---------------- compare ---------------- */
function d(a, b) { return (a == null || b == null) ? null : Math.round((b - a) * 10) / 10; }
export function compare(ref, cur) {
  const out = [];
  const add = (name, r, c, tol, unit = 'px') => {
    let diff;
    if (typeof r === 'number' && typeof c === 'number') diff = d(r, c);
    else if (r && c) diff = Math.max(Math.abs(d(r.x, c.x) || 0), Math.abs(d(r.y, c.y) || 0), Math.abs(d(r.w, c.w) || 0), Math.abs(d(r.h, c.h) || 0));
    else diff = null;
    const status = diff === null ? 'MISSING' : diff <= tol ? 'OK' : 'DIFF';
    out.push({ name, ref: r, cur: c, diff, status, unit });
  };
  add('progress fillW', ref.progress.fillW, cur.progress.fillW, 4);
  add('progress height', ref.progress.height, cur.progress.height, 1);
  add('frame.left', ref.frame.left, cur.frame.left, 2);
  add('frame.right', ref.frame.right, cur.frame.right, 2);
  add('hitLine.y', ref.hitLine.y, cur.hitLine.y, 2);
  add('hud title', ref.hudTitle, cur.hudTitle, 4);
  add('hud artist', ref.hudArtist, cur.hudArtist, 4);
  add('autoplay', ref.autoplay, cur.autoplay, 3);
  add('hearts', ref.hearts, cur.hearts, 3);
  add('score', ref.score, cur.score, 3);
  add('multiplier', ref.multiplier, cur.multiplier, 3);
  add('perfect text', ref.perfect, cur.perfect, 6);
  add('combo', ref.combo, cur.combo, 4);
  add('rock bar', ref.rockBar, cur.rockBar, 4);
  add('rock label', ref.rockLabel, cur.rockLabel, 3);
  add('star fill', ref.starFill, cur.starFill, 3);
  add('star label', ref.starLabel, cur.starLabel, 2);
  const rt = ref.tilesLeftLane, ct = cur.tilesLeftLane;
  add('tile count(left)', 1, ct.length, 0, '');
  add('tile0 top', rt[0]?.top, ct[0]?.top, 4);
  add('tile0 h', rt[0]?.h, ct[0]?.h, 4);
  add('tile0 x', rt[0]?.x, ct[0]?.x, 3);
  add('tile0 w', rt[0]?.w, ct[0]?.w, 3);
  add('black@800 brightness', ref.blackStrip.y800.reduce((a, b) => a + b, 0), cur.blackStrip.y800.reduce((a, b) => a + b, 0), 30, 'sum');
  return out;
}

/* ---------------- chrome capture ---------------- */
async function capture({ url, out, setupFile, waitMs }) {
  const chromePath = findChrome();
  if (!chromePath) throw new Error('no chrome');
  const port = 9600 + Math.floor(Math.random() * 300);
  const userDir = path.join(process.env.TEMP || '/tmp', 'ishema_vis_' + Date.now());
  const chrome = spawn(chromePath, [
    '--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + userDir,
    '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--no-sandbox',
    '--remote-allow-origins=*', '--disable-extensions', '--mute-audio',
    '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-features=CalculateNativeWinOcclusion', '--window-size=430,860', 'about:blank'
  ], { stdio: 'ignore' });

  let ws, msgId = 0; const pending = new Map(); const errors = [];
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++msgId; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params }));
  });
  try {
    let info = null;
    for (let i = 0; i < 200; i++) {
      try { const r = await fetch(`http://127.0.0.1:${port}/json/version`); if (r.ok) { info = await r.json(); break; } } catch {}
      await new Promise((r) => setTimeout(r, 200));
    }
    if (!info) throw new Error('chrome endpoint unreachable');
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const page = targets.find((t) => t.type === 'page');
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); msg.error ? p.reject(new Error(JSON.stringify(msg.error))) : p.resolve(msg.result); return; }
      if (msg.method === 'Runtime.exceptionThrown') { const dd = msg.params.exceptionDetails; errors.push('exception: ' + (dd.exception ? (dd.exception.description || dd.exception.value) : dd.text)); }
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push('console.error: ' + msg.params.args.map((a) => a.value ?? a.description ?? a.type).join(' '));
    };
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 430, height: 860, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url });
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      const r = await send('Runtime.evaluate', { expression: "typeof window.__ishema === 'object' && document.body.classList.contains('app-ready')", returnByValue: true });
      if (r.result && r.result.value === true) break;
      await new Promise((r2) => setTimeout(r2, 150));
    }
    let setupResult = null;
    if (setupFile) {
      const expr = fs.readFileSync(path.resolve(ROOT, setupFile), 'utf8');
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) setupResult = 'SETUP_EXCEPTION: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      else setupResult = r.result?.value;
    }
    await new Promise((r) => setTimeout(r, waitMs));
    const shot = await send('Page.captureScreenshot', {
      format: 'png', fromSurface: true, captureBeyondViewport: false,
      clip: { x: 0, y: 0, width: 430, height: 860, scale: 1 }
    });
    const file = path.resolve(ROOT, out);
    fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
    return { file, errors, setupResult };
  } finally {
    try { ws && ws.close(); } catch {}
    try { chrome.kill(); } catch {}
    try { fs.rmSync(userDir, { recursive: true, force: true }); } catch {}
  }
}

/* ---------------- main ---------------- */
const args = process.argv.slice(2);
function getArg(name, def) { const i = args.indexOf('--' + name); return i >= 0 && args[i + 1] ? args[i + 1] : def; }
const measureOnly = getArg('measure-only', null);

const IS_MAIN = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (IS_MAIN) (async () => {
  if (measureOnly) {
    const img = decodePNG(fs.readFileSync(path.resolve(ROOT, measureOnly)));
    console.log(JSON.stringify(measure(img), null, 2));
    return;
  }
  const out = getArg('out', 'screenshots/current-430.png');
  const ref = getArg('ref', 'screenshots/game.png');
  const url = getArg('url', 'http://127.0.0.1:8010/index.html');
  const setupFile = getArg('setup-file', 'tools/_setup.js');
  const waitMs = parseInt(getArg('wait', '1800'), 10);
  const cap = await capture({ url, out, setupFile, waitMs });
  console.log('saved:', path.relative(ROOT, cap.file));
  if (cap.errors.length) cap.errors.forEach((e) => console.log('[ERR]', e));
  if (cap.setupResult != null) console.log('setup:', typeof cap.setupResult === 'string' ? cap.setupResult : JSON.stringify(cap.setupResult));
  const refImg = decodePNG(fs.readFileSync(path.resolve(ROOT, ref)));
  const curImg = decodePNG(fs.readFileSync(cap.file));
  const rm = measure(refImg), cm = measure(curImg);
  const diffs = compare(rm, cm);
  console.log('\n=== DIFFERENCES ===');
  for (const x of diffs) {
    const r = typeof x.ref === 'object' && x.ref ? `[${x.ref.x},${x.ref.y} ${x.ref.w}x${x.ref.h}]` : x.ref;
    const c = typeof x.cur === 'object' && x.cur ? `[${x.cur.x},${x.cur.y} ${x.cur.w}x${x.cur.h}]` : x.cur;
    console.log(`${x.status.padEnd(7)} ${x.name.padEnd(22)} ref=${r} cur=${c} diff=${x.diff}`);
  }
  if (args.includes('--dump')) {
    console.log('\nREF:', JSON.stringify(rm, null, 2));
    console.log('\nCUR:', JSON.stringify(cm, null, 2));
  }
})().catch((e) => { console.error('visual_check error:', e.message); process.exit(3); });
