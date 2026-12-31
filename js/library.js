import * as storage from './storage.js';
import * as audio from './audio.js';
import { DEMO_CONFIGS, getDemoBuffer } from './audio.js';
import { buildDemoCharts } from './chart.js';
import { analyzeBuffer } from './analyzer.js';

export const GENRES = ['Afrobeat', 'Gakondo', 'Hip hop', 'Gospel', 'Traditional', 'Other'];

export const EXT_RE = /\.(mp3|wav|ogg|m4a|flac|aac|opus|mp4|m4v|mov|webm|ogv)$/i;
export const VIDEO_RE = /\.(mp4|m4v|mov|webm|ogv)$/i;

let library = [];
let previewStop = null;
let previewSongId = null;
let previewToken = 0;
const bufferCache = new Map(); // decoded songs kept in memory for instant replays

export function getLibrary() { return library; }

export function demoSongs() {
  return DEMO_CONFIGS.map((cfg, i) => ({
    id: 'demo_' + cfg.id,
    title: cfg.title,
    artist: cfg.artist,
    album: '',
    genre: cfg.genre,
    feel: cfg.feel,
    bpm: cfg.bpm,
    offset: 0,
    duration: null,
    isRwandan: true,
    favorite: false,
    cover: null,
    source: 'demo',
    demoIndex: i,
    hasAudio: true,
    charts: null,
    size: 0,
    license: 'original',
    unlockPrice: cfg.unlockPrice || 0
  }));
}

let featuredCache = null;

/** Curated featured picks (songs/featured.json), with a safe offline fallback. */
export async function getFeatured() {
  if (featuredCache) return featuredCache;
  try {
    const r = await fetch('songs/featured.json', { cache: 'force-cache' });
    if (r.ok) {
      const j = await r.json();
      if (Array.isArray(j.featured) && j.featured.length) { featuredCache = j.featured; return featuredCache; }
    }
  } catch (e) { /* offline or blocked: fall through */ }
  featuredCache = demoSongs().slice(0, 6).map((s) => ({ id: s.id, title: s.title, artist: s.artist, genre: s.genre }));
  return featuredCache;
}

export async function loadLibrary() {
  const demos = demoSongs();
  const byId = new Map();
  for (const d of demos) byId.set(d.id, d);

  // index.json
  try {
    const res = await fetch('./songs/index.json');
    if (res.ok) {
      const data = await res.json();
      const arr = Array.isArray(data) ? data : (data.songs || []);
      for (const s of arr) {
        const id = 'idx_' + (s.id || s.path || s.title);
        if (!byId.has(id)) {
          byId.set(id, {
            id,
            title: s.title || s.name || 'Untitled',
            artist: s.artist || 'Unknown',
            album: s.album || '',
            genre: s.genre || 'Other',
            bpm: s.bpm || 0,
            offset: s.offset || 0,
            duration: s.duration || null,
            isRwandan: s.isRwandan !== false,
            favorite: !!s.favorite,
            cover: s.cover || null,
            source: 'index',
            path: s.path ? 'songs/' + s.path.replace(/\\/g, '/') : null,
            hasAudio: true,
            charts: s.charts || null,
            size: 0
          });
        }
      }
    }
  } catch (e) { /* index optional */ }

  // IndexedDB songs
  try {
    const dbSongs = await storage.getAllSongs();
    for (const s of dbSongs) {
      const id = 'db_' + s.id;
      byId.set(id, {
        id,
        dbId: s.id,
        title: s.title,
        artist: s.artist,
        album: s.album || '',
        genre: s.genre || 'Other',
        bpm: s.bpm || 0,
        offset: s.offset || 0,
        duration: s.duration || null,
        isRwandan: !!s.isRwandan,
        favorite: !!s.favorite,
        cover: s.cover || null,
        source: 'db',
        audioBlob: s.audioBlob || null,
        videoBlob: s.videoBlob || null,
        videoMime: s.videoMime || '',
        charts: s.charts || null,
        beats: Array.isArray(s.beats) ? s.beats : null,
        size: s.size || 0,
        dedupeKey: s.dedupeKey
      });
    }
  } catch (e) { /* db optional */ }

  library = Array.from(byId.values());
  return library;
}

