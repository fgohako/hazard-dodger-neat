import { describe, expect, it } from 'vitest';
import { ArenaSimulation } from '../arena';
import {
  ARENA_CENTER,
  ARENA_SIZE,
  BOT_RADIUS,
  DEFAULT_HAZARD_CONFIG,
  SENSOR_COUNT,
  SENSOR_MAX_RANGE,
} from '../types';

describe('Phase 1: Deterministic Simulation & Hazard Engine', () => {
  it('produces bit-identical trajectories and hazard states for identical seeds and actions', () => {
    const simA = new ArenaSimulation(424242, 4);
    const simB = new ArenaSimulation(424242, 4);

    const actions = new Float32Array([0.4, -0.3, -0.8, 0.2, 0.1, 0.7, -0.2, -0.5]);

    for (let t = 0; t < 400; t++) {
      // Slightly vary actions deterministically with tick
      actions[0] = Math.sin(t * 0.05) * 0.8;
      actions[1] = Math.cos(t * 0.04) * 0.8;
      const sumA = simA.step(actions);
      const sumB = simB.step(actions);
      expect(sumA).toEqual(sumB);
    }

    expect(simA.bots).toEqual(simB.bots);
    expect(simA.projectiles).toEqual(simB.projectiles);
    expect(simA.lasers).toEqual(simB.lasers);
  });

  it('applies 360 thruster physics with drag and kills bots on lethal perimeter walls', () => {
    const sim = new ArenaSimulation(100, 1, {
      ...DEFAULT_HAZARD_CONFIG,
      bouncersEnabled: false,
      lasersEnabled: false,
      spiralsEnabled: false,
    });

    const actions = new Float32Array([1.0, 0.0]);
    for (let t = 0; t < 300; t++) {
      sim.step(actions);
      if (!sim.bots[0].alive) break;
    }

    const bot = sim.bots[0];
    expect(bot.alive).toBe(false);
    expect(bot.deathCause).toBe('wall');
    expect(bot.x).toBe(ARENA_SIZE - BOT_RADIUS);
    expect(bot.ticksAlive).toBeGreaterThan(40);
    expect(bot.ticksAlive).toBeLessThan(180);
  });

  it('computes accurate egocentric sensor readings for projectiles, walls, and velocity', () => {
    const sim = new ArenaSimulation(999, 1, {
      ...DEFAULT_HAZARD_CONFIG,
      bouncersEnabled: false,
      lasersEnabled: false,
      spiralsEnabled: false,
    });

    // Place a projectile directly to the right (+X, ray index 0) approaching bot
    sim.projectiles.push({
      id: 1,
      kind: 'bouncer',
      x: ARENA_CENTER + 100,
      y: ARENA_CENTER,
      prevX: ARENA_CENTER + 100,
      prevY: ARENA_CENTER,
      vx: -180,
      vy: 0,
      radius: 8,
      bouncesLeft: 2,
      ageTicks: 0,
    });

    const inputs = new Float32Array(SENSOR_COUNT);
    sim.readBotSensors(0, inputs);

    // Ray 0 points at 0 rad (+X). Hit distance is ~100 - (10+8) = 82px
    const expectedProx = 1 - 82 / SENSOR_MAX_RANGE;
    expect(inputs[0]).toBeCloseTo(expectedProx, 2);
    // Closing velocity on ray 0 should be strongly positive (approaching)
    expect(inputs[8]).toBeGreaterThan(0.35);
    // Ray 4 points left (-X), no projectile there
    expect(inputs[4]).toBe(0);
    // Bot is centered (400px from walls > 200px wallSenseSpan), so wall proximities = 0
    expect(inputs[16]).toBe(0);
    expect(inputs[17]).toBe(0);
    expect(inputs[18]).toBe(0);
    expect(inputs[19]).toBe(0);
  });

  it('escalates wave tiers over time and respects sandbox toggles', () => {
    const sim = new ArenaSimulation(777, 1);
    const noop = new Float32Array([0, 0]);

    // Tick 1..60 -> Wave 1, bouncers spawn
    for (let i = 0; i < 60; i++) sim.step(noop);
    expect(sim.waveTier).toBe(1);
    expect(sim.projectiles.length).toBeGreaterThan(0);

    // Advance past 8s (tick 480) -> Wave 2, lasers unlock
    for (let i = 60; i < 760; i++) sim.step(noop);
    expect(sim.waveTier).toBeGreaterThanOrEqual(2);
    expect(sim.lasers.length).toBeGreaterThan(0);

    // Advance past 18s (tick 1080) -> Wave 3, spiral bursts unlock
    for (let i = 760; i < 1260; i++) sim.step(noop);
    expect(sim.waveTier).toBeGreaterThanOrEqual(3);

    // Sandbox toggle: disable all hazards -> nothing new spawns
    const sandboxSim = new ArenaSimulation(777, 1, {
      directorEnabled: false,
      bouncersEnabled: false,
      lasersEnabled: false,
      spiralsEnabled: false,
      intensity: 1,
    });
    for (let i = 0; i < 200; i++) sandboxSim.step(noop);
    expect(sandboxSim.projectiles.length).toBe(0);
    expect(sandboxSim.lasers.length).toBe(0);
  });
});
