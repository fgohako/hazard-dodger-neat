import { SeededRNG } from './prng';
import {
  ARENA_CENTER,
  ARENA_SIZE,
  FIXED_DT,
  HazardConfig,
  LaserBeam,
  Projectile,
} from './types';

export class WaveDirector {
  private nextId = 1;
  private bouncerTimer = 0;
  private laserTimer = 0;
  private spiralTimer = 0;
  private spiralPhaseAngle = 0;
  private initialShotFired = false;

  reset(): void {
    this.nextId = 1;
    this.bouncerTimer = 0;
    this.laserTimer = 1.5;
    this.spiralTimer = 1.2;
    this.spiralPhaseAngle = 0;
    this.initialShotFired = false;
  }

  /**
   * Computes current wave tier based on elapsed simulation ticks and director mode.
   */
  getWaveTier(tick: number, config: HazardConfig): number {
    if (!config.directorEnabled) {
      const enabledCount =
        (config.bouncersEnabled ? 1 : 0) +
        (config.lasersEnabled ? 1 : 0) +
        (config.spiralsEnabled ? 1 : 0);
      return Math.max(1, enabledCount);
    }
    const seconds = tick * FIXED_DT;
    if (seconds < 8) return 1;
    if (seconds < 18) return 2;
    if (seconds < 30) return 3;
    return 4 + Math.floor((seconds - 30) / 15);
  }

  step(
    tick: number,
    config: HazardConfig,
    rng: SeededRNG,
    projectiles: Projectile[],
    lasers: LaserBeam[]
  ): number {
    const waveTier = this.getWaveTier(tick, config);
    const intensity = Math.max(0.4, Math.min(2.5, config.intensity));
    const seconds = tick * FIXED_DT;

    // Update existing projectiles
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      p.prevX = p.x;
      p.prevY = p.y;
      p.x += p.vx * FIXED_DT;
      p.y += p.vy * FIXED_DT;
      p.ageTicks += 1;

      if (p.kind === 'bouncer') {
        let bounced = false;
        if (p.x - p.radius < 0) {
          p.x = p.radius;
          p.vx = Math.abs(p.vx);
          bounced = true;
        } else if (p.x + p.radius > ARENA_SIZE) {
          p.x = ARENA_SIZE - p.radius;
          p.vx = -Math.abs(p.vx);
          bounced = true;
        }
        if (p.y - p.radius < 0) {
          p.y = p.radius;
          p.vy = Math.abs(p.vy);
          bounced = true;
        } else if (p.y + p.radius > ARENA_SIZE) {
          p.y = ARENA_SIZE - p.radius;
          p.vy = -Math.abs(p.vy);
          bounced = true;
        }
        if (bounced) {
          p.bouncesLeft -= 1;
        }
        if (p.bouncesLeft < 0 || p.ageTicks > 900) {
          projectiles.splice(i, 1);
        }
      } else {
        // Spiral bullets exit cleanly at arena boundary
        if (
          p.x < -p.radius * 2 ||
          p.x > ARENA_SIZE + p.radius * 2 ||
          p.y < -p.radius * 2 ||
          p.y > ARENA_SIZE + p.radius * 2 ||
          p.ageTicks > 720
        ) {
          projectiles.splice(i, 1);
        }
      }
    }

    // Update existing lasers
    for (let i = lasers.length - 1; i >= 0; i--) {
      const beam = lasers[i];
      beam.phaseTick += 1;
      if (beam.phase === 'telegraph') {
        if (beam.phaseTick >= beam.telegraphTicks) {
          beam.phase = 'active';
          beam.phaseTick = 0;
        }
      } else if (beam.phase === 'active') {
        beam.angle += beam.angularVelocity * FIXED_DT;
        if (beam.phaseTick >= beam.activeTicks) {
          beam.phase = 'fade';
          beam.phaseTick = 0;
        }
      } else {
        if (beam.phaseTick >= beam.fadeTicks) {
          lasers.splice(i, 1);
        }
      }
    }

