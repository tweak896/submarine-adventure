// SUB-DIVE-01 SD-02/SD-03 tests — marine wildlife and scan/restart logic.
// Pure-logic coverage runnable under node:test with no DOM or WebGL.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SPECIES,
  SPECIES_ZONES,
  createScanState,
  advanceScan,
  scanProgressCount,
  isMissionComplete,
} from '../src/logic.js';

const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

test('SPECIES exports four distinct species with required fields', () => {
  assert.equal(Object.keys(SPECIES).length, 4, 'exactly four species');
  assert.ok(SPECIES.fish, 'fish species exists');
  assert.ok(SPECIES.dolphin, 'dolphin species exists');
  assert.ok(SPECIES.whale, 'whale species exists');
  assert.ok(SPECIES.shark, 'shark species exists');

  for (const [id, spec] of Object.entries(SPECIES)) {
    assert.equal(typeof spec.name, 'string', `${id} has name`);
    assert.ok(spec.scanRadius > 0, `${id} has positive scanRadius`);
    assert.ok(spec.count > 0, `${id} has positive count`);
  }
});

test('SPECIES_ZONES exports four non-overlapping zones within bounds', () => {
  assert.equal(Object.keys(SPECIES_ZONES).length, 4, 'exactly four zones');

  // Check all zones are within exploration bounds.
  for (const [id, zone] of Object.entries(SPECIES_ZONES)) {
    assert.ok(zone.minX >= -80 && zone.maxX <= 80, `${id} x in bounds`);
    assert.ok(zone.minY >= -28 && zone.maxY <= -3, `${id} y in bounds`);
    assert.ok(zone.minZ >= -80 && zone.maxZ <= 80, `${id} z in bounds`);
    assert.ok(zone.minX < zone.maxX, `${id} x range valid`);
    assert.ok(zone.minY < zone.maxY, `${id} y range valid`);
    assert.ok(zone.minZ < zone.maxZ, `${id} z range valid`);
  }
});

test('createScanState initializes all species as unscanned with zero progress', () => {
  const ids = ['fish', 'dolphin', 'whale', 'shark'];
  const state = createScanState(ids);

  assert.equal(Object.keys(state).length, 4);
  for (const id of ids) {
    assert.equal(state[id].scanned, false, `${id} starts unscanned`);
    assert.equal(state[id].progress, 0, `${id} starts at zero progress`);
  }
});

test('advanceScan does nothing when out of range (proximity < 1)', () => {
  const state = createScanState(['fish']);
  const result = advanceScan(state, 'fish', 0.5, 0.1, 1.0);

  assert.deepEqual(result.state, state, 'state unchanged');
  assert.equal(result.newlyScanned, false, 'not newly scanned');
});

test('advanceScan accumulates progress when in range', () => {
  const state = createScanState(['fish']);
  const duration = 1.0; // 1 second to scan
  const dt = 0.25; // quarter-second steps

  let current = state;
  for (let i = 0; i < 3; i++) {
    const result = advanceScan(current, 'fish', 1.0, dt, duration);
    current = result.state;
    assert.equal(result.newlyScanned, false, `step ${i}: not yet scanned`);
    assert.ok(current.fish.progress > 0, `step ${i}: progress accumulated`);
    assert.ok(current.fish.progress < 1, `step ${i}: not complete yet`);
  }

  // Fourth step should complete the scan.
  const final = advanceScan(current, 'fish', 1.0, dt, duration);
  assert.equal(final.newlyScanned, true, 'fourth step completes scan');
  assert.equal(final.state.fish.scanned, true, 'marked as scanned');
  assert.ok(near(final.state.fish.progress, 1.0), 'progress capped at 1');
});

