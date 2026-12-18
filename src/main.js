// SUB-DIVE-01 — Submarine Adventure v0.1
// Rendering and input layer. All deterministic game math lives in src/logic.js.
// Three.js is vendored locally at vendor/three (pinned 0.187.0, MIT). No CDN.
import * as THREE from 'three';
import {
  BOUNDS,
  moveSubmarine,
  depthMeters,
} from './logic.js';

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
const container = document.getElementById('scene-container');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
container.appendChild(renderer.domElement);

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
// Input (R03): keyboard -> normalized input vector for logic.moveSubmarine.
const keys = new Set();
const KEYMAP = {
  KeyW: 'throttle-fwd', KeyS: 'throttle-rev',
  KeyA: 'turn-left', KeyD: 'turn-right',
  KeyQ: 'lift-up', KeyE: 'lift-down',
};

function readInput() {
  let throttle = 0, turn = 0, lift = 0;
  const active = new Set([...keys, ...touchInputs]);
  if (active.has('throttle-fwd')) throttle += 1;
  if (active.has('throttle-rev')) throttle -= 1;
  if (active.has('turn-left')) turn += 1;
  if (active.has('turn-right')) turn -= 1;
  if (active.has('lift-up')) lift += 1;
  if (active.has('lift-down')) lift -= 1;
  return { throttle, turn, lift };
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyR') { restart(); return; }
  const mapped = KEYMAP[e.code];
  if (mapped) { keys.add(mapped); e.preventDefault(); }
});
window.addEventListener('keyup', (e) => {
  const mapped = KEYMAP[e.code];
  if (mapped) keys.delete(mapped);
});
window.addEventListener('blur', () => keys.clear());

// Touch controls (R08): shown only on coarse pointers.
const touchInputs = new Set();
const touchPanel = document.getElementById('touch-controls');
if (window.matchMedia('(pointer: coarse)').matches) {
  touchPanel.classList.remove('hidden');
}
for (const btn of touchPanel.querySelectorAll('button[data-input]')) {
  const name = btn.dataset.input;
  const press = (e) => { e.preventDefault(); touchInputs.add(name); };
  const release = (e) => { e.preventDefault(); touchInputs.delete(name); };
  btn.addEventListener('pointerdown', press);
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('pointerleave', release);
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
}
window.__sdRestart = restart; // exposed for smoke tests
window.__sdState = () => ({ ...state }); // exposed for smoke tests

restart();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------------------------------------------------------------------
// Main loop
// NOTE: THREE.Clock is deprecated in r187 (console warning); use a plain
// performance.now() timer instead so the console stays clean.
let prevMs = performance.now();
let elapsed = 0;
const camTarget = new THREE.Vector3();
let firstFrame = true;

renderer.setAnimationLoop(() => {
  const nowMs = performance.now();
  const dt = Math.min((nowMs - prevMs) / 1000, 0.05);
  prevMs = nowMs;
  elapsed += dt;
  const t = elapsed;

  state = moveSubmarine(state, readInput(), dt);
  submarine.position.set(state.x, state.y, state.z);
  submarine.rotation.y = state.heading;
  submarine.userData.propeller.rotation.z += dt * 8;

  animateSchool(t);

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