    // Immediate opening bouncer aimed across center at tick 12 (0.2s) to break sit-still inertia
    if (!this.initialShotFired && config.bouncersEnabled) {
      this.initialShotFired = true;
      const angle = rng.range(0, Math.PI * 2);
      const spawnDist = ARENA_CENTER - 28;
      const sx = ARENA_CENTER + Math.cos(angle) * spawnDist;
      const sy = ARENA_CENTER + Math.sin(angle) * spawnDist;
      const toCenterAngle = Math.atan2(ARENA_CENTER - sy, ARENA_CENTER - sx);
      const speed = 215 * Math.sqrt(intensity);
      projectiles.push({
        id: this.nextId++,
        kind: 'bouncer',
        x: sx,
        y: sy,
        prevX: sx,
        prevY: sy,
        vx: Math.cos(toCenterAngle) * speed,
        vy: Math.sin(toCenterAngle) * speed,
        radius: 8,
        bouncesLeft: 4,
        ageTicks: 0,
      });
    }

    // 1. Bouncing Projectiles
    if (config.bouncersEnabled) {
      const baseInterval = config.directorEnabled
        ? Math.max(0.45, 1.35 - seconds * 0.02)
        : 0.9;
      this.bouncerTimer += FIXED_DT * intensity;
      if (this.bouncerTimer >= baseInterval) {
        this.bouncerTimer = 0;
        if (projectiles.length < 75) {
          this.spawnBouncer(rng, projectiles, intensity, waveTier);
        }
      }
    }

    // 2. Telegraphed Sweeping Lasers (Wave 2+ when director enabled, or immediate in sandbox)
    const lasersUnlocked = config.lasersEnabled && (!config.directorEnabled || waveTier >= 2);
    if (lasersUnlocked) {
      const laserInterval = config.directorEnabled
        ? Math.max(2.2, 4.4 - (waveTier - 2) * 0.45)
        : 3.2;
      this.laserTimer += FIXED_DT * intensity;
      if (this.laserTimer >= laserInterval) {
        this.laserTimer = 0;
        if (lasers.length < 4) {
          this.spawnSweepingLaser(rng, lasers, intensity, waveTier);
        }
      }
    }

    // 3. Bullet-Hell Spiral/Ring Patterns (Wave 3+ when director enabled, or immediate in sandbox)
    const spiralsUnlocked = config.spiralsEnabled && (!config.directorEnabled || waveTier >= 3);
    if (spiralsUnlocked) {
      const spiralInterval = config.directorEnabled
        ? Math.max(1.1, 2.3 - (waveTier - 3) * 0.25)
        : 1.7;
      this.spiralTimer += FIXED_DT * intensity;
      if (this.spiralTimer >= spiralInterval) {
        this.spiralTimer = 0;
        if (projectiles.length < 110) {
          this.spawnSpiralBurst(rng, projectiles, intensity, waveTier);
        }
      }
    }

