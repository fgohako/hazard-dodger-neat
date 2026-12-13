import { evaluateBotFitness } from '../neat/fitness';
import { cloneGenome } from '../neat/genome';
import { FeedForwardNetwork } from '../neat/network';
import { NeatPopulation } from '../neat/population';
import { PopulationState } from '../neat/types';
import { ArenaSimulation } from '../sim/arena';
import { SeededRNG } from '../sim/prng';
import {
  FIXED_DT,
  HazardConfig,
  MAX_EVAL_TICKS,
  RewardConfig,
  SENSOR_COUNT,
} from '../sim/types';
import { ChampionSnapshot, GenerationStats } from './types';

export function deriveGenerationSeed(baseSeed: number, generation: number): number {
  return ((baseSeed ^ Math.imul(generation, 0x9e3779b1)) >>> 0) || 1;
}

export interface HeadlessGenOutcome {
  stats: GenerationStats;
  snapshotCandidate: ChampionSnapshot | null;
  updatedSurvivalRecordSec: number;
  updatedWaveRecord: number;
}

/**
 * Evaluates the current population for one complete generation headlessly and evolves to N+1.
 */
export function evaluateAndEvolveGeneration(
  population: NeatPopulation,
  evoRng: SeededRNG,
  hazardConfig: HazardConfig,
  rewardConfig: RewardConfig,
  baseSeed: number,
  bestSurvivalRecordSec: number,
  bestWaveRecord: number
): HeadlessGenOutcome {
  const currentGen = population.generation;
  const evalSeed = deriveGenerationSeed(baseSeed, currentGen);
  const sim = new ArenaSimulation(evalSeed, population.genomes.length, hazardConfig);
  const nets = population.genomes.map((g) => new FeedForwardNetwork(g));
  const inputs = new Float32Array(SENSOR_COUNT);
  const actions = new Float32Array(population.genomes.length * 2);

  for (let t = 0; t < MAX_EVAL_TICKS; t++) {
    for (let i = 0; i < population.genomes.length; i++) {
      if (!sim.bots[i].alive) continue;
      sim.readBotSensors(i, inputs);
      nets[i].activate(inputs, actions, i * 2);
    }
    sim.step(actions, false);
    if (sim.isFinished()) break;
  }

  const fitnesses = new Float64Array(population.genomes.length);
  let bestIdx = 0;
  let bestFitness = -Infinity;
  let fitnessSum = 0;
  let ticksSum = 0;
  let bestTicks = 0;

  for (let i = 0; i < sim.bots.length; i++) {
    const bot = sim.bots[i];
    const f = evaluateBotFitness(bot, rewardConfig);
    bot.fitness = f;
    fitnesses[i] = f;
    fitnessSum += f;
    ticksSum += bot.ticksAlive;
    if (bot.ticksAlive > bestTicks) bestTicks = bot.ticksAlive;
    if (f > bestFitness) {
      bestFitness = f;
      bestIdx = i;
    }
  }

  const champGenome = cloneGenome(population.genomes[bestIdx]);
  champGenome.fitness = bestFitness;
  const champBot = sim.bots[bestIdx];
  const bestSurvivalSec = bestTicks * FIXED_DT;
  const averageSurvivalSec = (ticksSum / Math.max(1, sim.bots.length)) * FIXED_DT;
  const averageFitness = fitnessSum / Math.max(1, sim.bots.length);
  const waveReached = sim.waveTier;

  const hiddenNodes = champGenome.nodes.filter((n) => n.kind === 'hidden').length;
  const enabledConnections = champGenome.connections.filter((c) => c.enabled).length;

  const summaries = population.evolve(fitnesses, evoRng);

  const stats: GenerationStats = {
    generation: currentGen,
    bestFitness,
    averageFitness,
    bestSurvivalSec,
    averageSurvivalSec,
    bestWaveTier: waveReached,
    speciesCount: summaries.length,
    championNodes: champGenome.nodes.length,
    championConnections: enabledConnections,
    seed: evalSeed,
  };

  // Capture automatic milestone snapshots: Gen 1 baseline, new wave tier, significant survival leap, or every 25 gens
  let updatedSurvivalRecordSec = bestSurvivalRecordSec;
  let updatedWaveRecord = bestWaveRecord;
  let milestoneReason: string | null = null;

  if (currentGen === 1) {
    milestoneReason = 'Gen 1 Baseline';
  } else if (waveReached > bestWaveRecord) {
    milestoneReason = `Wave ${waveReached} Reached`;
  } else if (bestSurvivalSec >= bestSurvivalRecordSec + 3.0) {
    milestoneReason = `Survival ${bestSurvivalSec.toFixed(1)}s`;
  } else if (currentGen % 25 === 0) {
    milestoneReason = `Checkpoint Gen ${currentGen}`;
  }

  if (bestSurvivalSec > updatedSurvivalRecordSec) {
    updatedSurvivalRecordSec = bestSurvivalSec;
  }
  if (waveReached > updatedWaveRecord) {
    updatedWaveRecord = waveReached;
  }

  const snapshotCandidate: ChampionSnapshot | null = milestoneReason
    ? {
        id: `auto-gen-${currentGen}-${evalSeed}`,
        label: `Gen ${currentGen} · ${milestoneReason}`.replace(' · ', ' - '),
        generation: currentGen,
        seed: evalSeed,
        fitness: bestFitness,
        survivalSec: champBot.ticksAlive * FIXED_DT,
        waveTier: waveReached,
        grazes: champBot.grazes,
        hiddenNodes,
        enabledConnections,
        speciesCount: summaries.length,
        createdAt: Date.now(),
        source: 'auto',
        genome: champGenome,
      }
    : null;

  return {
    stats,
    snapshotCandidate,
    updatedSurvivalRecordSec,
    updatedWaveRecord,
  };
}

