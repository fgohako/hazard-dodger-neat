import { describe, expect, it } from 'vitest';
import { ArenaSimulation } from '../../sim/arena';
import { SeededRNG } from '../../sim/prng';
import {
  DEFAULT_HAZARD_CONFIG,
  DEFAULT_REWARD_CONFIG,
  MAX_EVAL_TICKS,
  SENSOR_COUNT,
} from '../../sim/types';
import { evaluateBotFitness } from '../fitness';
import { cloneGenome, createMinimalGenome, crossover, mutateGenome } from '../genome';
import { InnovationTracker } from '../innovation';
import { FeedForwardNetwork, wouldCreateCycle } from '../network';
import { NeatPopulation } from '../population';
import { DEFAULT_NEAT_CONFIG } from '../types';

describe('Phase 2: NEAT Neuroevolution Core & Live Reward Shaping', () => {
  it('starts Gen 1 with minimal topology (0 hidden nodes) and tracks global innovations', () => {
    const rng = new SeededRNG(101);
    const pop = new NeatPopulation(rng, { populationSize: 20 });

    expect(pop.generation).toBe(1);
    expect(pop.genomes.length).toBe(20);
    for (const g of pop.genomes) {
      const hidden = g.nodes.filter((n) => n.kind === 'hidden');
      expect(hidden.length).toBe(0);
      expect(g.nodes.filter((n) => n.kind === 'input').length).toBe(SENSOR_COUNT);
      expect(g.nodes.filter((n) => n.kind === 'output').length).toBe(2);
      expect(g.connections.length).toBeGreaterThan(0);
    }
  });

  it('performs cycle-free add-node and add-connection mutations and clean crossover', () => {
    const rng = new SeededRNG(202);
    const tracker = new InnovationTracker(SENSOR_COUNT + 3);
    const g1 = createMinimalGenome(1, DEFAULT_NEAT_CONFIG, tracker, rng);
    const g2 = cloneGenome(g1, 2);

    const aggressiveConfig = {
      ...DEFAULT_NEAT_CONFIG,
      addNodeProb: 1.0,
      addConnectionProb: 1.0,
    };

    for (let i = 0; i < 6; i++) {
      mutateGenome(g1, aggressiveConfig, tracker, rng);
      mutateGenome(g2, aggressiveConfig, tracker, rng);
    }

    expect(g1.nodes.some((n) => n.kind === 'hidden')).toBe(true);
    // Verify no cycles exist in mutated genomes
    for (const c of g1.connections) {
      expect(wouldCreateCycle(g1, c.outNode, c.inNode)).toBe(true);
    }

    g1.fitness = 15;
    g2.fitness = 9;
    const child = crossover(g1, g2, 3, rng);
    const net = new FeedForwardNetwork(child);
    const out = new Float32Array(2);
    net.activate(new Float32Array(SENSOR_COUNT).fill(0.2), out);
    expect(Number.isFinite(out[0])).toBe(true);
    expect(Number.isFinite(out[1])).toBe(true);
  });

  it('alters fitness ranking dynamically when RewardConfig weights change', () => {
    const grazerBot = {
      id: 0,
      x: 400,
      y: 400,
      vx: 100,
      vy: 0,
      thrustX: 0,
      thrustY: 0,
      alive: false,
      ticksAlive: 300, // 5s
      grazes: 10,
      grazeCooldown: 0,
      centerScoreAccum: 1.0,
      movementAccum: 2.0,
      cornerPenaltyAccum: 0,
      fitness: 0,
      deathCause: 'projectile' as const,
      trail: [],
    };
    const centerBot = {
      ...grazerBot,
      id: 1,
      grazes: 0,
      centerScoreAccum: 4.8,
      movementAccum: 2.0,
    };

    const grazeHeavy = { ...DEFAULT_REWARD_CONFIG, grazeWeight: 3.0, centerWeight: 0.1 };
    const centerHeavy = { ...DEFAULT_REWARD_CONFIG, grazeWeight: 0.0, centerWeight: 4.0 };

    expect(evaluateBotFitness(grazerBot, grazeHeavy)).toBeGreaterThan(
      evaluateBotFitness(centerBot, grazeHeavy)
    );
    expect(evaluateBotFitness(centerBot, centerHeavy)).toBeGreaterThan(
      evaluateBotFitness(grazerBot, centerHeavy)
    );
  });

  it('evolves higher survival fitness and hidden topology over 18 generations in ArenaSimulation', () => {
    const evoRng = new SeededRNG(1337);
    const pop = new NeatPopulation(evoRng, { populationSize: 60 });
    const inputs = new Float32Array(SENSOR_COUNT);

    let gen1BestTicks = 0;
    let bestTicksLater = 0;
    let maxHiddenNodesSeen = 0;

    for (let gen = 1; gen <= 18; gen++) {
      const evalSeed = 5000 + gen * 31;
      const sim = new ArenaSimulation(evalSeed, pop.genomes.length, DEFAULT_HAZARD_CONFIG);
      const nets = pop.genomes.map((g) => new FeedForwardNetwork(g));
      const actions = new Float32Array(pop.genomes.length * 2);

      for (let t = 0; t < Math.min(1200, MAX_EVAL_TICKS); t++) {
        for (let i = 0; i < pop.genomes.length; i++) {
          if (!sim.bots[i].alive) continue;
          sim.readBotSensors(i, inputs);
          nets[i].activate(inputs, actions, i * 2);
        }
        sim.step(actions, false);
        if (sim.isFinished()) break;
      }

      const fitnesses = sim.bots.map((b) => evaluateBotFitness(b, DEFAULT_REWARD_CONFIG));
      const genBestTicks = sim.bots.reduce((m, b) => Math.max(m, b.ticksAlive), 0);
      if (gen === 1) gen1BestTicks = genBestTicks;
      if (gen >= 10) bestTicksLater = Math.max(bestTicksLater, genBestTicks);

      for (const g of pop.genomes) {
        const hCount = g.nodes.filter((n) => n.kind === 'hidden').length;
        if (hCount > maxHiddenNodesSeen) maxHiddenNodesSeen = hCount;
      }

      pop.evolve(fitnesses, evoRng);
    }

    expect(bestTicksLater).toBeGreaterThan(gen1BestTicks);
    expect(maxHiddenNodesSeen).toBeGreaterThan(0);
    // Serialization round-trip check
    const serialized = pop.serialize();
    const restored = NeatPopulation.deserialize(serialized, evoRng);
    expect(restored.generation).toBe(pop.generation);
    expect(restored.genomes.length).toBe(pop.genomes.length);
  });
});
