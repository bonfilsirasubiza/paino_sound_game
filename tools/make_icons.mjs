// Zero-dependency PNG icon + feature-graphic generator for ISHEMA Piano Beatz.
// Produces the PWA icons, maskable icons and Play Store assets.
// Usage: node tools/make_icons.mjs
import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ICONS_DIR = path.join(ROOT, 'icons');
const STORE_DIR = path.join(ROOT, 'store');
const SHOTS_DIR = path.join(ROOT, 'screenshots');

/* ---------------- PNG encoder ---------------- */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

/* ---------------- tiny painter ---------------- */
function hex(c) {
  const n = parseInt(c.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

class Canvas {
  constructor(w, h) { this.w = w; this.h = h; this.data = new Uint8ClampedArray(w * h * 4); }
  blendAt(x, y, rgb, a) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || a <= 0) return;
    const i = (y * this.w + x) * 4;
    const d = this.data;
    const sa = a;
    d[i] = d[i] * (1 - sa) + rgb[0] * sa;
    d[i + 1] = d[i + 1] * (1 - sa) + rgb[1] * sa;
    d[i + 2] = d[i + 2] * (1 - sa) + rgb[2] * sa;
    d[i + 3] = Math.min(255, d[i + 3] + sa * 255);
  }
  fillRect(x, y, w, h, color, alpha = 1) {
    const rgb = hex(color);
    for (let yy = Math.floor(y); yy < y + h; yy++) {
      for (let xx = Math.floor(x); xx < x + w; xx++) this.blendAt(xx, yy, rgb, alpha);
    }
  }
  fillRoundRect(x, y, w, h, r, color, alpha = 1) {
    const rgb = hex(color);
    for (let yy = Math.floor(y); yy < y + h; yy++) {
      for (let xx = Math.floor(x); xx < x + w; xx++) {
        const cx = Math.min(Math.max(xx + 0.5, x + r), x + w - r);
        const cy = Math.min(Math.max(yy + 0.5, y + r), y + h - r);
        const dx = xx + 0.5 - cx;
        const dy = yy + 0.5 - cy;
        if (dx * dx + dy * dy <= r * r) this.blendAt(xx, yy, rgb, alpha);
      }
    }
  }
  fillCircle(cx, cy, r, color, alpha = 1) {
    const rgb = hex(color);
    for (let yy = Math.floor(cy - r); yy <= cy + r; yy++) {
      for (let xx = Math.floor(cx - r); xx <= cx + r; xx++) {
        const dx = xx + 0.5 - cx, dy = yy + 0.5 - cy;
        if (dx * dx + dy * dy <= r * r) this.blendAt(xx, yy, rgb, alpha);
      }
    }
  }
  downsample(ss) {
    const out = new Canvas(this.w / ss, this.h / ss);
    for (let y = 0; y < out.h; y++) {
      for (let x = 0; x < out.w; x++) {
        let r = 0, g = 0, b = 0, a = 0;
        for (let dy = 0; dy < ss; dy++) {
          for (let dx = 0; dx < ss; dx++) {
            const i = (((y * ss + dy) * this.w) + (x * ss + dx)) * 4;
            const aa = this.data[i + 3] / 255;
            r += this.data[i] * aa; g += this.data[i + 1] * aa; b += this.data[i + 2] * aa; a += aa;
          }
        }
        const n = ss * ss;
        const oi = (y * out.w + x) * 4;
        if (a > 0) { out.data[oi] = r / a; out.data[oi + 1] = g / a; out.data[oi + 2] = b / a; }
        out.data[oi + 3] = (a / n) * 255;
      }
    }
    return out;
  }
  toBuffer() { return Buffer.from(this.data.buffer); }
}

/* ---------------- artwork ---------------- */
const LANE_COLORS = ['#22c55e', '#ef4444', '#f9e300', '#3b82f6', '#a855f7'];
const BAR_HEIGHTS = [0.42, 0.66, 0.9, 0.62, 0.5];

function drawMotif(c, size, scale = 1) {
  // dark background
  c.fillRoundRect(0, 0, size, size, size * 0.22, '#0b1020');
  // imigongo chevrons top
  const chH = size * 0.06;
  for (let i = 0; i < 8; i++) {
    c.fillRect(i * (size / 8), size * 0.06, size / 16, chH, i % 2 ? '#f9e300' : '#002395', 0.5);
  }
  // equalizer bars
  const n = 5;
  const zoneW = size * 0.66 * scale;
  const left = (size - zoneW) / 2;
  const barW = zoneW / (n * 1.7);
  const gap = (zoneW - barW * n) / (n - 1);
  const baseY = size * 0.78;
  const maxH = size * 0.5 * scale;
  for (let i = 0; i < n; i++) {
    const x = left + i * (barW + gap);
    const h = maxH * BAR_HEIGHTS[i];
    c.fillRoundRect(x, baseY - h, barW, h, barW * 0.35, LANE_COLORS[i]);
  }
  // rwanda flag stripe bottom
  c.fillRect(size * 0.16, size * 0.82, size * 0.68, size * 0.022, '#002395');
  c.fillRect(size * 0.16, size * 0.845, size * 0.68, size * 0.022, '#f9e300');
  c.fillRect(size * 0.16, size * 0.87, size * 0.68, size * 0.022, '#00a650');
}