    return waveTier;
  }

  private spawnBouncer(
    rng: SeededRNG,
    projectiles: Projectile[],
    intensity: number,
    waveTier: number
  ): void {
    const edge = rng.int(0, 3);
    const margin = 16;
    let x = 0;
    let y = 0;
    if (edge === 0) {
      x = rng.range(40, ARENA_SIZE - 40);
      y = margin;
    } else if (edge === 1) {
      x = ARENA_SIZE - margin;
      y = rng.range(40, ARENA_SIZE - 40);
    } else if (edge === 2) {
      x = rng.range(40, ARENA_SIZE - 40);
      y = ARENA_SIZE - margin;
    } else {
      x = margin;
      y = rng.range(40, ARENA_SIZE - 40);
    }

    // Aim loosely toward central arena region so projectiles cross active space
    const targetX = ARENA_CENTER + rng.range(-180, 180);
    const targetY = ARENA_CENTER + rng.range(-180, 180);
    const angle = Math.atan2(targetY - y, targetX - x);
    const speed = (185 + Math.min(120, waveTier * 18) + rng.range(-20, 30)) * Math.sqrt(intensity);

    projectiles.push({
      id: this.nextId++,
      kind: 'bouncer',
      x,
      y,
      prevX: x,
      prevY: y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: rng.range(6.5, 9),
      bouncesLeft: 3 + Math.min(3, Math.floor(waveTier / 2)),
      ageTicks: 0,
    });
  }

  private spawnSweepingLaser(
    rng: SeededRNG,
    lasers: LaserBeam[],
    intensity: number,
    waveTier: number
  ): void {
    // Pivot either at arena center or along an edge wall
    const fromCenter = rng.next() < 0.45;
    let originX = ARENA_CENTER;
    let originY = ARENA_CENTER;
    let startAngle = rng.range(0, Math.PI * 2);

    if (!fromCenter) {
      const side = rng.int(0, 3);
      if (side === 0) {
        originX = ARENA_CENTER + rng.range(-180, 180);
        originY = 4;
        startAngle = rng.range(0.25, Math.PI - 0.25);
      } else if (side === 1) {
        originX = ARENA_SIZE - 4;
        originY = ARENA_CENTER + rng.range(-180, 180);
        startAngle = rng.range(Math.PI * 0.5 + 0.25, Math.PI * 1.5 - 0.25);
      } else if (side === 2) {
        originX = ARENA_CENTER + rng.range(-180, 180);
        originY = ARENA_SIZE - 4;
        startAngle = rng.range(Math.PI + 0.25, Math.PI * 2 - 0.25);
      } else {
        originX = 4;
        originY = ARENA_CENTER + rng.range(-180, 180);
        startAngle = rng.range(-Math.PI * 0.5 + 0.25, Math.PI * 0.5 - 0.25);
      }
    }

    const dir = rng.next() < 0.5 ? 1 : -1;
    const sweepSpeed = dir * (0.65 + Math.min(0.65, waveTier * 0.1)) * Math.sqrt(intensity);

    lasers.push({
      id: this.nextId++,
      originX,
      originY,
      angle: startAngle,
      angularVelocity: sweepSpeed,
      halfWidth: 7,
      length: ARENA_SIZE * 1.45,
      phase: 'telegraph',
      phaseTick: 0,
      telegraphTicks: Math.round(66 / Math.max(0.75, Math.sqrt(intensity))), // ~1.1s warning
      activeTicks: 84, // 1.4s sweep
      fadeTicks: 12, // 0.2s fade
    });
  }

  private spawnSpiralBurst(
    rng: SeededRNG,
    projectiles: Projectile[],
    intensity: number,
    waveTier: number
  ): void {
    // Spawn a ring/spiral from an off-center emitter with deliberate navigable gaps
    const emitterAngle = rng.range(0, Math.PI * 2);
    const emitterDist = rng.range(120, 260);
    const ex = ARENA_CENTER + Math.cos(emitterAngle) * emitterDist;
    const ey = ARENA_CENTER + Math.sin(emitterAngle) * emitterDist;

    const count = Math.min(18, Math.round((8 + waveTier * 1.4) * Math.min(1.4, intensity)));
    const gapSlot = rng.int(0, count - 1);
    const speed = (155 + Math.min(80, waveTier * 12)) * Math.sqrt(intensity);
    this.spiralPhaseAngle += 0.42;

    for (let i = 0; i < count; i++) {
      // Leave a 2-slot wide threadable gap in every ring
      if (i === gapSlot || i === (gapSlot + 1) % count) continue;
      const a = this.spiralPhaseAngle + (i * Math.PI * 2) / count;
      projectiles.push({
        id: this.nextId++,
        kind: 'spiral',
        x: ex,
        y: ey,
        prevX: ex,
        prevY: ey,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        radius: 5.5,
        bouncesLeft: 0,
        ageTicks: 0,
      });
    }
  }
}
