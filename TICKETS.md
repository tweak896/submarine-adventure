# TICKETS.md

## SD-01 — Playable submarine foundation

**Dependencies:** None
**Skills:** `codebase-design`, `tdd`, `implement`

Implement the initial WebGL scene, underwater environment, submarine, camera and movement controls. Include an animated fish school so the first slice is already playable.

**Acceptance:**

- Browser renders a genuine 3D scene.
- All six movement controls work.
- Depth and exploration boundaries are enforced.
- HUD displays depth and controls.
- No browser console errors.

## SD-02 — Marine wildlife

**Dependencies:** SD-01
**Skills:** `tdd`, `implement`

Add procedural dolphins, whales and sharks. Give each species distinct geometry, scale and swimming behavior. Position all four species within reachable exploration areas.

**Acceptance:**

- All four species are visually distinguishable.
- Every species visibly moves.
- No animals remain inaccessible outside the playable area.
- Submarine movement remains functional.

## SD-03 — Research mission and restart

**Dependencies:** SD-02
**Skills:** `tdd`, `implement`

Implement proximity-based scanning, species checklist, completion screen and restart. Add touch controls only if core functionality is already passing.

**Acceptance:**

- Scanning progresses from 0/4 to 4/4.
- Repeated scanning cannot increment a species twice.
- Completion requires all four distinct species.
- Restart clears progress and restores the initial position.
- Deterministic tests cover scan timing, duplicate scans, completion and reset.

## SD-04 — Independent acceptance and delivery

**Dependencies:** SD-03
**Skills:** `code-review`, `retro`, `handoff`, `pr`

Dot performs an independent browser playthrough and gathers evidence. GPT High reviews specification fidelity and code quality separately.

**Acceptance:**

- All mandatory requirements pass.
- Dependency provenance and license are included.
- Offline operation is verified.
- README contains exact launch instructions and controls.
- Final source is reviewed before private GitHub publication.

---

## Goblin execution graph

```mermaid
flowchart TD
 A[GPT High: Spec and tickets] --> B[Owner release]
 B --> C[Hermes: SD-01 Foundation]
 C --> D[Hermes: SD-02 Wildlife]
 D --> E[Hermes: SD-03 Mission]
 E --> F[Dot: Independent smoke tests]
 F --> G[GPT High: Review]
 G --> H{Verdict}
 H -->|PASS| I[Retro and handoff]
 H -->|REVISE once| J[Hermes: Focused repair]
 J --> F
 H -->|HOLD or exhausted| K[Stop]
 I --> L[Approved private repo delivery]
```

## Evidence required for my independent review

Dot must collect:

- Exact final source manifest with SHA-256 hashes.
- Supplied and independently observed test results.
- Screenshots showing the submarine, all four species, mission completion and restarted HUD.
- A short gameplay recording showing steering, depth changes and scanning.
- Browser console and network evidence demonstrating no errors or external runtime requests.
- Final code diff, dependency version and license.
- A requirement-by-requirement PASS/FAIL table for R01–R08.

**One repair maximum.** Missing or ambiguous mandatory evidence results in HOLD, not publication.

**Delivery target:** A runnable original game in a private repository, provisionally named `submarine-adventure`, following GPT High acceptance and owner-authorized publication.

The scope, controls and peaceful research objective are my proposed design decisions. No implementation, installation or publication has been performed here.