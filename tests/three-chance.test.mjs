import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMissRule, chanceNotice, MAX_CHANCES } from '../js/three-chance.js';
import { createNeonEngine, mulberry32 } from '../js/neon-engine.js';

// Play a run with a fixed list of mistakes and return the hearts and notices.
function playRun(misses) {
  let lives = MAX_CHANCES;
  const notices = [];
  let failedAt = -1;
  for (let i = 0; i < misses; i++) {
    const out = applyMissRule({ lives, gameMode: 'lives' });
    lives = out.lives;
    if (out.notice) notices.push(out.notice);
    if (out.fail) { failedAt = i + 1; break; }
  }
  return { lives, notices, failedAt };
}

test('five chances: 0 misses keeps 5 hearts and finishes the song', () => {
  const r = playRun(0);
  assert.equal(MAX_CHANCES, 5);
  assert.equal(r.lives, 5);
  assert.deepEqual(r.notices, []);
  assert.equal(r.failedAt, -1);
});

test('five chances: 1st miss costs one heart and shows "Warning: 4 chances left"', () => {
  const r = playRun(1);
  assert.equal(r.lives, 4);
  assert.deepEqual(r.notices, ['chanceFour']);
  assert.equal(r.failedAt, -1);
});

test('five chances: warnings count down to "Last chance!"', () => {
  const r = playRun(4);
  assert.equal(r.lives, 1);
  assert.deepEqual(r.notices, ['chanceFour', 'chanceThree', 'chanceTwo', 'chanceOne']);
  assert.equal(r.failedAt, -1);
});

test('five chances: 5th miss ends the run with no hearts left', () => {
  const r = playRun(5);
  assert.equal(r.lives, 0);
  assert.deepEqual(r.notices, ['chanceFour', 'chanceThree', 'chanceTwo', 'chanceOne']);
  assert.equal(r.failedAt, 5);
});

test('misses do not need to be in a row: hearts only go down on a miss', () => {
  let lives = 5;
  // miss, hit, hit, miss, hit, miss, hit, miss, hit, miss, hit, miss
  for (const miss of [true, false, false, true, false, true, false, true, false, true, false, true]) {
    if (miss) lives = applyMissRule({ lives, gameMode: 'lives' }).lives;
  }
  assert.equal(lives, 0);
});

test('one miss never removes two hearts', () => {
  for (let before = 5; before >= 1; before--) {
    const out = applyMissRule({ lives: before, gameMode: 'lives' });
    assert.equal(out.lives, before - 1, 'from ' + before + ' hearts');
  }
});

test('classic mode: one miss fails the run and does not change hearts', () => {
  const out = applyMissRule({ lives: 1, gameMode: 'classic' });
  assert.equal(out.lives, 1);
  assert.equal(out.fail, true);
  assert.equal(out.notice, null);
});

test('warning keys exist only for 4, 3, 2 and 1 hearts left', () => {
  assert.equal(chanceNotice(5), null);
  assert.equal(chanceNotice(4), 'chanceFour');
  assert.equal(chanceNotice(3), 'chanceThree');
  assert.equal(chanceNotice(2), 'chanceTwo');
  assert.equal(chanceNotice(1), 'chanceOne');
  assert.equal(chanceNotice(0), null);
});

// Engine side: each kind of mistake reports exactly one miss for its tile and
// nothing again when the tile leaves the board.

function newEngine() {
  return createNeonEngine({ bpm: 120, offset: 0, rng: mulberry32(4242) });
}

function spawnFirst(engine) {
  engine.mount();
  engine.tick(engine.nextTargetTime - engine.travelTime);
  assert.ok(engine.active, 'first tile should spawn');
  return engine.active;
}

function countMisses(events) {
  return events.filter((e) => e.type === 'miss').length;
}

test('an untapped tile gives one miss only', () => {
  const engine = newEngine();
  const tile = spawnFirst(engine);
  assert.equal(countMisses(engine.tick(tile.targetTime + 0.02)), 0);
  const before = engine.misses;
  assert.equal(countMisses(engine.tick(tile.exitTime)), 1);
  // Later ticks and presses never report this tile again.
  assert.equal(countMisses(engine.tick(tile.exitTime + 0.05)), 0);
  assert.equal(engine.misses, before + 1);
});

test('a wrong-lane tap gives one miss only', () => {
  const engine = newEngine();
  const tile = spawnFirst(engine);
  const wrong = (tile.lane + 1) % 4;
  const before = engine.misses;
  const res = engine.press(wrong, tile.targetTime);
  assert.equal(res.judgement.type, 'wrongLane');
  assert.equal(countMisses(res.events), 1);
  assert.equal(engine.misses, before + 1);
  // Tap the right lane later and let the tile leave: no second miss, no hit.
  const again = engine.press(tile.lane, tile.targetTime + 0.02);
  assert.equal(countMisses(again.events), 0);
  assert.equal(countMisses(engine.tick(tile.exitTime + 0.5)), 0);
  assert.equal(engine.misses, before + 1);
});

test('an early release of a long tile gives one miss only', () => {
  const engine = newEngine();
  engine.mount();
  // Hold tiles are every 4th tile, so play the first three cleanly.
  for (let i = 0; i < 3; i++) {
    const tile = engine.active || spawnFirst(engine);
    engine.press(tile.lane, tile.targetTime);
    engine.tick(tile.exitTime + 0.01);
  }
  const hold = engine.active;
  assert.ok(hold && hold.hold, '4th tile should be a hold tile');
  const pressRes = engine.press(hold.lane, hold.targetTime);
  assert.equal(pressRes.judgement.type, 'hit');
  const before = engine.misses;
  const rel = engine.release(hold.lane, hold.targetTime + 0.05);
  assert.equal(rel.judgement.type, 'holdRelease');
  assert.equal(countMisses(rel.events), 1);
  assert.equal(engine.misses, before + 1);
  // Release again and cross the exit: no second miss.
  assert.equal(countMisses(engine.release(hold.lane, hold.targetTime + 0.06).events), 0);
  assert.equal(countMisses(engine.tick(hold.exitTime + 0.2)), 0);
  assert.equal(engine.misses, before + 1);
});
