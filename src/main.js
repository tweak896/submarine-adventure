// SUB-DIVE-01 — Submarine Adventure v0.1
// Rendering and input layer. All deterministic game math lives in src/logic.js.
// Three.js is vendored locally at vendor/three (pinned 0.187.0, MIT). No CDN.
import * as THREE from 'three';
import {
  BOUNDS,
  SPEEDS,
  SPECIES,
  SPECIES_ZONES,
  createScanState,
  advanceScan,
  scanProgressCount,
  isMissionComplete,
  moveSubmarine,
  depthMeters,
} from './logic.js';
import { createInputTracker, aggregateInputs } from './input.js';

// ---------------------------------------------------------------------------
// Diagnostics hooks (used for smoke-test evidence; harmless in normal play).
window.__sdErrors = [];
window.addEventListener('error', (e) => window.__sdErrors.push(String(e.message)));
window.addEventListener('unhandledrejection', (e) => window.__sdErrors.push(String(e.reason)));

// Deterministic PRNG (mulberry32) so scenery is identical every run.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261218);

// ---------------------------------------------------------------------------
// Renderer / scene / camera
// SD-05: readable fallback when WebGL cannot initialize (older phones,
// blocked GPU, headless without GPU flags). Cap DPR on coarse pointers so
// high-density phone screens do not melt the frame budget.
const container = document.getElementById('scene-container');
const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true });
} catch (err) {
  renderer = null;
}
if (!renderer) {
  // Show the fallback panel and stop before touching the rest of the scene.
  document.getElementById('webgl-fallback').classList.remove('hidden');
  document.getElementById('hud').classList.add('hidden');
  window.__sdWebglFailed = true; // smoke-test hook
} else {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, isCoarsePointer ? 1.5 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  container.appendChild(renderer.domElement);
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a3550);
scene.fog = new THREE.FogExp2(0x0a3550, 0.012);

const camera = new THREE.PerspectiveCamera(
  60, window.innerWidth / window.innerHeight, 0.1, 400);

// Underwater lighting: dim blue ambient + fading "sun" from above.
scene.add(new THREE.HemisphereLight(0x9fd8ff, 0x062a40, 0.85));
const sun = new THREE.DirectionalLight(0xcfeeff, 1.1);
sun.position.set(30, 80, 20);
scene.add(sun);

// ---------------------------------------------------------------------------
// Environment: seabed, rocks, coral (R01)
const SEABED_Y = -32;

const seabedGeo = new THREE.PlaneGeometry(220, 220, 48, 48);
seabedGeo.rotateX(-Math.PI / 2);
{
  const pos = seabedGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = Math.sin(x * 0.08) * Math.cos(z * 0.07) * 1.6
            + Math.sin(x * 0.23 + z * 0.17) * 0.7;
    pos.setY(i, h);
  }
  seabedGeo.computeVertexNormals();
}
const seabed = new THREE.Mesh(
  seabedGeo,
  new THREE.MeshStandardMaterial({ color: 0xc2b280, roughness: 1 }));
seabed.position.y = SEABED_Y;
scene.add(seabed);

const rockMat = new THREE.MeshStandardMaterial({ color: 0x5d6d7e, roughness: 0.95, flatShading: true });
for (let i = 0; i < 26; i++) {
  const size = 1.5 + rand() * 4;
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(size, 0), rockMat);
  const angle = rand() * Math.PI * 2;
  const dist = 12 + rand() * 78;
  rock.position.set(
    Math.cos(angle) * dist,
    SEABED_Y + size * 0.35,
    Math.sin(angle) * dist);
  rock.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
  scene.add(rock);
}

const coralColors = [0xff6f91, 0xffa552, 0xb388ff, 0x64e0c2, 0xffd166];
for (let i = 0; i < 34; i++) {
  const color = coralColors[Math.floor(rand() * coralColors.length)];
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.7, flatShading: true });
  const coral = new THREE.Group();
  const branches = 2 + Math.floor(rand() * 4);
  for (let b = 0; b < branches; b++) {
    const h = 1.2 + rand() * 2.6;
    const branch = new THREE.Mesh(new THREE.ConeGeometry(0.25 + rand() * 0.3, h, 5), mat);
    branch.position.set((rand() - 0.5) * 1.4, h / 2, (rand() - 0.5) * 1.4);
    branch.rotation.z = (rand() - 0.5) * 0.5;
    coral.add(branch);
  }
  const angle = rand() * Math.PI * 2;
  const dist = 10 + rand() * 76;
  coral.position.set(Math.cos(angle) * dist, SEABED_Y + 0.4, Math.sin(angle) * dist);
  scene.add(coral);
}