export interface TurboBatchParams {
  generations: number;
  populationState: PopulationState;
  hazardConfig: HazardConfig;
  rewardConfig: RewardConfig;
  baseSeed: number;
  rngState: number;
  bestSurvivalRecordSec: number;
  bestWaveRecord: number;
  shouldCancel?: () => boolean;
  onGeneration?: (completedGens: number, outcome: HeadlessGenOutcome) => void;
}

export interface TurboBatchResult {
  cancelled: boolean;
  populationState: PopulationState;
  rngState: number;
  statsHistory: GenerationStats[];
  snapshots: ChampionSnapshot[];
  bestSurvivalRecordSec: number;
  bestWaveRecord: number;
}

/**
 * Pure headless turbo batch runner — executes N generations in tight sequence.
 */
export function runTurboBatch(params: TurboBatchParams): TurboBatchResult {
  const rng = new SeededRNG(params.rngState);
  rng.setState(params.rngState);
  const population = NeatPopulation.deserialize(params.populationState, rng);

  const statsHistory: GenerationStats[] = [];
  const snapshots: ChampionSnapshot[] = [];
  let survivalRecord = params.bestSurvivalRecordSec;
  let waveRecord = params.bestWaveRecord;
  let cancelled = false;

  for (let i = 0; i < params.generations; i++) {
    if (params.shouldCancel?.()) {
      cancelled = true;
      break;
    }

    const outcome = evaluateAndEvolveGeneration(
      population,
      rng,
      params.hazardConfig,
      params.rewardConfig,
      params.baseSeed,
      survivalRecord,
      waveRecord
    );

    survivalRecord = outcome.updatedSurvivalRecordSec;
    waveRecord = outcome.updatedWaveRecord;
    statsHistory.push(outcome.stats);
    if (outcome.snapshotCandidate) {
      snapshots.push(outcome.snapshotCandidate);
    }
    params.onGeneration?.(i + 1, outcome);
  }

  return {
    cancelled,
    populationState: population.serialize(),
    rngState: rng.getState(),
    statsHistory,
    snapshots,
    bestSurvivalRecordSec: survivalRecord,
    bestWaveRecord: waveRecord,
  };
}
