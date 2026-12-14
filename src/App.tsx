import { useEffect, useMemo, useRef, useState } from 'react';
import { TrainingController } from './engine/trainingController';
import { ChampionSnapshot } from './engine/types';
import { renderArena } from './render/arenaRenderer';
import { renderBrain } from './render/brainRenderer';
import { prepareHiDpiCanvas } from './render/canvasUtils';
import { ChartMetricMode, renderTelemetryChart } from './render/chartRenderer';
import { ControlsPanel, VisualToggles } from './ui/ControlsPanel';
import { HallOfFamePanel } from './ui/HallOfFamePanel';
import { LandingPage } from './ui/LandingPage';
import { SideBySideReplayView } from './ui/SideBySideReplayView';
import { TopBar, WorkspaceView } from './ui/TopBar';

function readViewFromHash(): WorkspaceView {
  const h = window.location.hash;
  if (h === '#lab') return 'lab';
  if (h === '#replay') return 'replay';
  return 'landing';
}

export function App() {
  const controller = useMemo(() => new TrainingController(202612), []);
  const [viewState, setViewState] = useState(() => controller.getStateView());
  const [activeView, setActiveViewState] = useState<WorkspaceView>(() => readViewFromHash());

  const setActiveView = (view: WorkspaceView) => {
    setActiveViewState(view);
    const nextHash = view === 'landing' ? '' : `#${view}`;
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, '', nextHash || window.location.pathname + window.location.search);
    }
  };

  useEffect(() => {
    const onHash = () => setActiveViewState(readViewFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const [railTab, setRailTab] = useState<'teach' | 'evolution' | 'hof'>('teach');
  const [chartMode, setChartMode] = useState<ChartMetricMode>('fitness');
  const [compareLeftId, setCompareLeftId] = useState<string | null>(null);
  const [compareRightId, setCompareRightId] = useState<string | null>(null);
  const [visuals, setVisuals] = useState<VisualToggles>({
    showRays: true,
    showGhosts: true,
    showTrails: true,
  });

  const arenaCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const brainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const visualsRef = useRef(visuals);
  visualsRef.current = visuals;
  const chartModeRef = useRef(chartMode);
  chartModeRef.current = chartMode;

  useEffect(() => {
    const unsub = controller.subscribe(() => {
      setViewState(controller.getStateView());
    });
    return () => {
      unsub();
      controller.dispose();
    };
  }, [controller]);

  // 60 FPS simulation + Canvas render loop with throttled React HUD updates
  useEffect(() => {
    if (activeView !== 'lab') return;

    let rafId = 0;
    let lastUiSync = 0;

    const frame = (now: number) => {
      if (controller.status === 'running') {
        controller.stepLiveTicks(controller.speed);
      }

      const live = controller.getLiveSnapshot();
      const vis = visualsRef.current;

      if (arenaCanvasRef.current) {
        const { ctx, width, height } = prepareHiDpiCanvas(arenaCanvasRef.current);
        if (ctx) {
          renderArena(ctx, controller.sim, width, height, {
            championId: live.championId,
            championRayHits: live.championRayHits,
            showRays: vis.showRays,
            showGhosts: vis.showGhosts,
            showTrails: vis.showTrails,
            generation: live.generation,
            labelOverlay: `Gen ${live.generation}`,
          });
        }
      }

      if (brainCanvasRef.current) {
        const { ctx, width, height } = prepareHiDpiCanvas(brainCanvasRef.current);
        if (ctx) {
          renderBrain(ctx, live.championGenome, live.championActivations, width, height);
        }
      }

      if (chartCanvasRef.current) {
        const { ctx, width, height } = prepareHiDpiCanvas(chartCanvasRef.current);
        if (ctx) {
          renderTelemetryChart(
            ctx,
            controller.history,
            controller.snapshots,
            chartModeRef.current,
            width,
            height
          );
        }
      }

      if (now - lastUiSync > 90) {
        lastUiSync = now;
        setViewState(controller.getStateView());
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [activeView, controller]);

  const champNodes = viewState.live.championGenome?.nodes.length ?? 0;
  const champConns =
    viewState.live.championGenome?.connections.filter((c) => c.enabled).length ?? 0;

  if (activeView === 'landing') {
    return (
      <LandingPage
        onLaunchLab={() => setActiveView('lab')}
        onOpenReplay={() => setActiveView('replay')}
      />
    );
  }

  return (
    <div className="app-shell">
      <TopBar
        activeView={activeView}
        onChangeView={setActiveView}
        status={viewState.status}
        speed={viewState.speed}
        live={viewState.live}
        onTogglePlayPause={() => controller.togglePlayPause()}
        onStepGen={() => controller.stepOneGeneration()}
        onSetSpeed={(s) => controller.setSpeed(s)}
        onTurbo={(g) => controller.runTurboGenerations(g)}
        onCancelTurbo={() => controller.cancelTurbo()}
        onReset={() => controller.resetSimulation()}
      />

      {activeView === 'lab' ? (
        <main className="lab-grid">
          <div className="arena-pane">
            <div className="arena-canvas-wrap">
              <canvas ref={arenaCanvasRef} aria-label="Hazard Dodger simulation arena" />
            </div>
          </div>

          <aside className="inspector-rail">
            <section className="rail-section">
              <div className="rail-header">
                <h2 className="rail-title">Champion Brain</h2>
                <span className="rail-meta">
                  {champNodes} nodes / {champConns} links
                </span>
              </div>
              <div className="canvas-box">
                <canvas ref={brainCanvasRef} aria-label="Live NEAT neural network inspector" />
              </div>
            </section>

            <section className="rail-section">
              <div className="rail-header">
                <h2 className="rail-title">Evolution Curve</h2>
                <div className="segmented-group">
                  <button
                    type="button"
                    className={`seg-btn ${chartMode === 'fitness' ? 'active' : ''}`}
                    onClick={() => setChartMode('fitness')}
                  >
                    Fitness
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${chartMode === 'survival' ? 'active' : ''}`}
                    onClick={() => setChartMode('survival')}
                  >
                    Survival
                  </button>
                </div>
              </div>
              <div className="canvas-box">
                <canvas ref={chartCanvasRef} aria-label="Generation fitness and survival chart" />
              </div>
            </section>

            <ControlsPanel
              activeTab={railTab}
              onChangeTab={setRailTab}
              rewardConfig={viewState.rewardConfig}
              hazardConfig={viewState.hazardConfig}
              visuals={visuals}
              populationSize={viewState.populationSize}
              mutationPreset={viewState.mutationPreset}
              championNodes={champNodes}
              championConnections={champConns}
              speciesCount={viewState.live.speciesCount}
              onChangeReward={(p) => controller.setRewardConfig(p)}
              onChangeHazard={(p) => controller.setHazardConfig(p)}
              onChangeVisuals={(p) => setVisuals((prev) => ({ ...prev, ...p }))}
              onChangePopulationSize={(sz) => controller.setPopulationSize(sz)}
              onChangeMutationPreset={(pr) => controller.setMutationPreset(pr)}
              hofSlot={
                <HallOfFamePanel
                  snapshots={viewState.snapshots}
                  onCaptureManual={() => controller.captureManualSnapshot()}
                  onImportSnapshot={(snap: ChampionSnapshot) => controller.addImportedSnapshot(snap)}
                  onSeedFromSnapshot={(snap: ChampionSnapshot) => {
                    controller.seedPopulationFromGenome(snap.genome);
                    setActiveView('lab');
                  }}
                  onCompareSnapshot={(snap: ChampionSnapshot) => {
                    const earliest = viewState.snapshots[0]?.id ?? snap.id;
                    setCompareLeftId(earliest);
                    setCompareRightId(snap.id);
                    setActiveView('replay');
                  }}
                />
              }
            />
          </aside>
        </main>
      ) : (
        <SideBySideReplayView
          snapshots={viewState.snapshots}
          initialLeftId={compareLeftId}
          initialRightId={compareRightId}
          hazardConfig={viewState.hazardConfig}
          visuals={visuals}
          onCaptureCurrent={() => controller.captureManualSnapshot()}
        />
      )}
    </div>
  );
}
