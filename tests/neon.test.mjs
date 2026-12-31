import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createNeonEngine, resolveSongTiming, beatsPerTileFor, beatDurationFor,
  gridGapFor, mulberry32, NEON_LANES
} from '../js/neon-engine.js';

const BPM_LIST = [60, 90, 120, 160, 200];
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const HOLD_EVERY = 4;

// Target time on the pure beat grid: base spacing plus one beat for every hold
// tile before this index (hold tiles are indices 3, 7, 11, ...).
function expectedTarget(bpm, offset, i) {
  const beat = beatDurationFor(bpm);
  return offset + i * gridGapFor(bpm) + Math.floor(i / HOLD_EVERY) * beat;
}

class MockClock {
  constructor(t = 0) { this.t = t; }
  now() { return this.t; }
  advance(dt) { this.t += dt; return this.t; }
  set(t) { this.t = t; return this.t; }
}

function newEngine(extra = {}) {
  return createNeonEngine({
    bpm: 120, offset: 0, rng: mulberry32(12345), ...extra
  });
}

// Spawn the first tile by ticking at its spawn time.
function spawnFirst(engine) {
  engine.mount();
  const tile = engine.tick(engine.nextTargetTime - engine.travelTime) && engine.active;
  assert.ok(engine.active, 'first tile should spawn');
  return engine.active || tile;
}

// Hit the current tile on its beat and let it leave the board. Returns the
// press result.
function hitAndLeave(engine, tile, offset = 0) {
  const res = engine.press(tile.lane, tile.targetTime + offset);
  engine.tick(tile.exitTime);
  return res;
}

test('song timing is read from data and never guessed', () => {
  assert.equal(resolveSongTiming({}, {}).ok, false);
  assert.deepEqual(resolveSongTiming({}, {}).missing, ['BPM', 'first-beat offset']);
  assert.equal(resolveSongTiming({ bpm: 120 }, {}).ok, false);
  assert.equal(resolveSongTiming({}, { offset: 0, bpm: 120 }).ok, true);
  assert.equal(resolveSongTiming({ bpm: 0, offset: 0 }, {}).ok, false);
  assert.equal(resolveSongTiming({ bpm: 120, offset: 0 }, {}).ok, true);
  assert.throws(() => createNeonEngine({ offset: 0 }), /BPM/);
  assert.throws(() => createNeonEngine({ bpm: 120 }), /offset/);
  assert.throws(() => createNeonEngine({ bpm: -10, offset: 0 }), /BPM/);
});

test('beatsPerTile formula at 60, 90, 120, 160 and 200 BPM', () => {
  const expected = { 60: 1, 90: 2, 120: 2, 160: 3, 200: 3 };
  for (const bpm of BPM_LIST) {
    const beat = beatDurationFor(bpm);
    assert.ok(near(beat, 60 / bpm));
    assert.equal(beatsPerTileFor(bpm), Math.max(1, Math.ceil(0.8 / beat)));
    assert.equal(beatsPerTileFor(bpm), expected[bpm]);
    assert.ok(near(gridGapFor(bpm), expected[bpm] * 60 / bpm));
  }
});

test('travel + slide equals one beat-grid gap (constant tile speed)', () => {
  for (const bpm of BPM_LIST) {
    const e = newEngine({ bpm, exitFraction: 0.1 });
    assert.ok(near(e.travelTime * (1 + e.exitFraction), e.gridGap), bpm + ' BPM');
    assert.ok(near(e.slideTime, e.travelTime * e.exitFraction));
    const d = newEngine({ bpm });
    assert.ok(near(d.travelTime * (1 + d.exitFraction), d.gridGap), bpm + ' BPM default');
  }
});

test('all four lanes are used', () => {
  const engine = newEngine({ rng: mulberry32(7) });
  spawnFirst(engine);
  const seen = new Set();
  for (let i = 0; i < 200; i++) {
    const tile = engine.active;
    assert.ok(tile);
    seen.add(tile.lane);
    hitAndLeave(engine, tile);
  }
  assert.deepEqual([...seen].sort(), [0, 1, 2, 3]);
  assert.equal(NEON_LANES, 4);
});

test('no consecutive lane repeats across 10,000 tiles', () => {
  const engine = newEngine({ rng: mulberry32(99), bpm: 160 });
  spawnFirst(engine);
  const lanes = [];
  for (let i = 0; i < 10000; i++) {
    const tile = engine.active;
    assert.ok(tile, 'tile ' + i);
    lanes.push(tile.lane);
    const res = engine.press(tile.lane, tile.targetTime);
    assert.equal(res.judgement.type, 'hit');
    assert.equal(res.judgement.rating, 'perfect');
    engine.tick(tile.exitTime);
  }
  for (let i = 1; i < lanes.length; i++) {
    assert.notEqual(lanes[i], lanes[i - 1], 'repeat at tile ' + i);
    assert.ok(lanes[i] >= 0 && lanes[i] < 4);
  }
  const counts = [0, 0, 0, 0];
  for (const l of lanes) counts[l]++;
  assert.ok(counts.every((c) => c > 2400), 'lanes should be evenly random: ' + counts.join(','));
  // 10,000 recorded tiles, and the next tile is created right after the last exits
  assert.equal(engine.spawned, 10001);
  assert.equal(engine.exited, 10000);
});

