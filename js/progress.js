// ---------------------------------------------------------------------------
// Local progression: coins, unlocks, referral, account stub, VIP stub,
// analytics events and the local leaderboard.
//
// Everything lives on the device (localStorage + the existing IndexedDB score
// store). There is no server and no network call.
// ---------------------------------------------------------------------------

import * as storage from './storage.js';
import * as i18n from './i18n.js';
import { CONFIG } from './config.js';

const KEY = 'ishema_progress_v1';
const ANALYTICS_KEY = 'ishema_analytics_v1';

// Pre-rebrand keys. Copied forward once so players keep coins, unlocks and
// analytics across the rename.
const LEGACY_KEY = 'injyana_progress_v1';
const LEGACY_ANALYTICS_KEY = 'injyana_analytics_v1';

function migrateLegacyKeys() {
  try {
    if (!localStorage.getItem(KEY)) {
      const old = localStorage.getItem(LEGACY_KEY);
      if (old) localStorage.setItem(KEY, old);
    }
    if (!localStorage.getItem(ANALYTICS_KEY)) {
      const oldA = localStorage.getItem(LEGACY_ANALYTICS_KEY);
      if (oldA) localStorage.setItem(ANALYTICS_KEY, oldA);
    }
  } catch (e) { /* ignore */ }
}
migrateLegacyKeys();

const DEFAULT = {
  coins: CONFIG.startingCoins,
  owned: [],                 // unlocked song ids
  adsRemoved: false,
  vip: false,
  account: null,             // { id, name, created }  (account stub)
  referral: { code: null, redeemed: [], usedMyCode: false },
  firstLaunch: null,
  daysPlayed: [],
  totalRuns: 0,
  createdAt: null,
  xp: 0,                     // experience for the level/rank ring
  mood: null,                // last chosen player mood (optional check-in)
  moodDay: null,             // day stamp of that choice (prompt at most 1x/day)
  ratings: {},               // per-song personal rating (1-5)
  goldStars: {},             // songId -> time it was first completed (replays keep the first)
  songLevels: {},            // songId -> highest unlocked level (faster tiles per level)
  boardPhoto: null,          // optional player photo shown inside the lane board
  lastSongId: null           // most recently played song (Home "Continue")
};

// Highest level a song can reach. Each level makes the tiles move faster.
export const MAX_SONG_LEVEL = 10;

const RANKS = ['Beginner', 'Performer', 'Star', 'Idol', 'Legend'];

let cache = null;

