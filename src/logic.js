// SUB-DIVE-01 pure game logic. No DOM, no WebGL, no side effects.
// Imported by src/main.js (browser) and tests/logic.test.mjs (node:test).

// Exploration bounds. y is world-up; the sub stays between minY and maxY,
// so depth (positive downward) stays between minDepth and maxDepth metres.
export const BOUNDS = Object.freeze({
  minX: -80,
  maxX: 80,
  minZ: -80,
  maxZ: 80,
  minY: -28,
  maxY: -3,
  minDepth: 3,
  maxDepth: 28,
});

// Movement rates in world units (or radians) per second at full input.
export const SPEEDS = Object.freeze({
  forward: 12,
  reverse: 6,
  turnRate: 1.6,
  lift: 7,
});

const TWO_PI = Math.PI * 2;

function clamp01(v) {
  if (typeof v !== 'number' || Number.isNaN(v)) return 0;
  return Math.max(-1, Math.min(1, v));
}

export function normalizeHeading(h) {
  // Maps any angle into (-pi, pi]. -pi and 3pi both map to pi.
  let t = (h + Math.PI) % TWO_PI;
  if (t < 0) t += TWO_PI;
  const result = t - Math.PI;
  return result <= -Math.PI ? Math.PI : result;
}

export function clampToBounds(pos) {
  return {
    x: Math.max(BOUNDS.minX, Math.min(BOUNDS.maxX, pos.x)),
    y: Math.max(BOUNDS.minY, Math.min(BOUNDS.maxY, pos.y)),
    z: Math.max(BOUNDS.minZ, Math.min(BOUNDS.maxZ, pos.z)),
  };
}

export function depthMeters(y) {
  return -y;
}

// Pure state transition. state: {x, y, z, heading}. input: {throttle, turn,
// lift} each clamped to [-1, 1]. heading 0 points along +z; forward is
// (sin(heading), 0, cos(heading)). Positive lift ascends (y increases).
export function moveSubmarine(state, input, dt) {
  const throttle = clamp01(input.throttle);
  const turn = clamp01(input.turn);
  const lift = clamp01(input.lift);
  const heading = normalizeHeading(state.heading + turn * SPEEDS.turnRate * dt);
  const speed = throttle >= 0
    ? throttle * SPEEDS.forward
    : throttle * SPEEDS.reverse;
  const moved = clampToBounds({
    x: state.x + Math.sin(heading) * speed * dt,
    y: state.y + lift * SPEEDS.lift * dt,
    z: state.z + Math.cos(heading) * speed * dt,
  });
  return { x: moved.x, y: moved.y, z: moved.z, heading };
}
