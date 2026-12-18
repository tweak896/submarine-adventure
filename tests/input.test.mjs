// SUB-DIVE-01 SD-05 input tracker tests — multi-touch, release safety, reset.
// Pure-logic coverage runnable under node:test with no DOM or WebGL.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_NAMES,
  createInputTracker,
  aggregateInputs,
} from '../src/input.js';

test('INPUT_NAMES lists exactly the six supported controls', () => {
  assert.deepEqual([...INPUT_NAMES].sort(), [
    'lift-down', 'lift-up',
    'throttle-fwd', 'throttle-rev',
    'turn-left', 'turn-right',
  ]);
});

test('fresh tracker has no active inputs and aggregates to zero', () => {
  const t = createInputTracker();
  assert.equal(t.activeInputs().size, 0);
  assert.deepEqual(aggregateInputs(t.activeInputs()), { throttle: 0, turn: 0, lift: 0 });
});

test('keyboard press and release toggle one input', () => {
  const t = createInputTracker();
  t.pressKey('throttle-fwd');
  assert.ok(t.activeInputs().has('throttle-fwd'));
  t.releaseKey('throttle-fwd');
  assert.equal(t.activeInputs().has('throttle-fwd'), false);
});

test('releasing an unpressed key is a safe no-op', () => {
  const t = createInputTracker();
  t.releaseKey('turn-left');
  assert.equal(t.activeInputs().size, 0);
});

test('invalid input names are ignored on both paths', () => {
  const t = createInputTracker();
  t.pressKey('warp-speed');
  t.pressPointer(1, 'jump');
  assert.equal(t.activeInputs().size, 0);
});

test('simultaneous pointers on different buttons stay independent', () => {
  const t = createInputTracker();
  t.pressPointer(11, 'throttle-fwd');
  t.pressPointer(22, 'turn-left');
  t.pressPointer(33, 'lift-up');
  assert.deepEqual(aggregateInputs(t.activeInputs()), { throttle: 1, turn: 1, lift: 1 });

  // Releasing one pointer leaves the others active.
  t.releasePointer(22);
  assert.deepEqual(aggregateInputs(t.activeInputs()), { throttle: 1, turn: 0, lift: 1 });
  t.releasePointer(11);
  t.releasePointer(33);
  assert.equal(t.activeInputs().size, 0);
});

test('ref-counting: button held by two pointers releases only on last release', () => {
  const t = createInputTracker();
  t.pressPointer(1, 'throttle-fwd');
  t.pressPointer(2, 'throttle-fwd'); // second finger on same button
  assert.deepEqual(aggregateInputs(t.activeInputs()), { throttle: 1, turn: 0, lift: 0 });

  t.releasePointer(1); // first finger lifts
  assert.ok(t.activeInputs().has('throttle-fwd'), 'still held by pointer 2');

  t.releasePointer(2); // last finger lifts
  assert.equal(t.activeInputs().has('throttle-fwd'), false);
});

test('duplicate pointerdown for the same button does not double-count', () => {
  const t = createInputTracker();
  t.pressPointer(5, 'turn-right');
  t.pressPointer(5, 'turn-right'); // e.g. re-fired pointerdown
  t.releasePointer(5);
  assert.equal(t.activeInputs().has('turn-right'), false, 'one release fully clears');
});

test('a pointer sliding onto a different button replaces its old input', () => {
  const t = createInputTracker();
  t.pressPointer(7, 'throttle-fwd');
  t.pressPointer(7, 'lift-down'); // same pointer id, new button
  const agg = aggregateInputs(t.activeInputs());
  assert.deepEqual(agg, { throttle: 0, turn: 0, lift: -1 });
});

test('releasing an unknown pointer id is a safe no-op', () => {
  const t = createInputTracker();
  t.pressPointer(1, 'lift-up');
  t.releasePointer(999);
  assert.ok(t.activeInputs().has('lift-up'), 'unrelated pointer release ignored');
  t.releasePointer(1);
  assert.equal(t.activeInputs().size, 0);
});

test('releaseAllPointers clears only pointer-sourced inputs', () => {
  const t = createInputTracker();
  t.pressKey('throttle-fwd');
  t.pressPointer(1, 'turn-left');
  t.pressPointer(2, 'lift-up');
  t.releaseAllPointers();
  assert.equal(t.activeInputs().has('throttle-fwd'), true, 'keyboard input survives');
  assert.equal(t.activeInputs().has('turn-left'), false);
  assert.equal(t.activeInputs().has('lift-up'), false);
});

test('clearAll resets keyboard and pointer inputs (blur / hidden reset)', () => {
  const t = createInputTracker();
  t.pressKey('throttle-rev');
  t.pressKey('turn-right');
  t.pressPointer(1, 'lift-down');
  t.pressPointer(2, 'throttle-fwd');
  t.clearAll();
  assert.equal(t.activeInputs().size, 0);
  assert.deepEqual(aggregateInputs(t.activeInputs()), { throttle: 0, turn: 0, lift: 0 });
});

test('clearAll is idempotent on an empty tracker', () => {
  const t = createInputTracker();
  t.clearAll();
  t.clearAll();
  assert.equal(t.activeInputs().size, 0);
});

test('aggregateInputs cancels opposing inputs', () => {
  const t = createInputTracker();
  t.pressKey('throttle-fwd');
  t.pressKey('throttle-rev');
  t.pressPointer(1, 'turn-left');
  t.pressPointer(2, 'turn-right');
  assert.deepEqual(aggregateInputs(t.activeInputs()), { throttle: 0, turn: 0, lift: 0 });
});

test('keyboard and touch sources combine without interfering', () => {
  const t = createInputTracker();
  t.pressKey('throttle-fwd');      // keyboard W
  t.pressPointer(1, 'lift-up');    // touch ascend
  assert.deepEqual(aggregateInputs(t.activeInputs()), { throttle: 1, turn: 0, lift: 1 });
  t.releaseKey('throttle-fwd');
  assert.ok(t.activeInputs().has('lift-up'), 'touch input unaffected by key release');
});

test('tracker state is not aliased: mutating activeInputs does not corrupt it', () => {
  const t = createInputTracker();
  t.pressPointer(1, 'throttle-fwd');
  const snapshot = t.activeInputs();
  snapshot.add('turn-left'); // caller mutates the returned set
  assert.equal(t.activeInputs().has('turn-left'), false, 'internal state unchanged');
});