function load() {
  if (cache) return cache;
  let data = null;
  try { data = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { /* ignore */ }
  cache = Object.assign({}, DEFAULT, data || {});
  // English-only: rename the old Kinyarwanda default guest name once.
  if (cache.account && cache.account.guest && cache.account.name === 'Umukinnyi') cache.account.name = i18n.t('defaultPlayerName');
  if (!cache.createdAt) {
    cache.createdAt = Date.now();
    if (!cache.firstLaunch) cache.firstLaunch = dayStamp();
    cache.account = makeAccount();
    cache.referral.code = makeReferralCode();
    save();
  }
  return cache;
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch (e) { /* ignore */ }
}

function dayStamp(d = new Date()) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function makeAccount() {
  const id = 'guest-' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  return { id, name: i18n.t('defaultPlayerName'), guest: true, created: Date.now() };
}

function makeReferralCode() {
  const n = Math.floor(Math.random() * 9000 + 1000);
  return CONFIG.referralCodePrefix + n;
}

/* ---------------- coins & purchases ---------------- */
export function getCoins() { return load().coins; }

export function addCoins(n) {
  const p = load();
  p.coins = Math.max(0, (p.coins || 0) + Math.round(n || 0));
  save();
  return p.coins;
}

export function spendCoins(n) {
  const p = load();
  if (p.coins < n) return false;
  p.coins -= n;
  save();
  return true;
}

export function markAdsRemoved() { const p = load(); p.adsRemoved = true; save(); }
export function adsRemoved() { return !!load().adsRemoved; }

export function setVip(v) { const p = load(); p.vip = !!v; save(); }
export function isVip() { return !!load().vip; }

/* ---------------- song unlocking ---------------- */
export function isOwned(songId) { return load().owned.indexOf(songId) !== -1; }

export function unlockSong(songId, price) {
  const p = load();
  if (p.owned.indexOf(songId) !== -1) return { ok: true, owned: true };
  const cost = Math.max(0, price || 0);
  if (p.coins < cost) return { ok: false, enough: false, coins: p.coins };
  p.coins -= cost;
  p.owned.push(songId);
  save();
  recordEvent('unlock', { songId, cost });
  return { ok: true, owned: true, coins: p.coins };
}

/** A song is playable when it is free (price 0 / demo starter) or owned. */
export function isSongUnlocked(song) {
  if (!song) return true;
  const price = song.unlockPrice || 0;
  if (price <= 0) return true;
  return isOwned(song.id);
}

/* ---------------- referral ("Tumira inshuti") ---------------- */
export function getMyReferralCode() { return load().referral.code; }

export function redeemReferral(code) {
  const p = load();
  const clean = String(code || '').trim().toUpperCase();
  if (!clean) return { ok: false, reason: 'empty' };
  if (clean === p.referral.code) return { ok: false, reason: 'own' };
  if (p.referral.usedMyCode) return { ok: false, reason: 'already' };
  // A code is accepted once per device (local only, no server validation).
  p.referral.usedMyCode = true;
  p.referral.redeemed.push({ code: clean, date: Date.now() });
  p.coins = (p.coins || 0) + CONFIG.referralReward;
  save();
  recordEvent('referral_redeemed', { reward: CONFIG.referralReward });
  return { ok: true, reward: CONFIG.referralReward, coins: p.coins };
}

export function referralUsed() { return load().referral.usedMyCode; }

/* ---------------- account stub ---------------- */
export function getAccount() { return load().account; }

export function setAccountName(name) {
  const p = load();
  p.account = Object.assign({}, p.account, { name: String(name || '').slice(0, 24) || i18n.t('defaultPlayerName') });
  save();
  return p.account;
}

// Player profile picture, stored on the device as a small image data URL.
// Pass null (or an empty value) to go back to the default avatar.
export function setAccountAvatar(dataUrl) {
  const p = load();
  const ok = typeof dataUrl === 'string' && /^data:image\//.test(dataUrl) && dataUrl.length < 400000;
  p.account = Object.assign({}, p.account, { avatar: ok ? dataUrl : null });
  save();
  return p.account;
}

// Online profile picture link. Accepts only http(s) links. An empty value goes
// back to the default avatar. Returns true when the value was saved.
export function setAccountAvatarUrl(url) {
  const p = load();
  const raw = typeof url === 'string' ? url.trim() : '';
  if (!raw) {
    p.account = Object.assign({}, p.account, { avatar: null });
    save();
    return true;
  }
  const ok = /^https?:\/\/[^\s]+$/i.test(raw) && raw.length <= 500;
  if (!ok) return false;
  p.account = Object.assign({}, p.account, { avatar: raw });
  save();
  return true;
}

/* ---------------- first-time gold star ---------------- */
// The first time a song is completed with fewer than 3 misses, it gets one
// gold star. Replays never add another. Saved on the device.
export function hasGoldStar(songId) {
  if (!songId) return false;
  const p = load();
  return !!(p.goldStars && p.goldStars[songId]);
}

export function awardGoldStar(songId) {
  if (!songId) return false;
  if (hasGoldStar(songId)) return false;
  const p = load();
  p.goldStars = p.goldStars || {};
  p.goldStars[songId] = Date.now();
  save();
  recordEvent('gold_star', { songId });
  return true;
}

// Per-song level. Level 1 is the base speed. Completing the song unlocks the
// next level for that song only; a new player starts again at level 1.
export function getSongLevel(songId) {
  const p = load();
  const lv = p.songLevels && songId ? Number(p.songLevels[songId]) : 1;
  return Math.max(1, Math.min(MAX_SONG_LEVEL, Math.round(lv) || 1));
}

export function completeSongLevel(songId) {
  const cur = getSongLevel(songId);
  if (!songId) return { level: cur, leveledUp: false, maxed: cur >= MAX_SONG_LEVEL };
  if (cur >= MAX_SONG_LEVEL) return { level: cur, leveledUp: false, maxed: true };
  const p = load();
  p.songLevels = p.songLevels || {};
  const next = cur + 1;
  p.songLevels[songId] = next;
  save();
  return { level: next, leveledUp: true, maxed: next >= MAX_SONG_LEVEL };
}

// Player photo for the playing board (data URL), stored on this device.
export function getBoardPhoto() { return load().boardPhoto || null; }
export function setBoardPhoto(dataUrl) {
  const p = load();
  p.boardPhoto = dataUrl || null;
  save();
  return p.boardPhoto;
}

export function getGoldStarCount() {
  const p = load();
  return p.goldStars ? Object.keys(p.goldStars).length : 0;
}

/* ---------------- analytics (local only) ---------------- */
export function recordEvent(name, data = {}) {
  try {
    const arr = JSON.parse(localStorage.getItem(ANALYTICS_KEY) || '[]');
    arr.push({ name, ts: Date.now(), data });
    // keep the log bounded
    if (arr.length > 500) arr.splice(0, arr.length - 500);
    localStorage.setItem(ANALYTICS_KEY, JSON.stringify(arr));
  } catch (e) { /* ignore */ }
}

export function markDailyPlay() {
  const p = load();
  const d = dayStamp();
  if (p.daysPlayed.indexOf(d) === -1) { p.daysPlayed.push(d); recordEvent('daily_play', { day: d }); }
  p.totalRuns = (p.totalRuns || 0) + 1;
  save();
  recordEvent('run_complete', { totalRuns: p.totalRuns });
}

function daysBetween(a, b) {
  return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);
}

