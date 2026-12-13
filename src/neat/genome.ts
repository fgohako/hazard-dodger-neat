import { SeededRNG } from '../sim/prng';
import { InnovationTracker } from './innovation';
import { wouldCreateCycle } from './network';
import { ConnectionGene, GenomeData, NeatConfig, NodeGene } from './types';

export function cloneGenome(genome: GenomeData, newId = genome.id): GenomeData {
  return {
    id: newId,
    nodes: genome.nodes.map((n) => ({ ...n })),
    connections: genome.connections.map((c) => ({ ...c })),
    fitness: genome.fitness,
    adjustedFitness: genome.adjustedFitness,
    speciesId: genome.speciesId,
  };
}

/**
 * Creates a minimal Gen 1 NEAT genome:
 * [0..inputCount-1] inputs, [inputCount] bias, [inputCount+1..inputCount+outputCount] outputs.
 * Starts sparse (~55% of direct input->output connections + bias->output) so bots begin simple
 * and evolve structure & fuller connectivity quickly.
 */
export function createMinimalGenome(
  id: number,
  config: NeatConfig,
  tracker: InnovationTracker,
  rng: SeededRNG
): GenomeData {
  const nodes: NodeGene[] = [];
  for (let i = 0; i < config.inputCount; i++) {
    nodes.push({ id: i, kind: 'input', layer: 0 });
  }
  const biasId = config.inputCount;
  nodes.push({ id: biasId, kind: 'bias', layer: 0 });

  const outputIds: number[] = [];
  for (let o = 0; o < config.outputCount; o++) {
    const outId = config.inputCount + 1 + o;
    outputIds.push(outId);
    nodes.push({ id: outId, kind: 'output', layer: 1 });
  }

  const connections: ConnectionGene[] = [];
  const sourceIds = [...Array.from({ length: config.inputCount }, (_, i) => i), biasId];

  for (const outId of outputIds) {
    // Always connect bias to output with small initial weight
    connections.push({
      innovation: tracker.getConnectionInnovation(biasId, outId),
      inNode: biasId,
      outNode: outId,
      weight: rng.gaussian(0, 0.45),
      enabled: true,
    });

    // Sparse subset of input->output connections (~55%)
    for (let i = 0; i < sourceIds.length - 1; i++) {
      if (rng.next() < 0.55) {
        const inId = sourceIds[i];
        connections.push({
          innovation: tracker.getConnectionInnovation(inId, outId),
          inNode: inId,
          outNode: outId,
          weight: rng.gaussian(0, 0.75),
          enabled: true,
        });
      }
    }
  }

  connections.sort((a, b) => a.innovation - b.innovation);

  return {
    id,
    nodes,
    connections,
    fitness: 0,
    adjustedFitness: 0,
    speciesId: 0,
  };
}

/**
 * Stanley & Miikkulainen compatibility distance delta = c1*E/N + c2*D/N + c3*W.
 */
export function compatibilityDistance(a: GenomeData, b: GenomeData, config: NeatConfig): number {
  const connsA = a.connections;
  const connsB = b.connections;
  const maxLen = Math.max(connsA.length, connsB.length);
  if (maxLen === 0) return 0;

  const normN = maxLen < 20 ? 1 : maxLen;
  let i = 0;
  let j = 0;
  let matching = 0;
  let disjoint = 0;
  let excess = 0;
  let weightDiffSum = 0;

  while (i < connsA.length && j < connsB.length) {
    const ca = connsA[i];
    const cb = connsB[j];
    if (ca.innovation === cb.innovation) {
      matching += 1;
      weightDiffSum += Math.abs(ca.weight - cb.weight);
      i++;
      j++;
    } else if (ca.innovation < cb.innovation) {
      disjoint += 1;
      i++;
    } else {
      disjoint += 1;
      j++;
    }
  }

  excess = (connsA.length - i) + (connsB.length - j);
  const avgWeightDiff = matching > 0 ? weightDiffSum / matching : 0;

  return (
    (config.c1Excess * excess) / normN +
    (config.c2Disjoint * disjoint) / normN +
    config.c3WeightDiff * avgWeightDiff
  );
}

/**
 * Innovation-aligned NEAT crossover where `parentA` and `parentB` inherit matching genes randomly
 * and disjoint/excess genes from the fitter parent (or both if equal fitness).
 */
