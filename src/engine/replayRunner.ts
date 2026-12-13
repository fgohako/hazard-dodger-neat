import { FeedForwardNetwork } from '../neat/network';
import { ArenaSimulation } from '../sim/arena';
import { FIXED_DT, HazardConfig, MAX_EVAL_TICKS, RayHit, SENSOR_COUNT } from '../sim/types';
import { ChampionSnapshot } from './types';

export interface ReplaySideState {
  snapshot: ChampionSnapshot;
  sim: ArenaSimulation;
  network: FeedForwardNetwork;
  rayHits: RayHit[];
  activations: Map<number, number>;
  survivalSec: number;
  grazes: number;
  waveTier: number;
  alive: boolean;
}

/**
 * Runs two champion snapshots side-by-side on the exact same seeded arena & hazard config.
 */
export class SideBySideReplayRunner {
  seed: number;
  hazardConfig: HazardConfig;
  left: ReplaySideState;
  right: ReplaySideState;
  tick = 0;

  private readonly sensorBuf = new Float32Array(SENSOR_COUNT);
  private readonly actionBuf = new Float32Array(2);

  constructor(
    leftSnapshot: ChampionSnapshot,
    rightSnapshot: ChampionSnapshot,
    seed: number,
    hazardConfig: HazardConfig
  ) {
    this.seed = seed;
    this.hazardConfig = { ...hazardConfig };
    this.left = this.createSide(leftSnapshot);
    this.right = this.createSide(rightSnapshot);
  }

  private createSide(snapshot: ChampionSnapshot): ReplaySideState {
    return {
      snapshot,
      sim: new ArenaSimulation(this.seed, 1, this.hazardConfig),
      network: new FeedForwardNetwork(snapshot.genome),
      rayHits: [],
      activations: new Map(),
      survivalSec: 0,
      grazes: 0,
      waveTier: 1,
      alive: true,
    };
  }

  reset(seed = this.seed, leftSnap = this.left.snapshot, rightSnap = this.right.snapshot): void {
    this.seed = seed;
    this.tick = 0;
    this.left = this.createSide(leftSnap);
    this.right = this.createSide(rightSnap);
  }

  updateHazardConfig(config: HazardConfig): void {
    this.hazardConfig = { ...config };
    this.left.sim.hazardConfig = { ...config };
    this.right.sim.hazardConfig = { ...config };
  }

  stepOnce(): void {
    if (this.isFinished()) return;
    this.tick += 1;
    this.stepSide(this.left);
    this.stepSide(this.right);
  }

  private stepSide(side: ReplaySideState): void {
    if (!side.alive) return;

    side.rayHits = [];
    side.sim.readBotSensors(0, this.sensorBuf, side.rayHits);
    side.network.activate(this.sensorBuf, this.actionBuf, 0);
    side.activations = side.network.getActivations().nodeValues;
    side.sim.step(this.actionBuf, true);

    const bot = side.sim.bots[0];
    side.alive = bot.alive;
    side.survivalSec = bot.ticksAlive * FIXED_DT;
    side.grazes = bot.grazes;
    side.waveTier = side.sim.waveTier;
  }

  isFinished(): boolean {
    return (!this.left.alive && !this.right.alive) || this.tick >= MAX_EVAL_TICKS;
  }
}
