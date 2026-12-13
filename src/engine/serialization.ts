import { GenomeData } from '../neat/types';
import { SENSOR_COUNT } from '../sim/types';
import { ChampionSnapshot } from './types';

export interface ExportedChampionPayload {
  format: 'hazard-dodger-neat-champion-v1';
  exportedAt: string;
  snapshot: ChampionSnapshot;
}

export function serializeChampionSnapshot(snapshot: ChampionSnapshot): string {
  const payload: ExportedChampionPayload = {
    format: 'hazard-dodger-neat-champion-v1',
    exportedAt: new Date().toISOString(),
    snapshot,
  };
  return JSON.stringify(payload, null, 2);
}

export type ParseChampionResult =
  | { ok: true; snapshot: ChampionSnapshot }
  | { ok: false; error: string };

function isValidGenome(g: unknown): g is GenomeData {
  if (!g || typeof g !== 'object') return false;
  const candidate = g as Partial<GenomeData>;
  if (!Array.isArray(candidate.nodes) || !Array.isArray(candidate.connections)) return false;

  const inputs = candidate.nodes.filter((n) => n && n.kind === 'input');
  const outputs = candidate.nodes.filter((n) => n && n.kind === 'output');
  if (inputs.length !== SENSOR_COUNT || outputs.length !== 2) return false;

  for (const n of candidate.nodes) {
    if (
      typeof n.id !== 'number' ||
      typeof n.layer !== 'number' ||
      !['input', 'bias', 'hidden', 'output'].includes(n.kind)
    ) {
      return false;
    }
  }
  for (const c of candidate.connections) {
    if (
      typeof c.innovation !== 'number' ||
      typeof c.inNode !== 'number' ||
      typeof c.outNode !== 'number' ||
      typeof c.weight !== 'number' ||
      !Number.isFinite(c.weight) ||
      typeof c.enabled !== 'boolean'
    ) {
      return false;
    }
  }
  return true;
}

export function parseChampionJson(raw: string): ParseChampionResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Expected a JSON object.' };
  }

  const root = parsed as Record<string, unknown>;
  const snapObj =
    root.format === 'hazard-dodger-neat-champion-v1' && root.snapshot && typeof root.snapshot === 'object'
      ? (root.snapshot as Partial<ChampionSnapshot>)
      : (root as Partial<ChampionSnapshot>);

  if (!isValidGenome(snapObj.genome)) {
    return {
      ok: false,
      error: `Incompatible or corrupt genome (requires ${SENSOR_COUNT} sensor inputs and 2 thrust outputs).`,
    };
  }

  const generation = typeof snapObj.generation === 'number' && snapObj.generation >= 1 ? snapObj.generation : 1;
  const seed = typeof snapObj.seed === 'number' ? snapObj.seed : 4242;
  const hiddenNodes = snapObj.genome.nodes.filter((n) => n.kind === 'hidden').length;
  const enabledConnections = snapObj.genome.connections.filter((c) => c.enabled).length;

  const normalized: ChampionSnapshot = {
    id: `imported-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    label: typeof snapObj.label === 'string' && snapObj.label.trim() ? snapObj.label.trim() : `Imported Gen ${generation}`,
    generation,
    seed,
    fitness: typeof snapObj.fitness === 'number' ? snapObj.fitness : snapObj.genome.fitness ?? 0,
    survivalSec: typeof snapObj.survivalSec === 'number' ? snapObj.survivalSec : 0,
    waveTier: typeof snapObj.waveTier === 'number' ? snapObj.waveTier : 1,
    grazes: typeof snapObj.grazes === 'number' ? snapObj.grazes : 0,
    hiddenNodes,
    enabledConnections,
    speciesCount: typeof snapObj.speciesCount === 'number' ? snapObj.speciesCount : 1,
    createdAt: Date.now(),
    source: 'imported',
    genome: snapObj.genome,
  };

  return { ok: true, snapshot: normalized };
}
