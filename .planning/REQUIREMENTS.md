# Requirements: Hazard Dodger NEAT

**Defined:** 2026-12-13
**Core Value:** Watching minimal neural networks visibly evolve through live reward shaping and turbo fast-forward from helpless Gen 1 bots into tight-gap bullet-hell survivors, verified via side-by-side seeded generation replays.

## v1 Requirements

Requirements for initial release. Each maps to roadmap phases.

### Simulation & Arena

- [x] **SIM-01**: Deterministic seeded 2D arena with fixed-timestep physics (`1/60s`) so identical seeds and brains reproduce exact runs across live view, turbo mode, and replays
- [x] **SIM-02**: Nimble 360° thruster-physics bot with continuous 2D thrust outputs, smooth velocity drag, arena boundary collision, and crisp circular hitbox
- [x] **SIM-03**: Egocentric bot perception sensors — directional hazard raycasts (distance and closing velocity), wall proximity, and own velocity vector
- [x] **SIM-04**: Escalating Wave Director that ramps difficulty over survival time through bouncing projectiles, telegraphed sweeping laser beams, and bullet-hell spiral/ring patterns
- [x] **SIM-05**: Sandbox hazard toggles and intensity sliders allowing the user to enable, disable, or tune each hazard family live

### NEAT Neuroevolution Core

- [x] **NEAT-01**: NEAT genome starting with minimal topology (sensors wired directly to thrust outputs) with global innovation numbering for structural tracking
- [x] **NEAT-02**: Structural and weight mutations (add-node, add-connection, toggle-connection, weight perturbation/reset) so networks grow in complexity over generations
- [x] **NEAT-03**: Speciation with compatibility distance, fitness sharing, elitism (champion preservation), stagnation pruning, and innovation-aligned crossover
- [x] **NEAT-04**: Live reward and curriculum shaping — tunable fitness weights (survival time, near-miss grazing, center control, anti-corner/movement incentive) applied dynamically to evolution

### Training & Turbo Execution

- [x] **TRAIN-01**: Real-time swarm playback (`1x` / `2x` / `4x`) rendering the active generation smoothly at 60 FPS with highlighted champion and ghosted peers
- [x] **TRAIN-02**: Headless Web Worker turbo engine crunching dozens of generations in seconds without UI freeze, with instant drop back to `1x` to watch the new generation
- [x] **TRAIN-03**: Training controls for play/pause, single-generation step, turbo skip (`+10` / `+50` gens), reset, and population/mutation tuning

### Visualization & Telemetry

- [x] **VIS-01**: Crisp dark arcade Canvas renderer with thruster trails, bouncing projectiles, telegraphed sweeping laser beams, bullet-hell waves, and toggleable champion sensor rays
- [x] **VIS-02**: Live NEAT brain inspector displaying the highlighted champion's nodes, connections, positive/negative weights, and real-time activations as it dodges
- [x] **VIS-03**: Telemetry HUD showing generation, species count, alive count, wave tier, and a live chart of best/average fitness and survival time across generations

### Snapshots, Replays & Export

- [x] **REPLAY-01**: Automatic milestone and manual generation snapshots saved to an in-session Hall of Fame timeline (genome, fitness stats, wave reached, seed)
- [x] **REPLAY-02**: Side-by-side seeded replay view letting the user watch two saved generations (e.g., Gen 1 vs. Gen 100) simultaneously on the exact same hazard seed
- [x] **REPLAY-03**: Champion brain JSON export and import to save evolved dodgers and reload them for playback or seeding future runs

## v2 Requirements

Deferred to future release. Tracked but not in current roadmap.

### Interactive Control & Persistence

- **CTRL-01**: Manual pilot mode and imitation seeding from human dodge demonstrations
- **CTRL-02**: Selective breeding / god mode (click surviving bots to clone or place custom hazards)
- **ACT-01**: Learned cooldown dash/blink output neuron for timing through sweeping beams
- **PERS-01**: IndexedDB archive persistence across browser reloads

## Out of Scope

| Feature | Reason |
|---------|--------|
| Python / server-side training | Browser-only TypeScript + Web Worker keeps launch zero-setup and instant |
| Cloud accounts / leaderboards | Single-user local interactive sandbox |
| Mobile touch layout | Desktop viewport required for arena + live brain + telemetry + side-by-side replay |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| SIM-01 | Phase 1 | Complete |
| SIM-02 | Phase 1 | Complete |
| SIM-03 | Phase 1 | Complete |
| SIM-04 | Phase 1 | Complete |
| SIM-05 | Phase 1 | Complete |
| NEAT-01 | Phase 2 | Complete |
| NEAT-02 | Phase 2 | Complete |
| NEAT-03 | Phase 2 | Complete |
| NEAT-04 | Phase 2 | Complete |
| TRAIN-01 | Phase 3 | Complete |
| TRAIN-02 | Phase 3 | Complete |
| TRAIN-03 | Phase 3 | Complete |
| VIS-01 | Phase 4 | Complete |
| VIS-02 | Phase 4 | Complete |
| VIS-03 | Phase 4 | Complete |
| REPLAY-01 | Phase 5 | Complete |
| REPLAY-02 | Phase 5 | Complete |
| REPLAY-03 | Phase 5 | Complete |

**Coverage:**
- v1 requirements: 18 total
- Mapped to phases: 18
- Unmapped: 0 ✓

---
*Requirements defined: 2026-12-13*
*Last updated: 2026-12-13 after roadmap creation*