test('one live tile at a time; next tile starts only after the previous left', () => {
  let maxLive = 0;
  let spawnWhileLive = 0;
  const clock = new MockClock(-2);
  let lastExit = -Infinity;
  let engine;
  engine = createNeonEngine({
    bpm: 120, offset: 0, rng: mulberry32(2024),
    onSpawn: (tile) => {
      if (engine.liveCount > 1) spawnWhileLive++;
      if (engine.spawned > 1 && tile.spawnTime < lastExit - 1e-6) spawnWhileLive++;
    },
    onComplete: (tile) => { lastExit = tile.exitTime; }
  });
  engine.mount();
  for (let step = 0; step < 7200; step++) {
    clock.advance(1 / 60);
    const t = clock.now();
    const events = engine.tick(t);
    if (engine.liveCount > maxLive) maxLive = engine.liveCount;
    assert.ok(engine.liveCount <= 1, 'more than one live tile');
    assert.ok(engine.spawned - engine.exited <= 1, 'spawned before previous left');
    assert.ok(engine.liveCount === engine.spawned - engine.exited);
    const tile = engine.judgeable();
    // leave every 5th tile untapped on purpose so misses happen
    if (tile && tile.index % 5 !== 4 && t >= tile.targetTime - 0.02 && t <= tile.targetTime + 0.05) {
      const res = engine.press(tile.lane, t);
      assert.equal(res.judgement.type, 'hit');
    }
    assert.ok(events.every((e) => e.type === 'miss' || e.type === 'hit' || e.type === 'holdComplete'));
  }
  assert.equal(maxLive, 1);
  assert.equal(spawnWhileLive, 0);
  assert.ok(engine.exited > 100);
  assert.ok(engine.misses > 0);
  assert.ok(engine.hits > 0);
});

test('beat grid targets at 60, 90, 120, 160 and 200 BPM', () => {
  for (const bpm of BPM_LIST) {
    const offset = 0.25;
    const gap = gridGapFor(bpm);
    const seen = [];
    const engine = createNeonEngine({
      bpm, offset, rng: mulberry32(500 + bpm),
      onSpawn: (tile) => seen.push(tile.targetTime)
    });
    engine.mount();
    engine.tick(offset - gap - 1); // before first spawn
    assert.equal(engine.active, null);
    engine.tick(offset - engine.travelTime); // first tile spawns
    assert.ok(engine.active);
    for (let i = 0; i < 24; i++) {
      const tile = engine.active;
      assert.ok(tile);
      const res = hitAndLeave(engine, tile);
      assert.equal(res.judgement.rating, 'perfect');
    }
    assert.equal(seen.length, 25);
    for (let i = 0; i < seen.length; i++) {
      const want = expectedTarget(bpm, offset, i);
      assert.ok(near(seen[i], want), `${bpm} BPM target ${i}: ${seen[i]} != ${want}`);
      if (i > 0) {
        const holdGap = i % HOLD_EVERY === 0 ? beatDurationFor(bpm) : 0;
        assert.ok(near(seen[i] - seen[i - 1], gap + holdGap));
      }
    }
    assert.equal(engine.spawned, 25);
    assert.equal(engine.exited, 24);
    assert.ok(near(engine.active.targetTime, expectedTarget(bpm, offset, 24)));
  }
});

