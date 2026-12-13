import { evaluateBotFitness } from '../neat/fitness';
import { cloneGenome } from '../neat/genome';
import { FeedForwardNetwork } from '../neat/network';
import { NeatPopulation } from '../neat/population';
import { DEFAULT_NEAT_CONFIG, GenomeData, NeatConfig } from '../neat/types';
import { ArenaSimulation } from '../sim/arena';
import { SeededRNG } from '../sim/prng';
import {
  DEFAULT_HAZARD_CONFIG,
  DEFAULT_REWARD_CONFIG,
  FIXED_DT,
  HazardConfig,
  MAX_EVAL_TICKS,
  RayHit,
  RewardConfig,
  SENSOR_COUNT,
} from '../sim/types';
import { deriveGenerationSeed, runTurboBatch } from './turboCore';
import {
  ChampionSnapshot,
  GenerationStats,
  LiveVisualSnapshot,
  MutationPreset,
  PlaybackSpeed,
  TrainingStatus,
  WorkerInMessage,
  WorkerOutMessage,
} from './types';

export interface ControllerStateView {
  status: TrainingStatus;
  speed: PlaybackSpeed;
  generation: number;
  mutationPreset: MutationPreset;
  populationSize: number;
  hazardConfig: HazardConfig;
  rewardConfig: RewardConfig;
  history: GenerationStats[];
  snapshots: ChampionSnapshot[];
  live: LiveVisualSnapshot;
}

const MUTATION_PRESETS: Record<
  MutationPreset,
  Pick<NeatConfig, 'weightMutateProb' | 'weightPerturbPower' | 'addConnectionProb' | 'addNodeProb' | 'toggleEnableProb'>
> = {
  conservative: {
    weightMutateProb: 0.75,
    weightPerturbPower: 0.22,
    addConnectionProb: 0.06,
    addNodeProb: 0.025,
    toggleEnableProb: 0.01,
  },
  balanced: {
    weightMutateProb: DEFAULT_NEAT_CONFIG.weightMutateProb,
    weightPerturbPower: DEFAULT_NEAT_CONFIG.weightPerturbPower,
    addConnectionProb: DEFAULT_NEAT_CONFIG.addConnectionProb,
    addNodeProb: DEFAULT_NEAT_CONFIG.addNodeProb,
    toggleEnableProb: DEFAULT_NEAT_CONFIG.toggleEnableProb,
  },
  aggressive: {
    weightMutateProb: 0.92,
    weightPerturbPower: 0.55,
    addConnectionProb: 0.24,
    addNodeProb: 0.1,
    toggleEnableProb: 0.04,
  },
};

export class TrainingController {
  baseSeed: number;
  evoRng: SeededRNG;
  population: NeatPopulation;
  sim!: ArenaSimulation;
  networks: FeedForwardNetwork[] = [];

  status: TrainingStatus = 'running';
  speed: PlaybackSpeed = 1;
  mutationPreset: MutationPreset = 'balanced';
  hazardConfig: HazardConfig = { ...DEFAULT_HAZARD_CONFIG };
  rewardConfig: RewardConfig = { ...DEFAULT_REWARD_CONFIG };

  history: GenerationStats[] = [];
  snapshots: ChampionSnapshot[] = [];

  bestSurvivalRecordSec = 0;
  bestWaveRecord = 1;
  bestFitnessAllTime = 0;

  turboCompleted = 0;
  turboTotal = 0;

  private worker: Worker | null = null;
  private activeBatchId = 0;
  private statusBeforeTurbo: TrainingStatus = 'running';
  private listeners = new Set<() => void>();

  private readonly sensorBuf = new Float32Array(SENSOR_COUNT);
  private actionBuf = new Float32Array(0);
  private lastChampionId = 0;
  private lastChampionRayHits: RayHit[] = [];
  private lastChampionActivations: Map<number, number> | null = null;

