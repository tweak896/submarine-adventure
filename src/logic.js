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

// SD-02: Four distinct marine species with zones for reachable placement.
// Each zone is an AABB {minX, maxX, minY, maxY, minZ, maxZ} within bounds.
// The scan radius and species definitions support SD-03 scanning logic.
export const SPECIES = Object.freeze({
  fish: Object.freeze({
    name: 'Fish School',
    scanRadius: 8,
    count: 14,
  }),
  dolphin: Object.freeze({
    name: 'Dolphins',
    scanRadius: 10,
    count: 3,
  }),
  whale: Object.freeze({
    name: 'Whale',
    scanRadius: 15,
    count: 1,
  }),
  shark: Object.freeze({
    name: 'Sharks',
    scanRadius: 10,
    count: 2,
  }),
});

// SD-02: Reachable placement zones — all within bounds, non-overlapping.
export const SPECIES_ZONES = Object.freeze({
  fish: Object.freeze({
    minX: -40, maxX: -15,
    minY: -18, maxY: -10,
    minZ: -30, maxZ: -10,
  }),
  dolphin: Object.freeze({
    minX: 10, maxX: 40,
    minY: -20, maxY: -8,
    minZ: -35, maxZ: -5,
  }),
  whale: Object.freeze({
    minX: -20, maxX: 20,
    minY: -25, maxY: -15,
    minZ: 20, maxZ: 50,
  }),
  shark: Object.freeze({
    minX: -50, maxX: -20,
    minY: -22, maxY: -12,
    minZ: 15, maxZ: 45,
  }),
});

// SD-03: Scan state management (pure functional approach).
// Scan state: {speciesId: {scanned: boolean, progress: number}}
// progress is 0..1; when it reaches 1, scanned becomes true.
// Returns new state; never mutates.

export function createScanState(speciesIds) {
  const state = {};
  for (const id of speciesIds) {
    state[id] = { scanned: false, progress: 0 };
  }
  return state;
}

// Advance scan progress for one species if sub is within radius.
// dt is seconds; scanDuration is seconds needed at full proximity.
// proximity < 1 means out of range: incomplete progress is reset to zero
// (R05 repair — interrupted scans must not bank progress across gaps).
// Returns {state, newlyScanned: boolean}. Never mutates the input state.
export function advanceScan(state, speciesId, proximity, dt, scanDuration) {
  if (state[speciesId].scanned) {
    // Already scanned; completed scans are permanent and never re-credited.
    return { state, newlyScanned: false };
  }

  // proximity: 0 = far, 1 = within scan radius.
  if (proximity < 1) {
    // Out of range. If progress is already zero this is a no-op (same
    // reference); otherwise reset the interrupted scan in a new object.
    if (state[speciesId].progress === 0) {
      return { state, newlyScanned: false };
    }
    const resetState = {
      ...state,
      [speciesId]: { scanned: false, progress: 0 },
    };
    return { state: resetState, newlyScanned: false };
  }

  const increment = dt / scanDuration;
  const newProgress = Math.min(1, state[speciesId].progress + increment);
  const newlyScanned = newProgress >= 1 && !state[speciesId].scanned;

  const newState = {
    ...state,
    [speciesId]: {
      scanned: newlyScanned || state[speciesId].scanned,
      progress: newProgress,
    },
  };

  return { state: newState, newlyScanned };
}

// Count how many species are fully scanned.
export function scanProgressCount(scanState) {
  let count = 0;
  for (const id of Object.keys(scanState)) {
    if (scanState[id].scanned) count++;
  }
  return count;
}

// Check if all species are scanned (mission complete).
export function isMissionComplete(scanState) {
  return scanProgressCount(scanState) === Object.keys(scanState).length;
}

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