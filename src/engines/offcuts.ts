import type { CutListPart, OffcutItem, OffcutStatus } from '../types/domain';

export interface OffcutMatch {
  partId: string;
  partCode: string;
  partName: string;
  offcutId: string;
  offcutCode: string;
  rotated: boolean;
  wasteAreaMm2: number;
  fitEfficiencyPct: number;
}

export function canPartFitOffcut(
  part: CutListPart,
  offcut: OffcutItem,
  kerfMm = 0,
  respectGrain = true
): { fits: boolean; rotated: boolean; wasteAreaMm2: number } {
  if (offcut.status !== 'available') {
    return { fits: false, rotated: false, wasteAreaMm2: Infinity };
  }
  if (offcut.materialId !== part.materialId) {
    return { fits: false, rotated: false, wasteAreaMm2: Infinity };
  }
  if (Math.abs(offcut.thicknessMm - part.thicknessMm) > 0.01) {
    return { fits: false, rotated: false, wasteAreaMm2: Infinity };
  }

  const reqLen = part.lengthMm + part.cuttingAllowanceMm * 2 + part.machiningAllowanceMm * 2;
  const reqWid = part.widthMm + part.cuttingAllowanceMm * 2 + part.machiningAllowanceMm * 2;

  const fitsNormal = reqLen <= offcut.lengthMm - kerfMm && reqWid <= offcut.widthMm - kerfMm;

  const rotationAllowed =
    part.canRotate && (!respectGrain || part.grainDirection === 'none' || offcut.grainDirection === 'none');
  const fitsRotated =
    rotationAllowed && reqWid <= offcut.lengthMm - kerfMm && reqLen <= offcut.widthMm - kerfMm;

  if (!fitsNormal && !fitsRotated) {
    return { fits: false, rotated: false, wasteAreaMm2: Infinity };
  }

  const offcutArea = offcut.widthMm * offcut.lengthMm;
  const partArea = reqLen * reqWid;
  const wasteAreaMm2 = Math.max(0, offcutArea - partArea);

  return {
    fits: true,
    rotated: !fitsNormal && fitsRotated,
    wasteAreaMm2,
  };
}

export function matchPartsToOffcuts(
  parts: CutListPart[],
  offcuts: OffcutItem[],
  kerfMm = 4,
  respectGrain = true
): OffcutMatch[] {
  const matches: OffcutMatch[] = [];
  const usedOffcutIds = new Set<string>();

  for (const part of parts) {
    let bestMatch: OffcutMatch | null = null;

    for (const offcut of offcuts) {
      if (usedOffcutIds.has(offcut.id)) continue;
      const check = canPartFitOffcut(part, offcut, kerfMm, respectGrain);
      if (!check.fits) continue;

      const offcutArea = offcut.widthMm * offcut.lengthMm;
      const partArea = part.widthMm * part.lengthMm;
      const fitEfficiencyPct = offcutArea > 0 ? (partArea / offcutArea) * 100 : 0;

      if (!bestMatch || check.wasteAreaMm2 < bestMatch.wasteAreaMm2) {
        bestMatch = {
          partId: part.id,
          partCode: part.partCode,
          partName: part.partName,
          offcutId: offcut.id,
          offcutCode: offcut.offcutCode,
          rotated: check.rotated,
          wasteAreaMm2: check.wasteAreaMm2,
          fitEfficiencyPct,
        };
      }
    }

    if (bestMatch) {
      usedOffcutIds.add(bestMatch.offcutId);
      matches.push(bestMatch);
    }
  }

  return matches;
}

export function transitionOffcutStatus(
  offcut: OffcutItem,
  nextStatus: OffcutStatus,
  note: string,
  projectId?: string
): OffcutItem {
  const entry = {
    date: new Date().toISOString(),
    action: `Status changed: ${offcut.status} -> ${nextStatus}`,
    projectId,
    note,
  };
  return {
    ...offcut,
    status: nextStatus,
    history: [entry, ...offcut.history],
  };
}
