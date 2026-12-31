// Beat-by-beat sound: pure scheduling logic (no DOM, no AudioContext).
// A tile plays one buffer segment only: from its charted beat to the next
// charted tile (or until the hold ends). Misses and wrong lanes play nothing.
// The player holds at most one segment, so segments never overlap.
export const FADE_IN = 0.012;
export const FADE_OUT = 0.06;
export const RELEASE_FADE = 0.08;
export const OVERLAP_FADE = 0.02;

function clampDuration(end, songDuration) {
  let e = Number(end);
  if (!Number.isFinite(e)) return null;
  if (Number.isFinite(songDuration) && songDuration > 0) e = Math.min(e, songDuration);
  return e;
}

// Segment for a successful tap on a tile. Tap tiles last until the next
// charted tile (tile.segmentEnd). Hold tiles last for the hold length.
export function tileSegment(tile, songDuration) {
  if (!tile) return null;
  const start = Math.max(0, Number(tile.targetTime) || 0);
  const end = clampDuration(tile.hold ? tile.endTime : tile.segmentEnd, songDuration);
  if (end === null || end - start < 0.02) return null;
  return {
    offset: start,
    duration: end - start,
    fadeIn: FADE_IN,
    fadeOut: tile.hold ? RELEASE_FADE : FADE_OUT,
    hold: !!tile.hold
  };
}

// Hold tile continued after a pause: start from the current song position and
// play until the hold ends.
export function holdResumeSegment(tile, fromTime, songDuration) {
  if (!tile || !tile.hold) return null;
  const start = Math.max(0, Number(tile.targetTime) || 0, Number(fromTime) || 0);
  const end = clampDuration(tile.endTime, songDuration);
  if (end === null || end - start < 0.02) return null;
  return { offset: start, duration: end - start, fadeIn: FADE_IN, fadeOut: RELEASE_FADE, hold: true };
}

// One-at-a-time segment player. backend = { play(seg) -> handle, stop(handle, fade) }.
export function createBeatPlayer(backend) {
  let current = null;
  let plays = 0;
  let stops = 0;
  const played = new Set(); // a tile's segment is never replayed

  function stop(fade = RELEASE_FADE) {
    if (!current) return;
    const c = current;
    current = null;
    stops++;
    try { backend.stop(c.handle, fade); } catch (e) { /* ignore */ }
  }

  function start(seg, tileIndex) {
    stop(OVERLAP_FADE);
    if (!seg) return null;
    plays++;
    const handle = backend.play(seg);
    current = { handle, seg, tileIndex };
    return seg;
  }

  function play(tile, songDuration) {
    if (!tile) return null;
    if (played.has(tile.index)) return null;
    played.add(tile.index);
    return start(tileSegment(tile, songDuration), tile.index);
  }

  function resumeHold(tile, fromTime, songDuration) {
    return start(holdResumeSegment(tile, fromTime, songDuration), tile ? tile.index : null);
  }

  return {
    play,
    resumeHold,
    stop,
    get current() { return current; },
    get playing() { return !!current; },
    get plays() { return plays; },
    get stops() { return stops; }
  };
}
