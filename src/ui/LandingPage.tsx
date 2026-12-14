import { useEffect, useRef, useState } from 'react';
import { WorkerInMessage, WorkerOutMessage } from '../engine/types';
import { FeedForwardNetwork } from '../neat/network';
import { NeatPopulation } from '../neat/population';
import { DEFAULT_NEAT_CONFIG, GenomeData } from '../neat/types';
import { renderArena } from '../render/arenaRenderer';
import { renderBrain } from '../render/brainRenderer';
import { prepareHiDpiCanvas } from '../render/canvasUtils';
import { ArenaSimulation } from '../sim/arena';
import { SeededRNG } from '../sim/prng';
import {
  DEFAULT_HAZARD_CONFIG,
  DEFAULT_REWARD_CONFIG,
  FIXED_DT,
  RayHit,
  SENSOR_COUNT,
} from '../sim/types';

interface LandingPageProps {
  onLaunchLab: () => void;
  onOpenReplay: () => void;
}

type ShowcaseMode = 'gen1' | 'evolved';

const REPO_URL = 'https://github.com/fgohako/hazard-dodger-neat';
const INITIAL_HERO_SEED = 90421;

export function LandingPage({ onLaunchLab, onOpenReplay }: LandingPageProps) {
  const [mode, setMode] = useState<ShowcaseMode>('gen1');
  const [showRays, setShowRays] = useState(true);
  const [seed, setSeed] = useState(INITIAL_HERO_SEED);
  const [evolvedGenomes, setEvolvedGenomes] = useState<GenomeData[] | null>(null);
  const [evolvedGenNumber, setEvolvedGenNumber] = useState(15);

  const [hud, setHud] = useState({
    elapsedSec: 0,
    waveTier: 1,
    aliveCount: 24,
    totalBots: 24,
    hiddenNodes: 0,
    activeLinks: 0,
  });

  const arenaCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const brainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const showRaysRef = useRef(showRays);
  showRaysRef.current = showRays;

  // Evolve a 15-generation showcase population asynchronously in the Web Worker on mount
  useEffect(() => {
    const rng = new SeededRNG(314159);
    const pop = new NeatPopulation(rng, {
      ...DEFAULT_NEAT_CONFIG,
      populationSize: 48,
      addNodeProb: 0.08,
      addConnectionProb: 0.18,
    });

    if (typeof Worker === 'undefined') return;

    const worker = new Worker(new URL('../engine/turboWorker.ts', import.meta.url), {
      type: 'module',
    });

    worker.onmessage = (event: MessageEvent<WorkerOutMessage>) => {
      const msg = event.data;
      if (msg.type === 'COMPLETE' && !msg.cancelled) {
        const sorted = [...msg.populationState.genomes].sort((a, b) => b.fitness - a.fitness);
        setEvolvedGenomes(sorted.slice(0, 12));
        setEvolvedGenNumber(msg.populationState.generation);
      }
    };

    const req: WorkerInMessage = {
      type: 'RUN_BATCH',
      batchId: 1,
      generations: 14,
      populationState: pop.serialize(),
      hazardConfig: { ...DEFAULT_HAZARD_CONFIG },
      rewardConfig: { ...DEFAULT_REWARD_CONFIG },
      baseSeed: INITIAL_HERO_SEED,
      rngState: rng.getState(),
      bestSurvivalRecordSec: 0,
      bestWaveRecord: 1,
    };
    worker.postMessage(req);

    return () => {
      worker.terminate();
    };
  }, []);

  // Live 60 FPS hero showcase arena + live brain inspector
  useEffect(() => {
    let activeGenomes: GenomeData[];
    if (mode === 'evolved' && evolvedGenomes && evolvedGenomes.length > 0) {
      activeGenomes = evolvedGenomes;
    } else {
      const rng = new SeededRNG(seed + 19);
      const pop = new NeatPopulation(rng, { ...DEFAULT_NEAT_CONFIG, populationSize: 24 });
      activeGenomes = pop.genomes;
    }

    const buildRunner = (currentSeed: number) => {
      const sim = new ArenaSimulation(currentSeed, activeGenomes.length, DEFAULT_HAZARD_CONFIG);
      const nets = activeGenomes.map((g) => new FeedForwardNetwork(g));
      return { sim, nets };
    };

    let currentSeed = seed;
    let { sim, nets } = buildRunner(currentSeed);
    const sensorBuf = new Float32Array(SENSOR_COUNT);
    const actions = new Float32Array(activeGenomes.length * 2);

    let champId = 0;
    let champHits: RayHit[] = [];
    let champActivations: Map<number, number> | null = null;
    let restartHoldTicks = 0;
    let rafId = 0;
    let lastHudSync = 0;

    const frame = (now: number) => {
      if (sim.isFinished()) {
        restartHoldTicks += 1;
        if (restartHoldTicks > 45) {
          restartHoldTicks = 0;
          currentSeed = ((currentSeed + 101) >>> 0) || 1;
          const next = buildRunner(currentSeed);
          sim = next.sim;
          nets = next.nets;
        }
      } else {
        for (let i = 0; i < activeGenomes.length; i++) {
          if (!sim.bots[i].alive) continue;
          sim.readBotSensors(i, sensorBuf);
          nets[i].activate(sensorBuf, actions, i * 2);
        }
        const summary = sim.step(actions, true);
        champId = summary.championId;

        if (sim.bots[champId]) {
          const hits: RayHit[] = [];
          sim.readBotSensors(champId, sensorBuf, hits);
          champHits = hits;
          champActivations = nets[champId]?.getActivations().nodeValues ?? null;
        }
      }

      const champGenome = activeGenomes[champId] ?? activeGenomes[0] ?? null;

      if (arenaCanvasRef.current) {
        const { ctx, width, height } = prepareHiDpiCanvas(arenaCanvasRef.current);
        if (ctx) {
          renderArena(ctx, sim, width, height, {
            championId: champId,
            championRayHits: champHits,
            showRays: showRaysRef.current,
            showGhosts: true,
            showTrails: true,
            labelOverlay: mode === 'evolved' ? `Gen ${evolvedGenNumber}` : 'Gen 1',
          });
        }
      }

      if (brainCanvasRef.current) {
        const { ctx, width, height } = prepareHiDpiCanvas(brainCanvasRef.current);
        if (ctx) {
          renderBrain(ctx, champGenome, champActivations, width, height);
        }
      }

      if (now - lastHudSync > 100) {
        lastHudSync = now;
        let aliveCount = 0;
        for (let i = 0; i < sim.bots.length; i++) {
          if (sim.bots[i].alive) aliveCount += 1;
        }
        const hiddenNodes = champGenome
          ? champGenome.nodes.filter((n) => n.kind === 'hidden').length
          : 0;
        const activeLinks = champGenome
          ? champGenome.connections.filter((c) => c.enabled).length
          : 0;

        setHud({
          elapsedSec: sim.tick * FIXED_DT,
          waveTier: sim.waveTier,
          aliveCount,
          totalBots: sim.bots.length,
          hiddenNodes,
          activeLinks,
        });
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [mode, evolvedGenomes, evolvedGenNumber, seed]);

  return (
    <div className="landing-page">
      <nav className="landing-nav" aria-label="Primary navigation">
        <div className="landing-nav-inner">
          <a href="#top" className="landing-brand">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <polygon
                points="21,12 5,4 9,12 5,20"
                fill="#38BDF8"
                stroke="#BAE6FD"
                strokeWidth="1.2"
              />
            </svg>
            <span>Hazard Dodger NEAT</span>
          </a>

          <div className="landing-nav-links">
            <a href="#evolution" className="landing-link">
              How it evolves
            </a>
            <a href="#mechanics" className="landing-link">
              Mechanics
            </a>
            <a href="#architecture" className="landing-link">
              Architecture
            </a>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="landing-link"
            >
              GitHub
            </a>
            <button type="button" className="btn btn-primary" onClick={onLaunchLab}>
              Launch Live Lab
            </button>
          </div>
        </div>
      </nav>

      <main id="top" className="landing-container">
        <section className="hero-section">
          <div className="hero-copy">
            <h1 className="hero-headline">
              Watch minimal neural nets learn to survive bullet-hell.
            </h1>
            <p className="hero-lead">
              A swarm of 360-degree thruster bots enters an arena with zero hidden neurons and
              panics into walls within a second. Shape their reward weights, accelerate dozens of
              generations inside a Web Worker, and compare evolutionary leaps side-by-side on
              identical hazard seeds.
            </p>

            <div className="hero-actions">
              <button type="button" className="btn btn-primary btn-lg" onClick={onLaunchLab}>
                Launch Live Lab
              </button>
              <button type="button" className="btn btn-lg" onClick={onOpenReplay}>
                Open Side-by-Side Replay
              </button>
            </div>

            <div className="hero-telemetry" aria-label="Live hero simulation telemetry">
              <div className="hero-stat">
                <span className="hero-stat-label">Generation</span>
                <span className="hero-stat-value accent">
                  {mode === 'evolved' ? `Gen ${evolvedGenNumber}` : 'Gen 1'}
                </span>
              </div>
              <div className="hero-stat">
                <span className="hero-stat-label">Elapsed</span>
                <span className="hero-stat-value">{hud.elapsedSec.toFixed(1)}s</span>
              </div>
              <div className="hero-stat">
                <span className="hero-stat-label">Wave Tier</span>
                <span className="hero-stat-value">{hud.waveTier}</span>
              </div>
              <div className="hero-stat">
                <span className="hero-stat-label">Alive</span>
                <span className="hero-stat-value">
                  {hud.aliveCount}/{hud.totalBots}
                </span>
              </div>
              <div className="hero-stat">
                <span className="hero-stat-label">Hidden Nodes</span>
                <span className="hero-stat-value">{hud.hiddenNodes}</span>
              </div>
            </div>
          </div>

          <div className="hero-stage">
            <div className="hero-stage-bar">
              <div className="segmented-group" role="tablist" aria-label="Hero showcase generation">
                <button
                  type="button"
                  className={`seg-btn ${mode === 'gen1' ? 'active' : ''}`}
                  onClick={() => setMode('gen1')}
                >
                  Gen 1 Swarm
                </button>
                <button
                  type="button"
                  className={`seg-btn ${mode === 'evolved' ? 'active' : ''}`}
                  disabled={!evolvedGenomes}
                  onClick={() => setMode('evolved')}
                >
                  {evolvedGenomes ? `Evolved Gen ${evolvedGenNumber}` : 'Evolving showcase...'}
                </button>
              </div>

              <div className="hero-stage-controls">
                <label className="toggle-item">
                  <input
                    type="checkbox"
                    checked={showRays}
                    onChange={(e) => setShowRays(e.target.checked)}
                  />
                  Sensor Rays
                </label>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setSeed((s) => ((s + 7919) >>> 0) || 1)}
                >
                  Restart Seed
                </button>
              </div>
            </div>

            <div className="hero-arena-box">
              <canvas ref={arenaCanvasRef} aria-label="Live hero NEAT arena simulation" />
            </div>

            <div className="hero-brain-strip">
              <div className="hero-brain-meta">
                <strong>Champion Topology</strong>
                <span className="rail-meta">
                  {hud.hiddenNodes} hidden nodes / {hud.activeLinks} active links
                </span>
              </div>
              <div className="hero-brain-box">
                <canvas ref={brainCanvasRef} aria-label="Live champion neural network view" />
              </div>
            </div>
          </div>
        </section>

        <section id="evolution" className="landing-section">
          <h2 className="section-heading">How evolution unfolds</h2>
          <p className="section-intro">
            NEAT begins with sparse direct wiring from sensors to thrusters and grows structural
            complexity only when species discover surviving topologies.
          </p>

          <div className="evolution-grid">
            <div className="evolution-item">
              <h3>Minimal Gen 1 wiring</h3>
              <p>
                Every initial genome connects a sparse subset of the 22 perception inputs straight
                to 2D thrust outputs. Early bots drift blindly into the lethal perimeter within
                seconds.
              </p>
            </div>
            <div className="evolution-item">
              <h3>Speciation and structural growth</h3>
              <p>
                Global innovation numbers align crossover across differing topologies while
                add-node and add-connection mutations grow cycle-free hidden layers protected by
                species niches.
              </p>
            </div>
            <div className="evolution-item">
              <h3>Live reward and curriculum shaping</h3>
              <p>
                Adjust survival time, near-miss grazing, center control, active movement, and corner
                penalties during training to steer whether bots become reckless grazers or disciplined
                center-holders.
              </p>
            </div>
            <div className="evolution-item">
              <h3>Turbo fast-forward and seeded replay</h3>
              <p>
                Offload +10 or +50 generation batches to a background Web Worker without freezing
                the frame loop, then drop two saved champions onto the exact same seed side-by-side.
              </p>
            </div>
          </div>
        </section>

        <section id="mechanics" className="landing-section">
          <h2 className="section-heading">Perception and hazard specification</h2>
          <p className="section-intro">
            Fixed-timestep simulation at 60 ticks per second ensures identical behavior across live
            viewing, headless worker evolution, and JSON-exported replays.
          </p>

          <div className="spec-columns">
            <div className="spec-block">
              <h3>22-Channel Egocentric Perception</h3>
              <table className="spec-table">
                <tbody>
                  <tr>
                    <td className="spec-key">Inputs [0..7]</td>
                    <td className="spec-val">
                      Eight 360-degree directional hazard raycasts up to 320 px, normalized from 0
                      (clear) to 1 (impact).
                    </td>
                  </tr>
                  <tr>
                    <td className="spec-key">Inputs [8..15]</td>
                    <td className="spec-val">
                      Relative closing velocity along each ray so bots distinguish incoming
                      projectiles from receding ones.
                    </td>
                  </tr>
                  <tr>
                    <td className="spec-key">Inputs [16..19]</td>
                    <td className="spec-val">
                      Normalized proximity to the left, right, top, and bottom lethal arena walls.
                    </td>
                  </tr>
                  <tr>
                    <td className="spec-key">Inputs [20..21]</td>
                    <td className="spec-val">
                      Bot horizontal and vertical velocity normalized against maximum thruster speed.
                    </td>
                  </tr>
                  <tr>
                    <td className="spec-key">Outputs [Tx, Ty]</td>
                    <td className="spec-val">
                      Continuous hyperbolic-tangent thrust clamped to the unit circle with
                      exponential velocity drag.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="spec-block">
              <h3>Escalating Wave Director</h3>
              <table className="spec-table">
                <tbody>
                  <tr>
                    <td className="spec-key">Wave 1 (0 to 8s)</td>
                    <td className="spec-val">
                      Aimed opening shot and ricocheting projectiles that punish stationary center
                      camping.
                    </td>
                  </tr>
                  <tr>
                    <td className="spec-key">Wave 2 (8 to 18s)</td>
                    <td className="spec-val">
                      Sweeping laser beams preceded by a 1.1 second dashed amber telegraph before
                      active sweep.
                    </td>
                  </tr>
                  <tr>
                    <td className="spec-key">Wave 3 (18 to 30s)</td>
                    <td className="spec-val">
                      Rotating bullet-hell spiral rings emitted with deliberate two-slot threadable
                      escape gaps.
                    </td>
                  </tr>
                  <tr>
                    <td className="spec-key">Wave 4+ (30s+)</td>
                    <td className="spec-val">
                      Combined cadence ramp across all three hazard families, or toggle any family
                      manually in sandbox mode.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section id="architecture" className="landing-section">
          <h2 className="section-heading">Browser-only simulation architecture</h2>
          <p className="section-intro">
            Every computation runs locally in TypeScript and HTML5 Canvas with zero backend
            dependencies.
          </p>

          <div className="arch-pipeline">
            <div className="arch-node">
              <span className="arch-path">src/sim</span>
              <h3>Fixed 1/60s Physics</h3>
              <p>
                Deterministic Mulberry32 PRNG, allocation-free sensor buffers, 360-degree thrusters,
                and wave director.
              </p>
            </div>
            <div className="arch-node">
              <span className="arch-path">src/neat</span>
              <h3>Speciated NEAT Core</h3>
              <p>
                Cycle-safe structural mutations, innovation alignment, fitness sharing, and live
                reward evaluation.
              </p>
            </div>
            <div className="arch-node">
              <span className="arch-path">src/engine</span>
              <h3>Web Worker Turbo</h3>
              <p>
                Headless generation batching in a dedicated ES module worker with JSON champion
                validation.
              </p>
            </div>
            <div className="arch-node">
              <span className="arch-path">src/render</span>
              <h3>60 FPS HiDPI Canvas</h3>
              <p>
                Arena telemetry overlays, live topological brain activations, and multi-generation
                fitness curves.
              </p>
            </div>
          </div>
        </section>

        <section className="closing-band">
          <div>
            <h2>Start from Generation 1 and steer the swarm</h2>
            <p>
              Open the interactive training workbench to shape rewards, inspect live neurons, and
              export champion JSON files.
            </p>
          </div>
          <button type="button" className="btn btn-primary btn-lg" onClick={onLaunchLab}>
            Launch Live Lab
          </button>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-container landing-footer-inner">
          <span>Hazard Dodger NEAT — deterministic browser neuroevolution sandbox</span>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="landing-link">
            github.com/fgohako/hazard-dodger-neat
          </a>
        </div>
      </footer>
    </div>
  );
}
