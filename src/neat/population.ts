import { SeededRNG } from '../sim/prng';
import {
  cloneGenome,
  compatibilityDistance,
  createMinimalGenome,
  crossover,
  mutateGenome,
} from './genome';
import { InnovationTracker } from './innovation';
import {
  DEFAULT_NEAT_CONFIG,
  GenomeData,
  NeatConfig,
  PopulationState,
  SpeciesRecord,
  SpeciesSummary,
} from './types';

interface ActiveSpecies {
  record: SpeciesRecord;
  members: GenomeData[];
  averageFitness: number;
  bestFitness: number;
}

export class NeatPopulation {
  generation = 1;
  nextGenomeId = 1;
  nextSpeciesId = 1;
  compatibilityThreshold: number;
  config: NeatConfig;
  tracker: InnovationTracker;
  genomes: GenomeData[] = [];
  speciesRecords: SpeciesRecord[] = [];
  bestGenomeAllTime: GenomeData | null = null;

  constructor(rng: SeededRNG, config: Partial<NeatConfig> = {}, initialState?: PopulationState) {
    if (initialState) {
      this.config = { ...initialState.config };
      this.generation = initialState.generation;
      this.nextGenomeId = initialState.nextGenomeId;
      this.nextSpeciesId = initialState.nextSpeciesId;
      this.compatibilityThreshold = initialState.compatibilityThreshold;
      this.tracker = new InnovationTracker(
        this.config.inputCount + 1 + this.config.outputCount,
        initialState.innovation
      );
      this.genomes = initialState.genomes.map((g) => cloneGenome(g));
      this.speciesRecords = initialState.species.map((s) => ({
        ...s,
        representative: cloneGenome(s.representative),
      }));
      this.bestGenomeAllTime = initialState.bestGenomeAllTime
        ? cloneGenome(initialState.bestGenomeAllTime)
        : null;
      return;
    }

    this.config = { ...DEFAULT_NEAT_CONFIG, ...config };
    this.compatibilityThreshold = this.config.compatibilityThreshold;
    this.tracker = new InnovationTracker(
      this.config.inputCount + 1 + this.config.outputCount
    );

    for (let i = 0; i < this.config.populationSize; i++) {
      this.genomes.push(
        createMinimalGenome(this.nextGenomeId++, this.config, this.tracker, rng)
      );
    }
    this.speciate(rng);
  }

  /**
   * Assigns every genome to a species, updates representatives, and adapts compatibility threshold.
   */
  private speciate(rng: SeededRNG): ActiveSpecies[] {
    const active: ActiveSpecies[] = this.speciesRecords.map((rec) => ({
      record: rec,
      members: [],
      averageFitness: 0,
      bestFitness: 0,
    }));

    for (let i = 0; i < this.genomes.length; i++) {
      const g = this.genomes[i];
      let placed = false;
      for (let s = 0; s < active.length; s++) {
        const sp = active[s];
        if (compatibilityDistance(g, sp.record.representative, this.config) <= this.compatibilityThreshold) {
          g.speciesId = sp.record.id;
          sp.members.push(g);
          placed = true;
          break;
        }
      }

      if (!placed) {
        const newId = this.nextSpeciesId++;
        g.speciesId = newId;
        const newRec: SpeciesRecord = {
          id: newId,
          representative: cloneGenome(g),
          bestFitness: g.fitness,
          staleness: 0,
        };
        active.push({
          record: newRec,
          members: [g],
          averageFitness: 0,
          bestFitness: g.fitness,
        });
      }
    }

    // Remove empty species and pick new random representative for next generation
    const nonEmpty = active.filter((sp) => sp.members.length > 0);
    for (const sp of nonEmpty) {
      const rep = sp.members[rng.int(0, sp.members.length - 1)];
      sp.record.representative = cloneGenome(rep);
    }
    this.speciesRecords = nonEmpty.map((sp) => sp.record);

    // Adjust compatibility threshold toward target species count
    if (nonEmpty.length < this.config.targetSpeciesCount) {
      this.compatibilityThreshold = Math.max(0.4, this.compatibilityThreshold - this.config.thresholdStep);
    } else if (nonEmpty.length > this.config.targetSpeciesCount) {
      this.compatibilityThreshold = Math.min(8.0, this.compatibilityThreshold + this.config.thresholdStep);
    }

    return nonEmpty;
  }

