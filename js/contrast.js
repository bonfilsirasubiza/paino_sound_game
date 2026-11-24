// Pure colour utilities shared by the UI (runtime) and tools (build checks).
// No dependencies, usable in the browser and in Node.

export function hexToRgb(hex) {
  let h = String(hex).trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16)
  };
}

export function rgbToHex({ r, g, b }) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return '#' + c(r) + c(g) + c(b);
}

export function luminance({ r, g, b }) {
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export function contrastRatio(a, b) {
  const la = luminance(a), lb = luminance(b);
  const hi = Math.max(la, lb), lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

// Darken `hex` toward black until it reaches `target` contrast against `bgHex`.
// Used for accent/mood colours that are drawn on top of the page background
// (icons, rings, borders, accent text) so they stay legible in light mode.
export function ensureContrast(hex, bgHex, target = 4.5) {
  const base = hexToRgb(hex);
  const bg = hexToRgb(bgHex);
  if (contrastRatio(base, bg) >= target) return rgbToHex(base);
  for (let k = 0.02; k <= 1.0001; k += 0.02) {
    const c = { r: base.r * (1 - k), g: base.g * (1 - k), b: base.b * (1 - k) };
    if (contrastRatio(c, bg) >= target) return rgbToHex(c);
  }
  return '#000000';
}

export function ensureReadable(hex, bgHex, target = 4.5) {
  const base = hexToRgb(hex);
  const bg = hexToRgb(bgHex);
  if (contrastRatio(base, bg) >= target) return rgbToHex(base);
  const to = luminance(bg) < 0.18 ? { r: 255, g: 255, b: 255 } : { r: 0, g: 0, b: 0 };
  for (let k = 0.02; k <= 1.0001; k += 0.02) {
    const c = { r: base.r * (1 - k) + to.r * k, g: base.g * (1 - k) + to.g * k, b: base.b * (1 - k) + to.b * k };
    if (contrastRatio(c, bg) >= target) return rgbToHex(c);
  }
  return rgbToHex(to);
}

export function withAlpha(hex, a) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}
