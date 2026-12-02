import type { CutListPart, EdgeSide } from '../types/domain';
import { assertNonNegativeFinite, assertPositiveFinite } from './units.ts';

export interface EdgeBandingGroupSummary {
  key: string;
  material: string;
  thicknessMm: number;
  color: string;
  productCode: string;
  netLengthMeters: number;
  wasteLengthMeters: number;
  totalRequiredMeters: number;
  pricePerMeter: number | null;
  estimatedCost: number | null;
  rollsNeeded100m: number;
}

export interface EdgeBandingCalculationResult {
  netLengthMeters: number;
  wastePct: number;
  totalRequiredMeters: number;
  totalKnownCost: number;
  hasMissingPrices: boolean;
  missingPriceItems: string[];
  groups: EdgeBandingGroupSummary[];
  byMaterial: Record<string, number>;
  byThickness: Record<string, number>;
  byColor: Record<string, number>;
}

const EDGE_SIDES: EdgeSide[] = ['north', 'south', 'east', 'west'];

export function calculateEdgeBanding(
  parts: CutListPart[],
  wastePct = 10
): EdgeBandingCalculationResult {
  assertNonNegativeFinite(wastePct, 'Edge-banding waste percentage');

  const groupMap = new Map<
    string,
    {
      material: string;
      thicknessMm: number;
      color: string;
      productCode: string;
      netMm: number;
      pricePerMeter: number | null;
    }
  >();

  for (const part of parts) {
    assertPositiveFinite(part.widthMm, `Part "${part.partName}" width`);
    assertPositiveFinite(part.lengthMm, `Part "${part.partName}" length`);
    assertPositiveFinite(part.quantity, `Part "${part.partName}" quantity`);

    for (const side of EDGE_SIDES) {
      const edge = part.edges[side];
      if (!edge || !edge.enabled) continue;

      // North & South run along the part length; East & West run along the part width
      const sideLengthMm =
        side === 'north' || side === 'south' ? part.lengthMm : part.widthMm;
      const runMm = sideLengthMm * part.quantity;

      const mat = edge.material.trim() || 'PVC';
      const thk = edge.thicknessMm > 0 ? edge.thicknessMm : 1;
      const color = edge.color.trim() || 'Matching';
      const code = edge.productCode.trim() || 'EB-STD';
      const key = `${mat}::${thk}::${color}::${code}`;

      const existing = groupMap.get(key);
      if (existing) {
        existing.netMm += runMm;
        if (existing.pricePerMeter === null && edge.pricePerMeter !== null) {
          existing.pricePerMeter = edge.pricePerMeter;
        }
      } else {
        groupMap.set(key, {
          material: mat,
          thicknessMm: thk,
          color,
          productCode: code,
          netMm: runMm,
          pricePerMeter:
            edge.pricePerMeter !== null &&
            edge.pricePerMeter !== undefined &&
            Number.isFinite(edge.pricePerMeter)
              ? edge.pricePerMeter
              : null,
        });
      }
    }
  }

  let netLengthMeters = 0;
  let totalRequiredMeters = 0;
  let totalKnownCost = 0;
  const missingPriceItems: string[] = [];
  const byMaterial: Record<string, number> = {};
  const byThickness: Record<string, number> = {};
  const byColor: Record<string, number> = {};
  const groups: EdgeBandingGroupSummary[] = [];

  for (const [key, item] of groupMap.entries()) {
    const netM = item.netMm / 1000;
    const wasteM = netM * (wastePct / 100);
    const totalM = netM + wasteM;

    netLengthMeters += netM;
    totalRequiredMeters += totalM;

    byMaterial[item.material] = (byMaterial[item.material] ?? 0) + totalM;
    const thkKey = `${item.thicknessMm} mm`;
    byThickness[thkKey] = (byThickness[thkKey] ?? 0) + totalM;
    byColor[item.color] = (byColor[item.color] ?? 0) + totalM;

    let estCost: number | null = null;
    if (item.pricePerMeter === null) {
      missingPriceItems.push(`${item.material} ${item.thicknessMm}mm (${item.color} / ${item.productCode})`);
    } else {
      estCost = totalM * item.pricePerMeter;
      totalKnownCost += estCost;
    }

    groups.push({
      key,
      material: item.material,
      thicknessMm: item.thicknessMm,
      color: item.color,
      productCode: item.productCode,
      netLengthMeters: netM,
      wasteLengthMeters: wasteM,
      totalRequiredMeters: totalM,
      pricePerMeter: item.pricePerMeter,
      estimatedCost: estCost,
      rollsNeeded100m: Math.ceil(totalM / 100),
    });
  }

  return {
    netLengthMeters,
    wastePct,
    totalRequiredMeters,
    totalKnownCost,
    hasMissingPrices: missingPriceItems.length > 0,
    missingPriceItems,
    groups,
    byMaterial,
    byThickness,
    byColor,
  };
}
