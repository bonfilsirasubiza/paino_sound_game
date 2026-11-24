import fs from 'node:fs';
import { decodePNG } from './visual_check.mjs';

const file = process.argv[2] || 'screenshots/game.png';
const img = decodePNG(fs.readFileSync(file));
const { w, h, rgba } = img;
const px = (x, y) => { const i = (y * w + x) * 4; return [rgba[i], rgba[i + 1], rgba[i + 2]]; };
const hex = (p) => '#' + p.map((v) => v.toString(16).padStart(2, '0')).join('');
const mode = process.argv[3] || 'columns';
if (mode === 'columns') {
  const xs = (process.argv[4] || '30,50,65,73,95,110,215,390').split(',').map(Number);
  for (const x of xs) {
    console.log('\n--- column x=' + x + ' ---');
    let prev = null, start = 0;
    for (let y = 0; y <= h; y++) {
      const p = y < h ? px(x, y) : null;
      const key = p ? hex(p) : null;
      if (key !== prev) {
        if (prev && y - start >= 3) console.log(String(start).padStart(3) + '-' + String(y - 1).padStart(3) + '  ' + prev);
        prev = key; start = y;
      }
    }
  }
} else if (mode === 'rows') {
  const ys = (process.argv[4] || '2,30,45,70,95,130,280,346,400,600,625,748,800').split(',').map(Number);
  for (const y of ys) {
    console.log('\n--- row y=' + y + ' ---');
    let prev = null, start = 0;
    for (let x = 0; x <= w; x++) {
      const p = x < w ? px(x, y) : null;
      const key = p ? hex(p) : null;
      if (key !== prev) {
        if (prev && x - start >= 3) console.log(String(start).padStart(3) + '-' + String(x - 1).padStart(3) + '  ' + prev);
        prev = key; start = x;
      }
    }
  }
} else if (mode === 'pixels') {
  const pts = (process.argv[4] || '').split(';').map((s) => s.split(',').map(Number));
  for (const [x, y] of pts) console.log(x + ',' + y, hex(px(x, y)));
} else if (mode === 'rowprofile') {
  const ys = (process.argv[4] || '0,2,4,10').split(',').map(Number);
  const step = parseInt(process.argv[5] || '10', 10);
  for (const y of ys) {
    let s = 'y=' + String(y).padStart(3) + ' ';
    for (let x = 0; x < w; x += step) s += String(x).padStart(3) + ':' + hex(px(x, y)) + ' ';
    console.log(s);
  }
} else if (mode === 'colprofile') {
  const xs = (process.argv[4] || '65').split(',').map(Number);
  const step = parseInt(process.argv[5] || '10', 10);
  for (const x of xs) {
    console.log('--- x=' + x + ' ---');
    for (let y = 0; y < h; y += step) console.log(String(y).padStart(3) + ' ' + hex(px(x, y)));
  }
} else if (mode === 'components') {
  const cat = process.argv[4] || 'tile';
  const minArea = parseInt(process.argv[5] || '200', 10);
  const PRED = {
    tile: (r, g, b) => (b > 150 && b > r + 50 && r < 160 && g < 200) || (r > 190 && b > 110 && g < 130 && r > g + 90),
    cyan: (r, g, b) => b > 130 && g > 100 && r < 120 && b > r + 50 && g > r + 25,
    orange: (r, g, b) => r > 170 && g > 90 && g < 200 && b < 110 && r > b + 100,
    green: (r, g, b) => g > 130 && r < 130 && b < 130 && g > r + 50,
    ygreen: (r, g, b) => r > 140 && g > 140 && b < 130 && Math.abs(r - g) < 90,
    white: (r, g, b) => r > 190 && g > 190 && b > 190,
    gold: (r, g, b) => r > 160 && g > 120 && b < 140 && r > b + 60,
    pink: (r, g, b) => r > 180 && b > 80 && g < 170 && r > g + 60 && b > g + 10
  }[cat];
  const N = w * h, seen = new Uint8Array(N), comps = [];
  for (let i = 0; i < N; i++) {
    if (seen[i]) continue;
    const x0 = i % w, y0 = (i / w) | 0, p = px(x0, y0);
    if (!PRED(...p)) { seen[i] = 1; continue; }
    let minx = x0, maxx = x0, miny = y0, maxy = y0, area = 0;
    const stack = [i]; seen[i] = 1;
    while (stack.length) {
      const j = stack.pop(); const x = j % w, y = (j / w) | 0; area++;
      if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y;
      const nb = [j - 1, j + 1, j - w, j + w];
      for (const k of nb) {
        if (k < 0 || k >= N || seen[k]) continue;
        const kx = k % w;
        if (Math.abs(kx - x) > 1) continue;
        seen[k] = 1;
        if (PRED(...px(kx, (k / w) | 0))) stack.push(k);
      }
    }
    if (area >= minArea) comps.push({ x: minx, y: miny, w: maxx - minx + 1, h: maxy - miny + 1, area });
  }
  comps.sort((a, b) => b.area - a.area);
  console.log(JSON.stringify(comps.slice(0, 40), null, 2));
} else if (mode === 'scan') {
  const cat = process.argv[4] || 'white';
  const [x0, y0, x1, y1] = (process.argv[5] || '0,0,430,860').split(',').map(Number);
  const PRED = {
    white: (r, g, b) => r > 185 && g > 185 && b > 185,
    bright: (r, g, b) => r + g + b > 430,
    cyan: (r, g, b) => b > 130 && g > 100 && r < 120 && b > r + 50 && g > r + 25,
    orange: (r, g, b) => r > 170 && g > 90 && g < 200 && b < 110 && r > b + 100,
    gold: (r, g, b) => r > 160 && g > 120 && b < 140 && r > b + 60,
    pink: (r, g, b) => r > 180 && b > 80 && g < 170 && r > g + 60 && b > g + 10,
    lite: (r, g, b) => r + g + b > 300,
    metal: (r, g, b) => r + g + b > 260 && Math.max(r, g, b) - Math.min(r, g, b) < 70
  }[cat];
  let minx = 1e9, miny = 1e9, maxx = -1, maxy = -1, n = 0;
  const rows = [];
  for (let y = y0; y < y1; y++) {
    let c = 0;
    for (let x = x0; x < x1; x++) { const p = px(x, y); if (PRED(...p)) { c++; n++; if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y; } }
    if (c) rows.push(y + ':' + c);
  }
  console.log('bbox', n ? { x: minx, y: miny, w: maxx - minx + 1, h: maxy - miny + 1, count: n } : null);
  console.log('rows', rows.join(' '));
}