  /**
   * Evolves the population to generation N+1 given fitness scores aligned with `this.genomes`.
   */
  evolve(fitnesses: ArrayLike<number>, rng: SeededRNG): SpeciesSummary[] {
    for (let i = 0; i < this.genomes.length; i++) {
      const f = Math.max(0.01, fitnesses[i] ?? 0.01);
      this.genomes[i].fitness = f;
      if (!this.bestGenomeAllTime || f > this.bestGenomeAllTime.fitness) {
        this.bestGenomeAllTime = cloneGenome(this.genomes[i]);
      }
    }

    // Group current genomes by speciesId (create fallback species if needed)
    const speciesMap = new Map<number, ActiveSpecies>();
    for (const rec of this.speciesRecords) {
      speciesMap.set(rec.id, {
        record: rec,
        members: [],
        averageFitness: 0,
        bestFitness: 0,
      });
    }

    for (const g of this.genomes) {
      let sp = speciesMap.get(g.speciesId);
      if (!sp) {
        const newId = g.speciesId || this.nextSpeciesId++;
        g.speciesId = newId;
        const rec: SpeciesRecord = {
          id: newId,
          representative: cloneGenome(g),
          bestFitness: 0,
          staleness: 0,
        };
        sp = { record: rec, members: [], averageFitness: 0, bestFitness: 0 };
        speciesMap.set(newId, sp);
      }
      sp.members.push(g);
    }

    let speciesList = Array.from(speciesMap.values()).filter((s) => s.members.length > 0);

    // Compute fitness sharing, sort members, update staleness
    for (const sp of speciesList) {
      sp.members.sort((a, b) => b.fitness - a.fitness);
      const topFitness = sp.members[0].fitness;
      sp.bestFitness = topFitness;

      if (topFitness > sp.record.bestFitness + 1e-4) {
        sp.record.bestFitness = topFitness;
        sp.record.staleness = 0;
      } else {
        sp.record.staleness += 1;
      }

      let sumAdjusted = 0;
      const size = sp.members.length;
      for (const m of sp.members) {
        m.adjustedFitness = m.fitness / size;
        sumAdjusted += m.adjustedFitness;
      }
      sp.averageFitness = sumAdjusted;
    }

    // Sort species by best fitness descending (protect top 2 from stagnation pruning)
    speciesList.sort((a, b) => b.bestFitness - a.bestFitness);
    const survivors = speciesList.filter(
      (sp, idx) => idx < 2 || sp.record.staleness < this.config.stagnationLimit
    );
    if (survivors.length > 0) {
      speciesList = survivors;
    }

    const totalAdjusted = speciesList.reduce((acc, s) => acc + s.averageFitness, 0);
    const targetPop = this.config.populationSize;
    const nextGenomes: GenomeData[] = [];

    // Elitism & offspring allocation
    const allocations = speciesList.map((sp) => {
      const share = totalAdjusted > 0 ? (sp.averageFitness / totalAdjusted) * targetPop : targetPop / speciesList.length;
      return Math.max(1, Math.floor(share));
    });

    // Distribute remaining slots to highest-performing species
    let assigned = allocations.reduce((a, b) => a + b, 0);
    let cursor = 0;
    while (assigned < targetPop && speciesList.length > 0) {
      allocations[cursor % speciesList.length] += 1;
      assigned += 1;
      cursor += 1;
    }
    while (assigned > targetPop) {
      let trimmed = false;
      for (let i = allocations.length - 1; i >= 0 && assigned > targetPop; i--) {
        if (allocations[i] > 1) {
          allocations[i] -= 1;
          assigned -= 1;
          trimmed = true;
        }
      }
      if (!trimmed) break;
    }

    const summaries: SpeciesSummary[] = speciesList.map((sp) => ({
      id: sp.record.id,
      size: sp.members.length,
      bestFitness: sp.bestFitness,
      averageFitness: sp.members.reduce((a, m) => a + m.fitness, 0) / sp.members.length,
      staleness: sp.record.staleness,
      representativeId: sp.members[0].id,
    }));

    for (let sIdx = 0; sIdx < speciesList.length; sIdx++) {
      const sp = speciesList[sIdx];
      const count = allocations[sIdx];
      if (count <= 0) continue;

      const cutoff = Math.max(1, Math.ceil(sp.members.length * this.config.survivalRate));
      const pool = sp.members.slice(0, cutoff);

      let produced = 0;
      // Preserve champion unaltered for species with enough members (or top global species)
      if (sp.members.length >= this.config.elitismMinSpeciesSize || sIdx === 0) {
        const champ = cloneGenome(sp.members[0], this.nextGenomeId++);
        champ.fitness = 0;
        champ.adjustedFitness = 0;
        nextGenomes.push(champ);
        produced += 1;
      }

      while (produced < count && nextGenomes.length < targetPop) {
        let child: GenomeData;
        if (pool.length > 1 && rng.next() < this.config.crossoverProb) {
          const p1 = this.selectParent(pool, rng);
          let p2: GenomeData;
          if (speciesList.length > 1 && rng.next() < this.config.interspeciesMateProb) {
            const otherSp = speciesList[rng.int(0, speciesList.length - 1)];
            p2 = otherSp.members[0];
          } else {
            p2 = this.selectParent(pool, rng);
          }
          child = crossover(p1, p2, this.nextGenomeId++, rng);
        } else {
          const parent = this.selectParent(pool, rng);
          child = cloneGenome(parent, this.nextGenomeId++);
          child.fitness = 0;
          child.adjustedFitness = 0;
        }

        mutateGenome(child, this.config, this.tracker, rng);
        nextGenomes.push(child);
        produced += 1;
      }
    }

    // Ensure exact population size
    while (nextGenomes.length < targetPop) {
      const donor = this.genomes[0];
      const child = cloneGenome(donor, this.nextGenomeId++);
      mutateGenome(child, this.config, this.tracker, rng);
      nextGenomes.push(child);
    }

    this.genomes = nextGenomes.slice(0, targetPop);
    this.speciesRecords = speciesList.map((s) => s.record);
    this.speciate(rng);
    this.generation += 1;

    return summaries;
  }

