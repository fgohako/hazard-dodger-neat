export const ARENA_SIZE = 800;
export const ARENA_CENTER = ARENA_SIZE * 0.5;
export const FIXED_DT = 1 / 60;
export const BOT_RADIUS = 10;
export const MAX_EVAL_TICKS = 3600; // 60 seconds at 60Hz

export const RAY_COUNT = 8;
export const SENSOR_MAX_RANGE = 320;
export const SENSOR_COUNT = 22; // 8 ray proximity + 8 closing vel + 4 wall prox + 2 own vel

export const THRUST_ACCEL = 1150;
export const VELOCITY_DRAG = 3.8; // steady-state maxSpeed ~ 1150 / 3.8 ≈ 302.6 px/s
export const BOT_MAX_SPEED = THRUST_ACCEL / VELOCITY_DRAG;

export const GRAZE_INNER_PAD = 26;
export const GRAZE_COOLDOWN_TICKS = 10;

export interface Vec2 {
  x: number;
  y: number;
}

export interface HazardConfig {
  directorEnabled: boolean;
  bouncersEnabled: boolean;
  lasersEnabled: boolean;
  spiralsEnabled: boolean;
  intensity: number; // 0.5 to 2.0
}

export const DEFAULT_HAZARD_CONFIG: HazardConfig = {
  directorEnabled: true,
  bouncersEnabled: true,
  lasersEnabled: true,
  spiralsEnabled: true,
  intensity: 1.0,
};

export interface RewardConfig {
  survivalWeight: number;
  grazeWeight: number;
  centerWeight: number;
  movementWeight: number;
  cornerPenaltyWeight: number;
}

export const DEFAULT_REWARD_CONFIG: RewardConfig = {
  survivalWeight: 1.0,
  grazeWeight: 1.2,
  centerWeight: 0.4,
  movementWeight: 0.35,
  cornerPenaltyWeight: 0.6,
};

export interface RayHit {
  angle: number;
  distance: number; // [0, SENSOR_MAX_RANGE]
  normalizedProximity: number; // [0, 1] (1 = touching)
  closingVelocity: number; // [-1, 1]
  hitType: 'none' | 'projectile' | 'laser';
}

export interface BotState {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  thrustX: number;
  thrustY: number;
  alive: boolean;
  ticksAlive: number;
  grazes: number;
  grazeCooldown: number;
  centerScoreAccum: number;
  movementAccum: number;
  cornerPenaltyAccum: number;
  fitness: number;
  deathCause: 'none' | 'wall' | 'projectile' | 'laser';
  trail: Vec2[];
}

export type ProjectileKind = 'bouncer' | 'spiral';

export interface Projectile {
  id: number;
  kind: ProjectileKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  bouncesLeft: number;
  ageTicks: number;
  prevX: number;
  prevY: number;
}

export type LaserPhase = 'telegraph' | 'active' | 'fade';

export interface LaserBeam {
  id: number;
  originX: number;
  originY: number;
  angle: number;
  angularVelocity: number; // rad/s
  halfWidth: number;
  length: number;
  phase: LaserPhase;
  phaseTick: number;
  telegraphTicks: number;
  activeTicks: number;
  fadeTicks: number;
}

export interface SimStepSummary {
  tick: number;
  waveTier: number;
  aliveCount: number;
  totalBots: number;
  projectileCount: number;
  laserCount: number;
  championId: number;
}
