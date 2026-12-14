# Hazard Dodger NEAT

An interactive browser-based Bullet-Hell / Hazard Dodger neuroevolution lab powered by **NEAT (NeuroEvolution of Augmenting Topologies)**.

**Live App:** https://fgohako.github.io/hazard-dodger-neat/

## What It Does

- **Watch Evolution From Scratch:** A swarm of 360-degree thruster bots starts with zero hidden neurons and learns to thread bouncing projectiles, telegraphed sweeping laser beams, and bullet-hell spiral rings.
- **Live Reward & Curriculum Shaping:** Tune fitness weights (Survival Time, Near-Miss Graze, Center Control, Active Movement, Corner Penalty) and sandbox hazard toggles on the fly.
- **Web Worker Turbo Training:** Crunch `+10` or `+50` generations in a background ES module Web Worker without freezing the UI, then drop back to `1x`/`2x`/`4x` playback.
- **Live Neural Network Inspector & Telemetry:** Watch the champion's evolving topology, positive/negative weights, real-time node activations, and multi-generation fitness curves.
- **Side-by-Side Seeded Replay & JSON Persistence:** Compare any two saved generations (e.g., Gen 1 vs. Gen 25) on the exact same hazard seed and export/import champion genomes as JSON.

## Architecture

- `src/sim/` — Deterministic `1/60s` fixed-timestep physics, Mulberry32 PRNG, 22-channel egocentric sensors, and Escalating Wave Director
- `src/neat/` — Minimal-to-complex NEAT genomes, innovation tracking, cycle-safe mutations, speciation, crossover, and fitness evaluation
- `src/engine/` — Headless turbo batching, Web Worker wrapper, training controller, replay runner, and JSON serialization
- `src/render/` — High-DPI Canvas renderers for the arena, live NEAT topology, and telemetry charts
- `src/ui/` — Interactive landing showcase, Live Lab controls, Hall of Fame, and Side-by-Side Replay

## Local Development

```bash
npm install
npm run dev
```

Run tests and production build:

```bash
npm test
npm run build
```
