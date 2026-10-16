// Tiny mood state machine. The mood drives the mascot's face and its line of
// encouragement. Subscribers (mascot, UI) react to changes.

export const MOODS = ['idle', 'happy', 'excited', 'sad', 'thinking'];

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
