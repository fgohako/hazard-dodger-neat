# Roadmap: Hazard Dodger NEAT

## Overview

Hazard Dodger NEAT is structured in five horizontal layers: starting from a deterministic fixed-timestep 2D arena and escalating hazard simulation engine, adding the NEAT neuroevolution core and live reward-shaping evaluator, wrapping both in a dual-mode real-time + Web Worker turbo training runtime, surfacing the evolving swarm and live brain in a 60 FPS neon-arcade Canvas UI, and culminating in Hall of Fame snapshots, side-by-side seeded replays, and JSON brain export/import.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: Deterministic Simulation & Hazard Engine** - Vite + TypeScript scaffold and headless deterministic 2D arena with thruster physics, perception raycasts, escalating wave director, and sandbox toggles
- [x] **Phase 2: NEAT Neuroevolution Core & Live Reward Shaping** - Minimal-to-complex NEAT genomes, innovation tracking, structural/weight mutations, speciation, and live-tunable reward shaping
- [x] **Phase 3: Web Worker Turbo Engine & Training Orchestration** - Real-time swarm playback stepping (`1x`/`2x`/`4x`) paired with non-blocking Web Worker turbo evolution and training lifecycle controls
- [x] **Phase 4: Arcade Canvas Renderer, Live Brain Inspector & Telemetry HUD** - Dark neon-arcade 60 FPS Canvas view, live NEAT topology/activation inspector, generation charts, and live shaping controls
- [x] **Phase 5: Generation Snapshots, Side-by-Side Seeded Replay & JSON Export/Import** - Hall of Fame snapshot timeline, synchronized side-by-side seeded replay comparison, and champion brain JSON persistence

## Phase Details

### Phase 1: Deterministic Simulation & Hazard Engine
**Goal**: Deliver the Vite + TypeScript workspace and headless fixed-timestep (`1/60s`) deterministic 2D arena engine with nimble 360° thruster physics, egocentric hazard/wall/velocity perception sensors, Escalating Wave Director, and live sandbox hazard toggles.
**Depends on**: Nothing (first phase)
**Requirements**: SIM-01, SIM-02, SIM-03, SIM-04, SIM-05
**UI hint**: no
**Success Criteria** (what must be TRUE):
  1. Running two simulations with the same seed and identical control inputs produces bit-identical trajectories, hazard positions, and collision ticks across runs.
  2. Bots accelerate smoothly in 360° via continuous thrust outputs with velocity drag, collide accurately with arena boundaries, and detect hits against a crisp circular hitbox.
  3. Each bot's egocentric sensor array accurately outputs normalized raycast distances, closing velocities for approaching hazards, wall proximity, and own velocity vector.
  4. The Escalating Wave Director deterministically ramps difficulty over survival time from bouncing projectiles to telegraphed sweeping laser beams and bullet-hell spiral/ring waves.
  5. Sandbox hazard toggles and intensity sliders dynamically enable, disable, or scale each hazard family without breaking determinism.
**Plans**: TBD

Plans:
- [ ] TBD (planned in `/gsd-plan-phase 1`)

### Phase 2: NEAT Neuroevolution Core & Live Reward Shaping
**Goal**: Deliver the complete NEAT neuroevolution core where minimal Gen 1 genomes grow neurons and connections over generations through speciation, crossover, elitism, and live-tunable reward/curriculum shaping.
**Depends on**: Phase 1
**Requirements**: NEAT-01, NEAT-02, NEAT-03, NEAT-04
**UI hint**: no
**Success Criteria** (what must be TRUE):
  1. Initial generation genomes wire perception sensors directly to 2D thrust outputs with global innovation numbers tracked across structural edits.
  2. Structural mutations (add-node, add-connection, toggle-connection) and weight mutations (perturbation/reset) grow cycle-safe topologies that evaluate cleanly every tick.
  3. Speciation groups genomes by compatibility distance, applies fitness sharing, preserves species champions via elitism, prunes stagnant species, and performs innovation-aligned crossover.
  4. Changing reward/curriculum weights (survival time, near-miss grazing, center control, anti-corner/movement incentive) immediately alters fitness scoring and steers subsequent generations.
