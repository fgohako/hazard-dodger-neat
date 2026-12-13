# Hazard Dodger NEAT

## What This Is

Hazard Dodger NEAT is an interactive browser-based Bullet-Hell / Hazard Dodger neuroevolution lab powered by NEAT (NeuroEvolution of Augmenting Topologies). A swarm of nimble 360° thruster bots starts with minimal neural wiring — panicking into arena walls in under a second — and evolves new neurons, connections, and species over generations to thread tight gaps between bouncing projectiles, telegraphed sweeping laser beams, and bullet-hell patterns. Users steer what dodging behaviors emerge through live reward and curriculum shaping, sandbox hazard toggles, and turbo fast-forward training, then compare evolutionary leaps via side-by-side seeded generation replays.

## Core Value

Watching minimal neural networks visibly evolve through live reward shaping and turbo fast-forward from helpless Gen 1 bots into tight-gap bullet-hell survivors, verified via side-by-side seeded generation replays.

## Requirements

### Validated

- ✓ Deterministic seeded 2D arena with fixed-timestep physics (`1/60s`) for exact reproducibility across live playback, turbo evolution, and replays — Phase 1
- ✓ Nimble 360° thruster-physics bot with continuous 2D thrust outputs, smooth velocity drag, arena boundary collision, and crisp circular hitbox — Phase 1
- ✓ Egocentric bot perception sensors (directional hazard raycasts with distance and closing velocity, wall proximity, own velocity vector) — Phase 1
- ✓ Escalating Wave Director ramping from bouncing projectiles to telegraphed sweeping laser beams and bullet-hell spiral/ring patterns — Phase 1
- ✓ Sandbox hazard toggles and intensity sliders allowing live enabling, disabling, and tuning of each hazard family — Phase 1
- ✓ NEAT genome starting with minimal topology and global innovation numbering for structural tracking — Phase 2
- ✓ Structural and weight mutations (add-node, add-connection, toggle-connection, weight perturbation/reset) growing brain complexity over time — Phase 2
- ✓ Speciation with compatibility distance, fitness sharing, elitism, stagnation pruning, and innovation-aligned crossover — Phase 2
- ✓ Live reward and curriculum shaping with tunable fitness weights (survival time, near-miss grazing, center control, anti-corner/movement incentive) — Phase 2
- ✓ Real-time swarm playback (`1x` / `2x` / `4x`) at 60 FPS with highlighted champion and ghosted peers — Phase 3
- ✓ Headless Web Worker turbo engine crunching dozens of generations in seconds without UI freeze, with instant drop back to `1x` — Phase 3
- ✓ Training controls for play/pause, single-generation step, turbo skip (`+10` / `+50` gens), reset, and population/mutation tuning — Phase 3
- ✓ Crisp dark arcade Canvas renderer with thruster trails, hazards, and toggleable champion sensor rays — Phase 4
- ✓ Live NEAT brain inspector showing the champion's nodes, connections, weights, and real-time activations — Phase 4
- ✓ Telemetry HUD displaying generation, species count, alive count, wave tier, and multi-generation best/average fitness and survival charts — Phase 4
- ✓ Automatic milestone and manual generation snapshots saved to an in-session Hall of Fame timeline — Phase 5
- ✓ Side-by-side seeded replay view comparing two saved generations simultaneously on the exact same hazard seed — Phase 5
- ✓ Champion brain JSON export and import for saving and reloading evolved dodgers — Phase 5

### Active

(None — v1.0 milestone complete)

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
| NEAT (evolving topology) | Brains start minimal and visibly grow neurons/connections as hazard waves escalate | ✓ Good |
| Browser web app (TS + Canvas + Web Worker) | Instant launch, smooth 60 FPS rendering, zero setup, off-thread turbo evolution | ✓ Good |
| 360° thruster physics with drag | Fluid organic weaving and micro-adjustments around tight projectile gaps | ✓ Good |
| Escalating wave director + sandbox toggles | Natural progression from simple dodging to bullet-hell plus focused training | ✓ Good |
| Live reward & curriculum shaping | Lets user actively teach dodging style (grazing, center control, anti-camping) | ✓ Good |
| Horizontal Layers roadmap structure | Build simulation, NEAT core, worker orchestration, visualization, and replay layers cleanly | ✓ Good |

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
*Last updated: 2026-12-14 after Phase 5 completion*