test('hit windows: Perfect, Great, Good; early stays, late is a miss at exit', () => {
  const cases = [
    [0, 'perfect'], [49, 'perfect'], [50, 'perfect'],
    [51, 'great'], [99, 'great'], [100, 'great'],
    [101, 'good'], [120, 'good'], [149, 'good'], [150, 'good'],
    [-51, 'great'], [-101, 'good'], [-149, 'good']
  ];
  for (const [ms, want] of cases) {
    const engine = newEngine({ rng: mulberry32(1) });
    const first = spawnFirst(engine);
    const res = engine.press(first.lane, first.targetTime + ms / 1000);
    assert.equal(res.judgement.type, 'hit', ms + ' ms');
    assert.equal(res.judgement.rating, want, ms + ' ms');
  }
  // late past the window: tap cannot hit it, and the tile is a miss when it leaves
  {
    const engine = newEngine({ rng: mulberry32(1) });
    const first = spawnFirst(engine);
    const res = engine.press(first.lane, first.targetTime + 0.151);
    assert.ok(!res.events.some((e) => e.type === 'hit'));
    assert.notEqual(res.judgement.type, 'hit');
    assert.equal(engine.hits, 0);
    assert.equal(engine.misses, 0, 'miss is scored when the tile leaves untapped');
    const ev = engine.tick(first.exitTime);
    assert.equal(ev.filter((e) => e.type === 'miss').length, 1);
    assert.equal(engine.misses, 1);
    // score once: the next tile may miss in turn, but the first tile never scores again
    const later = engine.tick(first.exitTime + 5);
    assert.equal(later.filter((e) => e.type === 'miss' && e.tile === first).length, 0);
  }
  // early past the window: no hit, tile stays active for a later on-beat tap
  {
    const engine = newEngine({ rng: mulberry32(1) });
    const first = spawnFirst(engine);
    const early = engine.press(first.lane, first.targetTime - 0.151);
    assert.equal(early.judgement.type, 'early');
    assert.equal(engine.active, first);
    assert.equal(engine.hits, 0);
    const good = engine.press(first.lane, first.targetTime);
    assert.equal(good.judgement.rating, 'perfect');
  }
  // a tick just after the late window does not remove the tile; it still slides off
  {
    const engine = newEngine({ rng: mulberry32(1) });
    const first = spawnFirst(engine);
    const ev = engine.tick(first.targetTime + 0.1501);
    assert.equal(ev.length, 0);
    assert.equal(engine.liveCount, 1);
    assert.equal(engine.judgeable(), null);
    assert.equal(engine.press(first.lane, first.targetTime + 0.1502).judgement.type, 'stray');
    const exitEv = engine.tick(first.exitTime);
    assert.equal(exitEv.filter((e) => e.type === 'miss').length, 1);
    assert.equal(engine.misses, 1);
  }
});

test('one tap counts once, only for the live tile, in its lane', () => {
  const engine = newEngine({ rng: mulberry32(11) });
  const first = spawnFirst(engine);
  const wrongLane = (first.lane + 1) % 4;
  const wrong = engine.press(wrongLane, first.targetTime);
  // Wrong lane inside the hit window: exactly one miss for this beat.
  assert.equal(wrong.judgement.type, 'wrongLane');
  assert.equal(wrong.events.filter((e) => e.type === 'miss').length, 1);
  assert.equal(engine.misses, 1);
  assert.equal(engine.active, first);
  assert.equal(engine.hits, 0);
  // The tile closes after the wrong-lane miss: this beat cannot score now.
  const late = engine.press(first.lane, first.targetTime);
  assert.notEqual(late.judgement.type, 'hit');
  assert.equal(engine.hits, 0);
  assert.equal(engine.misses, 1);

  // after it leaves, the next tile starts, on a different lane, with full travel
  engine.tick(first.exitTime);
  const second = engine.active;
  assert.ok(second && second.index === first.index + 1);
  assert.notEqual(second.lane, first.lane);
  assert.ok(second.spawnTime >= first.exitTime - 1e-9);
  assert.ok(near(second.spawnTime, second.targetTime - engine.travelTime));

  // A tap counts once, only for the live tile, in its lane.
  const hit = engine.press(second.lane, second.targetTime);
  assert.equal(hit.judgement.type, 'hit');
  assert.equal(engine.hits, 1);
  // the hit tile is still sliding off, but the next tile has not started
  assert.equal(engine.liveCount, 1);
  assert.equal(engine.active, second);
  assert.equal(engine.spawned, 2);
  const again = engine.press(second.lane, second.targetTime + 0.001);
  assert.notEqual(again.judgement.type, 'hit');
  assert.equal(engine.hits, 1);
});

test('a tile reaches the tap line on its beat, keeps its speed and slides off the bottom', () => {
  for (const bpm of BPM_LIST) {
    const engine = newEngine({ bpm, rng: mulberry32(1) });
    const tile = spawnFirst(engine);
    const travel = engine.travelTime;
    const target = tile.targetTime;
    // before its spawn the tile is above the board
    assert.ok(engine.tilePosition(tile, target - travel - 0.2) < 0);
    // halfway in time means halfway down the board
    assert.ok(near(engine.tilePosition(tile, target - travel / 2), 0.5));
    assert.ok(near(engine.tilePosition(tile, target), 1));
    // constant speed before and after the tap line
    const p1 = engine.tilePosition(tile, target - travel * 0.75);
    const p2 = engine.tilePosition(tile, target - travel * 0.25);
    const p3 = engine.tilePosition(tile, target + travel * 0.25);
    assert.ok(near(p2 - p1, 0.5));
    assert.ok(near(p3 - p2, 0.5));
    assert.ok(p3 > 1, 'tile continues below the tap line at the same speed');
    // the tile leaves at 1 + exitFraction, then the next tile may start
    const exitPos = 1 + engine.exitFraction;
    assert.ok(near(engine.tilePosition(tile, tile.exitTime), exitPos));
    const res = engine.press(tile.lane, target);
    assert.equal(res.judgement.type, 'hit');
    const midway = engine.tick(target + (tile.exitTime - target) * 0.5);
    assert.equal(midway.length, 0);
    assert.equal(engine.liveCount, 1);
    assert.equal(engine.active, tile);
    assert.equal(engine.spawned, 1);
    const ev = engine.tick(tile.exitTime);
    assert.equal(ev.length, 0);
    assert.equal(engine.liveCount, 1);
    const next = engine.active;
    assert.ok(next && next !== tile && next.index === tile.index + 1);
    assert.ok(next.spawnTime >= tile.exitTime - 1e-6, 'next tile starts after the previous left');
    assert.ok(next.targetTime - next.spawnTime >= engine.travelTime - 1e-6);
  }
});

