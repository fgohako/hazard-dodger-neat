import { ArenaSimulation } from '../sim/arena';
import {
  ARENA_SIZE,
  BOT_RADIUS,
  FIXED_DT,
  RayHit,
  SENSOR_MAX_RANGE,
} from '../sim/types';

export interface ArenaRenderOptions {
  championId: number;
  championRayHits: RayHit[];
  showRays: boolean;
  showGhosts: boolean;
  showTrails: boolean;
  generation?: number;
  labelOverlay?: string;
}

export function renderArena(
  ctx: CanvasRenderingContext2D,
  sim: ArenaSimulation,
  cssWidth: number,
  cssHeight: number,
  options: ArenaRenderOptions
): void {
  const scale = Math.min(cssWidth / ARENA_SIZE, cssHeight / ARENA_SIZE);
  const offsetX = (cssWidth - ARENA_SIZE * scale) * 0.5;
  const offsetY = (cssHeight - ARENA_SIZE * scale) * 0.5;

  ctx.save();
  ctx.fillStyle = '#07090F';
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);

  // Arena floor & subtle tactical grid
  ctx.fillStyle = '#090D16';
  ctx.fillRect(0, 0, ARENA_SIZE, ARENA_SIZE);

  ctx.strokeStyle = 'rgba(30, 41, 59, 0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let p = 80; p < ARENA_SIZE; p += 80) {
    ctx.moveTo(p, 0);
    ctx.lineTo(p, ARENA_SIZE);
    ctx.moveTo(0, p);
    ctx.lineTo(ARENA_SIZE, p);
  }
  ctx.stroke();

  // Center crosshair
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
  ctx.beginPath();
  ctx.arc(ARENA_SIZE * 0.5, ARENA_SIZE * 0.5, 42, 0, Math.PI * 2);
  ctx.stroke();

  // Lethal perimeter border
  ctx.strokeStyle = 'rgba(244, 63, 94, 0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, ARENA_SIZE - 2, ARENA_SIZE - 2);

  // Sweeping laser beams (under bots/bullets)
  for (let i = 0; i < sim.lasers.length; i++) {
    const beam = sim.lasers[i];
    const ex = beam.originX + Math.cos(beam.angle) * beam.length;
    const ey = beam.originY + Math.sin(beam.angle) * beam.length;

    if (beam.phase === 'telegraph') {
      const progress = beam.phaseTick / Math.max(1, beam.telegraphTicks);
      const alpha = 0.25 + 0.45 * progress;
      ctx.save();
      ctx.setLineDash([10, 8]);
      ctx.strokeStyle = `rgba(251, 191, 36, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 2 + progress * 2;
      ctx.beginPath();
      ctx.moveTo(beam.originX, beam.originY);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.restore();

      // Emitter lock ring
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(beam.originX, beam.originY, 10 + (1 - progress) * 14, 0, Math.PI * 2);
      ctx.stroke();
    } else if (beam.phase === 'active') {
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.25)';
      ctx.lineWidth = beam.halfWidth * 3.6;
      ctx.beginPath();
      ctx.moveTo(beam.originX, beam.originY);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      ctx.strokeStyle = '#FB7185';
      ctx.lineWidth = beam.halfWidth * 1.8;
      ctx.beginPath();
      ctx.moveTo(beam.originX, beam.originY);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      ctx.strokeStyle = '#FFE4E6';
      ctx.lineWidth = Math.max(2, beam.halfWidth * 0.55);
      ctx.beginPath();
      ctx.moveTo(beam.originX, beam.originY);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    } else {
      const fadeAlpha = Math.max(0, 1 - beam.phaseTick / Math.max(1, beam.fadeTicks));
      ctx.strokeStyle = `rgba(251, 113, 133, ${(fadeAlpha * 0.5).toFixed(3)})`;
      ctx.lineWidth = beam.halfWidth * 1.4;
      ctx.beginPath();
      ctx.moveTo(beam.originX, beam.originY);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
  }

  // Projectiles (bouncers + spiral orbs)
  for (let i = 0; i < sim.projectiles.length; i++) {
    const p = sim.projectiles[i];
    if (p.kind === 'bouncer') {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
      ctx.lineWidth = p.radius * 0.85;
      ctx.beginPath();
      ctx.moveTo(p.prevX - (p.vx * FIXED_DT) * 2.5, p.prevY - (p.vy * FIXED_DT) * 2.5);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();

      ctx.fillStyle = '#FBBF24';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#FB7185';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFE4E6';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Swarm peer ghosts
  if (options.showGhosts) {
    for (let i = 0; i < sim.bots.length; i++) {
      if (i === options.championId) continue;
      const bot = sim.bots[i];
      if (!bot.alive) continue;

      if (options.showTrails && bot.trail.length > 1) {
        ctx.strokeStyle = 'rgba(123, 139, 165, 0.16)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(bot.trail[0].x, bot.trail[0].y);
        for (let k = 1; k < bot.trail.length; k++) {
          ctx.lineTo(bot.trail[k].x, bot.trail[k].y);
        }
        ctx.stroke();
      }

      ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.beginPath();
      ctx.arc(bot.x, bot.y, BOT_RADIUS * 0.78, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Highlighted champion
  const champ = sim.bots[options.championId] ?? sim.bots[0];
  if (champ) {
    // Sensor rays
    if (options.showRays && champ.alive && options.championRayHits.length > 0) {
      for (let i = 0; i < options.championRayHits.length; i++) {
        const hit = options.championRayHits[i];
        const rx = champ.x + Math.cos(hit.angle) * hit.distance;
        const ry = champ.y + Math.sin(hit.angle) * hit.distance;

        if (hit.hitType === 'none') {
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
          ctx.lineWidth = 1;
        } else {
          const danger = hit.normalizedProximity;
          ctx.strokeStyle =
            hit.closingVelocity > 0.15
              ? `rgba(251, 113, 133, ${(0.35 + danger * 0.55).toFixed(3)})`
              : `rgba(251, 191, 36, ${(0.3 + danger * 0.5).toFixed(3)})`;
          ctx.lineWidth = 1.4;
        }

        ctx.beginPath();
        ctx.moveTo(champ.x, champ.y);
        ctx.lineTo(rx, ry);
        ctx.stroke();

        if (hit.hitType !== 'none' && hit.distance < SENSOR_MAX_RANGE) {
          ctx.fillStyle = hit.closingVelocity > 0.15 ? '#FB7185' : '#FBBF24';
          ctx.beginPath();
          ctx.arc(rx, ry, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Champion thruster trail
    if (options.showTrails && champ.trail.length > 1) {
      for (let k = 1; k < champ.trail.length; k++) {
        const t = k / champ.trail.length;
        ctx.strokeStyle = champ.alive
          ? `rgba(56, 189, 248, ${(t * 0.55).toFixed(3)})`
          : `rgba(244, 63, 94, ${(t * 0.35).toFixed(3)})`;
        ctx.lineWidth = 1.5 + t * 2.5;
        ctx.beginPath();
        ctx.moveTo(champ.trail[k - 1].x, champ.trail[k - 1].y);
        ctx.lineTo(champ.trail[k].x, champ.trail[k].y);
        ctx.stroke();
      }
    }

    // Champion body & directional thruster vector
    const heading =
      Math.hypot(champ.vx, champ.vy) > 12
        ? Math.atan2(champ.vy, champ.vx)
        : Math.atan2(champ.thrustY, champ.thrustX);

    if (champ.alive) {
      // Thruster exhaust flare opposite thrust vector
      const thrustMag = Math.hypot(champ.thrustX, champ.thrustY);
      if (thrustMag > 0.12) {
        const exAngle = Math.atan2(-champ.thrustY, -champ.thrustX);
        const exLen = 10 + thrustMag * 12;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(champ.x, champ.y);
        ctx.lineTo(champ.x + Math.cos(exAngle) * exLen, champ.y + Math.sin(exAngle) * exLen);
        ctx.stroke();
      }

      // Crisp hitbox circle
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(champ.x, champ.y, BOT_RADIUS, 0, Math.PI * 2);
      ctx.stroke();

      // Oriented chevron
      ctx.save();
      ctx.translate(champ.x, champ.y);
      ctx.rotate(heading);
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.moveTo(BOT_RADIUS + 2, 0);
      ctx.lineTo(-BOT_RADIUS * 0.75, -BOT_RADIUS * 0.72);
      ctx.lineTo(-BOT_RADIUS * 0.35, 0);
      ctx.lineTo(-BOT_RADIUS * 0.75, BOT_RADIUS * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else {
      ctx.strokeStyle = '#F43F5E';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(champ.x - 7, champ.y - 7);
      ctx.lineTo(champ.x + 7, champ.y + 7);
      ctx.moveTo(champ.x + 7, champ.y - 7);
      ctx.lineTo(champ.x - 7, champ.y + 7);
      ctx.stroke();
    }
  }

  // Subtle corner telemetry overlay inside canvas
  ctx.fillStyle = 'rgba(232, 238, 247, 0.78)';
  ctx.font = '500 13px "JetBrains Mono", monospace';
  const timeSec = (sim.tick * FIXED_DT).toFixed(1);
  const topLeftText = options.labelOverlay
    ? `${options.labelOverlay}   t=${timeSec}s   Wave ${sim.waveTier}`
    : `t=${timeSec}s   Wave ${sim.waveTier}`;
  ctx.fillText(topLeftText, 14, 24);

  ctx.restore();
}