function makeIcon(size, maskable) {
  const ss = 4;
  const c = new Canvas(size * ss, size * ss);
  if (maskable) {
    // full-bleed background so Android can crop to any shape
    c.fillRect(0, 0, size * ss, size * ss, '#0b1020');
    const inner = new Canvas(size * ss, size * ss);
    // draw motif on transparent then composite at 70% scale
    const motif = new Canvas(size * ss, size * ss);
    drawMotif(motif, size * ss, 0.8);
    for (let i = 0; i < c.data.length; i += 4) {
      const a = motif.data[i + 3] / 255;
      if (a > 0 && !(motif.data[i] === 11 && motif.data[i + 1] === 16 && motif.data[i + 2] === 32)) {
        c.data[i] = c.data[i] * (1 - a) + motif.data[i] * a;
        c.data[i + 1] = c.data[i + 1] * (1 - a) + motif.data[i + 1] * a;
        c.data[i + 2] = c.data[i + 2] * (1 - a) + motif.data[i + 2] * a;
      }
    }
  } else {
    drawMotif(c, size * ss, 1);
  }
  return encodePNG(size, size, c.downsample(ss).toBuffer());
}

function makeFeatureGraphic(w, h) {
  const ss = 2;
  const c = new Canvas(w * ss, h * ss);
  c.fillRect(0, 0, w * ss, h * ss, '#0b1020');
  // Rwanda flag bands
  c.fillRect(0, h * ss * 0.0, w * ss, h * ss * 0.12, '#002395', 0.55);
  c.fillRect(0, h * ss * 0.86, w * ss, h * ss * 0.07, '#f9e300', 0.6);
  c.fillRect(0, h * ss * 0.93, w * ss, h * ss * 0.07, '#00a650', 0.6);
  // imigongo chevron strip
  for (let i = 0; i < 40; i++) {
    c.fillRect(i * (w * ss / 40), h * ss * 0.12, w * ss / 80, h * ss * 0.05, i % 2 ? '#f9e300' : '#002395', 0.5);
  }
  // equalizer centered-left
  const n = 5;
  const barW = w * ss * 0.05;
  const gap = w * ss * 0.028;
  const baseY = h * ss * 0.78;
  for (let i = 0; i < n; i++) {
    const x = w * ss * 0.12 + i * (barW + gap);
    const hh = h * ss * 0.5 * BAR_HEIGHTS[i];
    c.fillRoundRect(x, baseY - hh, barW, hh, barW * 0.35, LANE_COLORS[i]);
  }
  // stylised "IT" mark on the right using rectangles (no font dependency)
  c.fillRoundRect(w * ss * 0.66, h * ss * 0.3, w * ss * 0.03, h * ss * 0.42, 6, '#ffffff', 0.92);
  c.fillRoundRect(w * ss * 0.72, h * ss * 0.3, w * ss * 0.16, h * ss * 0.03, 4, '#ffffff', 0.92);
  c.fillRoundRect(w * ss * 0.785, h * ss * 0.3, w * ss * 0.03, h * ss * 0.42, 6, '#ffffff', 0.92);
  return encodePNG(w, h, c.downsample(ss).toBuffer());
}

function main() {
  fs.mkdirSync(ICONS_DIR, { recursive: true });
  fs.mkdirSync(STORE_DIR, { recursive: true });
  fs.mkdirSync(SHOTS_DIR, { recursive: true });

  const write = (p, buf) => { fs.writeFileSync(p, buf); console.log('wrote', path.relative(ROOT, p), buf.length, 'bytes'); };

  write(path.join(ICONS_DIR, 'icon-192.png'), makeIcon(192, false));
  write(path.join(ICONS_DIR, 'icon-512.png'), makeIcon(512, false));
  write(path.join(ICONS_DIR, 'maskable-192.png'), makeIcon(192, true));
  write(path.join(ICONS_DIR, 'maskable-512.png'), makeIcon(512, true));
  write(path.join(ICONS_DIR, 'favicon-64.png'), makeIcon(64, false));

  write(path.join(STORE_DIR, 'icon-512.png'), makeIcon(512, false));
  write(path.join(STORE_DIR, 'feature-graphic-1024x500.png'), makeFeatureGraphic(1024, 500));
}

main();
