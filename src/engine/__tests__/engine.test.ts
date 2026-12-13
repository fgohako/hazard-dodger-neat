import { describe, expect, it } from 'vitest';
import { NeatPopulation } from '../../neat/population';
import { SeededRNG } from '../../sim/prng';
import { DEFAULT_HAZARD_CONFIG, DEFAULT_REWARD_CONFIG } from '../../sim/types';
import { SideBySideReplayRunner } from '../replayRunner';
import { parseChampionJson, serializeChampionSnapshot } from '../serialization';
import { TrainingController } from '../trainingController';
import { runTurboBatch } from '../turboCore';

describe('Phase 3: Turbo Engine, Training Controller, Replay Runner & Serialization', () => {
  it('runs headless turbo batches and captures milestone champion snapshots', () => {
    const rng = new SeededRNG(555);
    const pop = new NeatPopulation(rng, { populationSize: 40 });

    const res = runTurboBatch({
      generations: 10,
      populationState: pop.serialize(),
      hazardConfig: DEFAULT_HAZARD_CONFIG,
      rewardConfig: DEFAULT_REWARD_CONFIG,
      baseSeed: 9001,
      rngState: rng.getState(),
      bestSurvivalRecordSec: 0,
      bestWaveRecord: 1,
    });

    expect(res.cancelled).toBe(false);
    expect(res.statsHistory.length).toBe(10);
    expect(res.populationState.generation).toBe(11);
    // Gen 1 baseline snapshot should always be captured
    expect(res.snapshots.length).toBeGreaterThanOrEqual(1);
    expect(res.snapshots[0].generation).toBe(1);
  });

  it('orchestrates live steps, single-gen skips, turbo batches, and resets in TrainingController', () => {
    const ctrl = new TrainingController(3030);
    expect(ctrl.population.generation).toBe(1);

    ctrl.stepLiveTicks(15);
    expect(ctrl.sim.tick).toBe(15);

    ctrl.stepOneGeneration();
    expect(ctrl.population.generation).toBe(2);
    expect(ctrl.history.length).toBe(1);

    ctrl.setMutationPreset('aggressive');
    expect(ctrl.population.config.addNodeProb).toBeGreaterThan(0.08);

    // Worker is undefined in Node test env, so runTurboGenerations exercises synchronous turboCore fallback
    ctrl.runTurboGenerations(5);
    expect(ctrl.population.generation).toBe(7);
    expect(ctrl.history.length).toBe(6);
    expect(ctrl.status).toBe('running');

    const manual = ctrl.captureManualSnapshot('Mid-Run Check');
    expect(manual.source).toBe('manual');
    expect(ctrl.snapshots.some((s) => s.id === manual.id)).toBe(true);

    ctrl.resetSimulation(4040);
    expect(ctrl.population.generation).toBe(1);
    expect(ctrl.history.length).toBe(0);
    expect(ctrl.snapshots.length).toBe(0);
  });

  it('steps SideBySideReplayRunner on identical hazard seeds for fair comparison', () => {
    const ctrl = new TrainingController(7777);
    ctrl.runTurboGenerations(6);
    const snapA = ctrl.snapshots[0];
    const snapB = ctrl.captureManualSnapshot('Gen 7');

    const runner = new SideBySideReplayRunner(snapA, snapB, 12345, DEFAULT_HAZARD_CONFIG);
    for (let t = 0; t < 180; t++) {
      runner.stepOnce();
    }

    // Both sides must experience identical hazard positions and wave tiers at the same tick
    expect(runner.left.sim.tick).toBe(runner.right.sim.tick);
    expect(runner.left.sim.projectiles.length).toBe(runner.right.sim.projectiles.length);
    if (runner.left.sim.projectiles.length > 0) {
      expect(runner.left.sim.projectiles[0].x).toBe(runner.right.sim.projectiles[0].x);
      expect(runner.left.sim.projectiles[0].y).toBe(runner.right.sim.projectiles[0].y);
    }
  });

  it('serializes and validates ChampionSnapshot JSON cleanly while rejecting corrupt payloads', () => {
    const ctrl = new TrainingController(8888);
    const snap = ctrl.captureManualSnapshot('Export Test');

    const json = serializeChampionSnapshot(snap);
    const parsed = parseChampionJson(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.snapshot.generation).toBe(snap.generation);
      expect(parsed.snapshot.genome.nodes.length).toBe(snap.genome.nodes.length);
    }

    const badJson = parseChampionJson('{not valid');
    expect(badJson.ok).toBe(false);

    const wrongShape = parseChampionJson(JSON.stringify({ genome: { nodes: [], connections: [] } }));
    expect(wrongShape.ok).toBe(false);
  });
});
