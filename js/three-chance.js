// Five-chance rule for the Lives mode.
// A run starts with 5 hearts. Each miss (untapped tile, wrong lane, or early
// release of a long tile) costs exactly one heart. Misses count across the
// whole song and do not need to be in a row. The engine reports one miss per
// tile only, so one mistake never removes two hearts. The run ends after the
// fifth miss.

export const MAX_CHANCES = 5;

// Warning to show after a miss leaves this many hearts. The keys are i18n keys.
export function chanceNotice(lives) {
  if (lives === 4) return 'chanceFour';
  if (lives === 3) return 'chanceThree';
  if (lives === 2) return 'chanceTwo';
  if (lives === 1) return 'chanceOne';
  return null;
}

// Apply one miss to a run. Returns the hearts left, whether the run fails,
// and the warning key to show (null when there is no warning).
export function applyMissRule({ lives, gameMode = 'lives' }) {
  const before = Number.isFinite(lives) ? Math.max(0, lives) : MAX_CHANCES;
  if (gameMode === 'classic') {
    // Classic: one miss ends the run. Hearts are kept for display.
    return { lives: before, fail: true, notice: null };
  }
  const left = Math.max(0, before - 1);
  return { lives: left, fail: left <= 0, notice: chanceNotice(left) };
}
