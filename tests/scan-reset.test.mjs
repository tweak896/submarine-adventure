// SUB-DIVE-01 R05 regression tests — interrupted scans must reset, not bank.
// Independent probe found: 0.6 s in range, 0.5 s out, 0.4 s in falsely
// completed a scan. These tests pin the repaired semantics:
//   - out-of-range tick resets incomplete progress to zero
//   - completed scans stay permanent (idempotent, no double credit)
//   - state objects are never mutated (reset returns a new object)
//   - the game-loop frame pattern gives each species exactly one tick
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createScanState,
  advanceScan,
  scanProgressCount,
  isMissionComplete,
} from '../src/logic.js';

const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const D = 1.0; // scan duration (seconds) used by the probe and the game

test('R05: interrupted scan (0.6 in, 0.5 out, 0.4 in) leaves 0.4 and unscanned', () => {
  let s = createScanState(['fish']);
  s = advanceScan(s, 'fish', 1.0, 0.6, D).state;
  s = advanceScan(s, 'fish', 0.0, 0.5, D).state; // leave range mid-scan
  s = advanceScan(s, 'fish', 1.0, 0.4, D).state; // re-enter
  assert.equal(s.fish.scanned, false, 'must NOT falsely complete');
  assert.ok(near(s.fish.progress, 0.4), `progress should be 0.4, got ${s.fish.progress}`);
});

test('R05: another continuous 0.6 in range after the interruption completes', () => {
  let s = createScanState(['fish']);
  s = advanceScan(s, 'fish', 1.0, 0.6, D).state;
  s = advanceScan(s, 'fish', 0.0, 0.5, D).state;
  s = advanceScan(s, 'fish', 1.0, 0.4, D).state;
  const r = advanceScan(s, 'fish', 1.0, 0.6, D); // 0.4 + 0.6 = 1.0
  assert.equal(r.newlyScanned, true);
  assert.equal(r.state.fish.scanned, true);
  assert.ok(near(r.state.fish.progress, 1));
});

test('R05: continuous 1 s in range completes (single tick and 4x0.25 ticks)', () => {
  const a = advanceScan(createScanState(['fish']), 'fish', 1.0, 1.0, D);
  assert.equal(a.newlyScanned, true);
  assert.equal(a.state.fish.scanned, true);

  let s = createScanState(['dolphin']);
  for (let i = 0; i < 4; i++) s = advanceScan(s, 'dolphin', 1.0, 0.25, D).state;
  assert.equal(s.dolphin.scanned, true);
  assert.ok(near(s.dolphin.progress, 1));
});

test('R05: switching away mid-scan resets progress; repeated out-of-range frames stay at zero', () => {
  let s = createScanState(['whale']);
  s = advanceScan(s, 'whale', 1.0, 0.7, D).state;
  assert.ok(near(s.whale.progress, 0.7), 'progress accumulates while in range');
  s = advanceScan(s, 'whale', 0.0, 0.1, D).state; // one out-of-range frame
  assert.equal(s.whale.progress, 0, 'progress reset when leaving range');
  assert.equal(s.whale.scanned, false);
  s = advanceScan(s, 'whale', 0.0, 5.0, D).state; // long gap
  assert.equal(s.whale.progress, 0, 'no drift below zero');
  assert.equal(s.whale.scanned, false);
});

test('R05: out-of-range tick on zero progress is a same-reference no-op', () => {
  const s = createScanState(['fish']);
  const r = advanceScan(s, 'fish', 0.0, 0.1, D);
  assert.equal(r.state, s, 'nothing to reset: identical state reference');
  assert.equal(r.newlyScanned, false);
});

test('R05: reset does not mutate the input state (immutability preserved)', () => {
  let s = createScanState(['fish']);
  s = advanceScan(s, 'fish', 1.0, 0.5, D).state;
  const snapshot = JSON.parse(JSON.stringify(s));
  advanceScan(s, 'fish', 0.0, 0.1, D); // trigger reset path
  assert.deepEqual(s, snapshot, 'input state untouched by the reset');
});

