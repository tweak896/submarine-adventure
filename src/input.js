// SUB-DIVE-01 SD-05 pure input aggregation. No DOM, no side effects.
// Keyboard and touch pointers both feed a createInputTracker() instance;
// src/main.js wires real DOM events into it, and tests/input.test.mjs
// covers the multi-touch / release / reset behavior deterministically.
//
// Design notes (SD-05):
// - Each touch pointer is identified by its pointerId, so simultaneous
//   presses on different buttons stay independent (multi-touch).
// - A button held by several pointers (e.g. thumb + finger on Forward)
//   only deactivates when the LAST pointer releases it (ref-counting),
//   which prevents "stuck" or "prematurely released" controls.
// - clearAll() gives a reliable full reset on blur / visibilitychange /
//   lostpointercapture storms, so the sub never drifts with a phantom input.

export const INPUT_NAMES = Object.freeze([
  'throttle-fwd', 'throttle-rev',
  'turn-left', 'turn-right',
  'lift-up', 'lift-down',
]);

const VALID = new Set(INPUT_NAMES);

export function createInputTracker() {
  const keys = new Set();          // keyboard-sourced active names
  const pointerNames = new Map();  // pointerId -> input name
  const refCounts = new Map();     // input name -> number of pointers holding it

  function bump(name, delta) {
    const next = (refCounts.get(name) || 0) + delta;
    if (next > 0) refCounts.set(name, next);
    else refCounts.delete(name);
  }

  function pressKey(name) {
    if (VALID.has(name)) keys.add(name);
  }

  function releaseKey(name) {
    keys.delete(name);
  }

  function clearKeys() {
    keys.clear();
  }

  function pressPointer(pointerId, name) {
    if (!VALID.has(name)) return;
    // If this pointer already holds a different button, release that first
    // (defensive: a captured pointer should not straddle two buttons).
    const prev = pointerNames.get(pointerId);
    if (prev !== undefined && prev !== name) releasePointer(pointerId);
    if (prev === name) return; // duplicate pointerdown for same button: ignore
    pointerNames.set(pointerId, name);
    bump(name, +1);
  }

  function releasePointer(pointerId) {
    const name = pointerNames.get(pointerId);
    if (name === undefined) return; // unknown id: safe no-op
    pointerNames.delete(pointerId);
    bump(name, -1);
  }

  function releaseAllPointers() {
    for (const id of [...pointerNames.keys()]) releasePointer(id);
  }

  function clearAll() {
    keys.clear();
    releaseAllPointers();
  }

  function activeInputs() {
    const active = new Set();
    for (const name of keys) active.add(name);
    for (const name of refCounts.keys()) active.add(name);
    return active;
  }

  return {
    pressKey, releaseKey, clearKeys,
    pressPointer, releasePointer, releaseAllPointers,
    clearAll, activeInputs,
  };
}

// Aggregate a set of active input names into the {throttle, turn, lift}
// vector consumed by logic.moveSubmarine. Opposing inputs cancel out.
export function aggregateInputs(active) {
  let throttle = 0, turn = 0, lift = 0;
  if (active.has('throttle-fwd')) throttle += 1;
  if (active.has('throttle-rev')) throttle -= 1;
  if (active.has('turn-left')) turn += 1;
  if (active.has('turn-right')) turn -= 1;
  if (active.has('lift-up')) lift += 1;
  if (active.has('lift-down')) lift -= 1;
  return { throttle, turn, lift };
}