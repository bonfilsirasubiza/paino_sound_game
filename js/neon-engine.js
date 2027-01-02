// Neon 4-lane beat engine, driven by real beat times from the song chart.
// Pure logic: no DOM, no timers, no audio. The caller passes the song clock
// value (seconds on the audio clock) to every call. This makes the game loop
// deterministic and lets the unit tests drive it with a mock clock.
//
// Rules implemented here:
//   - 4 lanes, exactly one live tile at any moment.
//   - A tile spawns at the top, reaches the tap line on its charted beat,
//     keeps its speed and slides off the bottom of the board.
//   - The next tile starts only after the previous tile has left the board,
//     and it targets the next charted beat it can reach with a full travel.
//   - A tile that leaves untapped is a miss. Each tile is scored once.
//   - The next lane is random among the 3 lanes not used by the previous tile.
//   - Hold tiles (every 4th) last one local beat and need press and hold.
//   - Targets come from chart beats when present (tempo changes stay in sync),
//     otherwise from the BPM / first-beat grid. Nothing is guessed.
//   - Early or late taps never shift the chart: targets and exit times depend
//     only on the chart and the clock.

export const NEON_LANES = 4;
export const DEFAULT_WINDOWS = { perfect: 0.050, great: 0.100, good: 0.150 };
// Every 4th tile (indices 3, 7, 11, ...) is a long hold tile.
export const HOLD_EVERY = 4;
export const HOLD_BEATS = 1;
// Extra travel past the hit line, as a fraction of the travel time, before the
// tile has fully left the bottom of the board. The renderer passes its exact
// screen value so the tile leaves out of sight at the right time.
export const DEFAULT_EXIT_FRACTION = 0.12;
const EPS = 1e-6;
const MAX_GRID_SECONDS = 6 * 60 * 60;

export function isHoldIndex(index) {
  return index > 0 && index % HOLD_EVERY === HOLD_EVERY - 1;
}

function isFiniteNumber(v) {
  return v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
}

// Read BPM and first-beat offset from the song data. Nothing is guessed:
// missing or invalid values produce a readable error.
export function resolveSongTiming(song, chart) {
  const bpmRaw = isFiniteNumber(song && song.bpm) ? song.bpm
    : (isFiniteNumber(chart && chart.bpm) ? chart.bpm : null);
  const offsetRaw = isFiniteNumber(song && song.offset) ? song.offset
    : (isFiniteNumber(chart && chart.offset) ? chart.offset : null);
  const missing = [];
  if (!(Number(bpmRaw) > 0)) missing.push('BPM');
  if (offsetRaw === null) missing.push('first-beat offset');
  return {
    ok: missing.length === 0,
    bpm: missing.includes('BPM') ? null : Number(bpmRaw),
    offset: offsetRaw === null ? null : Number(offsetRaw),
    missing,
    error: missing.length ? 'Missing ' + missing.join(' and ') + ' in the song data.' : ''
  };
}

export function beatDurationFor(bpm) {
  return 60 / bpm;
}

export function beatsPerTileFor(bpm) {
  const beat = beatDurationFor(bpm);
  // Small epsilon keeps exact multiples (for example 0.8 / 0.4 = 2) stable.
  return Math.max(1, Math.ceil((0.8 / beat) - 1e-9));
}

export function gridGapFor(bpm) {
  return beatsPerTileFor(bpm) * beatDurationFor(bpm);
}

// Clean a list of beat times (seconds). Returns a sorted, unique, non-negative
// list capped at maxTime when the song length is known.
export function cleanBeatTimes(beats, maxTime) {
  if (!Array.isArray(beats)) return [];
  const out = [];
  for (const b of beats) {
    const n = Number(b);
    if (Number.isFinite(n) && n >= 0) out.push(n);
  }
  out.sort((a, b) => a - b);
  const uniq = [];
  for (const n of out) {
    if (!uniq.length || n - uniq[uniq.length - 1] > 1e-4) uniq.push(n);
  }
  if (Number.isFinite(maxTime) && maxTime > 0) {
    return uniq.filter((n) => n <= maxTime + 1e-9);
  }
  return uniq;
}

