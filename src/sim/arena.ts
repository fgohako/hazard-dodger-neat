import { SeededRNG } from './prng';
import { stepBotPhysics } from './physics';
import { computeBotSensors } from './sensors';
import {
  ARENA_CENTER,
  BotState,
  DEFAULT_HAZARD_CONFIG,
  HazardConfig,
  LaserBeam,
  Projectile,
  RayHit,
  SENSOR_COUNT,
  SimStepSummary,
} from './types';
import { WaveDirector } from './waveDirector';

export class ArenaSimulation {
  readonly rng: SeededRNG;
  readonly bots: BotState[] = [];
  readonly projectiles: Projectile[] = [];
  readonly lasers: LaserBeam[] = [];
  readonly waveDirector = new WaveDirector();

  tick = 0;
  waveTier = 1;
  hazardConfig: HazardConfig;

  private readonly sensorBuffer = new Float32Array(SENSOR_COUNT);

  constructor(seed: number, botCount: number, hazardConfig: HazardConfig = DEFAULT_HAZARD_CONFIG) {
    this.rng = new SeededRNG(seed);
    this.hazardConfig = { ...hazardConfig };
    this.waveDirector.reset();

    for (let i = 0; i < botCount; i++) {
      this.bots.push({
        id: i,
        x: ARENA_CENTER,
        y: ARENA_CENTER,
        vx: 0,
        vy: 0,
        thrustX: 0,
        thrustY: 0,
        alive: true,
        ticksAlive: 0,
        grazes: 0,
        grazeCooldown: 0,
        centerScoreAccum: 0,
        movementAccum: 0,
        cornerPenaltyAccum: 0,
        fitness: 0,
        deathCause: 'none',
        trail: [],
      });
    }
  }

  /**
   * Computes sensor inputs for a single bot into `out` (reusing caller's Float32Array).
   */
  readBotSensors(botIndex: number, out: Float32Array = this.sensorBuffer, outRayHits?: RayHit[]): Float32Array {
    const bot = this.bots[botIndex];
    computeBotSensors(bot, this.projectiles, this.lasers, out, outRayHits);
    return out;
  }

  /**
   * Advances the entire arena by one fixed 1/60s tick given flat [tx0, ty0, tx1, ty1, ...] actions.
   */
  step(actions: ArrayLike<number>, recordTrails = false): SimStepSummary {
    this.tick += 1;
    this.waveTier = this.waveDirector.step(
      this.tick,
      this.hazardConfig,
      this.rng,
      this.projectiles,
      this.lasers
    );

    let aliveCount = 0;
    let championId = 0;
    let bestTicks = -1;

    for (let i = 0; i < this.bots.length; i++) {
      const bot = this.bots[i];
      if (bot.alive) {
        const tx = actions[i * 2] ?? 0;
        const ty = actions[i * 2 + 1] ?? 0;
        stepBotPhysics(bot, tx, ty, this.projectiles, this.lasers, recordTrails);
      }
      if (bot.alive) {
        aliveCount += 1;
      }
      if (bot.ticksAlive > bestTicks || (bot.ticksAlive === bestTicks && bot.alive)) {
        bestTicks = bot.ticksAlive;
        championId = bot.id;
      }
    }

    return {
      tick: this.tick,
      waveTier: this.waveTier,
      aliveCount,
      totalBots: this.bots.length,
      projectileCount: this.projectiles.length,
      laserCount: this.lasers.length,
      championId,
    };
  }

  isFinished(): boolean {
    for (let i = 0; i < this.bots.length; i++) {
      if (this.bots[i].alive) return false;
    }
    return true;
  }
}
