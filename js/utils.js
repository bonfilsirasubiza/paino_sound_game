export function clamp(value, min, max) {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function now() {
  return performance.now();
}

export function createPool(createFn, resetFn, maxSize = 2000) {
  const pool = [];
  return {
    acquire() {
      if (pool.length > 0) {
        const obj = pool.pop();
        if (resetFn) resetFn(obj);
        return obj;
      }
      return createFn();
    },
    release(obj) {
      if (pool.length < maxSize) {
        pool.push(obj);
      }
    },
    size() {
      return pool.length;
    }
  };
}

export function formatTime(seconds) {
  if (isNaN(seconds) || !isFinite(seconds)) return "0:00";
  const s = Math.max(0, Math.floor(seconds % 60));
  const m = Math.floor(seconds / 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function debounce(fn, delay = 150) {
  let timeout;
  return (...args) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => fn.apply(null, args), delay);
  };
}