test('charted beat times drive the targets, including tempo changes', () => {
  // Beat grid that starts at 120 BPM and speeds up to about 171 BPM.
  const beats = [0, 0.5, 1.0, 1.35, 1.7, 2.05, 2.4, 2.75, 3.1, 3.45, 3.8, 4.15, 4.5, 4.85, 5.2, 5.55];
  const engine = createNeonEngine({ bpm: 120, offset: 0, beats, rng: mulberry32(31), maxTargetTime: 5.6 });
  const seen = [];
  engine.mount();
  engine.tick(beats[0] - engine.travelTime);
  for (let i = 0; i < 6; i++) {
    let tile = engine.active;
    if (!tile && engine.nextTargetTime > 0) {
      engine.tick(engine.nextTargetTime - engine.travelTime);
      tile = engine.active;
    }
    assert.ok(tile, 'tile ' + i);
    seen.push(tile.targetTime);
    assert.ok(beats.some((b) => near(b, tile.targetTime)), 'target must be a charted beat');
    // full travel from the top, and the next target is reachable after this leaves
    assert.ok(near(tile.spawnTime, tile.targetTime - engine.travelTime));
    assert.ok(near(tile.segmentEnd, tile.targetTime + engine.gridGap) || beats.some((b) => near(b, tile.segmentEnd)));
    const res = engine.press(tile.lane, tile.targetTime);
    assert.equal(res.judgement.type, 'hit');
    assert.equal(res.judgement.rating, 'perfect');
    engine.tick(tile.exitTime);
  }
  assert.equal(seen[0], 0);
  assert.ok(seen.includes(1.0));
  // spacing follows the chart (faster beats stay in sync instead of the old 1 s grid)
  for (let i = 1; i < seen.length; i++) {
    assert.ok(seen[i] > seen[i - 1]);
    assert.ok(seen[i] - seen[i - 1] >= engine.gridGap - 1e-9);
  }
  assert.ok(seen.some((t) => t > 1.0 && Math.abs((t * 10) % 5) < 0.6), 'fast section is played');
});

test('next tile targets the next beat it can reach and skips beats it cannot', () => {
  // 120 BPM engine (reachable gap = 1.0 s). Beats every 0.3 s: only 0, 1.2, 2.4...
  const beats = [0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8, 2.1, 2.4, 2.7, 3.0];
  const engine = createNeonEngine({ bpm: 120, offset: 0, beats, rng: mulberry32(5), maxTargetTime: 3.1 });
  const seen = [];
  engine.mount();
  engine.tick(0 - engine.travelTime);
  for (let i = 0; i < 3; i++) {
    let tile = engine.active;
    if (!tile) {
      // a skipped beat means the next tile starts later, with full travel
      engine.tick(engine.nextTargetTime - engine.travelTime);
      tile = engine.active;
    }
    assert.ok(tile, 'tile ' + i);
    seen.push(tile.targetTime);
    assert.ok(near(tile.spawnTime, tile.targetTime - engine.travelTime));
    engine.press(tile.lane, tile.targetTime);
    engine.tick(tile.exitTime);
  }
  assert.deepEqual(seen, [0, 1.2, 2.4]);
  assert.ok(engine.skipped >= 6, 'unreachable beats are skipped, not rushed: ' + engine.skipped);
});

test('early or late taps do not shift the chart', () => {
  const make = () => createNeonEngine({
    bpm: 120, offset: 0, rng: mulberry32(77),
    beats: [0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 5.5, 6.0]
  });
  const clean = make();
  const sloppy = make();
  clean.mount(); sloppy.mount();
  clean.tick(-2); sloppy.tick(-2);
  clean.tick(0 - clean.travelTime); sloppy.tick(0 - sloppy.travelTime);
  const a = []; const b = [];
  for (let i = 0; i < 6; i++) {
    const t1 = clean.active;
    assert.ok(t1, 'clean tile ' + i);
    a.push(t1.targetTime);
    clean.press(t1.lane, t1.targetTime); clean.tick(t1.exitTime);
    let t2 = sloppy.active;
    if (!t2) { sloppy.tick(sloppy.nextTargetTime - sloppy.travelTime); t2 = sloppy.active; }
    assert.ok(t2, 'sloppy tile ' + i);
    b.push(t2.targetTime);
    if (i === 1) {
      // early wrong tap, then a late hit
      sloppy.press(t2.lane, t2.targetTime - 0.30);
      const late = sloppy.press(t2.lane, t2.targetTime + 0.12);
      assert.equal(late.judgement.type, 'hit');
    } else if (i === 3) {
      // hold tile missed completely: wrong lane inside the hit window
      const wrong = sloppy.press((t2.lane + 1) % 4, t2.targetTime);
      assert.equal(wrong.judgement.type, 'wrongLane');
      // the beat is closed after the wrong-lane miss, so the right lane cannot score it
      assert.notEqual(sloppy.press(t2.lane, t2.targetTime).judgement.type, 'hit');
    } else {
      sloppy.press(t2.lane, t2.targetTime - 0.05);
    }
    sloppy.tick(t2.exitTime);
  }
  assert.deepEqual(b, a, 'targets must not move because of tap timing');
  // and both runs have the same next target after the loop
  assert.ok(near(clean.nextTargetTime, sloppy.nextTargetTime));
});

