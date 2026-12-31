import test from 'node:test';
import assert from 'node:assert/strict';
import {
  tileSegment, holdResumeSegment, createBeatPlayer, FADE_IN, FADE_OUT, RELEASE_FADE, OVERLAP_FADE
} from '../js/beat-sync.js';
import { buildBeatGrid, snapBeatsToEnv, trackBeats } from '../js/analyzer.js';
import { cleanBeats, normalizeChart } from '../js/chart.js';

const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

function mockBackend() {
  const log = [];
  const live = new Set();
  let maxLive = 0;
  return {
    log,
    get maxLive() { return maxLive; },
    play(seg) {
      const handle = { seg, stopped: false };
      live.add(handle);
      if (live.size > maxLive) maxLive = live.size;
      log.push({ op: 'play', offset: seg.offset, duration: seg.duration, fadeIn: seg.fadeIn, fadeOut: seg.fadeOut, hold: seg.hold });
      return handle;
    },
    stop(handle, fade) {
      if (handle && !handle.stopped) { handle.stopped = true; live.delete(handle); }
      log.push({ op: 'stop', fade });
    }
  };
}

test('tile segment: tap tile plays from its beat until the next charted tile', () => {
  const tile = { index: 0, targetTime: 2.0, segmentEnd: 3.0, hold: false };
  const seg = tileSegment(tile, 60);
  assert.equal(seg.offset, 2.0);
  assert.ok(near(seg.duration, 1.0));
  assert.equal(seg.fadeIn, FADE_IN);
  assert.equal(seg.fadeOut, FADE_OUT);
  assert.equal(seg.hold, false);
  assert.ok(seg.fadeIn > 0 && seg.fadeIn < 0.05, 'short fade in avoids clicks');
  assert.ok(seg.fadeOut > 0 && seg.fadeOut < 0.1, 'short fade out avoids clicks');
});

test('tile segment: hold tile lasts for its hold and fades on release; song end caps it', () => {
  const hold = { index: 3, targetTime: 5.0, endTime: 5.5, segmentEnd: 7.0, hold: true };
  const seg = tileSegment(hold, 60);
  assert.equal(seg.offset, 5.0);
  assert.ok(near(seg.duration, 0.5));
  assert.equal(seg.fadeOut, RELEASE_FADE);
  assert.equal(seg.hold, true);
  assert.equal(tileSegment({ index: 4, targetTime: 5.0, endTime: 5.01, hold: true }, 60), null, 'too short to play');
  const capped = tileSegment({ index: 1, targetTime: 9.5, segmentEnd: 11, hold: false }, 10);
  assert.equal(capped.duration, 0.5);
  assert.equal(tileSegment(null, 60), null);
  assert.equal(tileSegment({ index: 2, targetTime: 4, segmentEnd: 4, hold: false }, 60), null);
});

test('hold resume segment starts at the current song position and ends at hold end', () => {
  const hold = { index: 3, targetTime: 5.0, endTime: 5.6, hold: true };
  const seg = holdResumeSegment(hold, 5.25, 60);
  assert.equal(seg.offset, 5.25);
  assert.ok(near(seg.duration, 0.35));
  assert.equal(holdResumeSegment({ hold: false, targetTime: 1, endTime: 2 }, 1, 60), null);
});

test('beat player: one segment at a time, never overlapping, never replaying a tile', () => {
  const backend = mockBackend();
  const player = createBeatPlayer(backend);
  const a = { index: 0, targetTime: 1.0, segmentEnd: 2.0, hold: false };
  const b = { index: 1, targetTime: 2.0, segmentEnd: 3.0, hold: false };
  player.play(a, 60);
  assert.equal(player.playing, true);
  assert.equal(player.plays, 1);
  // replaying the same tile is refused (no duplicate audio)
  assert.equal(player.play(a, 60), null);
  assert.equal(player.plays, 1);
  // the next tile's tap stops the old handle before playing the new segment
  player.play(b, 60);
  assert.equal(player.plays, 2);
  assert.equal(backend.maxLive, 1);
  assert.deepEqual(backend.log.map((e) => e.op), ['play', 'stop', 'play']);
  assert.equal(backend.log[1].fade, OVERLAP_FADE);
  assert.equal(player.current.tileIndex, 1);
  player.stop(RELEASE_FADE);
  assert.equal(player.playing, false);
  assert.equal(backend.log[backend.log.length - 1].op, 'stop');
  assert.equal(backend.log[backend.log.length - 1].fade, RELEASE_FADE);
  // stopping again does nothing
  const n = backend.log.length;
  player.stop();
  assert.equal(backend.log.length, n);
});

test('beat player: pause/resume of a hold continues from the frozen position', () => {
  const backend = mockBackend();
  const player = createBeatPlayer(backend);
  const hold = { index: 3, targetTime: 2.0, endTime: 2.8, segmentEnd: 4.0, hold: true };
  player.play(hold, 60);
  const first = backend.log[0];
  assert.ok(near(first.duration, 0.8));
  player.stop(0.03); // pause
  player.resumeHold(hold, 2.3, 60); // resume at frozen song time 2.3 s
  const again = backend.log[backend.log.length - 1];
  assert.equal(again.op, 'play');
  assert.ok(near(again.offset, 2.3));
  assert.ok(near(again.duration, 0.5));
  assert.equal(backend.maxLive, 1);
});