// ---------------------------------------------------------------------------
// Submarine (R02): stylized low-poly yellow sub, nose along +z of its group.
function buildSubmarine() {
  const sub = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xffc93c, roughness: 0.45, metalness: 0.15 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x2b3a4a, roughness: 0.6 });

  const hull = new THREE.Mesh(new THREE.CapsuleGeometry(1.1, 3.2, 6, 14), hullMat);
  hull.rotation.x = Math.PI / 2; // capsule axis along z
  sub.add(hull);

  const sail = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.1, 1.6), hullMat);
  sail.position.set(0, 1.35, -0.2);
  sub.add(sail);

  const periscope = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.9, 8), trimMat);
  periscope.position.set(0, 2.3, -0.2);
  sub.add(periscope);

  const finV = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 0.9), trimMat);
  finV.position.set(0, 0, -2.3);
  sub.add(finV);
  const finH = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 0.9), trimMat);
  finH.position.set(0, 0, -2.3);
  sub.add(finH);

  const windowMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x9fe8ff, roughness: 0.1, metalness: 0.3 }));
  windowMesh.position.set(0, 0.15, 2.1);
  sub.add(windowMesh);

  const propeller = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.1, 0.3), trimMat);
    blade.rotation.z = (i * Math.PI * 2) / 3;
    propeller.add(blade);
  }
  propeller.position.set(0, 0, -2.9);
  sub.add(propeller);
  sub.userData.propeller = propeller;

  return sub;
}

const submarine = buildSubmarine();
scene.add(submarine);

// ---------------------------------------------------------------------------
// Input (R03 + SD-05): keyboard and touch both feed the pure input tracker
// from src/input.js. Pointer events carry pointerIds and use setPointerCapture
// so simultaneous multi-touch works and every release path (pointerup,
// pointercancel, lostpointercapture, blur, tab hidden) resets cleanly.
const inputTracker = createInputTracker();
const KEYMAP = {
  KeyW: 'throttle-fwd', KeyS: 'throttle-rev',
  KeyA: 'turn-left', KeyD: 'turn-right',
  KeyQ: 'lift-up', KeyE: 'lift-down',
};

function readInput() {
  return aggregateInputs(inputTracker.activeInputs());
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyR') { restart(); return; }
  const mapped = KEYMAP[e.code];
  if (mapped) { inputTracker.pressKey(mapped); e.preventDefault(); }
});
window.addEventListener('keyup', (e) => {
  const mapped = KEYMAP[e.code];
  if (mapped) inputTracker.releaseKey(mapped);
});
// SD-05: reliable full reset when the window loses focus or the tab hides.
window.addEventListener('blur', () => inputTracker.clearAll());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) inputTracker.clearAll();
});

// Touch controls (R08): shown only on coarse pointers.
const touchInputs = inputTracker; // alias kept for readability below
const touchPanel = document.getElementById('touch-controls');
if (window.matchMedia('(pointer: coarse)').matches) {
  touchPanel.classList.remove('hidden');
}
for (const btn of touchPanel.querySelectorAll('button[data-input]')) {
  const name = btn.dataset.input;
  const press = (e) => {
    e.preventDefault();
    // Capture the pointer so up/cancel always route back to this button,
    // even if the finger slides off it mid-press.
    try { btn.setPointerCapture(e.pointerId); } catch (_) { /* non-fatal */ }
    touchInputs.pressPointer(e.pointerId, name);
    btn.classList.add('pressed');
  };
  const release = (e) => {
    e.preventDefault();
    touchInputs.releasePointer(e.pointerId);
    btn.classList.remove('pressed');
  };
  btn.addEventListener('pointerdown', press);
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('lostpointercapture', (e) => {
    // Safety net: capture can be lost (e.g. browser gesture) without an up.
    touchInputs.releasePointer(e.pointerId);
    btn.classList.remove('pressed');
  });
  // Suppress the browser context menu / long-press callout on the buttons.
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}