test('lag spike skips to the next reachable beat, never catches up', () => {
  const bpm = 120, offset = 0, gap = gridGapFor(bpm);
  const engine = newEngine({ bpm, offset, rng: mulberry32(3) });
  const first = spawnFirst(engine);
  engine.press(first.lane, first.targetTime);
  engine.tick(first.exitTime);
  const second = engine.active;
  assert.ok(second);
  engine.press(second.lane, second.targetTime);
  const spawnedBefore = engine.spawned;
  const exitedBefore = engine.exited;

  // background tab for 50 seconds
  const now = 50.013;
  const events = engine.tick(now);
  assert.equal(events.filter((e) => e.type === 'miss').length, 0, 'the hit tile is not a miss');
  assert.equal(engine.exited, exitedBefore + 1, 'the old tile left the board');
  assert.equal(engine.misses, 0);
  // no tile is placed in the past: the next beat is chosen from the current time
  assert.equal(engine.active, null);
  assert.equal(engine.spawned, spawnedBefore, 'no tile is spawned until its full travel starts');
  const nextTarget = engine.nextTargetTime;
  assert.ok(nextTarget - engine.travelTime >= now - 0.0001, 'full travel from now');
  assert.ok(nextTarget > now);
  assert.ok(engine.skipped > 40);

  // when the travel start arrives, exactly one tile starts, with full travel
  const start = nextTarget - engine.travelTime;
  engine.tick(start - 0.001);
  assert.equal(engine.active, null);
  engine.tick(start);
  assert.equal(engine.spawned, spawnedBefore + 1, 'only one new tile after the gap');
  const tile = engine.active;
  assert.ok(tile);
  assert.ok(near(tile.spawnTime, start));
  assert.ok(near(tile.targetTime, nextTarget));
  assert.ok(tile.spawnTime >= second.exitTime - 1e-6);
  assert.ok(near(engine.positionAt(start), 0));
  assert.ok(near(engine.positionAt(now), 1 - (tile.targetTime - now) / engine.travelTime));

  // further ticks do not spawn any extra catch-up tiles
  engine.tick(start + 0.001);
  assert.equal(engine.spawned, spawnedBefore + 1);
  assert.equal(engine.active, tile);
  assert.ok(near(gap, engine.gridGap));
});

test('no drift over a simulated 10-minute session at each BPM', () => {
  for (const bpm of BPM_LIST) {
    const offset = 0.125;
    const gap = gridGapFor(bpm);
    const targets = [];
    const engine = createNeonEngine({
      bpm, offset, rng: mulberry32(4000 + bpm),
      onSpawn: (tile) => targets.push(tile.targetTime)
    });
    engine.mount();
    const dt = 1 / 30;
    const clock = new MockClock(offset - engine.travelTime - 0.5);
    const offsets = [-0.04, 0, 0.06, 0.1]; // vary hit timing on purpose
    let idx = 0;
    const end = offset + 600;
    while (clock.now() < end) {
      clock.advance(dt);
      const t = clock.now();
      engine.tick(t);
      const tile = engine.judgeable();
      if (!tile) continue;
      if (t >= tile.targetTime + offsets[idx % offsets.length] && t <= tile.targetTime + engine.windows.good) {
        const res = engine.press(tile.lane, t);
        if (res.judgement.type === 'hit') idx++;
      }
    }
    // finish the last tile so the run ends cleanly
    for (let k = 0; k < 200 && engine.liveCount; k++) {
      const t = engine.active;
      if (!t.hit && t.hold && t.holding) { engine.tick(t.endTime); }
      else if (!t.hit) { engine.press(t.lane, t.targetTime); }
      engine.tick(Math.max(t.exitTime, t.endTime));
    }
    const beat = beatDurationFor(bpm);
    const avgSpacing = gap + beat / HOLD_EVERY;
    const expectedTiles = Math.floor(600 / avgSpacing);
    assert.ok(targets.length >= expectedTiles - 4, `${bpm} BPM spawned ${targets.length} tiles, expected about ${expectedTiles}`);
    for (let i = 0; i < targets.length; i++) {
      const want = expectedTarget(bpm, offset, i);
      assert.ok(near(targets[i], want, 1e-4), `${bpm} BPM drift at ${i}: ${targets[i] - want}`);
      if (i > 0) {
        const holdGap = i % HOLD_EVERY === 0 ? beat : 0;
        assert.ok(near(targets[i] - targets[i - 1], gap + holdGap, 1e-4));
      }
    }
    assert.ok(engine.misses <= 2, `${bpm} BPM should hit almost every tile, missed ${engine.misses}`);
    assert.ok(targets.length > Math.floor(expectedTiles * 0.4), 'run includes hold tiles');
    assert.equal(engine.liveCount <= 1, true);
  }
});