**Plans**: TBD

Plans:
- [ ] TBD (planned in `/gsd-plan-phase 2`)

### Phase 3: Web Worker Turbo Engine & Training Orchestration
**Goal**: Deliver the dual-mode training runtime that steps live swarm playback (`1x` / `2x` / `4x`) smoothly on demand and offloads turbo generation crunching (`+10` / `+50` gens) to a headless Web Worker without freezing the browser.
**Depends on**: Phase 2
**Requirements**: TRAIN-01, TRAIN-02, TRAIN-03
**UI hint**: no
**Success Criteria** (what must be TRUE):
  1. Live swarm evaluation steps the active generation smoothly at `1x`, `2x`, and `4x` speeds while exposing per-tick states for the highlighted champion and peer bots.
  2. Turbo mode runs dozens of generations inside a background Web Worker in seconds without blocking UI responsiveness and hands the evolved population back seamlessly for `1x` playback.
  3. Training orchestration supports play/pause, single-generation step, turbo skip (`+10` / `+50` gens), reset, and live population/mutation hyperparameter updates.
**Plans**: TBD

Plans:
- [ ] TBD (planned in `/gsd-plan-phase 3`)

### Phase 4: Arcade Canvas Renderer, Live Brain Inspector & Telemetry HUD
**Goal**: Deliver the desktop browser UI uniting a 60 FPS dark neon-arcade Canvas renderer, live NEAT topology and activation brain inspector, generation telemetry charts, and interactive reward/hazard/training controls.
**Depends on**: Phase 3
**Requirements**: VIS-01, VIS-02, VIS-03
**UI hint**: yes
**Success Criteria** (what must be TRUE):
  1. The Canvas arena renders at 60 FPS with crisp dark arcade visuals: thruster trails, bouncing projectiles, telegraphed sweeping laser beams, bullet-hell waves, ghosted swarm peers, highlighted champion, and toggleable sensor rays.
  2. The live NEAT brain inspector draws the active champion's input, hidden, and output nodes plus weighted connections, pulsing in real time as activations fire during dodges.
  3. The telemetry HUD displays current generation, species count, alive count, and wave tier alongside live multi-generation charts of best/average fitness and survival time.
  4. Users can adjust reward-shaping sliders, toggle hazards, change playback speed, and trigger turbo skips directly from the control deck while watching evolution respond.
**Plans**: TBD

Plans:
- [ ] TBD (planned in `/gsd-plan-phase 4`)

### Phase 5: Generation Snapshots, Side-by-Side Seeded Replay & JSON Export/Import
**Goal**: Deliver automatic and manual Hall of Fame generation snapshots, a synchronized side-by-side seeded replay view comparing any two saved generations on identical hazards, and champion brain JSON export/import.
**Depends on**: Phase 4
**Requirements**: REPLAY-01, REPLAY-02, REPLAY-03
**UI hint**: yes
**Success Criteria** (what must be TRUE):
  1. Automatic milestone snapshots and manual captures record champion genomes, fitness stats, wave reached, and hazard seeds into an in-session Hall of Fame timeline.
  2. Side-by-side seeded replay runs two selected generations (such as Gen 1 vs. Gen 100) simultaneously on the exact same hazard seed so the behavioral leap is directly visible.
  3. Exporting a champion brain produces valid JSON, and importing a saved JSON brain loads it cleanly for immediate playback or seeding a new evolutionary run.
**Plans**: TBD

Plans:
- [ ] TBD (planned in `/gsd-plan-phase 5`)

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4 → 5

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Deterministic Simulation & Hazard Engine | 1/1 | Complete | 2026-12-14 |
| 2. NEAT Neuroevolution Core & Live Reward Shaping | 1/1 | Complete | 2026-12-14 |
| 3. Web Worker Turbo Engine & Training Orchestration | 1/1 | Complete | 2026-12-14 |
| 4. Arcade Canvas Renderer, Live Brain Inspector & Telemetry HUD | 1/1 | Complete | 2026-12-14 |
| 5. Generation Snapshots, Side-by-Side Seeded Replay & JSON Export/Import | 1/1 | Complete | 2026-12-14 |