// ---------------------------------------------------------------------------
// Fish school (SD-01 slice of R04): small orange fish circling a center point.
function buildFish(color) {
  const fish = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.5, flatShading: true });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), mat);
  body.scale.set(0.7, 0.8, 1.6);
  fish.add(body);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 4), mat);
  tail.rotation.x = -Math.PI / 2;
  tail.position.z = -0.7;
  fish.add(tail);
  fish.userData.tail = tail;
  return fish;
}

const schoolCenter = new THREE.Vector3(-30, -12, -20);
const school = [];
for (let i = 0; i < 14; i++) {
  const fish = buildFish(0xff8c42);
  fish.userData.orbit = {
    radius: 5 + rand() * 6,
    speed: 0.35 + rand() * 0.4,
    phase: rand() * Math.PI * 2,
    yOff: (rand() - 0.5) * 3,
  };
  school.push(fish);
  scene.add(fish);
}

function animateSchool(t) {
  for (const fish of school) {
    const o = fish.userData.orbit;
    const a = o.phase + t * o.speed;
    fish.position.set(
      schoolCenter.x + Math.cos(a) * o.radius,
      schoolCenter.y + o.yOff + Math.sin(t * 0.8 + o.phase) * 0.8,
      schoolCenter.z + Math.sin(a) * o.radius);
    fish.rotation.y = -a; // face along orbit tangent
    fish.userData.tail.rotation.y = Math.sin(t * 9 + o.phase) * 0.6;
  }
}

// ---------------------------------------------------------------------------
// SD-02: Dolphins — streamlined bodies with curved dorsal fins, swimming in
// synchronized arcs through the mid-depth zone.
function buildDolphin(color) {
  const dolphin = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.4, flatShading: true });

  // Body: elongated capsule, nose along +z.
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 2.2, 6, 10), mat);
  body.rotation.x = Math.PI / 2;
  dolphin.add(body);

  // Snout: tapered cone at the front.
  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.8, 6), mat);
  snout.rotation.x = -Math.PI / 2;
  snout.position.z = 1.8;
  dolphin.add(snout);

  // Dorsal fin: curved triangular shape on top.
  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.9, 4), mat);
  dorsal.position.set(0, 0.7, -0.2);
  dorsal.rotation.z = Math.PI * 0.15; // slight curve backward
  dolphin.add(dorsal);

  // Tail flukes: two horizontal cones.
  const flukeL = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.7, 4), mat);
  flukeL.rotation.x = Math.PI / 2;
  flukeL.position.set(-0.3, 0, -1.6);
  flukeL.rotation.z = -0.3;
  dolphin.add(flukeL);

  const flukeR = flukeL.clone();
  flukeR.position.x = 0.3;
  flukeR.rotation.z = 0.3;
  dolphin.add(flukeR);

  dolphin.userData.tail = [flukeL, flukeR];
  return dolphin;
}

const dolphinCenter = new THREE.Vector3(25, -14, -20);
const dolphins = [];
for (let i = 0; i < SPECIES.dolphin.count; i++) {
  const dolphin = buildDolphin(0x7fb3d5);
  dolphin.userData.orbit = {
    radius: 8 + i * 2,
    speed: 0.5 + i * 0.05,
    phase: (i * Math.PI * 2) / SPECIES.dolphin.count,
    yOff: (i - 1) * 1.5,
  };
  dolphins.push(dolphin);
  scene.add(dolphin);
}

function animateDolphins(t) {
  for (const dolphin of dolphins) {
    const o = dolphin.userData.orbit;
    const a = o.phase + t * o.speed;
    dolphin.position.set(
      dolphinCenter.x + Math.cos(a) * o.radius,
      dolphinCenter.y + o.yOff + Math.sin(t * 1.2 + o.phase) * 1.5,
      dolphinCenter.z + Math.sin(a) * o.radius);
    dolphin.rotation.y = -a + Math.PI / 2; // face tangent
    // Tail wiggle: both flukes oscillate together.
    const wiggle = Math.sin(t * 7 + o.phase) * 0.4;
    dolphin.userData.tail[0].rotation.y = wiggle;
    dolphin.userData.tail[1].rotation.y = -wiggle;
  }
}