test('pause, resume, restart with a mock clock', () => {
  const clock = new MockClock(-10);
  const engine = newEngine({ rng: mulberry32(21), offset: 0 });
  engine.mount();
  clock.set(engine.targetOf(0) - engine.travelTime);
  engine.tick(clock.now());
  const first = engine.active;
  assert.ok(first);
  const before = engine.snapshot(clock.now());

  assert.equal(engine.pause(), true);
  clock.advance(first.targetTime + 5); // time passes while paused (not applied while paused)
  assert.deepEqual(engine.tick(clock.now()), []);
  assert.equal(engine.active, first);
  assert.equal(engine.spawned, before.spawned);
  assert.equal(engine.positionAt(clock.now()), before.position); // tile frozen
  const pausedPress = engine.press(first.lane, clock.now());
  assert.deepEqual(pausedPress.events, []);
  assert.equal(engine.active, first);

  assert.equal(engine.resume(), true);
  // The audio clock does not advance while paused, so resume is at the same time.
  clock.set(first.targetTime + 0.02);
  engine.tick(clock.now());
  const resumed = engine.press(first.lane, clock.now());
  assert.equal(resumed.judgement.type, 'hit');
  assert.equal(resumed.judgement.rating, 'perfect');
  engine.tick(first.exitTime);
  const second = engine.active;
  assert.ok(second && second.targetTime > first.targetTime);
  const targetOfSecond = second.targetTime;

  assert.equal(engine.restart(), true);
  assert.equal(engine.active, null);
  assert.equal(engine.spawned, 0);
  assert.equal(engine.exited, 0);
  assert.equal(engine.paused, false);
  assert.equal(engine.nextTargetTime, 0);
  clock.set(-0.5);
  engine.tick(clock.now());
  assert.ok(engine.active);
  assert.equal(engine.active.index, 0);
  assert.equal(engine.active.targetTime, 0);
  assert.ok(engine.active.lane >= 0 && engine.active.lane < 4);
  assert.ok(targetOfSecond > 0);
});

test('repeated mount and unmount does not leak state or timers', () => {
  for (let i = 0; i < 200; i++) {
    const clock = new MockClock(-2);
    const engine = newEngine({ rng: mulberry32(i + 1), offset: 0.05 * (i % 3) });
    assert.equal(engine.mounted, false);
    engine.tick(clock.now()); // not mounted yet: does nothing
    assert.equal(engine.spawned, 0);
    assert.equal(engine.mount(), true);
    for (let k = 0; k < 12; k++) {
      clock.advance(0.05);
      engine.tick(clock.now());
      const tile = engine.judgeable();
      if (tile && clock.now() >= tile.targetTime && clock.now() <= tile.targetTime + engine.windows.good) {
        engine.press(tile.lane, clock.now());
      }
    }
    assert.equal(engine.unmount(), true);
    assert.equal(engine.active, null);
    assert.equal(engine.mounted, false);
    const spawnedAtUnmount = engine.spawned;
    clock.advance(10);
    assert.deepEqual(engine.tick(clock.now()), []);
    assert.deepEqual(engine.press(0, clock.now()).events, []);
    assert.equal(engine.active, null);
    assert.equal(engine.spawned, spawnedAtUnmount);
  }
  // a fresh engine starts clean, with no state from the previous mounts
  const fresh = newEngine();
  assert.equal(fresh.spawned, 0);
  assert.equal(fresh.exited, 0);
  assert.equal(fresh.active, null);
  assert.equal(fresh.paused, false);
});

test('config with a window scale keeps window order and limits', () => {
  const engine = newEngine({ windowScale: 1.2 });
  assert.ok(near(engine.windows.perfect, 0.060));
  assert.ok(near(engine.windows.great, 0.120));
  assert.ok(near(engine.windows.good, 0.180));
  const first = spawnFirst(engine);
  assert.ok(first);
  // 179 ms late is still Good at normal difficulty (150 ms * 1.2), 181 ms is not a hit
  const late = newEngine({ windowScale: 1.2, rng: mulberry32(1) });
  const tile = spawnFirst(late);
  assert.equal(late.press(tile.lane, tile.targetTime + 0.179).judgement.rating, 'good');
  const tooLate = newEngine({ windowScale: 1.2, rng: mulberry32(1) });
  const tile2 = spawnFirst(tooLate);
  const res = tooLate.press(tile2.lane, tile2.targetTime + 0.181);
  assert.notEqual(res.judgement.type, 'hit');
  assert.equal(tooLate.hits, 0);
  const ev = tooLate.tick(tile2.exitTime);
  assert.equal(ev.filter((e) => e.type === 'miss').length, 1);
});

