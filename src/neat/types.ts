import { SENSOR_COUNT } from '../sim/types';

export type NodeKind = 'input' | 'bias' | 'hidden' | 'output';

export interface NodeGene {
  id: number;
  kind: NodeKind;
  layer: number; // 0 = input/bias, 1 = output, (0..1) = hidden topological hint
}

export interface ConnectionGene {
  innovation: number;
  inNode: number;
  outNode: number;
  weight: number;
  enabled: boolean;
}

export interface GenomeData {
  id: number;
  nodes: NodeGene[];
  connections: ConnectionGene[];
  fitness: number;
  adjustedFitness: number;
  speciesId: number;
}

export interface SpeciesSummary {
  id: number;
  size: number;
  bestFitness: number;
  averageFitness: number;
  staleness: number;
  representativeId: number;
}

export interface NeatConfig {
  populationSize: number;
  inputCount: number;
  outputCount: number;
  c1Excess: number;
  c2Disjoint: number;
  c3WeightDiff: number;
  compatibilityThreshold: number;
  targetSpeciesCount: number;
  thresholdStep: number;
  weightMutateProb: number;
  weightPerturbProb: number;
  weightPerturbPower: number;
  addConnectionProb: number;
  addNodeProb: number;
  toggleEnableProb: number;
  crossoverProb: number;
  interspeciesMateProb: number;
  survivalRate: number;
  elitismMinSpeciesSize: number;
  stagnationLimit: number;
}

export const DEFAULT_NEAT_CONFIG: NeatConfig = {
  populationSize: 80,
  inputCount: SENSOR_COUNT,
  outputCount: 2, // thrustX, thrustY
  c1Excess: 1.0,
  c2Disjoint: 1.0,
  c3WeightDiff: 0.45,
  compatibilityThreshold: 2.6,
  targetSpeciesCount: 6,
  thresholdStep: 0.18,
  weightMutateProb: 0.85,
  weightPerturbProb: 0.9,
  weightPerturbPower: 0.35,
  addConnectionProb: 0.14,
  addNodeProb: 0.055,
  toggleEnableProb: 0.02,
  crossoverProb: 0.75,
  interspeciesMateProb: 0.005,
  survivalRate: 0.35,
  elitismMinSpeciesSize: 3,
  stagnationLimit: 15,
};

export interface InnovationState {
  nextInnovation: number;
  nextNodeId: number;
  pairToInnovation: Array<[string, number]>;
}

export interface SpeciesRecord {
  id: number;
  representative: GenomeData;
  bestFitness: number;
  staleness: number;
}

export interface PopulationState {
  generation: number;
  nextGenomeId: number;
  nextSpeciesId: number;
  compatibilityThreshold: number;
  config: NeatConfig;
  innovation: InnovationState;
  genomes: GenomeData[];
  species: SpeciesRecord[];
  bestGenomeAllTime: GenomeData | null;
}