// ---------------------------------------------------------------------------
// SD-02: Whale — large, slow-moving silhouette in the deep zone.
function buildWhale(color) {
  const whale = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.6, flatShading: true });

  // Body: large capsule, nose along +z.
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.8, 6, 8, 14), mat);
  body.rotation.x = Math.PI / 2;
  whale.add(body);

  // Jaw: slightly protruding lower section.
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 2.5), mat);
  jaw.position.set(0, -0.6, 2.8);
  whale.add(jaw);

  // Dorsal fin: small ridge on top.
  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.2, 4), mat);
  dorsal.position.set(0, 1.9, -1.5);
  whale.add(dorsal);

  // Tail flukes: wide horizontal plates.
  const fluke = new THREE.Mesh(new THREE.BoxGeometry(4, 0.3, 1.8), mat);
  fluke.position.set(0, 0, -4.5);
  whale.add(fluke);
  whale.userData.tail = fluke;

  // Pectoral fins: two side wings.
  const finL = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.2, 1.2), mat);
  finL.position.set(-2, -0.3, 0.5);
  finL.rotation.z = -0.4;
  whale.add(finL);

  const finR = finL.clone();
  finR.position.x = 2;
  finR.rotation.z = 0.4;
  whale.add(finR);

  return whale;
}

const whaleCenter = new THREE.Vector3(0, -22, 35);
const whale = buildWhale(0x5d6d7e);
whale.userData.orbit = {
  radius: 12,
  speed: 0.15, // slow, majestic
  phase: 0,
  yOff: 0,
};
scene.add(whale);

function animateWhale(t) {
  const o = whale.userData.orbit;
  const a = o.phase + t * o.speed;
  whale.position.set(
    whaleCenter.x + Math.cos(a) * o.radius,
    whaleCenter.y + o.yOff + Math.sin(t * 0.3) * 2, // gentle vertical drift
    whaleCenter.z + Math.sin(a) * o.radius);
  whale.rotation.y = -a + Math.PI / 2;
  // Tail sweeps slowly side to side.
  whale.userData.tail.rotation.y = Math.sin(t * 2) * 0.3;
}

// ---------------------------------------------------------------------------
// SD-02: Sharks — distinctive triangular dorsal fins and aggressive-looking
// tails, patrolling the mid-depth zone in pairs.
function buildShark(color) {
  const shark = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.5, flatShading: true });

  // Body: torpedo-shaped capsule, nose along +z.
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.6, 2.8, 6, 12), mat);
  body.rotation.x = Math.PI / 2;
  shark.add(body);

  // Dorsal fin: tall triangular ridge.
  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.4, 4), mat);
  dorsal.position.set(0, 0.9, -0.3);
  shark.add(dorsal);

  // Pectoral fins: two swept-back wings.
  const finL = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.2, 4), mat);
  finL.position.set(-0.8, -0.2, 0.3);
  finL.rotation.z = -0.6;
  finL.rotation.x = 0.3;
  shark.add(finL);

  const finR = finL.clone();
  finR.position.x = 0.8;
  finR.rotation.z = 0.6;
  shark.add(finR);

  // Tail: heterocercal (upper lobe longer), two cones.
  const tailUpper = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.3, 4), mat);
  tailUpper.rotation.x = -Math.PI / 2;
  tailUpper.position.set(0, 0.3, -2.2);
  tailUpper.rotation.z = 0.2;
  shark.add(tailUpper);

  const tailLower = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.8, 4), mat);
  tailLower.rotation.x = -Math.PI / 2;
  tailLower.position.set(0, -0.2, -2.0);
  shark.add(tailLower);

  shark.userData.tail = [tailUpper, tailLower];
  return shark;
}

const sharkCenter = new THREE.Vector3(-35, -17, 30);
const sharks = [];
for (let i = 0; i < SPECIES.shark.count; i++) {
  const shark = buildShark(0x85929e);
  shark.userData.orbit = {
    radius: 10 + i * 3,
    speed: 0.4 + i * 0.08,
    phase: i * Math.PI,
    yOff: (i - 0.5) * 2,
  };
  sharks.push(shark);
  scene.add(shark);
}

