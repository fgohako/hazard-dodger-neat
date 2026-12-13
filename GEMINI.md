<!-- GSD:project-start source:PROJECT.md -->

## Project

**Hazard Dodger NEAT**

Hazard Dodger NEAT is an interactive browser-based Bullet-Hell / Hazard Dodger neuroevolution lab powered by NEAT (NeuroEvolution of Augmenting Topologies). A swarm of nimble 360° thruster bots starts with minimal neural wiring — panicking into arena walls in under a second — and evolves new neurons, connections, and species over generations to thread tight gaps between bouncing projectiles, telegraphed sweeping laser beams, and bullet-hell patterns. Users steer what dodging behaviors emerge through live reward and curriculum shaping, sandbox hazard toggles, and turbo fast-forward training, then compare evolutionary leaps via side-by-side seeded generation replays.

**Core Value:** Watching minimal neural networks visibly evolve through live reward shaping and turbo fast-forward from helpless Gen 1 bots into tight-gap bullet-hell survivors, verified via side-by-side seeded generation replays.

### Constraints

- **Runtime**: Browser-only client app (no backend or Python server) — ensures zero-setup instant launch
- **Determinism**: Fixed-timestep (`1/60s`) seeded simulation — required for fair NEAT evaluation and identical side-by-side Gen 1 vs. Gen N replays
- **Performance**: Headless Web Worker turbo stepping — must crunch dozens of generations in seconds without freezing the UI thread

<!-- GSD:project-end -->

<!-- GSD:stack-start source:STACK.md -->

## Technology Stack

Technology stack not yet documented. Will populate after codebase mapping or first phase.
<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->

## Conventions

Conventions not yet established. Will populate as patterns emerge during development.
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->

## Architecture

Architecture not yet mapped. Follow existing patterns found in the codebase.
<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->

## Project Skills

No project skills found. Add skills to any of: `.agents/skills/`, `.agents/skills/`, `.cursor/skills/`, `.github/skills/`, or `.codex/skills/` with a `SKILL.md` index file.
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->

## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `/gsd-fast` for a trivial task inline, with no subagents and no PLAN.md
- `/gsd-quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd-debug` for investigation and bug fixing
- `/gsd-execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->

<!-- GSD:profile-start -->

## Developer Profile

> Profile not yet configured. Run `/gsd-profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->
