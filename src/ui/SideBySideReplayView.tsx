import { useEffect, useRef, useState } from 'react';
import { SideBySideReplayRunner } from '../engine/replayRunner';
import { ChampionSnapshot, PlaybackSpeed } from '../engine/types';
import { renderArena } from '../render/arenaRenderer';
import { renderBrain } from '../render/brainRenderer';
import { prepareHiDpiCanvas } from '../render/canvasUtils';
import { HazardConfig } from '../sim/types';
import { VisualToggles } from './ControlsPanel';

interface SideBySideReplayViewProps {
  snapshots: ChampionSnapshot[];
  initialLeftId: string | null;
  initialRightId: string | null;
  hazardConfig: HazardConfig;
  visuals: VisualToggles;
  onCaptureCurrent: () => ChampionSnapshot;
}

export function SideBySideReplayView({
  snapshots,
  initialLeftId,
  initialRightId,
  hazardConfig,
  visuals,
  onCaptureCurrent,
}: SideBySideReplayViewProps) {
  const defaultLeft =
    snapshots.find((s) => s.id === initialLeftId)?.id ??
    snapshots[0]?.id ??
    '';
  const defaultRight =
    snapshots.find((s) => s.id === initialRightId)?.id ??
    snapshots[snapshots.length - 1]?.id ??
    '';

  const [leftId, setLeftId] = useState<string>(defaultLeft);
  const [rightId, setRightId] = useState<string>(defaultRight);
  const [seedInput, setSeedInput] = useState<number>(() => snapshots[0]?.seed ?? 424242);
  const [playing, setPlaying] = useState<boolean>(true);
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const [metrics, setMetrics] = useState({
    tick: 0,
    leftSec: 0,
    leftWave: 1,
    leftGrazes: 0,
    leftAlive: true,
    leftCause: 'none',
    rightSec: 0,
    rightWave: 1,
    rightGrazes: 0,
    rightAlive: true,
    rightCause: 'none',
  });

  const leftArenaRef = useRef<HTMLCanvasElement | null>(null);
  const rightArenaRef = useRef<HTMLCanvasElement | null>(null);
  const leftBrainRef = useRef<HTMLCanvasElement | null>(null);
  const rightBrainRef = useRef<HTMLCanvasElement | null>(null);
  const runnerRef = useRef<SideBySideReplayRunner | null>(null);

  // Keep selections synced if snapshots arrive while empty
  useEffect(() => {
    if (snapshots.length === 0) return;
    if (!snapshots.some((s) => s.id === leftId)) {
      setLeftId(snapshots[0].id);
    }
    if (!snapshots.some((s) => s.id === rightId)) {
      setRightId(snapshots[snapshots.length - 1].id);
    }
  }, [snapshots, leftId, rightId]);

  useEffect(() => {
    if (initialLeftId && snapshots.some((s) => s.id === initialLeftId)) {
      setLeftId(initialLeftId);
    }
    if (initialRightId && snapshots.some((s) => s.id === initialRightId)) {
      setRightId(initialRightId);
    }
  }, [initialLeftId, initialRightId, snapshots]);

  const leftSnap = snapshots.find((s) => s.id === leftId) ?? snapshots[0] ?? null;
  const rightSnap =
    snapshots.find((s) => s.id === rightId) ??
    snapshots[snapshots.length - 1] ??
    leftSnap;

  // Rebuild runner when snapshots or seed change
  useEffect(() => {
    if (!leftSnap || !rightSnap) {
      runnerRef.current = null;
      return;
    }
    runnerRef.current = new SideBySideReplayRunner(leftSnap, rightSnap, seedInput, hazardConfig);
    setPlaying(true);
  }, [leftSnap, rightSnap, seedInput, hazardConfig]);

  // Synchronized RAF loop
  useEffect(() => {
    if (!leftSnap || !rightSnap) return;

    let rafId = 0;
    let lastUi = 0;

    const frame = (now: number) => {
      const runner = runnerRef.current;
      if (runner) {
        if (playing && !runner.isFinished()) {
          for (let i = 0; i < speed; i++) {
            runner.stepOnce();
            if (runner.isFinished()) break;
          }
        }

        if (leftArenaRef.current) {
          const { ctx, width, height } = prepareHiDpiCanvas(leftArenaRef.current);
          if (ctx) {
            renderArena(ctx, runner.left.sim, width, height, {
              championId: 0,
              championRayHits: runner.left.rayHits,
              showRays: visuals.showRays,
              showGhosts: false,
              showTrails: visuals.showTrails,
              labelOverlay: `Gen ${runner.left.snapshot.generation}`,
            });
          }
        }

        if (rightArenaRef.current) {
          const { ctx, width, height } = prepareHiDpiCanvas(rightArenaRef.current);
          if (ctx) {
            renderArena(ctx, runner.right.sim, width, height, {
              championId: 0,
              championRayHits: runner.right.rayHits,
              showRays: visuals.showRays,
              showGhosts: false,
              showTrails: visuals.showTrails,
              labelOverlay: `Gen ${runner.right.snapshot.generation}`,
            });
          }
        }

        if (leftBrainRef.current) {
          const { ctx, width, height } = prepareHiDpiCanvas(leftBrainRef.current);
          if (ctx) {
            renderBrain(ctx, runner.left.snapshot.genome, runner.left.activations, width, height);
          }
        }

        if (rightBrainRef.current) {
          const { ctx, width, height } = prepareHiDpiCanvas(rightBrainRef.current);
          if (ctx) {
            renderBrain(ctx, runner.right.snapshot.genome, runner.right.activations, width, height);
          }
        }

        if (now - lastUi > 80) {
          lastUi = now;
          setMetrics({
            tick: runner.tick,
            leftSec: runner.left.survivalSec,
            leftWave: runner.left.waveTier,
            leftGrazes: runner.left.grazes,
            leftAlive: runner.left.alive,
            leftCause: runner.left.sim.bots[0]?.deathCause ?? 'none',
            rightSec: runner.right.survivalSec,
            rightWave: runner.right.waveTier,
            rightGrazes: runner.right.grazes,
            rightAlive: runner.right.alive,
            rightCause: runner.right.sim.bots[0]?.deathCause ?? 'none',
          });
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [leftSnap, rightSnap, playing, speed, visuals]);

  if (!leftSnap || !rightSnap) {
    return (
      <main className="replay-layout">
        <div className="replay-toolbar">
          <span className="hof-stats">
            No champion snapshots captured yet. Capture the current generation or run Turbo first.
          </span>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              const snap = onCaptureCurrent();
              setLeftId(snap.id);
              setRightId(snap.id);
            }}
          >
            Capture Current Gen
          </button>
        </div>
      </main>
    );
  }

  const restartReplay = () => {
    runnerRef.current?.reset(seedInput, leftSnap, rightSnap);
    setPlaying(true);
  };

  return (
    <main className="replay-layout">
      <div className="replay-toolbar">
        <div className="topbar-controls">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setPlaying((p) => !p)}
          >
            {playing ? 'Pause' : 'Play'}
          </button>
          <button type="button" className="btn" onClick={restartReplay}>
            Restart
          </button>
          <div className="segmented-group">
            {([1, 2, 4] as PlaybackSpeed[]).map((s) => (
              <button
                key={s}
                type="button"
                className={`seg-btn ${speed === s ? 'active' : ''}`}
                onClick={() => setSpeed(s)}
              >
                {s}x
              </button>
            ))}
          </div>
        </div>

        <div className="topbar-controls">
          <span className="metric-label">Shared Seed</span>
          <input
            type="number"
            className="seed-input"
            value={seedInput}
            onChange={(e) => {
              const v = parseInt(e.target.value, 10);
              if (Number.isFinite(v)) setSeedInput(v);
            }}
          />
          <button
            type="button"
            className="btn"
            onClick={() => setSeedInput(Math.floor(Math.random() * 900000) + 100000)}
          >
            New Seed
          </button>
          <span className="hof-stats">Tick {metrics.tick}</span>
        </div>
      </div>

      <div className="replay-columns">
        <section className="replay-col">
          <div className="replay-col-head">
            <select
              aria-label="Left generation snapshot"
              className="select-input"
              value={leftSnap.id}
              onChange={(e) => setLeftId(e.target.value)}
            >
              {snapshots.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label} ({s.hiddenNodes} hidden)
                </option>
              ))}
            </select>
            <div className="hof-stats">
              {metrics.leftSec.toFixed(1)}s | Wave {metrics.leftWave} | Grazes {metrics.leftGrazes} |{' '}
              {metrics.leftAlive ? 'Alive' : `Eliminated (${metrics.leftCause})`}
            </div>
          </div>

          <div className="arena-canvas-wrap">
            <canvas ref={leftArenaRef} aria-label="Left seeded replay arena" />
          </div>

          <div className="canvas-box">
            <canvas ref={leftBrainRef} aria-label="Left champion brain topology" />
          </div>
        </section>

        <section className="replay-col">
          <div className="replay-col-head">
            <select
              aria-label="Right generation snapshot"
              className="select-input"
              value={rightSnap.id}
              onChange={(e) => setRightId(e.target.value)}
            >
              {snapshots.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label} ({s.hiddenNodes} hidden)
                </option>
              ))}
            </select>
            <div className="hof-stats">
              {metrics.rightSec.toFixed(1)}s | Wave {metrics.rightWave} | Grazes {metrics.rightGrazes} |{' '}
              {metrics.rightAlive ? 'Alive' : `Eliminated (${metrics.rightCause})`}
            </div>
          </div>

          <div className="arena-canvas-wrap">
            <canvas ref={rightArenaRef} aria-label="Right seeded replay arena" />
          </div>

          <div className="canvas-box">
            <canvas ref={rightBrainRef} aria-label="Right champion brain topology" />
          </div>
        </section>
      </div>
    </main>
  );
}