/* ---------- ID3 ---------- */
function readString(bytes, encoding, len) {
  try {
    if (encoding === 0) return new TextDecoder('iso-8859-1').decode(bytes.slice(0, len)).replace(/\0.*$/, '').trim();
    if (encoding === 1) return new TextDecoder('utf-16').decode(bytes.slice(0, len)).replace(/\0.*$/, '').trim();
    if (encoding === 2) return new TextDecoder('utf-16be').decode(bytes.slice(0, len)).replace(/\0.*$/, '').trim();
    return new TextDecoder('utf-8').decode(bytes.slice(0, len)).replace(/\0.*$/, '').trim();
  } catch { return ''; }
}

export async function parseID3(arrayBuffer) {
  const result = { title: '', artist: '', album: '', cover: null };
  try {
    const bytes = new Uint8Array(arrayBuffer);
    if (bytes.length < 10) return result;
    // ID3v2
    if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
      const ver = bytes[3];
      const flags = bytes[5];
      const size = (bytes[6] << 21) | (bytes[7] << 14) | (bytes[8] << 7) | bytes[9];
      let pos = 10;
      if (flags & 0x40) { // extended header
        const extSize = (bytes[10] << 24) | (bytes[11] << 16) | (bytes[12] << 8) | bytes[13];
        pos += extSize;
      }
      const end = Math.min(bytes.length, 10 + size);
      while (pos + 10 <= end) {
        let frameId, frameSize;
        if (ver >= 3) {
          frameId = String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
          frameSize = ver === 4
            ? ((bytes[pos + 4] & 0x7f) << 21) | ((bytes[pos + 5] & 0x7f) << 14) | ((bytes[pos + 6] & 0x7f) << 7) | (bytes[pos + 7] & 0x7f)
            : (bytes[pos + 4] << 24) | (bytes[pos + 5] << 16) | (bytes[pos + 6] << 8) | bytes[pos + 7];
          pos += 10;
        } else break;
        if (!/^[A-Z0-9]{4}$/.test(frameId) || frameSize <= 0) { pos += frameSize; continue; }
        const frameData = bytes.slice(pos, pos + frameSize);
        if (frameId === 'TIT2') result.title = readString(frameData, frameData[0], frameSize - 1);
        else if (frameId === 'TPE1') result.artist = readString(frameData, frameData[0], frameSize - 1);
        else if (frameId === 'TALB') result.album = readString(frameData, frameData[0], frameSize - 1);
        else if (frameId === 'APIC') {
          const enc = frameData[0];
          let p = 1;
          let mime = '';
          while (p < frameData.length && frameData[p] !== 0) { mime += String.fromCharCode(frameData[p]); p++; }
          p++; // null
          p++; // picture type
          // description (terminated)
          if (enc === 1 || enc === 2) {
            while (p + 1 < frameData.length && !(frameData[p] === 0 && frameData[p + 1] === 0)) p += 2;
            p += 2;
          } else {
            while (p < frameData.length && frameData[p] !== 0) p++;
            p++;
          }
          const imgData = frameData.slice(p);
          if (imgData.length > 32) {
            const m = mime && mime.includes('/') ? mime : 'image/jpeg';
            try {
              const blob = new Blob([imgData], { type: m });
              result.cover = await blobToDataURL(blob);
            } catch {}
          }
        }
        pos += frameSize;
      }
    }
    // ID3v1 fallback
    if ((!result.title || !result.artist) && bytes.length > 128) {
      const off = bytes.length - 128;
      if (bytes[off] === 0x54 && bytes[off + 1] === 0x41 && bytes[off + 2] === 0x47) {
        const v1 = (s, l) => new TextDecoder('iso-8859-1').decode(bytes.slice(s, s + l)).replace(/\0.*$/, '').trim();
        if (!result.title) result.title = v1(off + 3, 30);
        if (!result.artist) result.artist = v1(off + 33, 30);
        if (!result.album) result.album = v1(off + 63, 30);
      }
    }
  } catch (e) {}
  return result;
}