/** Day-1 / day-7 / day-30 return status, computed locally from the play log. */
export function getRetention() {
  const p = load();
  const first = p.firstLaunch;
  const played = p.daysPlayed || [];
  const hit = (target) => played.some((d) => daysBetween(first, d) === target);
  return {
    firstLaunch: first,
    daysPlayed: played.length,
    day1: hit(1),
    day7: hit(7),
    day30: hit(30),
    totalRuns: p.totalRuns || 0
  };
}

export function getAnalyticsCounts() {
  let arr = [];
  try { arr = JSON.parse(localStorage.getItem(ANALYTICS_KEY) || '[]'); } catch (e) { /* ignore */ }
  const counts = {};
  for (const e of arr) counts[e.name] = (counts[e.name] || 0) + 1;
  return counts;
}

/* ---------------- local leaderboard ---------------- */
export async function getLocalLeaderboard(limit = 20) {
  let scores = [];
  try { scores = await storage.getAllScores(); } catch (e) { /* ignore */ }
  const best = new Map();
  for (const s of scores) {
    const key = s.songId + '|' + s.difficulty;
    const prev = best.get(key);
    if (!prev || s.score > prev.score) best.set(key, s);
  }
  const names = { normal: 'normal', easy: 'easy', hard: 'hard', expert: 'expert' };
  return Array.from(best.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s, i) => ({
      rank: i + 1,
      name: (getAccount() && getAccount().name) || i18n.t('defaultPlayerName'),
      songTitle: s.songTitle || s.songId,
      difficulty: names[s.difficulty] || s.difficulty,
      score: s.score,
      stars: s.stars || 0,
      grade: s.grade || ''
    }));
}

/* ---------------- coins reward for a run ---------------- */
export function computeRunReward(results) {
  if (!results || results.fail) return 0;
  const starCoins = (results.stars || 0) * CONFIG.coinsPerStar;
  const perfectCoins = Math.min(CONFIG.coinRewardCap, (results.perfect || 0) * CONFIG.coinsPerPerfect);
  const vipMul = isVip() ? 2 : 1;
  return Math.min(CONFIG.coinRewardCap * 2, Math.round((starCoins + perfectCoins) * vipMul));
}

export function grantRunReward(results) {
  const amount = computeRunReward(results);
  if (amount > 0) addCoins(amount);
  if (!results || !results.fail) {
    const gain = (results && results.stars ? results.stars * 20 : 0)
      + Math.min(60, (results && results.perfect) || 0);
    addXp(gain);
  }
  markDailyPlay();
  return amount;
}

/* ---------------- personal song rating ---------------- */
export function getSongRating(songId) {
  const p = load();
  return (p.ratings && p.ratings[songId]) || 0;
}

export function setSongRating(songId, stars) {
  const p = load();
  p.ratings = p.ratings || {};
  p.ratings[songId] = Math.max(0, Math.min(5, Math.round(stars || 0)));
  save();
  return p.ratings[songId];
}

/* ---------------- last played song ---------------- */
export function getLastSong() { return load().lastSongId; }
export function setLastSong(id) { const p = load(); p.lastSongId = id || null; save(); return p.lastSongId; }

/* ---------------- mood check-in (player-chosen only) ---------------- */
export function getMood() { return load().mood; }
export function setMood(id) {
  const p = load();
  p.mood = id || null;
  p.moodDay = id ? dayStamp() : null;
  save();
  return p.mood;
}
export function moodCheckedToday() {
  const p = load();
  return !!p.mood && p.moodDay === dayStamp();
}

/* ---------------- level / XP / rank ---------------- */
export function getXp() { return load().xp || 0; }
export function addXp(n) {
  const p = load();
  p.xp = Math.max(0, (p.xp || 0) + Math.round(n || 0));
  save();
  return p.xp;
}
export function getLevelInfo() {
  const xp = load().xp || 0;
  const level = Math.floor(Math.sqrt(xp / 120)) + 1;
  const cur = 120 * Math.pow(level - 1, 2);
  const next = 120 * Math.pow(level, 2);
  const into = xp - cur, need = next - cur;
  const rank = RANKS[Math.min(RANKS.length - 1, Math.floor((level - 1) / 4))];
  return { level, xp, into, need, pct: need ? Math.round((into / need) * 100) : 0, rank };
}

/* ---------------- testing helper ---------------- */
export function _reset() {
  cache = null;
  try { localStorage.removeItem(KEY); localStorage.removeItem(ANALYTICS_KEY); } catch (e) { /* ignore */ }
}

export function _goldStars() {
  const p = load();
  return Object.assign({}, p.goldStars || {});
}