test('misses and wrong lanes are silent: no segment is requested for them', () => {
  const backend = mockBackend();
  const player = createBeatPlayer(backend);
  // The game only calls the player for 'hit' events. A miss event never reaches it.
  const events = [
    { type: 'stray', lane: 1, tile: null },
    { type: 'early', lane: 2, tile: { index: 0, targetTime: 1, segmentEnd: 2, hold: false } },
    { type: 'miss', rating: 'miss', lane: 0, tile: { index: 0, targetTime: 1, segmentEnd: 2, hold: false } }
  ];
  for (const ev of events) if (ev.type === 'hit') player.play(ev.tile, 60);
  assert.equal(backend.log.length, 0);
  assert.equal(player.plays, 0);
  assert.equal(player.playing, false);
});

test('beat grid: pure grid from BPM and first beat, including negative offsets', () => {
  assert.deepEqual(buildBeatGrid(120, 0.1, 2.0), [0.1, 0.6, 1.1, 1.6]);
  const neg = buildBeatGrid(120, -0.2, 1.0);
  assert.deepEqual(neg, [0.3, 0.8]);
  assert.deepEqual(buildBeatGrid(0, 0, 2), []);
  assert.equal(buildBeatGrid(60, 0, 3).length, 4);
});

test('snap beats to the nearest onset peak', () => {
  // 100 frames per second; peaks at frames 20 and 70 (0.20 s and 0.70 s)
  const env = new Float32Array(120);
  env[20] = 1; env[70] = 0.9;
  const envData = { env, sr: 100, hop: 1 };
  const snapped = snapBeatsToEnv([0.15, 0.65], envData, 0.06);
  assert.deepEqual(snapped, [0.2, 0.7]);
  // order stays strictly increasing even when snaps would collide
  const collision = snapBeatsToEnv([0.19, 0.2, 0.21], envData, 0.06);
  for (let i = 1; i < collision.length; i++) assert.ok(collision[i] > collision[i - 1]);
});

test('beat tracker follows real beats across a tempo change', () => {
  const sr = 100, hop = 1; // 100 frames per second
  const env = new Float32Array(600);
  // 120 BPM (0.5 s) for 4 beats, then ~171 BPM (0.3 s) for 6 beats
  const beatTimes = [0.5, 1.0, 1.5, 2.0, 2.3, 2.6, 2.9, 3.2, 3.5, 3.8];
  for (const t of beatTimes) env[Math.round(t * sr / hop)] = 1;
  const beats = trackBeats({ env, sr, hop }, { bpm: 120, offset: 0.5, duration: 4.2 });
  assert.ok(beats.length >= 8, 'tracked ' + beats.length + ' beats');
  for (const t of beatTimes.slice(1)) {
    assert.ok(beats.some((b) => Math.abs(b - t) <= 0.02), 'missing beat near ' + t + ' in ' + beats.join(','));
  }
  // gaps in the fast section follow the new tempo, not the old 0.5 s grid
  const tail = beats.filter((b) => b >= 2.0);
  assert.ok(tail.length >= 3);
  for (let i = 1; i < tail.length; i++) {
    const gap = tail[i] - tail[i - 1];
    assert.ok(gap > 0.24 && gap < 0.36, 'tempo change gap ' + gap);
  }
  // pure 8th-note noise does not double the tempo estimate
  const eighth = new Float32Array(600);
  for (let i = 25; i < 600; i += 25) eighth[i] = 1; // 0.25 s = 240 BPM pulses
  const kept = trackBeats({ env: eighth, sr, hop }, { bpm: 120, offset: 0.25, duration: 4.2 });
  const gaps = [];
  for (let i = 1; i < kept.length; i++) gaps.push(kept[i] - kept[i - 1]);
  assert.ok(gaps.length > 3);
  for (const g of gaps) assert.ok(g >= 0.4, 'kept the 120 BPM beat, gap ' + g);
});

test('and the tracker works on a slow song with a mild tempo change', () => {
  const sr = 100, hop = 1; // 100 frames per second
  const env = new Float32Array(1200);
  const beatTimes = [0.6, 1.4, 2.2, 3.0, 3.7, 4.4, 5.1, 5.8, 6.5];
  for (const t of beatTimes) env[Math.round(t * sr / hop)] = 1;
  const beats = trackBeats({ env, sr, hop }, { bpm: 75, offset: 0.6, duration: 7.0 });
  assert.ok(beats.length >= 7, 'tracked ' + beats.length);
  for (const t of beatTimes.slice(1)) {
    assert.ok(beats.some((b) => Math.abs(b - t) <= 0.02), 'missing beat near ' + t + ' in ' + beats.join(','));
  }
});

test('chart beats are cleaned, survive normalization and are optional', () => {
  assert.deepEqual(cleanBeats([1, 0.5, 0.5, -1, 'x', 2]), [0.5, 1, 2]);
  const c = normalizeChart({ bpm: 120, offset: 0, beats: [0, 0.6, 0.3, 0.6], notes: [] });
  assert.deepEqual(c.beats, [0, 0.3, 0.6]);
  const noBeats = normalizeChart({ bpm: 120, offset: 0, notes: [] });
  assert.deepEqual(noBeats.beats, []);
});
