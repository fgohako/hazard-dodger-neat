import { GenomeData, PopulationState } from '../neat/types';
import { HazardConfig, RayHit, RewardConfig } from '../sim/types';

export type MutationPreset = 'conservative' | 'balanced' | 'aggressive';
export type PlaybackSpeed = 1 | 2 | 4;
export type TrainingStatus = 'running' | 'paused' | 'turbo';

export interface GenerationStats {
  generation: number;
  bestFitness: number;
  averageFitness: number;
  bestSurvivalSec: number;
  averageSurvivalSec: number;
  bestWaveTier: number;
  speciesCount: number;
  championNodes: number;
  championConnections: number;
  seed: number;
}

export interface ChampionSnapshot {
  id: string;
  label: string;
  generation: number;
  seed: number;
  fitness: number;
  survivalSec: number;
  waveTier: number;
  grazes: number;
  hiddenNodes: number;
  enabledConnections: number;
  speciesCount: number;
  createdAt: number;
  source: 'auto' | 'manual' | 'imported';
  genome: GenomeData;
}

export interface TurboBatchRequest {
  type: 'RUN_BATCH';
  batchId: number;
  generations: number;
  populationState: PopulationState;
  hazardConfig: HazardConfig;
  rewardConfig: RewardConfig;
  baseSeed: number;
  rngState: number;
  bestSurvivalRecordSec: number;
  bestWaveRecord: number;
}

export interface TurboCancelRequest {
  type: 'CANCEL';
}

export type WorkerInMessage = TurboBatchRequest | TurboCancelRequest;

export interface TurboProgressMessage {
  type: 'PROGRESS';
  batchId: number;
  completedGens: number;
  totalGens: number;
  stats: GenerationStats;
  newSnapshots: ChampionSnapshot[];
}

export interface TurboCompleteMessage {
  type: 'COMPLETE';
  batchId: number;
  cancelled: boolean;
  populationState: PopulationState;
  rngState: number;
  bestSurvivalRecordSec: number;
  bestWaveRecord: number;
}

export interface TurboErrorMessage {
  type: 'ERROR';
  batchId: number;
  error: string;
}

export type WorkerOutMessage =
  | TurboProgressMessage
  | TurboCompleteMessage
  | TurboErrorMessage;

export interface LiveVisualSnapshot {
  tick: number;
  generation: number;
  status: TrainingStatus;
  speed: PlaybackSpeed;
  turboCompleted: number;
  turboTotal: number;
  waveTier: number;
  aliveCount: number;
  totalBots: number;
  championId: number;
  championGenome: GenomeData | null;
  championActivations: Map<number, number> | null;
  championRayHits: RayHit[];
  championSurvivalSec: number;
  championFitness: number;
  speciesCount: number;
  bestFitnessAllTime: number;
}
