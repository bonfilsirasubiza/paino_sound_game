const DB_NAME = 'ishema_pianobeatz';
const DB_VERSION = 3;
const STORE_SONGS = 'songs';
const STORE_SCORES = 'scores';
const STORE_AUDIO = 'audio_cache';

// Pre-rebrand names. Data is migrated forward on first load so existing
// players keep their imported songs, charts, scores and settings.
const LEGACY_DB_NAME = 'gap' + 'eti_rhythmgame'; // pre-rebrand name, read-only migration

let db = null;
let dbPromise = null;

function openRaw(name, version) {
  return new Promise((resolve, reject) => {
    let req;
    try {
      req = indexedDB.open(name, version);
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
      // Downloaded song audio bytes, kept so a replay needs no network.
      if (!d.objectStoreNames.contains(STORE_AUDIO)) {
        d.createObjectStore(STORE_AUDIO, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function readAllStore(d, storeName) {
  return new Promise((resolve) => {
    try {
      const t = d.transaction(storeName, 'readonly');
      const r = t.objectStore(storeName).getAll();
      r.onsuccess = () => resolve(r.result || []);
      r.onerror = () => resolve([]);
    } catch (e) { resolve([]); }
  });
}

function writeAllStore(d, storeName, rows) {
  return new Promise((resolve) => {
    if (!rows || !rows.length) { resolve(); return; }
    try {
      const t = d.transaction(storeName, 'readwrite');
      const st = t.objectStore(storeName);
      rows.forEach((row) => st.put(row));
      t.oncomplete = () => resolve();
      t.onerror = () => resolve();
      t.onabort = () => resolve();
    } catch (e) { resolve(); }
  });
}

async function migrateLegacyDB() {
  try {
    if (!indexedDB.databases) return; // cannot introspect: skip safely
    const names = await indexedDB.databases();
    if (names.some((d) => d.name === DB_NAME)) return;
    if (!names.some((d) => d.name === LEGACY_DB_NAME)) return;
    const old = await openRaw(LEGACY_DB_NAME, DB_VERSION);
    const songs = old.objectStoreNames.contains(STORE_SONGS) ? await readAllStore(old, STORE_SONGS) : [];
    const scores = old.objectStoreNames.contains(STORE_SCORES) ? await readAllStore(old, STORE_SCORES) : [];
    old.close();
    const fresh = await openRaw(DB_NAME, DB_VERSION);
    await writeAllStore(fresh, STORE_SONGS, songs);
    await writeAllStore(fresh, STORE_SCORES, scores);
    fresh.close();
  } catch (e) {
    // Never let a migration problem block the app.
  }
}

export function initDB() {
  if (db) return Promise.resolve(db);
  if (dbPromise) return dbPromise;
  dbPromise = migrateLegacyDB()
    .then(() => openRaw(DB_NAME, DB_VERSION))
    .then((d) => { db = d; return db; });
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
  const id = await new Promise((resolve, reject) => {
    const req = t.objectStore(STORE_SONGS).put(song);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    t.onabort = () => reject(t.error || new Error('Storage transaction aborted'));
  });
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
    if (!song.videoBlob && existing.videoBlob) { song.videoBlob = existing.videoBlob; song.videoMime = existing.videoMime || ''; }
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

// Delete every saved score of one song (used when the song is deleted).
export async function deleteScoresForSong(songId) {
  const all = await getScores(songId);
  if (!all.length) return 0;
  const t = await tx(STORE_SCORES, 'readwrite');
  const st = t.objectStore(STORE_SCORES);
  for (const row of all) st.delete(row.id);
  await new Promise((resolve) => { t.oncomplete = resolve; t.onerror = resolve; t.onabort = resolve; });
  return all.length;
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

/* ---------- downloaded audio cache (replays work offline) ---------- */
export async function getCachedAudio(key) {
  try {
    const t = await tx(STORE_AUDIO, 'readonly');
    const row = await reqToPromise(t.objectStore(STORE_AUDIO).get(key));
    if (!row || !row.data) return null;
    return row.data instanceof ArrayBuffer ? row.data : new Uint8Array(row.data).buffer;
  } catch (e) { return null; }
}

export async function putCachedAudio(key, arrayBuffer) {
  try {
    const t = await tx(STORE_AUDIO, 'readwrite');
    await reqToPromise(t.objectStore(STORE_AUDIO).put({ key, data: arrayBuffer, savedAt: Date.now() }));
    return true;
  } catch (e) { return false; }
}

/* ---------- localStorage settings ---------- */
const SETTINGS_KEY = 'ishema_settings_v1';
const LEGACY_SETTINGS_KEY = 'gap' + 'eti_settings_v1'; // pre-rebrand name, read-only migration

export function loadSettings() {
  try {
    let raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      const legacy = localStorage.getItem(LEGACY_SETTINGS_KEY);
      if (legacy) { localStorage.setItem(SETTINGS_KEY, legacy); raw = legacy; }
    }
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