export function blobToDataURL(blob) {
  return new Promise((resolve) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => resolve(null);
    fr.readAsDataURL(blob);
  });
}

export function cleanFilename(name) {
  let n = name.replace(EXT_RE, '');
  n = n.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return n;
}

export function guessArtistTitle(name) {
  const c = cleanFilename(name);
  if (c.includes(' - ')) {
    const [a, t] = c.split(' - ', 2);
    return { artist: a.trim(), title: t.trim() };
  }
  if (c.includes('-')) {
    const parts = c.split('-');
    if (parts.length === 2 && parts[0].trim() && parts[1].trim()) {
      return { artist: parts[0].trim(), title: parts[1].trim() };
    }
  }
  return { artist: 'Unknown', title: c || name };
}

/* ---------- Import ---------- */
export async function importFiles(files, opts = {}) {
  const list = Array.from(files);
  const total = list.length;
  const failures = [];
  const added = [];
  const tagRwandan = !!opts.tagRwandan;
  const genre = opts.genre || 'Other';
  const onProgress = opts.onProgress || (() => {});
  const autoAnalyze = opts.autoAnalyze !== false;

  for (let i = 0; i < total; i++) {
    const file = list[i];
    onProgress(i, total, file.name);
    if (!EXT_RE.test(file.name)) {
      failures.push({ name: file.name, reason: 'unsupported' });
      onProgress(i + 1, total, file.name);
      continue;
    }
    try {
      const arrayBuffer = await file.arrayBuffer();
      const id3 = await parseID3(arrayBuffer);
      const guess = guessArtistTitle(file.name);
      const title = id3.title || guess.title;
      const artist = id3.artist || guess.artist;

      let decoded = null;
      try {
        decoded = await audio.decodeAudioData(arrayBuffer);
      } catch (e) {
        failures.push({ name: file.name, reason: 'decode' });
        onProgress(i + 1, total, file.name);
        continue;
      }

      let bpm = 0, offset = 0, charts = null, beats = null;
      if (autoAnalyze) {
        try {
          const res = await analyzeBuffer(decoded, { seed: (i + 1) * 17 });
          bpm = res.bpm; offset = res.offset; charts = res.charts; beats = res.beats || null;
        } catch (e) {
          // Do not invent a BPM or offset. The play screen will ask the player
          // to add timing instead of guessing.
          bpm = 0; offset = 0; charts = null; beats = null;
        }
      }

      // Video files also keep their picture. The decoded audio track is used
      // for the music, notes and clock; the video plays behind the board.
      const mime = file.type || '';
      const isVideo = VIDEO_RE.test(file.name) || mime.startsWith('video/');
      const song = {
        title,
        artist,
        album: id3.album || '',
        genre,
        bpm,
        offset,
        duration: decoded.duration,
        size: file.size,
        isRwandan: tagRwandan,
        favorite: false,
        cover: id3.cover,
        charts,
        beats,
        audioBlob: arrayBuffer,
        videoBlob: isVideo ? arrayBuffer : null,
        videoMime: isVideo ? (mime || 'video/mp4') : '',
        dedupeKey: title + '|' + file.size,
        createdAt: Date.now()
      };
      const { id, duplicate } = await storage.addSongNoDup(song);
      added.push({ ...song, id: 'db_' + id, dbId: id, duplicate, source: 'db' });
    } catch (e) {
      failures.push({ name: file.name, reason: 'error' });
    }
    onProgress(i + 1, total, file.name);
    await new Promise((r) => setTimeout(r, 0));
  }
  await loadLibrary();
  return { added, failures, total };
}

