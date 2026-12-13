import { MutationPreset } from '../engine/types';
import { HazardConfig, RewardConfig } from '../sim/types';

export interface VisualToggles {
  showRays: boolean;
  showGhosts: boolean;
  showTrails: boolean;
}

interface ControlsPanelProps {
  activeTab: 'teach' | 'evolution' | 'hof';
  onChangeTab: (tab: 'teach' | 'evolution' | 'hof') => void;
  rewardConfig: RewardConfig;
  hazardConfig: HazardConfig;
  visuals: VisualToggles;
  populationSize: number;
  mutationPreset: MutationPreset;
  championNodes: number;
  championConnections: number;
  speciesCount: number;
  onChangeReward: (patch: Partial<RewardConfig>) => void;
  onChangeHazard: (patch: Partial<HazardConfig>) => void;
  onChangeVisuals: (patch: Partial<VisualToggles>) => void;
  onChangePopulationSize: (size: number) => void;
  onChangeMutationPreset: (preset: MutationPreset) => void;
  hofSlot: React.ReactNode;
}

const REWARD_PRESETS: Array<{ name: string; config: RewardConfig }> = [
  {
    name: 'Balanced Dodger',
    config: {
      survivalWeight: 1.0,
      grazeWeight: 1.2,
      centerWeight: 0.4,
      movementWeight: 0.35,
      cornerPenaltyWeight: 0.6,
    },
  },
  {
    name: 'Daredevil Grazer',
    config: {
      survivalWeight: 0.8,
      grazeWeight: 2.5,
      centerWeight: 0.3,
      movementWeight: 0.8,
      cornerPenaltyWeight: 0.8,
    },
  },
  {
    name: 'Center Holder',
    config: {
      survivalWeight: 1.0,
      grazeWeight: 0.5,
      centerWeight: 1.8,
      movementWeight: 0.25,
      cornerPenaltyWeight: 1.4,
    },
  },
];

