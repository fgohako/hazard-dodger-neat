# Hazard Dodger NEAT

## What This Is

Hazard Dodger NEAT is an interactive browser-based Bullet-Hell / Hazard Dodger neuroevolution lab powered by NEAT (NeuroEvolution of Augmenting Topologies). A swarm of nimble 360° thruster bots starts with minimal neural wiring — panicking into arena walls in under a second — and evolves new neurons, connections, and species over generations to thread tight gaps between bouncing projectiles, telegraphed sweeping laser beams, and bullet-hell patterns. Users steer what dodging behaviors emerge through live reward and curriculum shaping, sandbox hazard toggles, and turbo fast-forward training, then compare evolutionary leaps via side-by-side seeded generation replays.

## Core Value

Watching minimal neural networks visibly evolve through live reward shaping and turbo fast-forward from helpless Gen 1 bots into tight-gap bullet-hell survivors, verified via side-by-side seeded generation replays.

## Requirements

### Validated

(None yet — ship to validate)

### Active

- [ ] Deterministic seeded 2D arena with fixed-timestep physics (`1/60s`) for exact reproducibility across live playback, turbo evolution, and replays
- [ ] Nimble 360° thruster-physics bot with continuous 2D thrust outputs, smooth velocity drag, arena boundary collision, and crisp circular hitbox
- [ ] Egocentric bot perception sensors (directional hazard raycasts with distance and closing velocity, wall proximity, own velocity vector)
- [ ] Escalating Wave Director ramping from bouncing projectiles to telegraphed sweeping laser beams and bullet-hell spiral/ring patterns
- [ ] Sandbox hazard toggles and intensity sliders allowing live enabling, disabling, and tuning of each hazard family
- [ ] NEAT genome starting with minimal topology and global innovation numbering for structural tracking
- [ ] Structural and weight mutations (add-node, add-connection, toggle-connection, weight perturbation/reset) growing brain complexity over time
- [ ] Speciation with compatibility distance, fitness sharing, elitism, stagnation pruning, and innovation-aligned crossover
- [ ] Live reward and curriculum shaping with tunable fitness weights (survival time, near-miss grazing, center control, anti-corner/movement incentive)
- [ ] Real-time swarm playback (`1x` / `2x` / `4x`) at 60 FPS with highlighted champion and ghosted peers
- [ ] Headless Web Worker turbo engine crunching dozens of generations in seconds without UI freeze, with instant drop back to `1x`
- [ ] Training controls for play/pause, single-generation step, turbo skip (`+10` / `+50` gens), reset, and population/mutation tuning
- [ ] Crisp dark arcade Canvas renderer with thruster trails, hazards, and toggleable champion sensor rays
- [ ] Live NEAT brain inspector showing the champion's nodes, connections, weights, and real-time activations
- [ ] Telemetry HUD displaying generation, species count, alive count, wave tier, and multi-generation best/average fitness and survival charts
- [ ] Automatic milestone and manual generation snapshots saved to an in-session Hall of Fame timeline
- [ ] Side-by-side seeded replay view comparing two saved generations (e.g., Gen 1 vs. Gen 100) simultaneously on the exact same hazard seed
- [ ] Champion brain JSON export and import for saving and reloading evolved dodgers

### Out of Scope

- Python or server-side training backend — browser-only TypeScript + Canvas + Web Worker keeps launch zero-setup and instant
- Cloud accounts, user authentication, or online leaderboards — single-user local interactive sandbox
- Mobile touch-first layout — desktop viewport required to show arena, live brain, telemetry, and side-by-side replay together
- Manual pilot & imitation seeding (`CTRL-01`) — deferred to v2 after core neuroevolution loop is proven
- Selective breeding / god mode hazard placement (`CTRL-02`) — deferred to v2
- Learned cooldown dash neuron (`ACT-01`) — deferred to v2
- IndexedDB cross-reload archive persistence (`PERS-01`) — deferred to v2 (in-session snapshots + JSON export/import cover v1)

## Context

Greenfield browser web application built with a TypeScript + Vite + HTML5 Canvas + Web Worker stack for zero-setup launch, 60 FPS rendering, and deterministic fast headless NEAT evolution. The project uses a Horizontal Layers roadmap structure (`PROJECT_MODE = standard`) and token-efficient parallel planning/execution.

## Constraints

- **Runtime**: Browser-only client app (no backend or Python server) — ensures zero-setup instant launch
- **Determinism**: Fixed-timestep (`1/60s`) seeded simulation — required for fair NEAT evaluation and identical side-by-side Gen 1 vs. Gen N replays
- **Performance**: Headless Web Worker turbo stepping — must crunch dozens of generations in seconds without freezing the UI thread

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| NEAT (evolving topology) | Brains start minimal and visibly grow neurons/connections as hazard waves escalate | — Pending |
| Browser web app (TS + Canvas + Web Worker) | Instant launch, smooth 60 FPS rendering, zero setup, off-thread turbo evolution | — Pending |
| 360° thruster physics with drag | Fluid organic weaving and micro-adjustments around tight projectile gaps | — Pending |
| Escalating wave director + sandbox toggles | Natural progression from simple dodging to bullet-hell plus focused training | — Pending |
| Live reward & curriculum shaping | Lets user actively teach dodging style (grazing, center control, anti-camping) | — Pending |
| Horizontal Layers roadmap structure | Build simulation, NEAT core, worker orchestration, visualization, and replay layers cleanly | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-12-13 after initialization*
