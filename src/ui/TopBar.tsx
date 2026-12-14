import { LiveVisualSnapshot, PlaybackSpeed, TrainingStatus } from '../engine/types';

export type WorkspaceView = 'landing' | 'lab' | 'replay';

interface TopBarProps {
  activeView: WorkspaceView;
  onChangeView: (view: WorkspaceView) => void;
  status: TrainingStatus;
  speed: PlaybackSpeed;
  live: LiveVisualSnapshot;
  onTogglePlayPause: () => void;
  onStepGen: () => void;
  onSetSpeed: (speed: PlaybackSpeed) => void;
  onTurbo: (gens: number) => void;
  onCancelTurbo: () => void;
  onReset: () => void;
}

export function TopBar({
  activeView,
  onChangeView,
  status,
  speed,
  live,
  onTogglePlayPause,
  onStepGen,
  onSetSpeed,
  onTurbo,
  onCancelTurbo,
  onReset,
}: TopBarProps) {
  const isTurbo = status === 'turbo';

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="brand-title"
          style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit' }}
          onClick={() => onChangeView('landing')}
        >
          Hazard Dodger NEAT
        </button>
        <div className="mode-tabs" role="tablist" aria-label="Workspace mode">
          <button
            type="button"
            className="seg-btn"
            onClick={() => onChangeView('landing')}
          >
            Overview
          </button>
          <button
            type="button"
            className={`seg-btn ${activeView === 'lab' ? 'active' : ''}`}
            onClick={() => onChangeView('lab')}
          >
            Live Lab
          </button>
          <button
            type="button"
            className={`seg-btn ${activeView === 'replay' ? 'active' : ''}`}
            onClick={() => onChangeView('replay')}
          >
            Side-by-Side Replay
          </button>
        </div>
      </div>

      <div className="topbar-controls">
        <button
          type="button"
          className="btn btn-primary"
          disabled={isTurbo}
          onClick={onTogglePlayPause}
        >
          {status === 'running' ? 'Pause' : 'Play'}
        </button>

        <button
          type="button"
          className="btn"
          disabled={isTurbo}
          onClick={onStepGen}
        >
          Step Gen
        </button>

        <div className="segmented-group" aria-label="Playback speed">
          {([1, 2, 4] as PlaybackSpeed[]).map((s) => (
            <button
              key={s}
              type="button"
              className={`seg-btn ${speed === s ? 'active' : ''}`}
              disabled={isTurbo}
              onClick={() => onSetSpeed(s)}
            >
              {s}x
            </button>
          ))}
        </div>

        <button
          type="button"
          className="btn"
          disabled={isTurbo}
          onClick={() => onTurbo(10)}
        >
          +10 Gens
        </button>

        <button
          type="button"
          className="btn"
          disabled={isTurbo}
          onClick={() => onTurbo(50)}
        >
          +50 Gens
        </button>

        {isTurbo && (
          <>
            <span className="turbo-pill">
              Turbo {live.turboCompleted}/{live.turboTotal}
            </span>
            <button type="button" className="btn btn-danger" onClick={onCancelTurbo}>
              Stop Turbo
            </button>
          </>
        )}

        <button type="button" className="btn btn-danger" onClick={onReset}>
          Reset
        </button>
      </div>

      <div className="topbar-telemetry">
        <div className="metric-pair">
          <span className="metric-label">Gen</span>
          <span className="metric-val accent">{live.generation}</span>
        </div>
        <div className="metric-pair">
          <span className="metric-label">Species</span>
          <span className="metric-val">{live.speciesCount}</span>
        </div>
        <div className="metric-pair">
          <span className="metric-label">Alive</span>
          <span className="metric-val">
            {live.aliveCount}/{live.totalBots}
          </span>
        </div>
        <div className="metric-pair">
          <span className="metric-label">Wave</span>
          <span className="metric-val">{live.waveTier}</span>
        </div>
        <div className="metric-pair">
          <span className="metric-label">Best</span>
          <span className="metric-val">{live.bestFitnessAllTime.toFixed(1)}</span>
        </div>
      </div>
    </header>
  );
}
