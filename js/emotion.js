import { C } from './tokens.js';
// Tiny mood state machine. The mood drives the mascot's face and its line of
// encouragement. Subscribers (mascot, UI) react to changes.

export const MOODS = ['idle', 'happy', 'excited', 'sad', 'thinking'];

// ---------------------------------------------------------------------------
// Player moods (optional daily check-in). These are chosen by the player only
// — never read from camera/mic/sensors. Each maps to a palette, a mascot
// expression and a recommendation profile used by Isomero.
// ---------------------------------------------------------------------------
export const PLAYER_MOODS = ['nezerewe', 'ituje', 'imbaraga', 'nitonze', 'mbabaye'];

export const MOOD_META = {
  nezerewe: { color: C.hexf2a24a, color2: C.hexef6b5a, mascot: 'excited', i18n: 'moodHappy',    recommend: { energy: 'med',  minBpm: 90,  maxBpm: 150, sort: 'happy' } },
  ituje:    { color: C.hex2fb6b6, color2: C.hex6fb7e8, mascot: 'happy',   i18n: 'moodCalm',     recommend: { energy: 'low',  minBpm: 0,   maxBpm: 105, sort: 'calm' } },
  imbaraga: { color: C.hexd4469b, color2: C.hexf2a24a, mascot: 'excited', i18n: 'moodEnergetic',recommend: { energy: 'high', minBpm: 120, maxBpm: 999, sort: 'fast' } },
  nitonze:  { color: C.hex5a9cf5, color2: C.hexdbe6ff, mascot: 'thinking',i18n: 'moodFocused',  recommend: { energy: 'med',  minBpm: 100, maxBpm: 135, sort: 'focus' } },
  mbabaye:  { color: C.hex9b8fd6, color2: C.hexe0a6bd, mascot: 'sad',     i18n: 'moodDown',     recommend: { energy: 'low',  minBpm: 0,   maxBpm: 100, sort: 'soothe' } }
};

export function getMoodColor(id, second = false) {
  const m = MOOD_META[id];
  if (!m) return null;
  return second ? m.color2 : m.color;
}
export function moodLabelKey(id) { return MOOD_META[id] ? MOOD_META[id].i18n : 'moodCalm'; }
export function mascotMoodFor(id) { return MOOD_META[id] ? MOOD_META[id].mascot : 'idle'; }
export function recommendProfile(id) { return MOOD_META[id] ? MOOD_META[id].recommend : MOOD_META.nitonze.recommend; }

let mood = 'idle';
const listeners = new Set();

export function setMood(next) {
  if (!MOODS.includes(next) || next === mood) return mood;
  mood = next;
  listeners.forEach((fn) => { try { fn(mood); } catch (e) { /* noop */ } });
  return mood;
}

export function getMood() { return mood; }

export function onMoodChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Map a finished game to a mood plus an i18n key for the mascot's line.
export function moodFromResults(r) {
  if (!r) return { mood: 'idle', line: 'mascotHi' };
  if (r.fail) return { mood: 'sad', line: 'mascotTryAgain' };
  const g = r.grade;
  if (g === 'S' || g === 'A') return { mood: 'excited', line: 'mascotAmazing' };
  if (g === 'B' || g === 'C') return { mood: 'happy', line: 'mascotNice' };
  return { mood: 'thinking', line: 'mascotKeepGoing' };
}
