import { GenomeData } from './types';

export interface ActivationSnapshot {
  nodeValues: Map<number, number>;
  outputs: [number, number];
}

interface CompiledEdge {
  inSlot: number;
  weight: number;
}

/**
 * Checks whether adding directed edge (inNode -> outNode) would create a cycle in `genome`.
 */
export function wouldCreateCycle(genome: GenomeData, inNode: number, outNode: number): boolean {
  if (inNode === outNode) return true;

  // Build adjacency of enabled connections (and disabled connections to avoid structural cycles)
  const adj = new Map<number, number[]>();
  for (let i = 0; i < genome.connections.length; i++) {
    const c = genome.connections[i];
    let list = adj.get(c.inNode);
    if (!list) {
      list = [];
      adj.set(c.inNode, list);
    }
    list.push(c.outNode);
  }

  // BFS/DFS from outNode to see if inNode is reachable
  const stack = [outNode];
  const visited = new Set<number>();
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (cur === inNode) return true;
    if (visited.has(cur)) continue;
    visited.add(cur);
    const nexts = adj.get(cur);
    if (nexts) {
      for (let i = 0; i < nexts.length; i++) {
        if (!visited.has(nexts[i])) stack.push(nexts[i]);
      }
    }
  }
  return false;
}

/**
 * Compiled, allocation-free feed-forward phenotype for fast per-tick NEAT evaluation.
 */
export class FeedForwardNetwork {
  private readonly nodeIds: Int32Array;
  private readonly values: Float64Array;
  private readonly inputSlots: Int32Array;
  private readonly biasSlot: number;
  private readonly outputSlots: Int32Array;
  private readonly evalOrderSlots: Int32Array;
  private readonly incomingEdges: CompiledEdge[][];

  constructor(genome: GenomeData) {
    const nCount = genome.nodes.length;
    this.nodeIds = new Int32Array(nCount);
    this.values = new Float64Array(nCount);

    const idToSlot = new Map<number, number>();
    const inputList: number[] = [];
    const outputList: number[] = [];
    let biasSlot = -1;

    for (let i = 0; i < nCount; i++) {
      const node = genome.nodes[i];
      this.nodeIds[i] = node.id;
      idToSlot.set(node.id, i);
      if (node.kind === 'input') inputList.push(i);
      else if (node.kind === 'bias') biasSlot = i;
      else if (node.kind === 'output') outputList.push(i);
    }

    this.inputSlots = Int32Array.from(inputList);
    this.biasSlot = biasSlot;
    this.outputSlots = Int32Array.from(outputList);

    const incoming: CompiledEdge[][] = Array.from({ length: nCount }, () => []);
    const adj: number[][] = Array.from({ length: nCount }, () => []);
    const inDegree = new Int32Array(nCount);

    for (let i = 0; i < genome.connections.length; i++) {
      const conn = genome.connections[i];
      if (!conn.enabled) continue;
      const inSlot = idToSlot.get(conn.inNode);
      const outSlot = idToSlot.get(conn.outNode);
      if (inSlot === undefined || outSlot === undefined) continue;
      incoming[outSlot].push({ inSlot, weight: conn.weight });
      adj[inSlot].push(outSlot);
      inDegree[outSlot] += 1;
    }
    this.incomingEdges = incoming;

    // Kahn's topological sort over non-input/non-bias nodes
    const queue: number[] = [];
    for (let i = 0; i < nCount; i++) {
      if (inDegree[i] === 0) queue.push(i);
    }

    const ordered: number[] = [];
    const nonEvalSet = new Set<number>([...inputList]);
    if (biasSlot >= 0) nonEvalSet.add(biasSlot);

    while (queue.length > 0) {
      const slot = queue.shift()!;
      if (!nonEvalSet.has(slot)) {
        ordered.push(slot);
      }
      const nexts = adj[slot];
      for (let i = 0; i < nexts.length; i++) {
        const nxt = nexts[i];
        inDegree[nxt] -= 1;
        if (inDegree[nxt] === 0) queue.push(nxt);
      }
    }

    // Fallback safety if any degenerate genome had an unexpected cycle
    if (ordered.length + nonEvalSet.size < nCount) {
      const seen = new Set<number>([...nonEvalSet, ...ordered]);
      const remaining: number[] = [];
      for (let i = 0; i < nCount; i++) {
        if (!seen.has(i)) remaining.push(i);
      }
      remaining.sort((a, b) => genome.nodes[a].layer - genome.nodes[b].layer);
      ordered.push(...remaining);
    }

    this.evalOrderSlots = Int32Array.from(ordered);
  }

  /**
   * Evaluates network with `inputs` and writes 2D thrust outputs into `outThrust[outOffset..outOffset+1]`.
   */
  activate(inputs: ArrayLike<number>, outThrust: Float32Array | number[], outOffset = 0): void {
    const vals = this.values;
    for (let i = 0; i < this.inputSlots.length; i++) {
      vals[this.inputSlots[i]] = inputs[i] ?? 0;
    }
    if (this.biasSlot >= 0) {
      vals[this.biasSlot] = 1.0;
    }

    const order = this.evalOrderSlots;
    for (let i = 0; i < order.length; i++) {
      const slot = order[i];
      const edges = this.incomingEdges[slot];
      let sum = 0;
      for (let j = 0; j < edges.length; j++) {
        const e = edges[j];
        sum += vals[e.inSlot] * e.weight;
      }
      vals[slot] = Math.tanh(sum);
    }

    outThrust[outOffset] = this.outputSlots.length > 0 ? vals[this.outputSlots[0]] : 0;
    outThrust[outOffset + 1] = this.outputSlots.length > 1 ? vals[this.outputSlots[1]] : 0;
  }

  /**
   * Returns a snapshot of every node's latest activation keyed by NodeGene.id (for live brain inspector).
   */
  getActivations(): ActivationSnapshot {
    const nodeValues = new Map<number, number>();
    for (let i = 0; i < this.nodeIds.length; i++) {
      nodeValues.set(this.nodeIds[i], this.values[i]);
    }
    const ox = this.outputSlots.length > 0 ? this.values[this.outputSlots[0]] : 0;
    const oy = this.outputSlots.length > 1 ? this.values[this.outputSlots[1]] : 0;
    return { nodeValues, outputs: [ox, oy] };
  }
}
