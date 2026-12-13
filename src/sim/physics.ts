import {
  ARENA_CENTER,
  ARENA_SIZE,
  BOT_MAX_SPEED,
  BOT_RADIUS,
  BotState,
  FIXED_DT,
  GRAZE_COOLDOWN_TICKS,
  GRAZE_INNER_PAD,
  LaserBeam,
  Projectile,
  THRUST_ACCEL,
  VELOCITY_DRAG,
} from './types';

const MAX_TRAIL_POINTS = 18;

/**
 * Shortest distance squared from point (px, py) to segment (ax, ay)-(bx, by).
 */
export function pointToSegmentDistSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 1e-8) return wx * wx + wy * wy;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
  const cx = ax + t * vx;
  const cy = ay + t * vy;
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy;
}

/**
 * Steps a single bot's thruster physics, arena boundary collision, hazard hits, and reward metrics.
 */
export function stepBotPhysics(
  bot: BotState,
  rawThrustX: number,
  rawThrustY: number,
  projectiles: readonly Projectile[],
  lasers: readonly LaserBeam[],
  recordTrail: boolean
): void {
  if (!bot.alive) return;

  // Clamp thrust vector to unit circle so diagonal thrust isn't 1.41x stronger
  let tx = Number.isFinite(rawThrustX) ? rawThrustX : 0;
  let ty = Number.isFinite(rawThrustY) ? rawThrustY : 0;
  const mag = Math.hypot(tx, ty);
  if (mag > 1) {
    tx /= mag;
    ty /= mag;
  }
  bot.thrustX = tx;
  bot.thrustY = ty;

  // Nimble 360° thruster integration with smooth velocity drag
  const dragFactor = Math.exp(-VELOCITY_DRAG * FIXED_DT);
  bot.vx = (bot.vx + tx * THRUST_ACCEL * FIXED_DT) * dragFactor;
  bot.vy = (bot.vy + ty * THRUST_ACCEL * FIXED_DT) * dragFactor;

  bot.x += bot.vx * FIXED_DT;
  bot.y += bot.vy * FIXED_DT;

  if (recordTrail) {
    bot.trail.push({ x: bot.x, y: bot.y });
    if (bot.trail.length > MAX_TRAIL_POINTS) {
      bot.trail.shift();
    }
  }

  // Lethal perimeter wall collision (Gen 1 wall-panickers die swiftly)
  if (
    bot.x - BOT_RADIUS <= 0 ||
    bot.x + BOT_RADIUS >= ARENA_SIZE ||
    bot.y - BOT_RADIUS <= 0 ||
    bot.y + BOT_RADIUS >= ARENA_SIZE
  ) {
    bot.x = Math.max(BOT_RADIUS, Math.min(ARENA_SIZE - BOT_RADIUS, bot.x));
    bot.y = Math.max(BOT_RADIUS, Math.min(ARENA_SIZE - BOT_RADIUS, bot.y));
    bot.alive = false;
    bot.deathCause = 'wall';
    return;
  }

  // Tick alive & behavioral shaping accumulators
  bot.ticksAlive += 1;
  if (bot.grazeCooldown > 0) bot.grazeCooldown -= 1;

  // Center control: normalized proximity to arena center [0, 1]
  const distFromCenter = Math.hypot(bot.x - ARENA_CENTER, bot.y - ARENA_CENTER);
  const maxCenterDist = ARENA_CENTER * Math.SQRT2;
  const centerScore = Math.max(0, 1 - distFromCenter / (ARENA_CENTER * 0.95));
  bot.centerScoreAccum += centerScore * FIXED_DT;

  // Movement incentive (encourages active maneuvering over freezing)
  const speedNorm = Math.min(1, Math.hypot(bot.vx, bot.vy) / BOT_MAX_SPEED);
  bot.movementAccum += speedNorm * FIXED_DT;

  // Anti-corner penalty: penalize hugging edges/corners (< 85px from walls)
  const edgeDist = Math.min(
    bot.x - BOT_RADIUS,
    ARENA_SIZE - BOT_RADIUS - bot.x,
    bot.y - BOT_RADIUS,
    ARENA_SIZE - BOT_RADIUS - bot.y
  );
  if (edgeDist < 85) {
    const wallFactor = 1 - edgeDist / 85;
    bot.cornerPenaltyAccum += wallFactor * FIXED_DT;
  }
  void maxCenterDist;

  // Projectile collision & near-miss grazing
  let grazedThisTick = false;
  for (let i = 0; i < projectiles.length; i++) {
    const p = projectiles[i];
    const dx = bot.x - p.x;
    const dy = bot.y - p.y;
    const distSq = dx * dx + dy * dy;
    const hitRadius = BOT_RADIUS + p.radius;
    if (distSq <= hitRadius * hitRadius) {
      bot.alive = false;
      bot.deathCause = 'projectile';
      return;
    }
    if (bot.grazeCooldown === 0 && !grazedThisTick) {
      const grazeRadius = hitRadius + GRAZE_INNER_PAD;
      if (distSq <= grazeRadius * grazeRadius) {
        grazedThisTick = true;
      }
    }
  }

  // Active laser collision & near-miss grazing
  for (let i = 0; i < lasers.length; i++) {
    const beam = lasers[i];
    if (beam.phase !== 'active') continue;
    const ex = beam.originX + Math.cos(beam.angle) * beam.length;
    const ey = beam.originY + Math.sin(beam.angle) * beam.length;
    const distSq = pointToSegmentDistSq(bot.x, bot.y, beam.originX, beam.originY, ex, ey);
    const hitRadius = BOT_RADIUS + beam.halfWidth;
    if (distSq <= hitRadius * hitRadius) {
      bot.alive = false;
      bot.deathCause = 'laser';
      return;
    }
    if (bot.grazeCooldown === 0 && !grazedThisTick) {
      const grazeRadius = hitRadius + GRAZE_INNER_PAD;
      if (distSq <= grazeRadius * grazeRadius) {
        grazedThisTick = true;
      }
    }
  }

  if (grazedThisTick) {
    bot.grazes += 1;
    bot.grazeCooldown = GRAZE_COOLDOWN_TICKS;
  }
}