function animateSharks(t) {
  for (const shark of sharks) {
    const o = shark.userData.orbit;
    const a = o.phase + t * o.speed;
    shark.position.set(
      sharkCenter.x + Math.cos(a) * o.radius,
      sharkCenter.y + o.yOff + Math.sin(t * 0.9 + o.phase) * 1.2,
      sharkCenter.z + Math.sin(a) * o.radius);
    shark.rotation.y = -a + Math.PI / 2;
    // Tail oscillates with a snappy motion.
    const snap = Math.sin(t * 8 + o.phase) * 0.5;
    shark.userData.tail[0].rotation.y = snap;
    shark.userData.tail[1].rotation.y = -snap * 0.6;
  }
}

// ---------------------------------------------------------------------------
// SD-03: Scan state and mission HUD.
const speciesIds = Object.keys(SPECIES);
let scanState = createScanState(speciesIds);
const scanIndicator = document.getElementById('scan-indicator');
const hudSpeciesList = document.getElementById('hud-species');
const hudNearest = document.getElementById('hud-nearest');
const SCAN_DURATION = 1.0; // seconds to scan one species at full proximity

// SD-05: species checklist in the HUD so new players can see all four
// targets and their scan state at a glance.
const checklistItems = new Map();
for (const id of speciesIds) {
  const li = document.createElement('li');
  li.textContent = SPECIES[id].name;
  li.classList.add('species-pending');
  hudSpeciesList.appendChild(li);
  checklistItems.set(id, li);
}

function updateMissionHUD() {
  const count = scanProgressCount(scanState);
  hudMission.textContent = `Species scanned: ${count}/4`;
  if (count === 4) {
    hudMission.classList.add('scanned-all');
  } else {
    hudMission.classList.remove('scanned-all');
  }
  for (const [id, li] of checklistItems) {
    if (scanState[id].scanned) {
      li.textContent = `\u2713 ${SPECIES[id].name}`;
      li.classList.remove('species-pending');
      li.classList.add('species-scanned');
    } else {
      li.textContent = SPECIES[id].name;
      li.classList.add('species-pending');
      li.classList.remove('species-scanned');
    }
  }
}

// SD-05: live center lookup shared by scanning and the nearest-target hint.
function speciesCenter(id) {
  if (id === 'fish') return schoolCenter;
  if (id === 'dolphin') return dolphinCenter;
  if (id === 'whale') return whale.position; // whale moves, so use live position
  return sharkCenter;
}

// SD-05: point at the closest unscanned species so players can find targets.
function updateNearestHint(subPos) {
  let bestId = null;
  let bestDist = Infinity;
  for (const id of speciesIds) {
    if (scanState[id].scanned) continue;
    const d = subPos.distanceTo(speciesCenter(id));
    if (d < bestDist) { bestDist = d; bestId = id; }
  }
  if (bestId === null) {
    hudNearest.textContent = 'All species scanned!';
  } else {
    hudNearest.textContent =
      `Nearest: ${SPECIES[bestId].name} — ${Math.round(bestDist)} m`;
  }
}

function checkProximityScans(dt) {
  // R05 repair: every unscanned species receives exactly ONE advanceScan
  // tick per frame — proximity 1.0 in range, 0.0 out. Out-of-range ticks
  // reset interrupted progress (leaving the radius mid-scan clears it
  // instead of banking it), and scanned species are permanent no-ops
  // inside advanceScan, so nothing is double-credited.
  const subPos = new THREE.Vector3(state.x, state.y, state.z);
  let nearestInRange = null;

  for (const id of speciesIds) {
    const center = speciesCenter(id);
    const dist = subPos.distanceTo(center);
    const radius = SPECIES[id].scanRadius;
    const proximity = dist <= radius ? 1.0 : 0.0;

    const result = advanceScan(scanState, id, proximity, dt, SCAN_DURATION);
    scanState = result.state;
    if (result.newlyScanned) {
      // Could flash the indicator or play a sound; for now, just update HUD.
      updateMissionHUD();
    }

    // Indicator names the last unscanned species in range this frame
    // (same selection behavior as before the repair).
    if (proximity > 0 && !scanState[id].scanned) {
      nearestInRange = id;
    }
  }

  // Show/hide scan indicator.
  if (nearestInRange) {
    const progress = scanState[nearestInRange].progress;
    scanIndicator.textContent = `Scanning ${SPECIES[nearestInRange].name}... ${Math.floor(progress * 100)}%`;
    scanIndicator.classList.remove('hidden');
  } else {
    scanIndicator.classList.add('hidden');
  }

  // SD-05: nearest-target hint for discoverability.
  updateNearestHint(subPos);

  // Check mission complete.
  if (isMissionComplete(scanState)) {
    completeOverlay.classList.remove('hidden');
  }
}

