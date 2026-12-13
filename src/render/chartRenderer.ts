import { ChampionSnapshot, GenerationStats } from '../engine/types';

export type ChartMetricMode = 'fitness' | 'survival';

export function renderTelemetryChart(
  ctx: CanvasRenderingContext2D,
  history: readonly GenerationStats[],
  snapshots: readonly ChampionSnapshot[],
  mode: ChartMetricMode,
  cssWidth: number,
  cssHeight: number
): void {
  ctx.save();
  ctx.fillStyle = '#0D121D';
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  const padL = 44;
  const padR = 14;
  const padT = 16;
  const padB = 24;
  const w = Math.max(40, cssWidth - padL - padR);
  const h = Math.max(40, cssHeight - padT - padB);

  // Horizontal grid lines
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.7)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= 3; i++) {
    const y = padT + (i / 3) * h;
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + w, y);
  }
  ctx.stroke();

  if (history.length === 0) {
    ctx.fillStyle = '#7B8BA5';
    ctx.font = '500 12px "Space Grotesk", sans-serif';
    ctx.fillText('Waiting for Generation 1 completion...', padL + 8, padT + h * 0.5);
    ctx.restore();
    return;
  }

  const bestValues = history.map((g) => (mode === 'fitness' ? g.bestFitness : g.bestSurvivalSec));
  const avgValues = history.map((g) => (mode === 'fitness' ? g.averageFitness : g.averageSurvivalSec));
  const rawMax = Math.max(1, ...bestValues);
  const yMax = rawMax * 1.12;

  // Y-axis ticks
  ctx.fillStyle = '#7B8BA5';
  ctx.font = '500 10px "JetBrains Mono", monospace';
  ctx.fillText(mode === 'fitness' ? yMax.toFixed(0) : `${yMax.toFixed(1)}s`, 4, padT + 4);
  ctx.fillText(mode === 'fitness' ? (yMax * 0.5).toFixed(0) : `${(yMax * 0.5).toFixed(1)}s`, 4, padT + h * 0.5 + 3);
  ctx.fillText('0', 4, padT + h + 3);

  const xForIdx = (idx: number) =>
    history.length === 1 ? padL + w * 0.5 : padL + (idx / (history.length - 1)) * w;
  const yForVal = (v: number) => padT + h - Math.min(1, Math.max(0, v / yMax)) * h;

  // Average curve
  ctx.strokeStyle = 'rgba(123, 139, 165, 0.85)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < avgValues.length; i++) {
    const x = xForIdx(i);
    const y = yForVal(avgValues[i]);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Best curve
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < bestValues.length; i++) {
    const x = xForIdx(i);
    const y = yForVal(bestValues[i]);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Snapshot markers
  const snapGens = new Set(snapshots.map((s) => s.generation));
  for (let i = 0; i < history.length; i++) {
    if (!snapGens.has(history[i].generation)) continue;
    const x = xForIdx(i);
    const y = yForVal(bestValues[i]);
    ctx.fillStyle = '#FBBF24';
    ctx.beginPath();
    ctx.arc(x, y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // X-axis endpoints
  ctx.fillStyle = '#7B8BA5';
  ctx.fillText(`Gen ${history[0].generation}`, padL, padT + h + 16);
  const lastLabel = `Gen ${history[history.length - 1].generation}`;
  ctx.fillText(lastLabel, padL + w - lastLabel.length * 6, padT + h + 16);

  ctx.restore();
}
