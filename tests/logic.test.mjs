// SUB-DIVE-01 logic tests — SD-01 slice: submarine movement and bounds.
// Pure-logic coverage runnable under node:test with no DOM or WebGL.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOUNDS,
  SPEEDS,
  SPECIES,
  SPECIES_ZONES,
  moveSubmarine,
  clampToBounds,
  depthMeters,
  normalizeHeading,
} from '../src/logic.js';

const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

function baseState(over = {}) {
  return { x: 0, y: -10, z: 0, heading: 0, ...over };
}

test('forward throttle advances along heading', () => {
  const s = moveSubmarine(baseState(), { throttle: 1, turn: 0, lift: 0 }, 1);
  assert.ok(near(s.x, 0), 'x unchanged');
  assert.ok(near(s.z, SPEEDS.forward), 'moved forward by forward speed');
  assert.ok(near(s.y, -10), 'depth unchanged');
});

test('reverse throttle moves backward at reverse speed', () => {
  const s = moveSubmarine(baseState(), { throttle: -1, turn: 0, lift: 0 }, 1);
  assert.ok(near(s.z, -SPEEDS.reverse));
});

test('turn input rotates heading at turn rate', () => {
  const s = moveSubmarine(baseState(), { throttle: 0, turn: 1, lift: 0 }, 1);
  assert.ok(near(s.heading, SPEEDS.turnRate));
});

test('heading stays normalized to (-pi, pi]', () => {
  assert.ok(near(normalizeHeading(0), 0));
  assert.ok(near(normalizeHeading(Math.PI * 2), 0), 'full turn wraps to 0');
  assert.ok(near(normalizeHeading(-Math.PI), Math.PI), '-pi maps to pi');
  assert.ok(near(normalizeHeading(Math.PI * 3), Math.PI), '3pi is congruent to pi');
  assert.ok(near(normalizeHeading(Math.PI), Math.PI), 'pi is a fixed point');
  for (const h of [-7.3, -3.1, 0.5, 2.9, 6.2, 12.6]) {
    const n = normalizeHeading(h);
    assert.ok(n > -Math.PI - 1e-9 && n <= Math.PI + 1e-9, `range for ${h}`);
  }
});

test('turn then forward moves along the new heading', () => {
  const turned = moveSubmarine(baseState(), { throttle: 0, turn: 1, lift: 0 }, 1);
  const moved = moveSubmarine(turned, { throttle: 1, turn: 0, lift: 0 }, 1);
  assert.ok(near(moved.x, SPEEDS.forward * Math.sin(SPEEDS.turnRate)));
  assert.ok(near(moved.z, SPEEDS.forward * Math.cos(SPEEDS.turnRate)));
});

test('lift ascends and descends', () => {
  const up = moveSubmarine(baseState(), { throttle: 0, turn: 0, lift: 1 }, 1);
  assert.ok(near(up.y, -10 + SPEEDS.lift));
  const down = moveSubmarine(baseState(), { throttle: 0, turn: 0, lift: -1 }, 1);
  assert.ok(near(down.y, -10 - SPEEDS.lift));
});

test('movement is scaled by dt and zero dt is a no-op', () => {
  const half = moveSubmarine(baseState(), { throttle: 1, turn: 0, lift: 0 }, 0.5);
  assert.ok(near(half.z, SPEEDS.forward * 0.5));
  const none = moveSubmarine(baseState(), { throttle: 1, turn: 1, lift: 1 }, 0);
  assert.deepEqual(none, baseState());
});

test('input magnitudes above one are clamped', () => {
  const big = moveSubmarine(baseState(), { throttle: 9, turn: -9, lift: 9 }, 1);
  const one = moveSubmarine(baseState(), { throttle: 1, turn: -1, lift: 1 }, 1);
  assert.deepEqual(big, one);
});

test('clampToBounds pins each axis to its bound', () => {
  const out = clampToBounds({ x: 9999, y: -9999, z: -9999 });
  assert.equal(out.x, BOUNDS.maxX);
  assert.equal(out.y, BOUNDS.minY);
  assert.equal(out.z, BOUNDS.minZ);
  const inside = { x: 1, y: -5, z: 2 };
  assert.deepEqual(clampToBounds(inside), inside);
});

test('sustained movement cannot leave the bounds', () => {
  let s = baseState({ x: BOUNDS.maxX - 1, heading: Math.PI / 2 });
  for (let i = 0; i < 600; i++) {
    s = moveSubmarine(s, { throttle: 1, turn: 0, lift: 1 }, 0.1);
  }
  assert.ok(s.x <= BOUNDS.maxX + 1e-9);
  assert.ok(s.y <= BOUNDS.maxY + 1e-9);
  assert.ok(s.x >= BOUNDS.minX - 1e-9);
  assert.ok(s.y >= BOUNDS.minY - 1e-9);
});

test('depthMeters is positive downward and bounded', () => {
  assert.ok(near(depthMeters(-10), 10));
  assert.ok(near(depthMeters(BOUNDS.minY), BOUNDS.maxDepth));
  assert.ok(near(depthMeters(BOUNDS.maxY), BOUNDS.minDepth));
});

test('moveSubmarine is pure: input state is not mutated', () => {
  const s = baseState();
  const snapshot = { ...s };
  moveSubmarine(s, { throttle: 1, turn: 1, lift: 1 }, 1);
  assert.deepEqual(s, snapshot);
});
