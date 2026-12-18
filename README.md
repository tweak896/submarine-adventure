# Submarine Adventure v0.1

Stylized 3D underwater exploration game demonstrating the complete Goblin development workflow.

## Quick Start

### Prerequisites

- Python 3.x (for local static file server)
- Modern desktop browser with WebGL support (Chrome, Edge, Firefox, Safari)

### Launch

1. Start the local server from the project root:

```bash
python3 -m http.server 8234 --bind 127.0.0.1
```

2. Open your browser to:

```
http://127.0.0.1:8234/index.html
```

3. Click anywhere in the game window to enable keyboard controls.

### Controls

- **W / S:** Forward and reverse throttle
- **A / D:** Turn left and right
- **Q / E:** Ascend and descend
- **R:** Restart mission (resets position and scan progress)

### Objective

Explore the underwater environment and scan all four marine species to complete the research mission:

1. **Fish School** — orange fish swimming in synchronized patterns
2. **Dolphins** — blue-gray pods with curved dorsal fins
3. **Whale** — large, slow-moving silhouette in deep waters
4. **Sharks** — gray patrols with distinctive triangular fins

Approach each species and remain within scan range for one second to complete the scan. The HUD displays your current depth and mission progress.

## Testing

### Unit Tests

Run the deterministic logic tests with Node.js:

```bash
node --test tests/*.test.mjs
```

Expected output:

```
ℹ tests 22
ℹ pass 22
ℹ fail 0
```

### Smoke Test

The smoke test validates core game logic without WebGL rendering:

```bash
# Start the server first (see Launch section above)
# Then run:

"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" \
  --headless=new \
  --disable-gpu \
  --no-sandbox \
  --virtual-time-budget=10000 \
  --dump-dom \
  "http://127.0.0.1:8234/.smoke/smoke-test.html"
```

Expected output includes:

```
=== SD-01/02/03 Smoke Test ===
Test 1: Species and zones loaded
Test 2: Submarine movement
Test 3: Scan state lifecycle
Test 4: Restart resets progress
Test 5: All species zones reachable
=== SMOKE TEST COMPLETE ===
All checks passed. Ready for SD-04 independent review.
```

### Screenshot Capture

Capture a rendered screenshot for visual verification:

```bash
"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" \
  --headless=new \
  --disable-gpu \
  --no-sandbox \
  --screenshot="C:/absolute/path/to/screenshot.png" \
  --window-size=1280,720 \
  --virtual-time-budget=8000 \
  "http://127.0.0.1:8234/index.html"
```

**Note:** The `--screenshot` path must be absolute, not relative.

## Project Structure

```
Submarine-Adventure/
├── index.html              # Main entry point
├── css/
│   └── style.css          # HUD and layout styles
├── src/
│   ├── main.js            # Rendering and input layer
│   └── logic.js           # Pure game logic (no DOM/WebGL)
├── tests/
│   ├── logic.test.mjs     # Movement and bounds tests (12 tests)
│   └── scan.test.mjs      # Species and scan tests (10 tests)
├── vendor/
│   └── three/             # Locally vendored Three.js r187 (MIT)
│       ├── three.module.js
│       ├── three.core.js
│       └── LICENSE
├── .smoke/                # Smoke test artifacts (gitignored)
│   ├── smoke-test.html
│   ├── smoke.png
│   └── game-render.png
├── SPEC.md                # Product specification
├── TICKETS.md             # Development tickets (SD-01 through SD-04)
└── README.md              # This file
```

## Technical Details

### Dependencies

- **Three.js r187** — locally vendored, MIT license (see `vendor/three/LICENSE`)
- No external CDN requests at runtime
- No build step required

### Architecture

- **src/logic.js** — Pure functional game logic (movement, bounds, scan state). Fully testable under Node.js with no DOM dependencies.
- **src/main.js** — Three.js rendering, input handling, animation loop. Imports logic.js for all deterministic math.
- **Deterministic PRNG** — Scenery and species placement use a seeded mulberry32 generator for reproducible runs.

### Game Bounds

- **X/Z range:** -80 to +80 world units
- **Y range (depth):** -28 to -3 world units (3m to 28m depth)
- **Movement speeds:** Forward 12 u/s, reverse 6 u/s, turn 1.6 rad/s, lift 7 u/s

### Species Zones

All four species are placed within reachable exploration areas:

- **Fish school:** center (-30, -12, -20), orbit radius 5-11
- **Dolphins:** center (25, -14, -20), orbit radius 8-12
- **Whale:** center (0, -22, 35), orbit radius 12
- **Sharks:** center (-35, -17, 30), orbit radius 10-13

Scan radii: fish 8u, dolphins 10u, whale 15u, sharks 10u.

## Development Workflow

This project demonstrates the Goblin execution graph:

1. **SD-01:** Playable submarine foundation (movement, camera, fish school)
2. **SD-02:** Marine wildlife (dolphins, whale, sharks with distinct geometry)
3. **SD-03:** Research mission (proximity scanning, HUD, completion, restart)
4. **SD-04:** Independent acceptance (Dot's browser playthrough, GPT High review)

See `TICKETS.md` for detailed acceptance criteria.

## Known Limitations

- Touch controls are implemented but only visible on coarse-pointer devices (mobile/tablet).
- No audio or sound effects (peaceful research mission, no combat).
- Single-player only; no multiplayer or networking.

## License

Game code and assets: original work for SUB-DIVE-01 demonstration.

Three.js: MIT License, Copyright © 2010-2026 three.js authors (see `vendor/three/LICENSE`).

## Troubleshooting

### "Module not found" errors

Ensure you're running from the project root and the server is started with `python3 -m http.server`.

### Black screen or no rendering

- Check browser console for WebGL errors.
- Ensure your browser supports WebGL 2.0.
- Try a different browser (Chrome/Edge recommended).

### Controls not responding

- Click anywhere in the game window to focus it.
- Ensure no browser extensions are blocking keyboard events.

### Server won't start

- Check if port 8234 is already in use: `lsof -i :8234` (macOS/Linux) or `netstat -ano | findstr :8234` (Windows)
- Use a different port: `python3 -m http.server 8235 --bind 127.0.0.1`

---

**Built with:** HTML, CSS, JavaScript, WebGL, Three.js r187  
**Target:** Desktop browsers, 1280x720+ resolution  
**Status:** SD-03 complete, ready for SD-04 independent review