  constructor(baseSeed = 202612) {
    this.baseSeed = baseSeed;
    this.evoRng = new SeededRNG(baseSeed + 77);
    this.population = new NeatPopulation(this.evoRng, { ...DEFAULT_NEAT_CONFIG });
    this.setupLiveGeneration();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const fn of this.listeners) fn();
  }

  private setupLiveGeneration(): void {
    const evalSeed = deriveGenerationSeed(this.baseSeed, this.population.generation);
    this.sim = new ArenaSimulation(evalSeed, this.population.genomes.length, this.hazardConfig);
    this.networks = this.population.genomes.map((g) => new FeedForwardNetwork(g));
    this.actionBuf = new Float32Array(this.population.genomes.length * 2);
    this.lastChampionId = 0;
    this.lastChampionRayHits = [];
    this.lastChampionActivations = null;
  }

  /**
   * Advances the live arena by `steps` fixed-timestep ticks, evolving automatically when a generation completes.
   */
  stepLiveTicks(steps = 1): void {
    if (this.status !== 'running') return;

    for (let s = 0; s < steps; s++) {
      let bestLiveIdx = 0;
      let bestLiveTicks = -1;

      for (let i = 0; i < this.population.genomes.length; i++) {
        const bot = this.sim.bots[i];
        if (!bot.alive) continue;
        this.sim.readBotSensors(i, this.sensorBuf);
        this.networks[i].activate(this.sensorBuf, this.actionBuf, i * 2);
        if (bot.ticksAlive > bestLiveTicks) {
          bestLiveTicks = bot.ticksAlive;
          bestLiveIdx = i;
        }
      }

      const summary = this.sim.step(this.actionBuf, true);
      this.lastChampionId = summary.championId;

      // Capture ray hits & activations for the highlighted champion
      const champIdx = this.lastChampionId;
      if (this.sim.bots[champIdx]) {
        const hits: RayHit[] = [];
        this.sim.readBotSensors(champIdx, this.sensorBuf, hits);
        this.lastChampionRayHits = hits;
        this.lastChampionActivations = this.networks[champIdx]?.getActivations().nodeValues ?? null;
      }

      if (this.sim.isFinished() || this.sim.tick >= MAX_EVAL_TICKS) {
        this.finishCurrentLiveGeneration();
        this.setupLiveGeneration();
        this.notify();
        break;
      }
      void bestLiveIdx;
    }
  }

  private finishCurrentLiveGeneration(): void {
    const currentGen = this.population.generation;
    const evalSeed = deriveGenerationSeed(this.baseSeed, currentGen);
    const fitnesses = new Float64Array(this.population.genomes.length);

    let bestIdx = 0;
    let bestFitness = -Infinity;
    let fitnessSum = 0;
    let ticksSum = 0;
    let bestTicks = 0;

    for (let i = 0; i < this.sim.bots.length; i++) {
      const bot = this.sim.bots[i];
      const f = evaluateBotFitness(bot, this.rewardConfig);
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

    const champGenome = cloneGenome(this.population.genomes[bestIdx]);
    champGenome.fitness = bestFitness;
    const champBot = this.sim.bots[bestIdx];
    const bestSurvivalSec = bestTicks * FIXED_DT;
    const averageSurvivalSec = (ticksSum / Math.max(1, this.sim.bots.length)) * FIXED_DT;
    const averageFitness = fitnessSum / Math.max(1, this.sim.bots.length);
    const waveReached = this.sim.waveTier;
    const enabledConnections = champGenome.connections.filter((c) => c.enabled).length;
    const hiddenNodes = champGenome.nodes.filter((n) => n.kind === 'hidden').length;

    const summaries = this.population.evolve(fitnesses, this.evoRng);

    if (bestFitness > this.bestFitnessAllTime) {
      this.bestFitnessAllTime = bestFitness;
    }

    this.history.push({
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
    });

    let milestone: string | null = null;
    if (currentGen === 1) milestone = 'Gen 1 Baseline';
    else if (waveReached > this.bestWaveRecord) milestone = `Wave ${waveReached} Reached`;
    else if (bestSurvivalSec >= this.bestSurvivalRecordSec + 3.0) {
      milestone = `Survival ${bestSurvivalSec.toFixed(1)}s`;
    } else if (currentGen % 25 === 0) {
      milestone = `Checkpoint Gen ${currentGen}`;
    }

    if (bestSurvivalSec > this.bestSurvivalRecordSec) this.bestSurvivalRecordSec = bestSurvivalSec;
    if (waveReached > this.bestWaveRecord) this.bestWaveRecord = waveReached;

    if (milestone) {
      this.pushSnapshot({
        id: `auto-gen-${currentGen}-${evalSeed}`,
        label: `Gen ${currentGen} - ${milestone}`,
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
      });
    }
  }

  private pushSnapshot(snapshot: ChampionSnapshot): void {
    // Avoid duplicate auto snapshots for same generation
    if (snapshot.source === 'auto' && this.snapshots.some((s) => s.generation === snapshot.generation && s.source === 'auto')) {
      return;
    }
    this.snapshots = [...this.snapshots, snapshot];
  }

  /**
   * Finishes the current generation headlessly and advances by 1 generation immediately.
   */
  stepOneGeneration(): void {
    if (this.status === 'turbo') return;
    while (!this.sim.isFinished() && this.sim.tick < MAX_EVAL_TICKS) {
      for (let i = 0; i < this.population.genomes.length; i++) {
        if (!this.sim.bots[i].alive) continue;
        this.sim.readBotSensors(i, this.sensorBuf);
        this.networks[i].activate(this.sensorBuf, this.actionBuf, i * 2);
      }
      this.sim.step(this.actionBuf, false);
    }
    this.finishCurrentLiveGeneration();
    this.setupLiveGeneration();
    this.notify();
  }

  /**
   * Starts headless Web Worker turbo evolution for `generations` generations, then drops back to live view.
   */
  runTurboGenerations(generations: number): void {
    if (this.status === 'turbo' || generations <= 0) return;

    this.statusBeforeTurbo = this.status === 'paused' ? 'paused' : 'running';
    this.status = 'turbo';
    this.turboCompleted = 0;
    this.turboTotal = generations;
    const batchId = ++this.activeBatchId;
    this.notify();

    // If Web Worker is unavailable (e.g., Node/Vitest), run synchronously via turboCore
    if (typeof Worker === 'undefined') {
      const res = runTurboBatch({
        generations,
        populationState: this.population.serialize(),
        hazardConfig: this.hazardConfig,
        rewardConfig: this.rewardConfig,
        baseSeed: this.baseSeed,
        rngState: this.evoRng.getState(),
        bestSurvivalRecordSec: this.bestSurvivalRecordSec,
        bestWaveRecord: this.bestWaveRecord,
      });
      this.applyTurboCompletion(res.populationState, res.rngState, res.statsHistory, res.snapshots, res.bestSurvivalRecordSec, res.bestWaveRecord);
      return;
    }

    if (!this.worker) {
      this.worker = new Worker(new URL('./turboWorker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (event: MessageEvent<WorkerOutMessage>) => {
        const msg = event.data;
        if (msg.batchId !== this.activeBatchId) return;

        if (msg.type === 'PROGRESS') {
          this.turboCompleted = msg.completedGens;
          this.history = [...this.history, msg.stats];
          if (msg.stats.bestFitness > this.bestFitnessAllTime) {
            this.bestFitnessAllTime = msg.stats.bestFitness;
          }
          for (const snap of msg.newSnapshots) {
            this.pushSnapshot(snap);
          }
          this.notify();
        } else if (msg.type === 'COMPLETE') {
          this.evoRng.setState(msg.rngState);
          this.population = NeatPopulation.deserialize(msg.populationState, this.evoRng);
          this.bestSurvivalRecordSec = msg.bestSurvivalRecordSec;
          this.bestWaveRecord = msg.bestWaveRecord;
          this.status = this.statusBeforeTurbo === 'paused' ? 'running' : 'running';
          this.turboCompleted = 0;
          this.turboTotal = 0;
          this.setupLiveGeneration();
          this.notify();
        } else if (msg.type === 'ERROR') {
          this.status = 'paused';
          this.turboCompleted = 0;
          this.turboTotal = 0;
          this.notify();
        }
      };
    }

    const req: WorkerInMessage = {
      type: 'RUN_BATCH',
      batchId,
      generations,
      populationState: this.population.serialize(),
      hazardConfig: { ...this.hazardConfig },
      rewardConfig: { ...this.rewardConfig },
      baseSeed: this.baseSeed,
      rngState: this.evoRng.getState(),
      bestSurvivalRecordSec: this.bestSurvivalRecordSec,
      bestWaveRecord: this.bestWaveRecord,
    };
    this.worker.postMessage(req);
  }

  private applyTurboCompletion(
    popState: ReturnType<NeatPopulation['serialize']>,
    rngState: number,
    statsHistory: GenerationStats[],
    snapshots: ChampionSnapshot[],
    survivalRecord: number,
    waveRecord: number
  ): void {
    this.evoRng.setState(rngState);
    this.population = NeatPopulation.deserialize(popState, this.evoRng);
    this.history = [...this.history, ...statsHistory];
    for (const st of statsHistory) {
      if (st.bestFitness > this.bestFitnessAllTime) this.bestFitnessAllTime = st.bestFitness;
    }
    for (const snap of snapshots) {
      this.pushSnapshot(snap);
    }
    this.bestSurvivalRecordSec = survivalRecord;
    this.bestWaveRecord = waveRecord;
    this.status = 'running';
    this.turboCompleted = 0;
    this.turboTotal = 0;
    this.setupLiveGeneration();
    this.notify();
  }

  cancelTurbo(): void {
    if (this.status !== 'turbo') return;
    if (this.worker) {
      const msg: WorkerInMessage = { type: 'CANCEL' };
      this.worker.postMessage(msg);
    } else {
      this.status = 'paused';
      this.notify();
    }
  }

  togglePlayPause(): void {
    if (this.status === 'turbo') return;
    this.status = this.status === 'running' ? 'paused' : 'running';
    this.notify();
  }

  setSpeed(speed: PlaybackSpeed): void {
    this.speed = speed;
    this.notify();
  }

  setHazardConfig(patch: Partial<HazardConfig>): void {
    this.hazardConfig = { ...this.hazardConfig, ...patch };
    this.sim.hazardConfig = { ...this.hazardConfig };
    this.notify();
  }

  setRewardConfig(patch: Partial<RewardConfig>): void {
    this.rewardConfig = { ...this.rewardConfig, ...patch };
    this.notify();
  }

  setMutationPreset(preset: MutationPreset): void {
    this.mutationPreset = preset;
    this.population.config = {
      ...this.population.config,
      ...MUTATION_PRESETS[preset],
    };
    this.notify();
  }

  setPopulationSize(size: number): void {
    if (this.status === 'turbo') return;
    this.population.setPopulationSize(size, this.evoRng);
    this.setupLiveGeneration();
    this.notify();
  }

  captureManualSnapshot(label?: string): ChampionSnapshot {
    const champIdx = this.lastChampionId;
    const champBot = this.sim.bots[champIdx] ?? this.sim.bots[0];
    const sourceGenome =
      this.population.genomes[champIdx] ??
      this.population.bestGenomeAllTime ??
      this.population.genomes[0];

    const genome = cloneGenome(sourceGenome);
    const fitness = champBot ? evaluateBotFitness(champBot, this.rewardConfig) : genome.fitness;
    genome.fitness = fitness;

    const snap: ChampionSnapshot = {
      id: `manual-gen-${this.population.generation}-${Date.now()}`,
      label: label?.trim() || `Gen ${this.population.generation} Manual Capture`,
      generation: this.population.generation,
      seed: deriveGenerationSeed(this.baseSeed, this.population.generation),
      fitness,
      survivalSec: (champBot?.ticksAlive ?? 0) * FIXED_DT,
      waveTier: this.sim.waveTier,
      grazes: champBot?.grazes ?? 0,
      hiddenNodes: genome.nodes.filter((n) => n.kind === 'hidden').length,
      enabledConnections: genome.connections.filter((c) => c.enabled).length,
      speciesCount: this.population.getSpeciesSummaries().length,
      createdAt: Date.now(),
      source: 'manual',
      genome,
    };
    this.pushSnapshot(snap);
    this.notify();
    return snap;
  }

  addImportedSnapshot(snapshot: ChampionSnapshot): void {
    this.snapshots = [...this.snapshots, snapshot];
    this.notify();
  }

  seedPopulationFromGenome(genome: GenomeData): void {
    if (this.status === 'turbo') return;
    this.population.seedFromGenome(genome, this.evoRng);
    this.history = [];
    this.bestSurvivalRecordSec = 0;
    this.bestWaveRecord = 1;
    this.bestFitnessAllTime = 0;
    this.setupLiveGeneration();
    this.status = 'running';
    this.notify();
  }

  resetSimulation(newSeed = Math.floor(Math.random() * 900000) + 100000): void {
    if (this.status === 'turbo') {
      this.cancelTurbo();
    }
    this.baseSeed = newSeed;
    this.evoRng = new SeededRNG(newSeed + 77);
    this.population = new NeatPopulation(this.evoRng, {
      ...DEFAULT_NEAT_CONFIG,
      populationSize: this.population.config.populationSize,
      ...MUTATION_PRESETS[this.mutationPreset],
    });
    this.history = [];
    this.snapshots = [];
    this.bestSurvivalRecordSec = 0;
    this.bestWaveRecord = 1;
    this.bestFitnessAllTime = 0;
    this.status = 'running';
    this.setupLiveGeneration();
    this.notify();
  }

  getLiveSnapshot(): LiveVisualSnapshot {
    let aliveCount = 0;
    for (let i = 0; i < this.sim.bots.length; i++) {
      if (this.sim.bots[i].alive) aliveCount += 1;
    }
    const champBot = this.sim.bots[this.lastChampionId] ?? this.sim.bots[0];
    const champGenome = this.population.genomes[this.lastChampionId] ?? this.population.genomes[0] ?? null;

    return {
      tick: this.sim.tick,
      generation: this.population.generation,
      status: this.status,
      speed: this.speed,
      turboCompleted: this.turboCompleted,
      turboTotal: this.turboTotal,
      waveTier: this.sim.waveTier,
      aliveCount,
      totalBots: this.sim.bots.length,
      championId: this.lastChampionId,
      championGenome: champGenome,
      championActivations: this.lastChampionActivations,
      championRayHits: this.lastChampionRayHits,
      championSurvivalSec: (champBot?.ticksAlive ?? 0) * FIXED_DT,
      championFitness: champBot ? evaluateBotFitness(champBot, this.rewardConfig) : 0,
      speciesCount: this.population.getSpeciesSummaries().length,
      bestFitnessAllTime: this.bestFitnessAllTime,
    };
  }

  getStateView(): ControllerStateView {
    return {
      status: this.status,
      speed: this.speed,
      generation: this.population.generation,
      mutationPreset: this.mutationPreset,
      populationSize: this.population.config.populationSize,
      hazardConfig: { ...this.hazardConfig },
      rewardConfig: { ...this.rewardConfig },
      history: this.history,
      snapshots: this.snapshots,
      live: this.getLiveSnapshot(),
    };
  }

  dispose(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }
}
