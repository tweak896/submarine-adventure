# SUB-DIVE-01 — Submarine Adventure v0.1

## SPEC.md

### Goal

Build a small, original, playable 3D underwater exploration game demonstrating the complete Goblin development workflow, from specification through independently reviewed delivery.

### Player experience

The player pilots a submarine through a colorful underwater environment, discovering and scanning four marine species to complete a research mission.

### Functional requirements

| ID | Requirement |
|--------|--------|
| R01 | Genuine 3D underwater environment with seabed, rocks, coral and underwater lighting or fog. |
| R02 | Visible, steerable submarine with a third-person following camera. |
| R03 | Forward/reverse movement, turning, ascending and descending, with bounded exploration depth. |
| R04 | Distinct animated fish, dolphins, whales and sharks, recognizable by their geometry and movement. |
| R05 | Automatic species scan after remaining within detection range for one second. |
| R06 | HUD showing depth, controls and four-species mission progress. |
| R07 | Completion message when all four species are scanned. Restart resets position and progress. |
| R08 | Responsive desktop layout; simple touch controls if practical without delaying core acceptance. |

### Controls

- **W / S:** Forward and reverse
- **A / D:** Turn
- **Q / E:** Ascend and descend
- **R:** Restart

### Visual direction

Stylized, low-poly underwater scenery using original procedural geometry. Fish swim in schools, dolphins have recognizable snouts and curved dorsal fins, whales are visibly larger, and sharks have distinctive triangular fins and tails.

All animals are peaceful. No combat, oxygen timer or death mechanic.

### Technical scope

- HTML, CSS, JavaScript and WebGL using a pinned, locally vendored Three.js release.
- Include upstream dependency license and provenance. Obtain the dependency through approved acquisition only; no runtime CDN requests.
- Local static serving only, bound to loopback. No application backend.
- No accounts, credentials, paid services, external assets or production changes.
- One supervised Hermes worker, serial tickets, existing Orca Ask permissions.
- Target first playable completion within five minutes of exploration.

### Definition of done

A desktop browser can run the complete mission offline, recognize and scan all four species, display mission completion and restart successfully.

---