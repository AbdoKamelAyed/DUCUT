import type { CutListPart, EdgeSide } from '../types/domain';

export type NumberingMode = 'auto' | 'project' | 'material' | 'custom';

export interface PartLabelPayload {
  v: 1;
  projectCode: string;
  partCode: string;
  partName: string;
  dims: string;
  thicknessMm: number;
  material: string;
  color: string;
  grain: string;
  edges: string;
  notes?: string;
}

export function generatePartCode(params: {
  mode: NumberingMode;
  index: number;
  projectCode: string;
  materialCode: string;
  customPrefix?: string;
}): string {
  const seq = String(params.index).padStart(3, '0');
  if (params.mode === 'project') {
    const p = params.projectCode.replace(/[^A-Z0-9-]/gi, '').toUpperCase() || 'PRJ';
    return `${p}-P${seq}`;
  }
  if (params.mode === 'material') {
    const m = params.materialCode.replace(/[^A-Z0-9-]/gi, '').toUpperCase().slice(0, 8) || 'MAT';
    return `${m}-${seq}`;
  }
  if (params.mode === 'custom') {
    const c = (params.customPrefix || 'PART').trim().toUpperCase();
    return `${c}-${seq}`;
  }
  return `PRT-${seq}`;
}

export function formatEdgeSummary(part: CutListPart): string {
  const sides: { side: EdgeSide; short: string }[] = [
    { side: 'north', short: 'N' },
    { side: 'south', short: 'S' },
    { side: 'east', short: 'E' },
    { side: 'west', short: 'W' },
  ];
  const active = sides
    .filter((s) => part.edges[s.side]?.enabled)
    .map((s) => `${s.short}:${part.edges[s.side].thicknessMm}mm`);
  return active.length > 0 ? active.join(' ') : 'No Edge';
}

export function buildQrPayload(projectCode: string, part: CutListPart): string {
  const payload: PartLabelPayload = {
    v: 1,
    projectCode,
    partCode: part.partCode,
    partName: part.partName,
    dims: `${part.lengthMm}x${part.widthMm}`,
    thicknessMm: part.thicknessMm,
    material: part.materialName,
    color: part.color,
    grain: part.grainDirection,
    edges: formatEdgeSummary(part),
    notes: part.notes || undefined,
  };
  return JSON.stringify(payload);
}

export function parseQrPayload(raw: string): PartLabelPayload | null {
  try {
    const parsed = JSON.parse(raw) as Partial<PartLabelPayload>;
    if (parsed && parsed.partCode && parsed.partName && parsed.dims) {
      return parsed as PartLabelPayload;
    }
    return null;
  } catch {
    return null;
  }
}

export function toCode128SafeValue(code: string): string {
  // Code 128 supports ASCII 32..126; strip unsupported glyphs safely
  return (code || 'PART-001').replace(/[^\x20-\x7E]/g, '-').slice(0, 32);
}