/* ---------- filters ---------- */
export function filterSongs({ tab = 'all', genre = 'all', query = '' } = {}) {
  let arr = library.slice();
  if (tab === 'rwandan') arr = arr.filter((s) => s.isRwandan);
  else if (tab === 'other') arr = arr.filter((s) => !s.isRwandan);
  else if (tab === 'favorites') arr = arr.filter((s) => s.favorite);
  if (genre && genre !== 'all') arr = arr.filter((s) => (s.genre || 'Other') === genre);
  if (query) {
    const q = query.toLowerCase();
    arr = arr.filter((s) => (s.title || '').toLowerCase().includes(q) || (s.artist || '').toLowerCase().includes(q));
  }
  arr.sort((a, b) => {
    if (a.source === 'demo' && b.source !== 'demo') return -1;
    if (b.source === 'demo' && a.source !== 'demo') return 1;
    return (a.title || '').localeCompare(b.title || '');
  });
  return arr;
}

export async function toggleFavorite(song) {
  song.favorite = !song.favorite;
  await persistSong(song);
  return song.favorite;
}

export async function setRwandan(song, val) {
  song.isRwandan = val;
  await persistSong(song);
}

export async function persistSong(song) {
  if (song.source === 'db') {
    const existing = await storage.getSong(song.dbId);
    if (existing) {
      existing.isRwandan = song.isRwandan;
      existing.favorite = song.favorite;
      existing.charts = song.charts;
      existing.bpm = song.bpm;
      existing.offset = song.offset;
      existing.genre = song.genre;
      if (Array.isArray(song.beats)) existing.beats = song.beats;
      await storage.putSong(existing);
    }
  }
}

function chartsWithBeats(charts, beats) {
  if (!charts || !Array.isArray(beats)) return charts;
  for (const d of Object.keys(charts)) {
    if (charts[d] && !Array.isArray(charts[d].beats)) charts[d].beats = beats.slice();
  }
  return charts;
}

export async function saveCharts(song, charts) {
  song.charts = charts;
  const beats = charts && charts.expert && Array.isArray(charts.expert.beats) ? charts.expert.beats : null;
  if (beats) song.beats = beats;
  if (song.source === 'db') {
    const existing = await storage.getSong(song.dbId);
    if (existing) {
      existing.charts = charts;
      if (beats) existing.beats = beats;
      if (charts.expert) {
        existing.bpm = charts.expert.bpm;
        existing.offset = charts.expert.offset;
      }
      await storage.putSong(existing);
    }
  }
}

/* Manually correct BPM / first-beat offset (offset in seconds) and regenerate
   all 4 charts from the audio. Invalid values are rejected, never guessed. */
export async function setSongTiming(song, bpm, offset) {
  if (!song) throw new Error('Song is missing.');
  const bpmNum = Number(bpm);
  const offNum = Number(offset);
  if (!Number.isFinite(bpmNum) || bpmNum <= 0) throw new Error('BPM must be greater than zero.');
  if (!Number.isFinite(offNum)) throw new Error('First beat must be a finite number of seconds.');
  const buf = await getSongBuffer(song);
  if (!buf) throw new Error('Audio is not available for this song.');
  const res = await analyzeBuffer(buf, {
    bpm: bpmNum,
    offset: offNum,
    seed: (song.title || '').length + 3
  });
  song.bpm = bpmNum;
  song.offset = offNum;
  song.beats = res.beats || null;
  song.charts = res.charts;
  song.charts = chartsWithBeats(song.charts, song.beats);
  await persistSong(song);
  return song;
}

/* Save hand-corrected beat times (seconds). Times must be increasing and
   non-negative; they become the chart's beat times for every difficulty. */
export async function setSongBeats(song, beats) {
  if (!song) throw new Error('Song is missing.');
  const list = [];
  for (const b of (Array.isArray(beats) ? beats : [])) {
    const n = Number(b);
    if (!Number.isFinite(n) || n < 0) throw new Error('Beat times must be non-negative numbers of seconds.');
    if (list.length && n <= list[list.length - 1]) throw new Error('Beat times must be in increasing order.');
    list.push(+n.toFixed(4));
  }
  if (list.length < 2) throw new Error('Add at least two beat times.');
  song.beats = list;
  const charts = song.charts || null;
  if (charts) {
    for (const d of Object.keys(charts)) {
      if (charts[d]) charts[d].beats = list.slice();
    }
    song.charts = charts;
  }
  await persistSong(song);
  return song;
}