test('hold tiles: one local beat long, wider spacing, press and hold, slow to fast BPM', () => {
  for (const bpm of BPM_LIST) {
    const beat = beatDurationFor(bpm);
    const gap = gridGapFor(bpm);
    const engine = createNeonEngine({ bpm, offset: 0, rng: mulberry32(31 + bpm) });
    const tiles = [];
    engine.mount();
    engine.tick(-gap);
    engine.tick(-engine.travelTime);
    for (let i = 0; i < 8; i++) {
      const tile = engine.active;
      assert.ok(tile, `${bpm} BPM tile ${i}`);
      tiles.push(Object.assign({}, tile));
      if (!tile.hold) {
        assert.equal(tile.length, 0);
        const res = engine.press(tile.lane, tile.targetTime);
        assert.equal(res.judgement.type, 'hit');
        assert.equal(res.judgement.rating, 'perfect');
        engine.tick(tile.exitTime);
        assert.equal(engine.active.index, i + 1);
      } else {
        assert.ok(near(tile.length, beat));
        assert.ok(near(tile.endTime, tile.targetTime + beat));
        const res = engine.press(tile.lane, tile.targetTime);
        assert.equal(res.judgement.type, 'hit');
        assert.equal(tile.holding, true);
        // No next tile while the hold is still open or still on the board.
        assert.equal(engine.liveCount, 1);
        assert.equal(engine.spawned, i + 1);
        assert.equal(engine.exited, i);
        assert.deepEqual(engine.tick(tile.endTime - 0.001), []);
        assert.equal(engine.active, tile);
        // A second press on a held tile does nothing.
        assert.equal(engine.press(tile.lane, tile.endTime - 0.01).judgement.type, 'stray');
        // Completion at endTime keeps the tile until it slides off; then next spawns.
        const ev = engine.tick(tile.endTime);
        assert.ok(ev.some((e) => e.type === 'holdComplete'));
        assert.equal(tile.holding, false);
        assert.equal(engine.exited, i);
        assert.equal(engine.active, tile);
        engine.tick(tile.exitTime);
        assert.equal(engine.exited, i + 1);
        const next = engine.active;
        assert.ok(next && next.index === i + 1);
        assert.notEqual(next.lane, tile.lane);
        // The next tile still gets a full travel time from the top, after the hold tile left.
        assert.ok(next.spawnTime >= tile.exitTime - 1e-6);
        assert.ok(near(next.targetTime - tile.exitTime, engine.travelTime, 1e-4));
        assert.ok(near(next.targetTime - tile.endTime, gap, 1e-4));
      }
    }
    // tap, tap, tap, hold, tap, tap, tap, hold
    assert.deepEqual(tiles.map((t) => t.hold), [false, false, false, true, false, false, false, true]);
    assert.ok(near(tiles[3].spacing, beat));
    assert.ok(near(tiles[4].targetTime - tiles[3].targetTime, gap + beat));
    assert.ok(near(tiles[0].spacing, beat));
    assert.ok(near(tiles[3].targetTime, expectedTarget(bpm, 0, 3)));
    assert.ok(near(tiles[4].targetTime, expectedTarget(bpm, 0, 4)));
  }
});

test('hold release: early release is a miss and a miss is scored once; late release completes', () => {
  const bpm = 120, gap = gridGapFor(bpm);
  const reachHold = () => {
    const e = newEngine({ bpm, offset: 0, rng: mulberry32(77) });
    e.mount();
    e.tick(-gap);
    e.tick(-e.travelTime);
    for (let i = 0; i < 3; i++) {
      const t = e.active;
      e.press(t.lane, t.targetTime);
      e.tick(t.exitTime);
    }
    return e;
  };
  let e = reachHold();
  let hold = e.active;
  assert.equal(hold.index, 3);
  assert.equal(hold.hold, true);
  e.press(hold.lane, hold.targetTime);
  const early = e.release(hold.lane, hold.targetTime + 0.1);
  assert.equal(early.judgement.type, 'holdRelease');
  assert.ok(early.events.some((ev) => ev.type === 'miss' && ev.reason === 'earlyRelease'));
  assert.equal(e.hits, 3);
  assert.equal(e.misses, 1);
  assert.equal(e.liveCount, 1, 'released tile slides off before the next one starts');
  e.tick(hold.exitTime);
  assert.equal(e.misses, 1, 'the same tile is not scored twice');
  assert.equal(e.active.index, 4);

  e = reachHold();
  hold = e.active;
  e.press(hold.lane, hold.targetTime);
  const late = e.release(hold.lane, hold.endTime - 0.05);
  assert.equal(late.judgement.type, 'holdComplete');
  assert.ok(late.events.some((ev) => ev.type === 'holdComplete'));
  assert.equal(e.hits, 4);
  assert.equal(e.misses, 0);
  e.tick(hold.exitTime);
  assert.equal(e.active.index, 4);
});

