// Lightweight motion helpers. Animate transform/opacity only (GPU friendly),
// and degrade to instant when the user prefers reduced motion or has enabled
// the in-app "reduce effects" setting.

let reduce = false;

export function setReducedMotion(v) { reduce = !!v; }

export function prefersReducedMotion() {
  return reduce || (typeof window !== 'undefined' && window.matchMedia
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

const EASE = {
  linear: (t) => t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
};

// Generic tween. Returns a cancel function.
export function tween({ from = 0, to = 1, dur = 400, ease = 'out', onUpdate, onDone } = {}) {
  if (prefersReducedMotion() || dur <= 0) {
    if (onUpdate) onUpdate(to);
    if (onDone) onDone();
    return () => {};
  }
  const easeFn = EASE[ease] || EASE.out;
  let raf = 0, start = 0, cancelled = false;
  const step = (ts) => {
    if (cancelled) return;
    if (!start) start = ts;
    const t = Math.min(1, (ts - start) / dur);
    if (onUpdate) onUpdate(from + (to - from) * easeFn(t));
    if (t < 1) raf = requestAnimationFrame(step);
    else if (onDone) onDone();
  };
  raf = requestAnimationFrame(step);
  return () => { cancelled = true; cancelAnimationFrame(raf); };
}

// Count a number up inside a node.
export function countUp(node, to, dur = 700) {
  if (!node) return;
  tween({ from: 0, to, dur, ease: 'out', onUpdate: (v) => { node.textContent = Math.round(v).toLocaleString(); } });
}

// Add a one-shot CSS pop class.
export function pop(node, cls = 'pop', ms = 340) {
  if (!node || prefersReducedMotion()) return;
  node.classList.remove(cls);
  void node.offsetWidth; // reflow to restart the animation
  node.classList.add(cls);
  setTimeout(() => node.classList.remove(cls), ms);
}

// Auto-bind: any element with [data-pop] pops when clicked.
export function bindPops(root = document) {
  root.addEventListener('pointerdown', (e) => {
    const t = e.target.closest('[data-pop],.btn');
    if (t) pop(t, 'tap-pop', 260);
  }, { passive: true });
}
