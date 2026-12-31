// Background score upload with a local retry queue.
//
// The score is always saved on the device first (IndexedDB, see
// game.saveResult). When CONFIG.scoreApiUrl is set, the result is also sent
// to the server in the background. The send never blocks the results screen,
// and any network failure is kept in a localStorage queue and retried later
// (on the 'online' event, on the next app start, and once per flush call).
// When no endpoint is configured, nothing is sent and no network call is made.
import { CONFIG } from './config.js';

const QUEUE_KEY = 'ishema_score_queue_v1';
const MAX_TRIES = 8;
const POST_TIMEOUT_MS = 8000;

function readQueue() {
  try {
    const arr = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch (e) { return []; }
}

function writeQueue(arr) {
  try { localStorage.setItem(QUEUE_KEY, JSON.stringify(arr.slice(-50))); } catch (e) { /* ignore */ }
}

function endpoint() {
  return (CONFIG && typeof CONFIG.scoreApiUrl === 'string') ? CONFIG.scoreApiUrl : '';
}

export function buildScorePayload(results) {
  const song = (results && results.song) || {};
  return {
    songId: song.id || '',
    songTitle: song.title || '',
    difficulty: results ? results.difficulty : '',
    score: results ? results.score : 0,
    accuracy: results ? results.accuracy : 0,
    maxCombo: results ? results.maxCombo : 0,
    perfect: results ? results.perfect : 0,
    great: results ? results.great : 0,
    good: results ? results.good : 0,
    miss: results ? results.miss : 0,
    grade: results ? results.grade : '',
    stars: results ? results.stars : 0,
    fail: !!(results && results.fail),
    playedAt: Date.now()
  };
}

async function postOne(item) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => { try { ctl.abort(); } catch (e) { /* ignore */ } }, POST_TIMEOUT_MS) : null;
  try {
    const res = await fetch(item.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(item.body),
      keepalive: true,
      signal: ctl ? ctl.signal : undefined
    });
    if (timer) clearTimeout(timer);
    return !!(res && res.ok);
  } catch (e) {
    if (timer) clearTimeout(timer);
    return false;
  }
}

let flushing = false;

// Queue one result and try to send the queue now. Safe to call at any time.
export function submit(results) {
  const url = endpoint();
  if (!url || !results) return false;
  const item = {
    id: 'score-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8),
    url,
    body: buildScorePayload(results),
    tries: 0,
    at: Date.now()
  };
  const q = readQueue();
  q.push(item);
  writeQueue(q);
  flush();
  return true;
}

// Try to send every queued score. Failed items stay queued for the next retry.
export async function flush() {
  if (flushing) return;
  const url = endpoint();
  if (!url) return;
  if (typeof navigator !== 'undefined' && navigator && navigator.onLine === false) return;
  flushing = true;
  try {
    const q = readQueue();
    const keep = [];
    for (const item of q) {
      if (item.url !== url) continue; // endpoint changed: drop the stale item
      if ((item.tries || 0) >= MAX_TRIES) continue; // gave up after many tries
      item.tries = (item.tries || 0) + 1;
      const ok = await postOne(item);
      if (!ok) keep.push(item);
    }
    writeQueue(keep);
  } finally {
    flushing = false;
  }
}

export function pendingCount() {
  return readQueue().length;
}

export function _clearQueue() {
  try { localStorage.removeItem(QUEUE_KEY); } catch (e) { /* ignore */ }
}

if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('online', () => { flush(); });
}