  private selectParent(pool: GenomeData[], rng: SeededRNG): GenomeData {
    // Tournament selection (size 2 or 3) keeps pressure crisp without early collapse
    const tSize = Math.min(3, pool.length);
    let best = pool[rng.int(0, pool.length - 1)];
    for (let i = 1; i < tSize; i++) {
      const candidate = pool[rng.int(0, pool.length - 1)];
      if (candidate.fitness > best.fitness) {
        best = candidate;
      }
    }
    return best;
  }

  /**
   * Resizes the population dynamically without wiping progress.
   */
  setPopulationSize(newSize: number, rng: SeededRNG): void {
    const clamped = Math.max(20, Math.min(240, Math.round(newSize)));
    this.config.populationSize = clamped;
    if (this.genomes.length > clamped) {
      this.genomes.sort((a, b) => b.fitness - a.fitness);
      this.genomes = this.genomes.slice(0, clamped);
    } else {
      const sorted = [...this.genomes].sort((a, b) => b.fitness - a.fitness);
      while (this.genomes.length < clamped) {
        const base = sorted[this.genomes.length % sorted.length];
        const clone = cloneGenome(base, this.nextGenomeId++);
        mutateGenome(clone, this.config, this.tracker, rng);
        this.genomes.push(clone);
      }
    }
    this.speciate(rng);
  }

  /**
   * Seeds a fresh population from an imported champion genome.
   */
  seedFromGenome(seedGenome: GenomeData, rng: SeededRNG): void {
    this.generation = 1;
    this.nextGenomeId = 1;
    this.nextSpeciesId = 1;
    this.speciesRecords = [];
    this.bestGenomeAllTime = cloneGenome(seedGenome);

    let maxNodeId = this.config.inputCount + 1 + this.config.outputCount;
    let maxInnov = 1;
    for (const n of seedGenome.nodes) {
      if (n.id >= maxNodeId) maxNodeId = n.id + 1;
    }
    for (const c of seedGenome.connections) {
      if (c.innovation >= maxInnov) maxInnov = c.innovation + 1;
    }

    this.tracker = new InnovationTracker(maxNodeId, {
      nextInnovation: maxInnov,
      nextNodeId: maxNodeId,
      pairToInnovation: seedGenome.connections.map((c) => [`${c.inNode}->${c.outNode}`, c.innovation]),
    });

    this.genomes = [];
    const elite = cloneGenome(seedGenome, this.nextGenomeId++);
    elite.fitness = 0;
    elite.adjustedFitness = 0;
    this.genomes.push(elite);

    while (this.genomes.length < this.config.populationSize) {
      const variant = cloneGenome(seedGenome, this.nextGenomeId++);
      variant.fitness = 0;
      variant.adjustedFitness = 0;
      mutateGenome(variant, this.config, this.tracker, rng);
      this.genomes.push(variant);
    }
    this.speciate(rng);
  }

  getSpeciesSummaries(): SpeciesSummary[] {
    const groups = new Map<number, GenomeData[]>();
    for (const g of this.genomes) {
      let arr = groups.get(g.speciesId);
      if (!arr) {
        arr = [];
        groups.set(g.speciesId, arr);
      }
      arr.push(g);
    }

    return this.speciesRecords
      .map((rec) => {
        const members = groups.get(rec.id) ?? [];
        const best = members.reduce((m, g) => Math.max(m, g.fitness), 0);
        const avg = members.length > 0 ? members.reduce((a, g) => a + g.fitness, 0) / members.length : 0;
        return {
          id: rec.id,
          size: members.length,
          bestFitness: best,
          averageFitness: avg,
          staleness: rec.staleness,
          representativeId: members[0]?.id ?? rec.representative.id,
        };
      })
      .filter((s) => s.size > 0);
  }

  serialize(): PopulationState {
    return {
      generation: this.generation,
      nextGenomeId: this.nextGenomeId,
      nextSpeciesId: this.nextSpeciesId,
      compatibilityThreshold: this.compatibilityThreshold,
      config: { ...this.config },
      innovation: this.tracker.serialize(),
      genomes: this.genomes.map((g) => cloneGenome(g)),
      species: this.speciesRecords.map((s) => ({
        ...s,
        representative: cloneGenome(s.representative),
      })),
      bestGenomeAllTime: this.bestGenomeAllTime ? cloneGenome(this.bestGenomeAllTime) : null,
    };
  }

  static deserialize(state: PopulationState, rng: SeededRNG): NeatPopulation {
    return new NeatPopulation(rng, state.config, state);
  }
}