test('autoplay presses and completes hold tiles at slow, medium and fast BPM', () => {
  for (const bpm of [60, 110, 180]) {
    const gap = gridGapFor(bpm);
    const beat = beatDurationFor(bpm);
    const engine = createNeonEngine({ bpm, offset: 0, rng: mulberry32(222 + bpm) });
    engine.mount();
    let t = -gap;
    engine.tick(t);
    t = -engine.travelTime;
    engine.tick(t);
    let guard = 0;
    while (t < 25 && guard < 8000) {
      t += 1 / 60;
      guard++;
      engine.autoplay(t);
      assert.ok(engine.liveCount <= 1);
    }
    // finish the tile that is on the board at the end of the loop
    for (let k = 0; k < 200 && engine.liveCount; k++) {
      const t = engine.active;
      if (t.hold && t.holding) engine.tick(t.endTime);
      else if (!t.hit) engine.press(t.lane, t.targetTime);
      engine.tick(Math.max(t.exitTime, t.endTime));
    }
    assert.ok(engine.exited > 5, `${bpm} BPM exited ${engine.exited}`);
    assert.equal(engine.misses, 0, `${bpm} BPM autoplay missed`);
    assert.equal(engine.hits, engine.exited);
    assert.ok(engine.spawned - engine.exited <= 1);
    const avgSpacing = gap + beat / HOLD_EVERY;
    assert.ok(engine.exited >= Math.floor(25 / avgSpacing) - 4, `${bpm} BPM exited ${engine.exited}`);
  }
});

test('pause freezes a hold tile and resume continues to its end', () => {
  const bpm = 120, gap = gridGapFor(bpm);
  const engine = newEngine({ bpm, offset: 0, rng: mulberry32(55) });
  engine.mount();
  engine.tick(-gap);
  engine.tick(-engine.travelTime);
  for (let i = 0; i < 3; i++) {
    const t = engine.active;
    engine.press(t.lane, t.targetTime);
    engine.tick(t.exitTime);
  }
  const hold = engine.active;
  assert.equal(hold.hold, true);
  engine.press(hold.lane, hold.targetTime);
  engine.tick(hold.targetTime + 0.1);
  assert.equal(engine.pause(), true);
  // Time jumps far ahead while paused: nothing moves, completes, or misses.
  assert.deepEqual(engine.tick(hold.endTime + 5), []);
  assert.equal(engine.active, hold);
  assert.equal(engine.positionAt(hold.endTime + 5), 1);
  assert.deepEqual(engine.release(hold.lane, hold.endTime + 5).events, []);
  assert.equal(engine.hits, 3);
  assert.equal(engine.misses, 0);
  engine.resume();
  const ev = engine.tick(hold.endTime);
  assert.ok(ev.some((e) => e.type === 'holdComplete'));
  assert.equal(engine.hits, 4);
  assert.equal(engine.misses, 0);
  engine.tick(hold.exitTime);
  assert.equal(engine.active.index, 4);
});

test('one beat, one tile: every beat is used once, targets only increase, nothing replays', () => {
  // Includes a duplicate beat, beats that are too close to reach, and a gap.
  const beats = [0.25, 0.5, 0.75, 1.0, 1.25, 2.0, 2.0, 2.4, 2.9, 3.0, 3.6, 4.2, 5.0, 5.5, 6.0];
  const clean = Array.from(new Set(beats));
  for (const mode of ['hit', 'miss', 'wrongLane']) {
    const engine = createNeonEngine({
      bpm: 120, offset: 0, rng: mulberry32(21), beats, maxTargetTime: 6.0
    });
    engine.mount();
    const seen = new Set();
    const targets = [];
    for (let t = -2; t <= 9; t += 0.02) {
      engine.tick(t);
      const tile = engine.active;
      if (tile && !seen.has(tile.index)) {
        seen.add(tile.index);
        targets.push(tile.targetTime);
        assert.ok(tile.targetTime <= 6.0 + 1e-9, 'tile target stays inside the song');
      }
      if (tile && mode !== 'miss' && t >= tile.targetTime) {
        if (mode === 'hit') engine.press(tile.lane, t);
        else engine.press((tile.lane + 1) % 4, t);
      }
    }
    // every spawned tile is a different chart beat, in increasing time order
    assert.equal(engine.spawned, targets.length, 'one tile per spawned beat');
    assert.equal(new Set(targets).size, targets.length, 'no beat gets two tiles');
    for (let i = 1; i < targets.length; i++) {
      assert.ok(targets[i] > targets[i - 1] + 1e-9, 'targets strictly increase for ' + mode);
    }
    for (const tt of targets) assert.ok(clean.some((b) => near(b, tt)), 'target comes from the chart beats');
    assert.ok(targets.length >= 2, 'several tiles spawned for ' + mode);
    if (mode !== 'hit') assert.ok(engine.misses >= 1, 'misses recorded for ' + mode);
  }
});
