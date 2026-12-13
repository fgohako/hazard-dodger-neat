import { InnovationState } from './types';

/**
 * Tracks global NEAT innovation numbers for structural genes and node IDs.
 * Serializable for lossless Worker handoff and snapshot export.
 */
export class InnovationTracker {
  private nextInnovation: number;
  private nextNodeId: number;
  private pairMap = new Map<string, number>();

  constructor(initialNodeCount: number, state?: InnovationState) {
    if (state) {
      this.nextInnovation = state.nextInnovation;
      this.nextNodeId = state.nextNodeId;
      for (const [key, innov] of state.pairToInnovation) {
        this.pairMap.set(key, innov);
      }
    } else {
      this.nextInnovation = 1;
      this.nextNodeId = initialNodeCount;
    }
  }

  getConnectionInnovation(inNode: number, outNode: number): number {
    const key = `${inNode}->${outNode}`;
    const existing = this.pairMap.get(key);
    if (existing !== undefined) return existing;
    const assigned = this.nextInnovation++;
    this.pairMap.set(key, assigned);
    return assigned;
  }

  allocateNodeId(): number {
    return this.nextNodeId++;
  }

  serialize(): InnovationState {
    return {
      nextInnovation: this.nextInnovation,
      nextNodeId: this.nextNodeId,
      pairToInnovation: Array.from(this.pairMap.entries()),
    };
  }
}