// ---------------------------------------------------------------------------
// Game state, HUD, restart
const START = { x: 0, y: -10, z: 20, heading: Math.PI };
let state = { ...START };

const hudDepth = document.getElementById('hud-depth');
const hudMission = document.getElementById('hud-mission');
const completeOverlay = document.getElementById('complete-overlay');

function restart() {
  state = { ...START };
  submarine.position.set(state.x, state.y, state.z);
  submarine.rotation.y = state.heading;
  // SD-03: Reset scan state and HUD.
  scanState = createScanState(speciesIds);
  updateMissionHUD();
  completeOverlay.classList.add('hidden');
  scanIndicator.classList.add('hidden');
  // SD-05: also drop any held inputs so restart is a clean slate on touch.
  inputTracker.clearAll();
  for (const btn of touchPanel.querySelectorAll('button.pressed')) {
    btn.classList.remove('pressed');
  }
}
window.__sdRestart = restart; // exposed for smoke tests
window.__sdState = () => ({ ...state }); // exposed for smoke tests
window.__sdScanState = () => JSON.parse(JSON.stringify(scanState)); // exposed for tests

// SD-05: intro card — dismiss on button, tap anywhere on it, or any key.
// It never blocks the render loop; the game is already running behind it.
const introOverlay = document.getElementById('intro-overlay');
function dismissIntro() {
  introOverlay.classList.add('hidden');
}
document.getElementById('intro-start').addEventListener('click', dismissIntro);
introOverlay.addEventListener('pointerdown', dismissIntro);
window.addEventListener('keydown', dismissIntro, { once: false });

// SD-05: touch/mouse-friendly restart on the completion overlay (R still works).
document.getElementById('complete-restart').addEventListener('click', restart);

restart();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  if (renderer) renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------------------------------------------------------------------
// Main loop
// NOTE: THREE.Clock is deprecated in r187 (console warning); use a plain
// performance.now() timer instead so the console stays clean.
let prevMs = performance.now();
let elapsed = 0;
const camTarget = new THREE.Vector3();
let firstFrame = true;

// SD-05: skip the render loop entirely when WebGL is unavailable; the
// fallback panel is already shown and the rest of the page stays interactive.
if (renderer) renderer.setAnimationLoop(() => {
  const nowMs = performance.now();
  const dt = Math.min((nowMs - prevMs) / 1000, 0.05);
  prevMs = nowMs;
  elapsed += dt;
  const t = elapsed;

  state = moveSubmarine(state, readInput(), dt);
  submarine.position.set(state.x, state.y, state.z);
  submarine.rotation.y = state.heading;
  submarine.userData.propeller.rotation.z += dt * 8;

  // SD-02: Animate all species.
  animateSchool(t);
  animateDolphins(t);
  animateWhale(t);
  animateSharks(t);

  // SD-03: Check proximity scans.
  checkProximityScans(dt);

  // Third-person follow camera, smoothed.
  const fx = Math.sin(state.heading), fz = Math.cos(state.heading);
  camTarget.set(state.x - fx * 11, state.y + 4.5, state.z - fz * 11);
  camTarget.y = Math.max(camTarget.y, SEABED_Y + 1.5);
  camera.position.lerp(camTarget, 1 - Math.pow(0.001, dt));
  camera.lookAt(state.x, state.y + 1, state.z);

  hudDepth.textContent = `Depth: ${depthMeters(state.y).toFixed(1)} m`;

  renderer.render(scene, camera);

  if (firstFrame) {
    firstFrame = false;
    window.__sdReady = true; // smoke-test hook: first frame rendered
  }
});