export function getSongById(id) {
  return library.find((s) => s.id === id) || null;
}

/* ---------- preview ---------- */
// The preview stop timer is tied to one preview token. Starting a game calls
// stopPreview(), which invalidates the token, so an old preview timer or a
// slow preview load can never stop the song that is playing in the game.
export async function previewSong(song) {
  stopPreview();
  const token = ++previewToken;
  const buf = await getSongBuffer(song);
  if (!buf || token !== previewToken) return false;
  const dur = buf.duration;
  const start = dur > 14 ? Math.min(8, dur - 10) : 0;
  audio.startSong(buf, start, 0);
  previewSongId = song.id;
  previewStop = setTimeout(() => { if (token === previewToken) stopPreview(); }, 10000);
  return true;
}

export function stopPreview() {
  previewToken++;
  if (previewStop) { clearTimeout(previewStop); previewStop = null; }
  const was = previewSongId;
  previewSongId = null;
  if (was) audio.stopSource();
}

export function isPreviewing(song) { return previewSongId === song.id; }

/* ---------- buffer retrieval, loading progress and cache ---------- */
function audioKey(song) {
  if (!song) return '';
  if (song.source === 'demo') return 'demo:' + song.demoIndex;
  if (song.source === 'db') return 'db:' + (song.dbId != null ? song.dbId : song.id);
  return 'url:' + (song.path || song.id || song.title);
}

function reportProgress(onProgress, pct, stage) {
  try { onProgress(Math.max(0, Math.min(1, pct)), stage); } catch (e) { /* ignore */ }
}

// Download with byte progress. Returns the full file as an ArrayBuffer.
async function fetchWithProgress(url, onProgress) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const total = Number(res.headers.get('content-length')) || 0;
  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    const chunks = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.length) {
        chunks.push(value);
        got += value.length;
        if (total > 0) reportProgress(onProgress, 0.04 + 0.8 * Math.min(1, got / total), 'download');
        else reportProgress(onProgress, 0.04 + 0.6 * (got / (got + 400000)), 'download');
      }
    }
    const out = new Uint8Array(got);
    let off = 0;
    for (const c of chunks) { out.set(c, off); off += c.length; }
    return out.buffer;
  }
  const ab = await res.arrayBuffer();
  reportProgress(onProgress, 0.84, 'download');
  return ab;
}

// Download (or read from cache) and fully decode a song. Resolves with a
// ready AudioBuffer. The game starts only after this resolves. Progress is
// reported as 0..1 with a stage name: 'download' | 'prepare' | 'decode' |
// 'analyze' | 'ready'. Throws when the song cannot be loaded.
export async function loadSongBuffer(song, opts = {}) {
  const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : () => {};
  if (!song) throw new Error('Song is missing.');
  const key = audioKey(song);
  const cached = bufferCache.get(key);
  if (cached) { reportProgress(onProgress, 1, 'ready'); return cached; }

  if (song.source === 'demo') {
    reportProgress(onProgress, 0.2, 'prepare');
    await new Promise((r) => setTimeout(r, 0));
    const buf = getDemoBuffer(song.demoIndex);
    bufferCache.set(key, buf);
    reportProgress(onProgress, 1, 'ready');
    return buf;
  }

  let bytes = null;
  if (song.source === 'db') {
    reportProgress(onProgress, 0.2, 'prepare');
    await new Promise((r) => setTimeout(r, 0));
    bytes = song.audioBlob || song.videoBlob || null;
    if (!bytes && song.dbId != null) {
      try {
        const row = await storage.getSong(song.dbId);
        bytes = row ? (row.audioBlob || row.videoBlob || null) : null;
      } catch (e) { bytes = null; }
    }
    if (!bytes) throw new Error('Audio is not available for this song.');
  } else if (song.path) {
    let ab = null;
    try { ab = await storage.getCachedAudio(key); } catch (e) { ab = null; }
    if (ab) {
      bytes = ab;
      reportProgress(onProgress, 0.7, 'prepare');
    } else {
      reportProgress(onProgress, 0.02, 'download');
      bytes = await fetchWithProgress(song.path, onProgress);
      // Keep the downloaded bytes for offline replays; never blocks play.
      try { storage.putCachedAudio(key, bytes).catch(() => {}); } catch (e) { /* ignore */ }
    }
  } else {
    throw new Error('Audio is not available for this song.');
  }

  reportProgress(onProgress, 0.88, 'decode');
  await new Promise((r) => setTimeout(r, 0));
  let buf;
  try {
    buf = await audio.decodeAudioData(bytes);
  } catch (e) {
    throw new Error('Could not decode this song.');
  }
  if (!buf || !(buf.duration > 0)) throw new Error('Could not decode this song.');
  bufferCache.set(key, buf);
  reportProgress(onProgress, 1, 'ready');
  return buf;
}

