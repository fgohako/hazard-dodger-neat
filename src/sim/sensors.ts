import {
  ARENA_SIZE,
  BOT_MAX_SPEED,
  BOT_RADIUS,
  LaserBeam,
  Projectile,
  RAY_COUNT,
  RayHit,
  SENSOR_MAX_RANGE,
  BotState,
} from './types';

const RAY_ANGLES = new Float64Array(RAY_COUNT);
const RAY_COS = new Float64Array(RAY_COUNT);
const RAY_SIN = new Float64Array(RAY_COUNT);

for (let i = 0; i < RAY_COUNT; i++) {
  const angle = (i * 2 * Math.PI) / RAY_COUNT;
  RAY_ANGLES[i] = angle;
  RAY_COS[i] = Math.cos(angle);
  RAY_SIN[i] = Math.sin(angle);
}

/**
 * Computes ray-circle intersection distance along ray (ox, oy) + t*(dx, dy), t >= 0.
 * Returns -1 if no intersection within maxRange.
 */
function intersectRayCircle(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  cx: number,
  cy: number,
  radius: number,
  maxRange: number
): number {
  const fx = ox - cx;
  const fy = oy - cy;
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - radius * radius;
  if (c <= 0) return 0; // Already inside expanded radius
  const disc = b * b - 4 * c;
  if (disc < 0) return -1;
  const sqrtDisc = Math.sqrt(disc);
  const t1 = (-b - sqrtDisc) * 0.5;
  if (t1 >= 0 && t1 <= maxRange) return t1;
  return -1;
}

/**
 * Computes ray-capsule/thick-segment intersection distance for sweeping laser beams.
 * Uses ray vs segment line intersection + perpendicular distance margin.
 */
function intersectRayLaser(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  beam: LaserBeam,
  maxRange: number
): { dist: number; tangentVelX: number; tangentVelY: number } | null {
  const bx = beam.originX;
  const by = beam.originY;
  const ldx = Math.cos(beam.angle);
  const ldy = Math.sin(beam.angle);
  const ex = bx + ldx * beam.length;
  const ey = by + ldy * beam.length;

  // Approximate thick beam hit by testing intersection with beam centerline and checking margin
  const denom = dx * ldy - dy * ldx;
  const effectiveMargin = beam.halfWidth + BOT_RADIUS;

  if (Math.abs(denom) > 1e-6) {
    const qpx = bx - ox;
    const qpy = by - oy;
    const t = (qpx * ldy - qpy * ldx) / denom;
    const u = (qpx * dy - qpy * dx) / denom;
    if (t >= 0 && t <= maxRange && u >= -effectiveMargin && u <= beam.length + effectiveMargin) {
      const hitDist = Math.max(0, t - effectiveMargin * 0.5);
      // Tangential sweep velocity at hit point u along beam
      const r = Math.max(0, Math.min(beam.length, u));
      const tangentSpeed = beam.angularVelocity * r;
      const tangentVelX = -ldy * tangentSpeed;
      const tangentVelY = ldx * tangentSpeed;
      return { dist: hitDist, tangentVelX, tangentVelY };
    }
  }

  // Fallback: check closest point on segment to ray origin if very close
  const sx = ex - bx;
  const sy = ey - by;
  const lenSq = sx * sx + sy * sy;
  if (lenSq > 0) {
    const proj = Math.max(0, Math.min(1, ((ox - bx) * sx + (oy - by) * sy) / lenSq));
    const cx = bx + proj * sx;
    const cy = by + proj * sy;
    const distToOrigin = Math.hypot(ox - cx, oy - cy);
    if (distToOrigin <= effectiveMargin) {
      const r = proj * beam.length;
      const tangentSpeed = beam.angularVelocity * r;
      return {
        dist: 0,
        tangentVelX: -ldy * tangentSpeed,
        tangentVelY: ldx * tangentSpeed,
      };
    }
  }

  return null;
}

