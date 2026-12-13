import { runTurboBatch } from './turboCore';
import { WorkerInMessage, WorkerOutMessage } from './types';

let cancelRequested = false;

self.onmessage = (event: MessageEvent<WorkerInMessage>) => {
  const msg = event.data;
  if (msg.type === 'CANCEL') {
    cancelRequested = true;
    return;
  }

  if (msg.type === 'RUN_BATCH') {
    cancelRequested = false;
    try {
      const result = runTurboBatch({
        generations: msg.generations,
        populationState: msg.populationState,
        hazardConfig: msg.hazardConfig,
        rewardConfig: msg.rewardConfig,
        baseSeed: msg.baseSeed,
        rngState: msg.rngState,
        bestSurvivalRecordSec: msg.bestSurvivalRecordSec,
        bestWaveRecord: msg.bestWaveRecord,
        shouldCancel: () => cancelRequested,
        onGeneration: (completedGens, outcome) => {
          const progress: WorkerOutMessage = {
            type: 'PROGRESS',
            batchId: msg.batchId,
            completedGens,
            totalGens: msg.generations,
            stats: outcome.stats,
            newSnapshots: outcome.snapshotCandidate ? [outcome.snapshotCandidate] : [],
          };
          self.postMessage(progress);
        },
      });

      const complete: WorkerOutMessage = {
        type: 'COMPLETE',
        batchId: msg.batchId,
        cancelled: result.cancelled,
        populationState: result.populationState,
        rngState: result.rngState,
        bestSurvivalRecordSec: result.bestSurvivalRecordSec,
        bestWaveRecord: result.bestWaveRecord,
      };
      self.postMessage(complete);
    } catch (err) {
      const errorMsg: WorkerOutMessage = {
        type: 'ERROR',
        batchId: msg.batchId,
        error: err instanceof Error ? err.message : 'Unknown worker error',
      };
      self.postMessage(errorMsg);
    }
  }
};
