import { GenomeData, NodeGene } from '../neat/types';

interface NodePos {
  x: number;
  y: number;
  node: NodeGene;
}

const INPUT_GROUP_LABELS = [
  { label: 'Rays (8)', start: 0, end: 7 },
  { label: 'Close Vel (8)', start: 8, end: 15 },
  { label: 'Walls (4)', start: 16, end: 19 },
  { label: 'Self Vel (2)', start: 20, end: 21 },
];

export function renderBrain(
  ctx: CanvasRenderingContext2D,
  genome: GenomeData | null,
  activations: Map<number, number> | null,
  cssWidth: number,
  cssHeight: number
): void {
  ctx.save();
  ctx.fillStyle = '#0D121D';
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  if (!genome) {
    ctx.fillStyle = '#7B8BA5';
    ctx.font = '500 12px "Space Grotesk", sans-serif';
    ctx.fillText('No active genome', 16, 28);
    ctx.restore();
    return;
  }

  const padLeft = 78;
  const padRight = 68;
  const padY = 18;
  const usableW = Math.max(80, cssWidth - padLeft - padRight);
  const usableH = Math.max(70, cssHeight - padY * 2);

  const inputsAndBias = genome.nodes
    .filter((n) => n.kind === 'input' || n.kind === 'bias')
    .sort((a, b) => a.id - b.id);
  const outputs = genome.nodes
    .filter((n) => n.kind === 'output')
    .sort((a, b) => a.id - b.id);
  const hiddens = genome.nodes
    .filter((n) => n.kind === 'hidden')
    .sort((a, b) => a.layer - b.layer || a.id - b.id);

  const positions = new Map<number, NodePos>();

  // Left column: inputs + bias
  for (let i = 0; i < inputsAndBias.length; i++) {
    const t = inputsAndBias.length > 1 ? i / (inputsAndBias.length - 1) : 0.5;
    positions.set(inputsAndBias[i].id, {
      x: padLeft,
      y: padY + t * usableH,
      node: inputsAndBias[i],
    });
  }

  // Right column: Thrust X, Thrust Y
  for (let i = 0; i < outputs.length; i++) {
    const t = outputs.length > 1 ? (i + 1) / (outputs.length + 1) : 0.5;
    positions.set(outputs[i].id, {
      x: padLeft + usableW,
      y: padY + t * usableH,
      node: outputs[i],
    });
  }

  // Middle columns: bucket hidden nodes by layer
  if (hiddens.length > 0) {
    const buckets = new Map<number, NodeGene[]>();
    for (const h of hiddens) {
      const clampedLayer = Math.max(0.15, Math.min(0.85, h.layer));
      const key = Math.round(clampedLayer * 8);
      const arr = buckets.get(key) ?? [];
      arr.push(h);
      buckets.set(key, arr);
    }

    for (const [key, list] of buckets.entries()) {
      const lx = padLeft + (key / 8) * usableW;
      for (let i = 0; i < list.length; i++) {
        const ty = (i + 1) / (list.length + 1);
        positions.set(list[i].id, {
          x: lx,
          y: padY + ty * usableH,
          node: list[i],
        });
      }
    }
  }

  // Draw enabled connections
  for (let i = 0; i < genome.connections.length; i++) {
    const c = genome.connections[i];
    if (!c.enabled) continue;
    const from = positions.get(c.inNode);
    const to = positions.get(c.outNode);
    if (!from || !to) continue;

    const inAct = Math.abs(activations?.get(c.inNode) ?? 0.35);
    const strength = Math.min(1, (Math.abs(c.weight) / 2.2) * (0.35 + inAct * 0.65));
    const alpha = 0.14 + strength * 0.72;

    ctx.strokeStyle =
      c.weight >= 0
        ? `rgba(52, 211, 153, ${alpha.toFixed(3)})`
        : `rgba(244, 63, 94, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 0.8 + Math.min(2.6, Math.abs(c.weight) * 0.85);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  }

  // Draw nodes
  for (const pos of positions.values()) {
    const act = activations?.get(pos.node.id) ?? 0;
    const mag = Math.min(1, Math.abs(act));
    const r = pos.node.kind === 'output' ? 7 : pos.node.kind === 'hidden' ? 5.5 : 3.5;

    ctx.fillStyle =
      act >= 0
        ? `rgba(52, 211, 153, ${(0.25 + mag * 0.75).toFixed(3)})`
        : `rgba(244, 63, 94, ${(0.25 + mag * 0.75).toFixed(3)})`;

    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle =
      pos.node.kind === 'output'
        ? '#38BDF8'
        : pos.node.kind === 'hidden'
          ? '#E8EEF7'
          : '#334155';
    ctx.lineWidth = pos.node.kind === 'input' ? 1 : 1.5;
    ctx.stroke();
  }

  // Input group labels on left edge
  ctx.fillStyle = '#7B8BA5';
  ctx.font = '500 10px "JetBrains Mono", monospace';
  for (const grp of INPUT_GROUP_LABELS) {
    const pStart = positions.get(grp.start);
    const pEnd = positions.get(grp.end);
    if (pStart && pEnd) {
      const midY = (pStart.y + pEnd.y) * 0.5 + 3;
      ctx.fillText(grp.label, 6, midY);
    }
  }

  // Output labels on right edge
  if (outputs[0]) {
    const p0 = positions.get(outputs[0].id);
    if (p0) {
      const val = (activations?.get(outputs[0].id) ?? 0).toFixed(2);
      ctx.fillStyle = '#E8EEF7';
      ctx.fillText(`Tx ${val}`, p0.x + 11, p0.y + 3);
    }
  }
  if (outputs[1]) {
    const p1 = positions.get(outputs[1].id);
    if (p1) {
      const val = (activations?.get(outputs[1].id) ?? 0).toFixed(2);
      ctx.fillStyle = '#E8EEF7';
      ctx.fillText(`Ty ${val}`, p1.x + 11, p1.y + 3);
    }
  }

  ctx.restore();
}
