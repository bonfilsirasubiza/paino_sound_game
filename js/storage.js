const DB_NAME = 'gapeti_rhythmgame';
const DB_VERSION = 2;
const STORE_SONGS = 'songs';
const STORE_SCORES = 'scores';

let db = null;
let dbPromise = null;

export function initDB() {
  if (db) return Promise.resolve(db);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    let req;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (e) {
      reject(e);
      return;
    }
    req.onupgradeneeded = (e) => {
      const d = e.target.result;
      if (!d.objectStoreNames.contains(STORE_SONGS)) {
        const s = d.createObjectStore(STORE_SONGS, { keyPath: 'id', autoIncrement: true });
        s.createIndex('title', 'title', { unique: false });
        s.createIndex('dedupeKey', 'dedupeKey', { unique: false });
      }
      if (!d.objectStoreNames.contains(STORE_SCORES)) {
        const sc = d.createObjectStore(STORE_SCORES, { keyPath: 'id', autoIncrement: true });
        sc.createIndex('songId', 'songId', { unique: false });
      }
    };
    req.onsuccess = () => { db = req.result; resolve(db); };
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx(storeName, mode) {
  return initDB().then((d) => d.transaction(storeName, mode));
}

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAllSongs() {
  const t = await tx(STORE_SONGS, 'readonly');
  return reqToPromise(t.objectStore(STORE_SONGS).getAll());
}

export async function getSong(id) {
  const t = await tx(STORE_SONGS, 'readonly');
  return reqToPromise(t.objectStore(STORE_SONGS).get(id));
}

export async function putSong(song) {
  const t = await tx(STORE_SONGS, 'readwrite');
  const id = await reqToPromise(t.objectStore(STORE_SONGS).put(song));
  song.id = id;
  return id;
}

export async function addSongNoDup(song) {
  const all = await getAllSongs();
  const key = song.dedupeKey || (song.title || '') + '|' + (song.size || 0);
  const existing = all.find((s) => s.dedupeKey === key || ((s.title === song.title) && (s.size === song.size)));
  if (existing) {
    song.id = existing.id;
    // merge but keep existing audio if new one lacks
    if (!song.audioBlob && existing.audioBlob) song.audioBlob = existing.audioBlob;
    if (!song.cover && existing.cover) song.cover = existing.cover;
    if (!song.charts && existing.charts) song.charts = existing.charts;
    await putSong(song);
    return { id: song.id, duplicate: true };
  }
  song.dedupeKey = key;
  const id = await putSong(song);
  return { id, duplicate: false };
}

export async function deleteSong(id) {
  const t = await tx(STORE_SONGS, 'readwrite');
  return reqToPromise(t.objectStore(STORE_SONGS).delete(id));
}

export async function clearSongs() {
  const t = await tx(STORE_SONGS, 'readwrite');
  return reqToPromise(t.objectStore(STORE_SONGS).clear());
}

export async function getScores(songId) {
  const t = await tx(STORE_SCORES, 'readonly');
  const idx = t.objectStore(STORE_SCORES).index('songId');
  return reqToPromise(idx.getAll(songId));
}

export async function getAllScores() {
  const t = await tx(STORE_SCORES, 'readonly');
  return reqToPromise(t.objectStore(STORE_SCORES).getAll());
}

export async function putScore(score) {
  const t = await tx(STORE_SCORES, 'readwrite');
  return reqToPromise(t.objectStore(STORE_SCORES).put(score));
}

export async function getBestScore(songId, difficulty) {
  const scores = await getScores(songId);
  const filtered = scores.filter((s) => s.difficulty === difficulty);
  if (!filtered.length) return null;
  return filtered.reduce((a, b) => (b.score > a.score ? b : a));
}

/* ---------- localStorage settings ---------- */
const SETTINGS_KEY = 'gapeti_settings_v1';

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {}
}

export function getSetting(key, def) {
  const s = loadSettings();
  if (s && key in s) return s[key];
  return def;
}