export function crossover(
  parentA: GenomeData,
  parentB: GenomeData,
  childId: number,
  rng: SeededRNG
): GenomeData {
  // Ensure p1 is the fitter parent (tie-break by shorter genome for parsimony)
  let p1 = parentA;
  let p2 = parentB;
  const equalFitness = Math.abs(parentA.fitness - parentB.fitness) < 1e-9;
  if (parentB.fitness > parentA.fitness || (equalFitness && parentB.connections.length < parentA.connections.length)) {
    p1 = parentB;
    p2 = parentA;
  }

  const p2Map = new Map<number, ConnectionGene>();
  for (const c of p2.connections) {
    p2Map.set(c.innovation, c);
  }

  const childConnections: ConnectionGene[] = [];
  const usedNodeIds = new Set<number>();

  // Always retain all input, bias, and output nodes
  const nodeCatalog = new Map<number, NodeGene>();
  for (const n of p2.nodes) {
    nodeCatalog.set(n.id, n);
  }
  for (const n of p1.nodes) {
    nodeCatalog.set(n.id, n);
    if (n.kind !== 'hidden') {
      usedNodeIds.add(n.id);
    }
  }

  for (const c1 of p1.connections) {
    const c2 = p2Map.get(c1.innovation);
    let chosen: ConnectionGene;
    if (c2) {
      const fromP1 = rng.next() < 0.5;
      const base = fromP1 ? c1 : c2;
      let enabled = base.enabled;
      if (!c1.enabled || !c2.enabled) {
        enabled = rng.next() >= 0.75; // 75% chance to stay disabled if either parent is disabled
      }
      chosen = { ...base, enabled };
    } else {
      // Disjoint/excess from fitter parent p1 (or also p2 if equal fitness)
      chosen = { ...c1 };
    }

    childConnections.push(chosen);
    usedNodeIds.add(chosen.inNode);
    usedNodeIds.add(chosen.outNode);
  }

  // If equal fitness, include p2's disjoint/excess genes if cycle-safe
  if (equalFitness) {
    const childInnovs = new Set(childConnections.map((c) => c.innovation));
    const tempGenome: GenomeData = {
      id: childId,
      nodes: Array.from(nodeCatalog.values()),
      connections: childConnections,
      fitness: 0,
      adjustedFitness: 0,
      speciesId: 0,
    };
    for (const c2 of p2.connections) {
      if (!childInnovs.has(c2.innovation) && !wouldCreateCycle(tempGenome, c2.inNode, c2.outNode)) {
        childConnections.push({ ...c2 });
        usedNodeIds.add(c2.inNode);
        usedNodeIds.add(c2.outNode);
      }
    }
    childConnections.sort((a, b) => a.innovation - b.innovation);
  }

  const childNodes: NodeGene[] = [];
  for (const id of usedNodeIds) {
    const template = nodeCatalog.get(id);
    if (template) {
      childNodes.push({ ...template });
    }
  }
  childNodes.sort((a, b) => a.id - b.id);

  return {
    id: childId,
    nodes: childNodes,
    connections: childConnections,
    fitness: 0,
    adjustedFitness: 0,
    speciesId: 0,
  };
}

/**
 * Applies weight, add-connection, add-node, and toggle-enable mutations in-place.
 */
export function mutateGenome(
  genome: GenomeData,
  config: NeatConfig,
  tracker: InnovationTracker,
  rng: SeededRNG
): void {
  // 1. Weight mutations
  if (rng.next() < config.weightMutateProb) {
    for (let i = 0; i < genome.connections.length; i++) {
      const c = genome.connections[i];
      if (rng.next() < config.weightPerturbProb) {
        c.weight = Math.max(-5, Math.min(5, c.weight + rng.gaussian(0, config.weightPerturbPower)));
      } else {
        c.weight = rng.gaussian(0, 1.2);
      }
    }
  }

  // 2. Add connection mutation (cycle-safe)
  if (rng.next() < config.addConnectionProb) {
    mutateAddConnection(genome, tracker, rng);
  }

  // 3. Add node mutation (splits an existing enabled connection)
  if (rng.next() < config.addNodeProb) {
    mutateAddNode(genome, tracker, rng);
  }

  // 4. Toggle enable/disable
  if (genome.connections.length > 0 && rng.next() < config.toggleEnableProb) {
    const idx = rng.int(0, genome.connections.length - 1);
    genome.connections[idx].enabled = !genome.connections[idx].enabled;
  }
}

function mutateAddConnection(
  genome: GenomeData,
  tracker: InnovationTracker,
  rng: SeededRNG
): void {
  const nodes = genome.nodes;
  if (nodes.length < 2) return;

  const existingPairs = new Set<string>();
  for (const c of genome.connections) {
    existingPairs.add(`${c.inNode}->${c.outNode}`);
  }

  for (let attempt = 0; attempt < 24; attempt++) {
    const a = nodes[rng.int(0, nodes.length - 1)];
    const b = nodes[rng.int(0, nodes.length - 1)];

    // Cannot connect into input/bias, nor from output
    if (b.kind === 'input' || b.kind === 'bias') continue;
    if (a.kind === 'output') continue;
    if (a.id === b.id) continue;
    if (existingPairs.has(`${a.id}->${b.id}`)) continue;
    if (wouldCreateCycle(genome, a.id, b.id)) continue;

    genome.connections.push({
      innovation: tracker.getConnectionInnovation(a.id, b.id),
      inNode: a.id,
      outNode: b.id,
      weight: rng.gaussian(0, 0.8),
      enabled: true,
    });
    genome.connections.sort((x, y) => x.innovation - y.innovation);
    return;
  }
}

function mutateAddNode(
  genome: GenomeData,
  tracker: InnovationTracker,
  rng: SeededRNG
): void {
  const enabledConns = genome.connections.filter((c) => c.enabled);
  if (enabledConns.length === 0) return;

  const target = enabledConns[rng.int(0, enabledConns.length - 1)];
  target.enabled = false;

  const inNode = genome.nodes.find((n) => n.id === target.inNode);
  const outNode = genome.nodes.find((n) => n.id === target.outNode);
  const layer = inNode && outNode ? (inNode.layer + outNode.layer) * 0.5 : 0.5;

  const newNodeId = tracker.allocateNodeId();
  genome.nodes.push({
    id: newNodeId,
    kind: 'hidden',
    layer,
  });

  genome.connections.push({
    innovation: tracker.getConnectionInnovation(target.inNode, newNodeId),
    inNode: target.inNode,
    outNode: newNodeId,
    weight: 1.0, // identity-preserving split
    enabled: true,
  });

  genome.connections.push({
    innovation: tracker.getConnectionInnovation(newNodeId, target.outNode),
    inNode: newNodeId,
    outNode: target.outNode,
    weight: target.weight,
    enabled: true,
  });

  genome.connections.sort((x, y) => x.innovation - y.innovation);
}