/**
 * Fills `outInputs` (length 22) in-place with egocentric sensory features for `bot`.
 * Layout:
 *  [0..7]   8 ray proximity values [0, 1] (1 = touching hazard, 0 = clear)
 *  [8..15]  8 ray closing velocities [-1, 1] (positive = hazard approaching bot)
 *  [16..19] 4 wall proximities: left, right, top, bottom [0, 1] (1 = at wall)
 *  [20..21] 2 normalized own velocity: vx/maxSpeed, vy/maxSpeed [-1, 1]
 */
export function computeBotSensors(
  bot: BotState,
  projectiles: readonly Projectile[],
  lasers: readonly LaserBeam[],
  outInputs: Float32Array,
  outRayHits?: RayHit[]
): void {
  const ox = bot.x;
  const oy = bot.y;

  for (let i = 0; i < RAY_COUNT; i++) {
    const dx = RAY_COS[i];
    const dy = RAY_SIN[i];

    let minDist = SENSOR_MAX_RANGE;
    let closingVel = 0;
    let hitType: 'none' | 'projectile' | 'laser' = 'none';

    for (let pIdx = 0; pIdx < projectiles.length; pIdx++) {
      const p = projectiles[pIdx];
      const hitDist = intersectRayCircle(
        ox,
        oy,
        dx,
        dy,
        p.x,
        p.y,
        p.radius + BOT_RADIUS,
        minDist
      );
      if (hitDist >= 0 && hitDist < minDist) {
        minDist = hitDist;
        hitType = 'projectile';
        // Relative velocity of projectile wrt bot along -ray direction (positive = approaching)
        const rvx = p.vx - bot.vx;
        const rvy = p.vy - bot.vy;
        const approach = -(rvx * dx + rvy * dy) / (BOT_MAX_SPEED * 1.5);
        closingVel = Math.max(-1, Math.min(1, approach));
      }
    }

    for (let lIdx = 0; lIdx < lasers.length; lIdx++) {
      const beam = lasers[lIdx];
      // Sense active beams and late-stage telegraphs (>= 40% into telegraph)
      if (beam.phase === 'fade') continue;
      if (beam.phase === 'telegraph' && beam.phaseTick < beam.telegraphTicks * 0.4) continue;

      const hit = intersectRayLaser(ox, oy, dx, dy, beam, minDist);
      if (hit && hit.dist < minDist) {
        minDist = hit.dist;
        hitType = 'laser';
        const rvx = hit.tangentVelX - bot.vx;
        const rvy = hit.tangentVelY - bot.vy;
        const approach = -(rvx * dx + rvy * dy) / (BOT_MAX_SPEED * 1.5);
        closingVel = Math.max(-1, Math.min(1, approach));
      }
    }

    const proximity = hitType === 'none' ? 0 : 1 - minDist / SENSOR_MAX_RANGE;
    outInputs[i] = proximity;
    outInputs[RAY_COUNT + i] = hitType === 'none' ? 0 : closingVel;

    if (outRayHits) {
      outRayHits[i] = {
        angle: RAY_ANGLES[i],
        distance: minDist,
        normalizedProximity: proximity,
        closingVelocity: hitType === 'none' ? 0 : closingVel,
        hitType,
      };
    }
  }

  // Wall proximities (normalized against SENSOR_MAX_RANGE so bots feel walls well in advance)
  const wallSenseSpan = 200;
  const distLeft = Math.max(0, ox - BOT_RADIUS);
  const distRight = Math.max(0, ARENA_SIZE - BOT_RADIUS - ox);
  const distTop = Math.max(0, oy - BOT_RADIUS);
  const distBottom = Math.max(0, ARENA_SIZE - BOT_RADIUS - oy);

  outInputs[16] = Math.max(0, 1 - distLeft / wallSenseSpan);
  outInputs[17] = Math.max(0, 1 - distRight / wallSenseSpan);
  outInputs[18] = Math.max(0, 1 - distTop / wallSenseSpan);
  outInputs[19] = Math.max(0, 1 - distBottom / wallSenseSpan);

  // Own velocity vector
  outInputs[20] = Math.max(-1, Math.min(1, bot.vx / BOT_MAX_SPEED));
  outInputs[21] = Math.max(-1, Math.min(1, bot.vy / BOT_MAX_SPEED));
}
