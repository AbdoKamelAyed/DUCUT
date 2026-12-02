import type { LayeredMaterialTemplate, MaterialLayer } from '../types/domain';
import { assertNonNegativeFinite, assertPositiveFinite } from './units';

export interface LayerContribution {
  layerId: string;
  position: number;
  name: string;
  materialType: string;
  materialThicknessMm: number;
  adhesiveThicknessMm: number;
  effectiveThicknessMm: number;
  thicknessSharePct: number;
  weightPerSqmKg: number;
  costPerSqm: number | null;
}

export interface LayeredMaterialAnalysis {
  totalThicknessMm: number;
  totalMaterialThicknessMm: number;
  totalAdhesiveThicknessMm: number;
  sheetAreaM2: number;
  weightPerSqmKg: number;
  estimatedSheetWeightKg: number;
  costPerSqm: number | null;
  estimatedSheetCost: number | null;
  missingPriceLayers: string[];
  layerBreakdown: LayerContribution[];
  materialConsumptionByType: Record<string, { areaM2PerSheet: number; volumeM3PerSheet: number }>;
}

export function analyzeLayeredMaterial(
  template: Pick<LayeredMaterialTemplate, 'layers' | 'sheetWidthMm' | 'sheetLengthMm'>
): LayeredMaterialAnalysis {
  if (!template.layers || template.layers.length === 0) {
    throw new Error('At least one material layer is required.');
  }
  assertPositiveFinite(template.sheetWidthMm, 'Sheet width');
  assertPositiveFinite(template.sheetLengthMm, 'Sheet length');

  const sortedLayers: MaterialLayer[] = [...template.layers].sort(
    (a, b) => a.position - b.position
  );

  for (const layer of sortedLayers) {
    assertPositiveFinite(layer.thicknessMm, `Layer "${layer.name}" thickness`);
    assertNonNegativeFinite(layer.adhesiveThicknessMm, `Layer "${layer.name}" adhesive thickness`);
    assertNonNegativeFinite(layer.densityKgM3, `Layer "${layer.name}" density`);
  }

  const sheetAreaM2 = (template.sheetWidthMm / 1000) * (template.sheetLengthMm / 1000);
  let totalMaterialThicknessMm = 0;
  let totalAdhesiveThicknessMm = 0;

  for (const l of sortedLayers) {
    totalMaterialThicknessMm += l.thicknessMm;
    totalAdhesiveThicknessMm += l.adhesiveThicknessMm;
  }

  const totalThicknessMm = totalMaterialThicknessMm + totalAdhesiveThicknessMm;
  let weightPerSqmKg = 0;
  let knownCostPerSqm = 0;
  const missingPriceLayers: string[] = [];
  const materialConsumptionByType: Record<
    string,
    { areaM2PerSheet: number; volumeM3PerSheet: number }
  > = {};

  const layerBreakdown: LayerContribution[] = sortedLayers.map((l) => {
    const effectiveThicknessMm = l.thicknessMm + l.adhesiveThicknessMm;
    // Adhesive assumed ~1150 kg/m3 when present
    const layerWeightSqm =
      (l.thicknessMm / 1000) * l.densityKgM3 + (l.adhesiveThicknessMm / 1000) * 1150;
    weightPerSqmKg += layerWeightSqm;

    if (l.costPerSqm === null || l.costPerSqm === undefined || !Number.isFinite(l.costPerSqm)) {
      missingPriceLayers.push(l.name);
    } else {
      knownCostPerSqm += l.costPerSqm;
    }

    const typeKey = l.materialType || 'Other';
    if (!materialConsumptionByType[typeKey]) {
      materialConsumptionByType[typeKey] = { areaM2PerSheet: 0, volumeM3PerSheet: 0 };
    }
    materialConsumptionByType[typeKey].areaM2PerSheet += sheetAreaM2;
    materialConsumptionByType[typeKey].volumeM3PerSheet += sheetAreaM2 * (l.thicknessMm / 1000);

    return {
      layerId: l.id,
      position: l.position,
      name: l.name,
      materialType: l.materialType,
      materialThicknessMm: l.thicknessMm,
      adhesiveThicknessMm: l.adhesiveThicknessMm,
      effectiveThicknessMm,
      thicknessSharePct: totalThicknessMm > 0 ? (effectiveThicknessMm / totalThicknessMm) * 100 : 0,
      weightPerSqmKg: layerWeightSqm,
      costPerSqm: l.costPerSqm,
    };
  });

  const costPerSqm = missingPriceLayers.length === sortedLayers.length ? null : knownCostPerSqm;

  return {
    totalThicknessMm,
    totalMaterialThicknessMm,
    totalAdhesiveThicknessMm,
    sheetAreaM2,
    weightPerSqmKg,
    estimatedSheetWeightKg: weightPerSqmKg * sheetAreaM2,
    costPerSqm,
    estimatedSheetCost: costPerSqm !== null ? costPerSqm * sheetAreaM2 : null,
    missingPriceLayers,
    layerBreakdown,
    materialConsumptionByType,
  };
}