test('R05: completed scans never double-credit and never regress', () => {
  let s = createScanState(['shark']);
  s = advanceScan(s, 'shark', 1.0, 1.0, D).state; // completes
  assert.equal(s.shark.scanned, true);

  // More in-range time after completion: no re-credit, same reference.
  const r1 = advanceScan(s, 'shark', 1.0, 10.0, D);
  assert.equal(r1.newlyScanned, false);
  assert.equal(r1.state, s, 'completed scan is a no-op (same reference)');
  assert.ok(near(r1.state.shark.progress, 1));

  // Out-of-range after completion: completion is permanent.
  const r2 = advanceScan(s, 'shark', 0.0, 10.0, D);
  assert.equal(r2.state.shark.scanned, true, 'out-of-range must not un-scan');
  assert.ok(near(r2.state.shark.progress, 1));
});

test('R05: restart-equivalent fresh state clears all progress', () => {
  // restart() rebuilds scan state via createScanState; verify it zeroes
  // completed, partial, and interrupted species alike.
  let s = createScanState(['fish', 'dolphin', 'whale', 'shark']);
  s = advanceScan(s, 'fish', 1.0, 1.0, D).state;     // completed
  s = advanceScan(s, 'dolphin', 1.0, 0.5, D).state;  // partial
  s = advanceScan(s, 'whale', 1.0, 0.3, D).state;
  s = advanceScan(s, 'whale', 0.0, 0.2, D).state;    // interrupted -> 0
  assert.equal(scanProgressCount(s), 1);

  const fresh = createScanState(['fish', 'dolphin', 'whale', 'shark']);
  assert.equal(scanProgressCount(fresh), 0);
  assert.equal(isMissionComplete(fresh), false);
  for (const id of ['fish', 'dolphin', 'whale', 'shark']) {
    assert.equal(fresh[id].scanned, false);
    assert.equal(fresh[id].progress, 0);
  }
});

test('R05: frame-loop pattern — one tick per species per frame, probe stays unscanned at ~0.4', () => {
  // Mirrors checkProximityScans: EVERY species receives exactly one tick
  // per frame (in range 1.0 / out 0.0), at 60 fps. Fish dwell pattern from
  // the probe: 36 frames in (0.6 s), 30 out (0.5 s), 24 in (0.4 s).
  const ids = ['fish', 'dolphin', 'whale', 'shark'];
  let s = createScanState(ids);
  const dt = 1 / 60;
  const inRange = (id, f) => id === 'fish' && ((f < 36) || (f >= 66 && f < 90));
  for (let f = 0; f < 90; f++) {
    for (const id of ids) {
      s = advanceScan(s, id, inRange(id, f) ? 1.0 : 0.0, dt, D).state;
    }
  }
  assert.equal(s.fish.scanned, false, 'no false completion from split dwell');
  assert.ok(near(s.fish.progress, 0.4, 0.02), `progress ~0.4, got ${s.fish.progress}`);
  for (const id of ['dolphin', 'whale', 'shark']) {
    assert.equal(s[id].progress, 0, `${id} never in range stays at 0`);
    assert.equal(s[id].scanned, false);
  }
  assert.equal(scanProgressCount(s), 0);
  assert.equal(isMissionComplete(s), false);
});

test('R05: mission completion still requires four continuous distinct scans', () => {
  // Regression guard: the repair must not make completion impossible.
  let s = createScanState(['fish', 'dolphin', 'whale', 'shark']);
  for (const id of ['fish', 'dolphin', 'whale', 'shark']) {
    const r = advanceScan(s, id, 1.0, 1.0, D);
    assert.equal(r.newlyScanned, true, `${id} completes with 1 s continuous`);
    s = r.state;
  }
  assert.equal(scanProgressCount(s), 4);
  assert.equal(isMissionComplete(s), true);
});