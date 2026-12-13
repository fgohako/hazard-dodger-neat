import { useRef, useState } from 'react';
import { parseChampionJson, serializeChampionSnapshot } from '../engine/serialization';
import { ChampionSnapshot } from '../engine/types';

interface HallOfFamePanelProps {
  snapshots: ChampionSnapshot[];
  onCaptureManual: () => void;
  onImportSnapshot: (snapshot: ChampionSnapshot) => void;
  onSeedFromSnapshot: (snapshot: ChampionSnapshot) => void;
  onCompareSnapshot: (snapshot: ChampionSnapshot) => void;
}

export function HallOfFamePanel({
  snapshots,
  onCaptureManual,
  onImportSnapshot,
  onSeedFromSnapshot,
  onCompareSnapshot,
}: HallOfFamePanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const handleExport = (snap: ChampionSnapshot) => {
    const json = serializeChampionSnapshot(snap);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hazard-dodger-gen-${snap.generation}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback({ kind: 'ok', text: `Exported Gen ${snap.generation} champion JSON.` });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const res = parseChampionJson(text);
      if (!res.ok) {
        setFeedback({ kind: 'error', text: res.error });
        return;
      }
      onImportSnapshot(res.snapshot);
      setFeedback({
        kind: 'ok',
        text: `Imported "${res.snapshot.label}" (${res.snapshot.hiddenNodes} hidden nodes).`,
      });
    } catch {
      setFeedback({ kind: 'error', text: 'Could not read selected file.' });
    }
  };

  const ordered = [...snapshots].sort((a, b) => b.generation - a.generation || b.createdAt - a.createdAt);

  return (
    <div>
      <div className="preset-row">
        <button type="button" className="btn btn-primary btn-xs" onClick={onCaptureManual}>
          Capture Snapshot
        </button>
        <button
          type="button"
          className="btn btn-xs"
          onClick={() => fileInputRef.current?.click()}
        >
          Import JSON
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          style={{ display: 'none' }}
          onChange={handleFileChange}
        />
      </div>

      {feedback && (
        <div className={`status-banner ${feedback.kind}`}>{feedback.text}</div>
      )}

      {ordered.length === 0 ? (
        <div className="hof-row">
          <div className="hof-stats">
            Milestones capture automatically after Gen 1, wave unlocks, and survival leaps.
          </div>
        </div>
      ) : (
        <div className="hof-list">
          {ordered.map((snap) => (
            <div key={snap.id} className="hof-row">
              <div className="hof-row-top">
                <span className="hof-label">{snap.label}</span>
                <span className="hof-stats">{snap.source}</span>
              </div>
              <div className="hof-stats">
                {snap.survivalSec.toFixed(1)}s | Wave {snap.waveTier} | Fit {snap.fitness.toFixed(1)} | +{snap.hiddenNodes} hidden / {snap.enabledConnections} links
              </div>
              <div className="hof-actions">
                <button
                  type="button"
                  className="btn btn-xs btn-primary"
                  onClick={() => onCompareSnapshot(snap)}
                >
                  Compare
                </button>
                <button
                  type="button"
                  className="btn btn-xs"
                  onClick={() => handleExport(snap)}
                >
                  Export JSON
                </button>
                <button
                  type="button"
                  className="btn btn-xs"
                  onClick={() => {
                    onSeedFromSnapshot(snap);
                    setFeedback({ kind: 'ok', text: `Seeded population from Gen ${snap.generation}.` });
                  }}
                >
                  Seed Run
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