// Backwards-compatible helper: returns null instead of throwing.
export async function getSongBuffer(song) {
  try { return await loadSongBuffer(song); } catch (e) { return null; }
}

export async function getSongCharts(song) {
  if (song.charts) {
    const beats = Array.isArray(song.beats) ? song.beats : null;
    if (beats) chartsWithBeats(song.charts, beats);
    return song.charts;
  }
  if (song.source === 'demo') {
    const charts = buildDemoCharts(song.demoIndex);
    song.charts = charts;
    return charts;
  }
  // generate on demand for index/db songs without charts
  const buf = await getSongBuffer(song);
  if (!buf) return null;
  const res = await analyzeBuffer(buf, { seed: (song.title || '').length + 3 });
  song.charts = res.charts;
  song.bpm = res.bpm;
  song.offset = res.offset;
  song.beats = res.beats || null;
  if (song.source === 'db') {
    const existing = await storage.getSong(song.dbId);
    if (existing) {
      existing.charts = res.charts;
      existing.bpm = res.bpm;
      existing.offset = res.offset;
      existing.beats = song.beats;
      await storage.putSong(existing);
    }
  }
  return song.charts;
}

/* ---------- playlist ---------- */
export function makePlaylist(songs, opts = {}) {
  let arr = songs.slice();
  if (opts.shuffle) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  }
  return arr;
}

export function randomRwandanSong() {
  const arr = library.filter((s) => s.isRwandan);
  if (!arr.length) return null;
  return arr[Math.floor(Math.random() * arr.length)];
}

/* ---------- export / import library JSON ---------- */
export async function exportLibraryJSON() {
  const songs = library.filter((s) => s.source !== 'demo').map((s) => ({
    title: s.title, artist: s.artist, album: s.album, genre: s.genre,
    bpm: s.bpm, offset: s.offset, duration: s.duration, size: s.size,
    isRwandan: s.isRwandan, favorite: s.favorite, charts: s.charts, cover: s.cover,
    beats: s.beats || null, dedupeKey: s.dedupeKey
  }));
  const scores = await storage.getAllScores();
  const settings = storage.loadSettings();
  return JSON.stringify({ version: 1, songs, scores, settings }, null, 2);
}

export async function importLibraryJSON(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  let count = 0;
  if (Array.isArray(data.songs)) {
    for (const s of data.songs) {
      const song = {
        title: s.title, artist: s.artist, album: s.album, genre: s.genre,
        bpm: s.bpm, offset: s.offset, duration: s.duration, size: s.size,
        isRwandan: !!s.isRwandan, favorite: !!s.favorite, cover: s.cover || null,
        charts: s.charts || null, beats: Array.isArray(s.beats) ? s.beats : null,
        dedupeKey: s.dedupeKey || (s.title + '|' + (s.size || 0)),
        createdAt: Date.now()
      };
      await storage.addSongNoDup(song);
      count++;
    }
  }
  if (Array.isArray(data.scores)) {
    for (const sc of data.scores) { const c = { ...sc }; delete c.id; await storage.putScore(c); }
  }
  if (data.settings) storage.saveSettings(data.settings);
  await loadLibrary();
  return count;
}