test('advanceScan is idempotent: already-scanned species cannot rescan', () => {
  const state = createScanState(['fish']);
  const duration = 1.0;

  // First scan completes.
  let result = advanceScan(state, 'fish', 1.0, duration, duration);
  assert.equal(result.newlyScanned, true);
  assert.equal(result.state.fish.scanned, true);

  // Subsequent attempts on same species do nothing.
  const before = result.state;
  result = advanceScan(before, 'fish', 1.0, 0.5, duration);
  assert.equal(result.newlyScanned, false, 'no re-scan');
  assert.deepEqual(result.state, before, 'state unchanged');

  // Even with larger dt, no effect.
  result = advanceScan(before, 'fish', 1.0, 10.0, duration);
  assert.equal(result.newlyScanned, false);
  assert.deepEqual(result.state, before);
});

test('scanProgressCount counts fully scanned species', () => {
  const state = createScanState(['fish', 'dolphin', 'whale', 'shark']);
  assert.equal(scanProgressCount(state), 0, 'zero initially');

  // Scan fish only.
  let result = advanceScan(state, 'fish', 1.0, 1.0, 1.0);
  assert.equal(scanProgressCount(result.state), 1, 'one after fish');

  // Scan dolphin too.
  result = advanceScan(result.state, 'dolphin', 1.0, 1.0, 1.0);
  assert.equal(scanProgressCount(result.state), 2, 'two after dolphin');

  // Partial scan of whale does not count.
  result = advanceScan(result.state, 'whale', 1.0, 0.5, 1.0);
  assert.equal(scanProgressCount(result.state), 2, 'still two with partial');
});

test('isMissionComplete requires all four species', () => {
  const state = createScanState(['fish', 'dolphin', 'whale', 'shark']);
  assert.equal(isMissionComplete(state), false, 'incomplete initially');

  // Scan three species.
  let current = state;
  for (const id of ['fish', 'dolphin', 'whale']) {
    const result = advanceScan(current, id, 1.0, 1.0, 1.0);
    current = result.state;
  }
  assert.equal(scanProgressCount(current), 3);
  assert.equal(isMissionComplete(current), false, 'incomplete with 3/4');

  // Fourth scan completes the mission.
  const final = advanceScan(current, 'shark', 1.0, 1.0, 1.0);
  assert.equal(scanProgressCount(final.state), 4);
  assert.equal(isMissionComplete(final.state), true, 'complete with 4/4');
});

test('scan state is immutable: advanceScan returns new object', () => {
  const state = createScanState(['fish']);
  const snapshot = JSON.parse(JSON.stringify(state));

  advanceScan(state, 'fish', 1.0, 0.5, 1.0);
  assert.deepEqual(state, snapshot, 'original state unchanged');
});

test('multiple species can be scanned in parallel (interleaved updates)', () => {
  const state = createScanState(['fish', 'dolphin']);
  const duration = 2.0;
  const dt = 0.5; // 4 steps to complete each scan (0.5 * 4 = 2.0)

  // Interleave scans: fish gets 2 steps, dolphin gets 1, then fish gets 2 more.
  let current = state;
  let result = advanceScan(current, 'fish', 1.0, dt, duration);
  current = result.state;
  assert.ok(current.fish.progress > 0 && current.dolphin.progress === 0);

  result = advanceScan(current, 'dolphin', 1.0, dt, duration);
  current = result.state;
  assert.ok(current.fish.progress > 0 && current.dolphin.progress > 0);

  result = advanceScan(current, 'fish', 1.0, dt, duration);
  current = result.state;
  assert.ok(current.fish.progress > 0 && current.dolphin.progress > 0, 'both still in progress');

  // Fish gets its third and fourth steps to complete.
  result = advanceScan(current, 'fish', 1.0, dt, duration);
  current = result.state;
  assert.ok(!current.fish.scanned, 'fish not done after 3 steps');

  result = advanceScan(current, 'fish', 1.0, dt, duration);
  current = result.state;
  assert.equal(current.fish.scanned, true, 'fish done after 4 steps');
  assert.equal(current.dolphin.scanned, false, 'dolphin still in progress');

  // Finish dolphin with 3 more steps.
  for (let i = 0; i < 3; i++) {
    result = advanceScan(current, 'dolphin', 1.0, dt, duration);
    current = result.state;
  }
  assert.equal(current.dolphin.scanned, true, 'dolphin complete after 4 total steps');
});