export function ControlsPanel({
  activeTab,
  onChangeTab,
  rewardConfig,
  hazardConfig,
  visuals,
  populationSize,
  mutationPreset,
  championNodes,
  championConnections,
  speciesCount,
  onChangeReward,
  onChangeHazard,
  onChangeVisuals,
  onChangePopulationSize,
  onChangeMutationPreset,
  hofSlot,
}: ControlsPanelProps) {
  return (
    <section className="rail-section">
      <div className="rail-header">
        <div className="segmented-group" role="tablist" aria-label="Inspector controls">
          <button
            type="button"
            className={`seg-btn ${activeTab === 'teach' ? 'active' : ''}`}
            onClick={() => onChangeTab('teach')}
          >
            Teach
          </button>
          <button
            type="button"
            className={`seg-btn ${activeTab === 'evolution' ? 'active' : ''}`}
            onClick={() => onChangeTab('evolution')}
          >
            Evolution
          </button>
          <button
            type="button"
            className={`seg-btn ${activeTab === 'hof' ? 'active' : ''}`}
            onClick={() => onChangeTab('hof')}
          >
            Hall of Fame
          </button>
        </div>
      </div>

      <div className="controls-scroll">
        {activeTab === 'teach' && (
          <>
            <div className="control-group">
              <h3 className="control-group-title">Reward Shaping</h3>
              <div className="preset-row">
                {REWARD_PRESETS.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    className="btn btn-xs"
                    onClick={() => onChangeReward(p.config)}
                  >
                    {p.name}
                  </button>
                ))}
              </div>

              <div className="slider-row">
                <span className="slider-label">Survival Time</span>
                <input
                  type="range"
                  min="0"
                  max="3"
                  step="0.1"
                  value={rewardConfig.survivalWeight}
                  onChange={(e) => onChangeReward({ survivalWeight: parseFloat(e.target.value) })}
                />
                <span className="slider-num">{rewardConfig.survivalWeight.toFixed(1)}</span>
              </div>

              <div className="slider-row">
                <span className="slider-label">Near-Miss Graze</span>
                <input
                  type="range"
                  min="0"
                  max="3"
                  step="0.1"
                  value={rewardConfig.grazeWeight}
                  onChange={(e) => onChangeReward({ grazeWeight: parseFloat(e.target.value) })}
                />
                <span className="slider-num">{rewardConfig.grazeWeight.toFixed(1)}</span>
              </div>

              <div className="slider-row">
                <span className="slider-label">Center Control</span>
                <input
                  type="range"
                  min="0"
                  max="3"
                  step="0.1"
                  value={rewardConfig.centerWeight}
                  onChange={(e) => onChangeReward({ centerWeight: parseFloat(e.target.value) })}
                />
                <span className="slider-num">{rewardConfig.centerWeight.toFixed(1)}</span>
              </div>

              <div className="slider-row">
                <span className="slider-label">Active Movement</span>
                <input
                  type="range"
                  min="0"
                  max="2"
                  step="0.05"
                  value={rewardConfig.movementWeight}
                  onChange={(e) => onChangeReward({ movementWeight: parseFloat(e.target.value) })}
                />
                <span className="slider-num">{rewardConfig.movementWeight.toFixed(2)}</span>
              </div>

              <div className="slider-row">
                <span className="slider-label">Corner Penalty</span>
                <input
                  type="range"
                  min="0"
                  max="2.5"
                  step="0.1"
                  value={rewardConfig.cornerPenaltyWeight}
                  onChange={(e) => onChangeReward({ cornerPenaltyWeight: parseFloat(e.target.value) })}
                />
                <span className="slider-num">{rewardConfig.cornerPenaltyWeight.toFixed(1)}</span>
              </div>
            </div>

            <div className="control-group">
              <h3 className="control-group-title">Sandbox Hazards</h3>
              <div className="slider-row">
                <span className="slider-label">Hazard Intensity</span>
                <input
                  type="range"
                  min="0.5"
                  max="2.0"
                  step="0.1"
                  value={hazardConfig.intensity}
                  onChange={(e) => onChangeHazard({ intensity: parseFloat(e.target.value) })}
                />
                <span className="slider-num">{hazardConfig.intensity.toFixed(1)}x</span>
              </div>
              <div className="toggle-grid">
                <label className="toggle-item">
                  <input
                    type="checkbox"
                    checked={hazardConfig.directorEnabled}
                    onChange={(e) => onChangeHazard({ directorEnabled: e.target.checked })}
                  />
                  Auto Wave Director
                </label>
                <label className="toggle-item">
                  <input
                    type="checkbox"
                    checked={hazardConfig.bouncersEnabled}
                    onChange={(e) => onChangeHazard({ bouncersEnabled: e.target.checked })}
                  />
                  Bouncing Orbs
                </label>
                <label className="toggle-item">
                  <input
                    type="checkbox"
                    checked={hazardConfig.lasersEnabled}
                    onChange={(e) => onChangeHazard({ lasersEnabled: e.target.checked })}
                  />
                  Sweeping Lasers
                </label>
                <label className="toggle-item">
                  <input
                    type="checkbox"
                    checked={hazardConfig.spiralsEnabled}
                    onChange={(e) => onChangeHazard({ spiralsEnabled: e.target.checked })}
                  />
                  Bullet-Hell Spirals
                </label>
              </div>
            </div>

            <div className="control-group">
              <h3 className="control-group-title">Arena Overlay</h3>
              <div className="toggle-grid">
                <label className="toggle-item">
                  <input
                    type="checkbox"
                    checked={visuals.showRays}
                    onChange={(e) => onChangeVisuals({ showRays: e.target.checked })}
                  />
                  Sensor Rays
                </label>
                <label className="toggle-item">
                  <input
                    type="checkbox"
                    checked={visuals.showGhosts}
                    onChange={(e) => onChangeVisuals({ showGhosts: e.target.checked })}
                  />
                  Swarm Ghosts
                </label>
                <label className="toggle-item">
                  <input
                    type="checkbox"
                    checked={visuals.showTrails}
                    onChange={(e) => onChangeVisuals({ showTrails: e.target.checked })}
                  />
                  Thruster Trails
                </label>
              </div>
            </div>
          </>
        )}

        {activeTab === 'evolution' && (
          <>
            <div className="control-group">
              <h3 className="control-group-title">Population Size</h3>
              <div className="segmented-group">
                {[40, 80, 120, 160].map((size) => (
                  <button
                    key={size}
                    type="button"
                    className={`seg-btn ${populationSize === size ? 'active' : ''}`}
                    onClick={() => onChangePopulationSize(size)}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>

            <div className="control-group">
              <h3 className="control-group-title">NEAT Mutation Rate</h3>
              <div className="segmented-group">
                {(['conservative', 'balanced', 'aggressive'] as MutationPreset[]).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`seg-btn ${mutationPreset === preset ? 'active' : ''}`}
                    onClick={() => onChangeMutationPreset(preset)}
                  >
                    {preset[0].toUpperCase() + preset.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            <div className="control-group">
              <h3 className="control-group-title">Champion Topology</h3>
              <div className="hof-row">
                <div className="hof-stats">
                  Nodes: {championNodes} | Active Connections: {championConnections} | Species: {speciesCount}
                </div>
              </div>
            </div>
          </>
        )}

        {activeTab === 'hof' && hofSlot}
      </div>
    </section>
  );
}