export function createNeonEngine(opts = {}) {
  const timing = resolveSongTiming(
    { bpm: opts.bpm, offset: opts.offset },
    null
  );
  if (!timing.ok) throw new Error('Neon engine: ' + timing.error);
  const bpm = timing.bpm;
  const offset = timing.offset;
  if (!(bpm > 0) || !Number.isFinite(bpm)) throw new Error('Neon engine: BPM must be greater than zero.');
  if (!Number.isFinite(offset)) throw new Error('Neon engine: offset must be a finite number of seconds.');

  const w = Object.assign({}, DEFAULT_WINDOWS, opts.windows || {});
  if (!(w.perfect >= 0 && w.great >= w.perfect && w.good >= w.great)) {
    throw new Error('Neon engine: windows must be ordered perfect <= great <= good.');
  }
  const windowScale = Number(opts.windowScale) > 0 ? Number(opts.windowScale) : 1;
  const windows = {
    perfect: w.perfect * windowScale,
    great: w.great * windowScale,
    good: w.good * windowScale
  };
  const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
  const maxTargetTime = Number.isFinite(Number(opts.maxTargetTime)) ? Number(opts.maxTargetTime) : Infinity;
  const exitFraction = Number.isFinite(Number(opts.exitFraction)) && Number(opts.exitFraction) >= 0
    ? Number(opts.exitFraction) : DEFAULT_EXIT_FRACTION;
  // Travel scale: > 1 makes tiles move slower (longer travel from the top to
  // the hit line). The slide after the beat stays the same, and the engine
  // skips beats that no longer fit, so tiles never overlap.
  const travelScale = Number.isFinite(Number(opts.travelScale)) && Number(opts.travelScale) > 0
    ? Number(opts.travelScale) : 1;
  const onSpawn = typeof opts.onSpawn === 'function' ? opts.onSpawn : null;
  const onComplete = typeof opts.onComplete === 'function' ? opts.onComplete : null;

  const beatDuration = beatDurationFor(bpm);
  const beatsPerTile = beatsPerTileFor(bpm);
  const gridGap = beatsPerTile * beatDuration;
  // Travel time from the top of the board to the hit line, and the extra time
  // the tile needs to slide off the bottom out of sight. Travel + slide equals
  // one beat-grid gap, so back-to-back beats line up exactly with no overlap.
  // The slide is never shorter than the late hit window, so a late-but-valid
  // tap still lands on a tile that is on the board.
  const physicalSlide = (gridGap * exitFraction) / (1 + exitFraction);
  const minSlide = windows.good + 0.01;
  let travelTime, slideTime;
  if (minSlide > physicalSlide && gridGap - minSlide > 0.1) {
    slideTime = minSlide;
    travelTime = (gridGap - slideTime) * travelScale;
  } else {
    const baseTravel = gridGap / (1 + exitFraction);
    travelTime = baseTravel * travelScale;
    slideTime = gridGap - baseTravel;
  }
  const effectiveExit = slideTime / travelTime;

  // Charted beat times. If the chart has no beats, fall back to the pure BPM
  // and first-beat grid (never a guessed value: both are validated above).
  let candidates = cleanBeatTimes(opts.beats, maxTargetTime);
  if (!candidates.length) {
    const end = Number.isFinite(maxTargetTime) ? maxTargetTime : offset + MAX_GRID_SECONDS;
    let t = offset;
    if (t < 0) t += Math.ceil(-t / beatDuration - 1e-9) * beatDuration;
    for (; t <= end + 1e-9; t += beatDuration) candidates.push(+t.toFixed(6));
  }

  let mounted = false;
  let paused = false;
  let lastNow = null;
  let pausedAt = null;
  let live = [];        // tiles still on the board (max 1)
  let pending = null;   // { target, candIndex, spawnTime } next tile to start
  let candPtr = 0;      // next candidate beat to consider
  let tileSeq = 0;
  let lastLane = -1;
  let spawned = 0;
  let exited = 0;
  let skipped = 0;
  let hits = 0;
  let misses = 0;

  function laneFor(previous) {
    // rng is clamped so a bad random source can never return an invalid lane.
    const r = Number(rng());
    const unit = Number.isFinite(r) ? Math.min(0.999999999, Math.max(0, r)) : 0;
    if (previous < 0) return Math.floor(unit * NEON_LANES);
    const pool = [];
    for (let l = 0; l < NEON_LANES; l++) if (l !== previous) pool.push(l);
    return pool[Math.floor(unit * pool.length)];
  }

  function beatAfter(target) {
    for (let i = 0; i < candidates.length; i++) {
      if (candidates[i] > target + EPS) return candidates[i] - target;
    }
    return beatDuration;
  }

  // First candidate beat (at or after fromIndex) whose target is at least
  // minTravelTime away, so a tile that starts there still gets a full travel.
  function reachableIndex(fromIndex, minTravelTime) {
    for (let j = Math.max(0, fromIndex); j < candidates.length; j++) {
      if (candidates[j] - travelTime >= minTravelTime - EPS) return j;
    }
    return -1;
  }

  function spawn(index) {
    if (live.length) throw new Error('Neon engine invariant: tried to spawn while a tile is live.');
    if (index < 0 || index >= candidates.length) return null;
    const target = candidates[index];
    const hold = isHoldIndex(tileSeq);
    const length = hold ? Math.min(beatDuration * HOLD_BEATS, Math.max(0.1, beatAfter(target))) : 0;
    const endTime = target + length;
    const baseExit = (hold ? endTime : target) + slideTime;
    const nextIndex = reachableIndex(index + 1, baseExit);
    const nextTarget = nextIndex >= 0 ? candidates[nextIndex] : target + gridGap;
    const tile = {
      index: tileSeq,
      candIndex: index,
      lane: laneFor(lastLane),
      targetTime: target,
      spawnTime: target - travelTime,
      travelTime,
      exitFraction: effectiveExit,
      spacing: beatAfter(target),
      length,
      hold,
      endTime,
      exitTime: baseExit,
      baseExit,
      segmentEnd: nextTarget,
      holding: false,
      holdDone: false,
      pressTime: null,
      rating: null,
      hit: false,
      missed: false,
      wrongLane: false,
      lateClosed: false,
      reported: false,
      spawnedAt: spawned
    };
    live.push(tile);
    spawned++;
    tileSeq++;
    candPtr = index + 1;
    if (onSpawn) onSpawn(tile);
    return tile;
  }

  // Schedule the next tile after the previous one left the board: pick the
  // next charted beat it can reach with a full travel time. After a long lag
  // (hidden tab) the beat is chosen from the current time, never from the past.
  function scheduleAfter(exitAt, now) {
    if (pending || live.length) return;
    // A small tolerance keeps normal frame jitter from skipping a beat.
    const leftAt = Math.max(exitAt, (Number.isFinite(now) ? now : exitAt) - 0.06);
    const j = reachableIndex(candPtr, leftAt);
    if (j < 0) return;
    skipped += Math.max(0, j - candPtr);
    pending = { target: candidates[j], candIndex: j, spawnTime: candidates[j] - travelTime };
    candPtr = j + 1;
  }

  function scheduleFirst() {
    if (!candidates.length) { pending = null; candPtr = 0; return; }
    pending = { target: candidates[0], candIndex: 0, spawnTime: candidates[0] - travelTime };
    candPtr = 1;
  }

  // The single tile that can still be hit: on the board, not hit, not missed,
  // not past its late window, and not already being held.
  function judgeable() {
    const tile = live[0];
    if (!tile) return null;
    if (tile.hit || tile.missed || tile.lateClosed) return null;
    if (tile.hold && tile.holding) return null;
    return tile;
  }

  function tick(now) {
    const events = [];
    if (!mounted || paused) return events;
    const t = Number(now);
    if (!Number.isFinite(t)) return events;
    lastNow = t;

    // Hold tile held to the end: complete it, then it slides off.
    const tile = live[0];
    if (tile) {
      if (tile.hold && tile.holding && t >= tile.endTime) {
        tile.holding = false;
        tile.holdDone = true;
        hits++;
        events.push({ type: 'holdComplete', lane: tile.lane, tile, rating: tile.rating, offsetMs: 0 });
      }
      if (!tile.hit && !tile.missed && !(tile.hold && tile.holding) && t > tile.targetTime + windows.good) {
        tile.lateClosed = true;
      }
      // The tile has left the bottom of the board.
      if (t >= tile.exitTime) {
        live.shift();
        exited++;
        tile.reported = true;
        if (!tile.hit && !tile.missed) {
          // Left untapped: exactly one miss for this tile.
          tile.missed = true;
          misses++;
          events.push({ type: 'miss', rating: 'miss', lane: tile.lane, tile, offsetMs: (t - tile.targetTime) * 1000 });
          if (onComplete) onComplete(tile, true);
        } else if (onComplete) {
          onComplete(tile, false);
        }
        lastLane = tile.lane;
        scheduleAfter(tile.exitTime, t);
      }
    }

    // Start the next tile only after the previous tile has left.
    if (!live.length && pending && t >= pending.spawnTime - EPS) {
      const p = pending;
      pending = null;
      spawn(p.candIndex);
    }
    return events;
  }

  function rateFor(diff) {
    if (diff <= windows.perfect) return 'perfect';
    if (diff <= windows.great) return 'great';
    return 'good';
  }

  function press(lane, now, opts) {
    const out = { events: [], judgement: null };
    if (!mounted || paused) return out;
    const t = Number(now);
    const l = Number(lane);
    if (!Number.isFinite(t) || !Number.isInteger(l) || l < 0 || l >= NEON_LANES) return out;

    // Close expired tiles and process exits before judging this tap.
    lastNow = t;
    out.events.push(...tick(t));
    const tile = judgeable();
    if (!tile) {
      out.judgement = { type: 'stray', lane: l, tile: null, offsetMs: null, rating: null };
      return out;
    }
    const delta = t - tile.targetTime;
    if (tile.lane !== l) {
      // Wrong lane inside the hit window: the beat was played but on the wrong
      // lane. It costs exactly one miss for this tile and the tile closes, so
      // the chart never gives this beat a second tile or a second chance.
      if (delta >= -windows.good && delta <= windows.good) {
        tile.wrongLane = true;
        tile.missed = true;
        tile.lateClosed = true;
        misses++;
        const miss = {
          type: 'miss', rating: 'miss', lane: tile.lane, tile,
          offsetMs: delta * 1000, reason: 'wrongLane', wrongLane: l
        };
        out.events.push(miss);
        out.judgement = { type: 'wrongLane', lane: l, tile, offsetMs: delta * 1000, rating: 'miss' };
        return out;
      }
      out.judgement = { type: 'stray', lane: l, tile, offsetMs: delta * 1000, rating: null };
      return out;
    }
    if (opts && opts.hover) {
      // Hover play: the pointer is on the tile, so the hit is always Perfect,
      // even while the tile is still moving down the board.
      const hoverRating = 'perfect';
      tile.rating = hoverRating;
      tile.pressTime = t;
      if (!tile.hold) hits++;
      const hoverHit = {
        type: 'hit', rating: hoverRating, lane: tile.lane, tile,
        offsetMs: delta * 1000, absOffsetMs: Math.abs(delta) * 1000
      };
      out.judgement = hoverHit;
      out.events.push(hoverHit);
      tile.hit = true;
      if (tile.hold) tile.holding = true;
      return out;
    }
    const abs = Math.abs(delta);
    if (delta < -windows.good) {
      // Too early: the tile stays for a later on-beat tap.
      out.judgement = { type: 'early', lane: l, tile, offsetMs: delta * 1000, rating: null };
      return out;
    }
    if (delta > windows.good) {
      tile.lateClosed = true;
      out.judgement = { type: 'stray', lane: l, tile, offsetMs: delta * 1000, rating: null };
      return out;
    }
    const rating = rateFor(abs);
    tile.rating = rating;
    tile.pressTime = t;
    // A hold tile scores its hit when the hold completes; a tap tile now.
    if (!tile.hold) hits++;
    const hit = {
      type: 'hit', rating, lane: tile.lane, tile,
      offsetMs: delta * 1000, absOffsetMs: abs * 1000
    };
    out.judgement = hit;
    out.events.push(hit);
    tile.hit = true;
    if (tile.hold) {
      // Hold tiles score on the press, stay on the board and complete at
      // endTime while held. The next tile waits until this one slides off.
      tile.holding = true;
    }
    return out;
  }

  // Key / pointer release. Releasing a hold early is a miss; releasing within
  // the late-window grace before endTime completes it.
  function release(lane, now) {
    const out = { events: [], judgement: null };
    if (!mounted || paused) return out;
    const t = Number(now);
    const l = Number(lane);
    if (!Number.isFinite(t) || !Number.isInteger(l) || l < 0 || l >= NEON_LANES) return out;
    lastNow = t;
    out.events.push(...tick(t));
    const tile = live[0];
    if (!tile || !tile.hold || !tile.holding || tile.lane !== l) return out;
    const grace = Math.min(windows.good, 0.12);
    if (t >= tile.endTime - grace) {
      out.judgement = { type: 'holdComplete', lane: l, tile, offsetMs: 0, rating: tile.rating };
      out.events.push({ type: 'holdComplete', lane: l, tile, rating: tile.rating, offsetMs: 0 });
      tile.holding = false;
      tile.holdDone = true;
      hits++;
    } else {
      out.judgement = { type: 'holdRelease', lane: l, tile, offsetMs: (t - tile.targetTime) * 1000, rating: 'miss' };
      out.events.push({
        type: 'miss', rating: 'miss', lane: l, tile,
        offsetMs: (t - tile.targetTime) * 1000, reason: 'earlyRelease'
      });
      tile.holding = false;
      tile.holdDone = true;
      tile.hit = false;
      tile.missed = true;
      tile.lateClosed = true;
      // exitTime stays fixed: the chart never shifts because of a tap or release.
      misses++;
    }
    return out;
  }

  function autoplay(now) {
    const events = [...tick(now)];
    if (!mounted || paused) return events;
    const t = Number(now);
    const tile = judgeable();
    if (tile && t >= tile.targetTime - 0.001 && t <= tile.targetTime + windows.good) {
      const res = press(tile.lane, t);
      events.push(...res.events);
    }
    return events;
  }

  function pause(now) {
    if (!mounted) return false;
    paused = true;
    pausedAt = Number.isFinite(Number(now)) ? Number(now) : lastNow;
    return true;
  }

  function resume() {
    if (!mounted) return false;
    paused = false;
    pausedAt = null;
    return true;
  }

  function mount() {
    mounted = true;
    paused = false;
    return true;
  }

  function unmount() {
    mounted = false;
    paused = false;
    live = [];
    pending = null;
    return true;
  }

  function resetState() {
    live = [];
    pending = null;
    candPtr = 0;
    tileSeq = 0;
    lastLane = -1;
    spawned = 0;
    exited = 0;
    skipped = 0;
    hits = 0;
    misses = 0;
    paused = false;
    pausedAt = null;
    lastNow = null;
    scheduleFirst();
  }

  function restart() {
    resetState();
    return true;
  }

  // Normalised screen position: 0 = tile bottom at the top of the board,
  // 1 = tile bottom on the hit line, > 1 = sliding off below it. Calculated
  // from time remaining only. While paused the position is frozen.
  function positionAt(now, tileRef) {
    const tile = tileRef || live[0];
    if (!tile) return null;
    const t = paused ? (pausedAt !== null ? pausedAt : lastNow) : Number(now);
    if (t === null || !Number.isFinite(t)) return null;
    if (tile.hold && tile.holding) return 1;
    return 1 - (tile.targetTime - t) / travelTime;
  }

  function tilePosition(tile, now) {
    return positionAt(now, tile);
  }

  function snapshot(now) {
    return {
      mounted, paused,       bpm, offset, beatDuration, beatsPerTile, gridGap, travelTime,
      exitFraction: effectiveExit, slideTime, windows, nextTargetTime: pending ? pending.target : targetOf(candPtr),
      nextIndex: candPtr, lastLane, candidates: candidates.length,
      active: live[0] ? Object.assign({}, live[0]) : null,
      live: live.map((t) => Object.assign({}, t)),
      position: now === undefined ? null : positionAt(now),
      spawned, exited, completed: exited, skipped, hits, misses,
      tileIndex: tileSeq
    };
  }

  function targetOf(index) {
    if (index >= 0 && index < candidates.length) return candidates[index];
    return offset + index * gridGap;
  }

  function spacingFor(index) {
    const a = index >= 0 && index < candidates.length ? candidates[index] : offset + index * gridGap;
    const b = index + 1 >= 0 && index + 1 < candidates.length ? candidates[index + 1] : a + beatDuration;
    return b - a;
  }

  resetState();

  return {
    beatDuration, beatsPerTile, gridGap, travelTime, slideTime, windows, offset, bpm,
    exitFraction: effectiveExit, physicalExitFraction: exitFraction, maxTargetTime, candidates,
    tick, press, release, autoplay, pause, resume, mount, unmount, restart,
    positionAt, tilePosition, targetOf, spacingFor, snapshot, judgeable,
    get active() { return live[0] || null; },
    get live() { return live; },
    get liveCount() { return live.length; },
    get paused() { return paused; },
    get mounted() { return mounted; },
    get nextTargetTime() { return pending ? pending.target : targetOf(candPtr); },
    get spawned() { return spawned; },
    get exited() { return exited; },
    get completed() { return exited; },
    get skipped() { return skipped; },
    get hits() { return hits; },
    get misses() { return misses; }
  };
}

// Deterministic random source for tests and reproducible runs.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
