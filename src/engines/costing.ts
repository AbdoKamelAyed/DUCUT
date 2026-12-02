import type {
  CostRecord,
  CutListPart,
  IndustrialPanel,
  OptimizationResult,
  PlywoodProduct,
  ProjectRecord,
} from '../types/domain';
import { calculateEdgeBanding } from './edgeBanding.ts';

export interface MaterialCatalogPriceLookup {
  id: string;
  name: string;
  widthMm: number;
  lengthMm: number;
  thicknessMm: number;
  pricePerSheet: number | null;
}

export function buildCatalogPriceMap(
  plywood: PlywoodProduct[],
  panels: IndustrialPanel[]
): Map<string, MaterialCatalogPriceLookup> {
  const map = new Map<string, MaterialCatalogPriceLookup>();
  for (const p of plywood) {
    map.set(p.id, {
      id: p.id,
      name: p.productName,
      widthMm: p.widthMm,
      lengthMm: p.lengthMm,
      thicknessMm: p.thicknessMm,
      pricePerSheet: p.pricePerSheet,
    });
  }
  for (const pan of panels) {
    map.set(pan.id, {
      id: pan.id,
      name: pan.productName,
      widthMm: pan.widthMm,
      lengthMm: pan.lengthMm,
      thicknessMm: pan.thicknessMm,
      pricePerSheet: pan.pricePerSheet,
    });
  }
  return map;
}

export function calculateProjectCost(params: {
  project: ProjectRecord;
  parts: CutListPart[];
  catalogMap: Map<string, MaterialCatalogPriceLookup>;
  pricingModel: 'per-sheet' | 'per-area' | 'per-volume';
  optimization?: OptimizationResult | null;
}): CostRecord {
  const { project, parts, catalogMap, pricingModel, optimization } = params;
  const warnings: string[] = [];
  const warnedMaterials = new Set<string>();

  let materialCost = 0;
  let totalPartsAreaM2 = 0;

  // Group area & sheets needed by material
  const areaByMaterial = new Map<string, { areaM2: number; volumeM3: number; name: string }>();

  for (const part of parts) {
    const partAreaM2 = ((part.widthMm * part.lengthMm) / 1_000_000) * part.quantity;
    const partVolM3 = partAreaM2 * (part.thicknessMm / 1000);
    totalPartsAreaM2 += partAreaM2;

    const prev = areaByMaterial.get(part.materialId);
    if (prev) {
      prev.areaM2 += partAreaM2;
      prev.volumeM3 += partVolM3;
    } else {
      areaByMaterial.set(part.materialId, {
        areaM2: partAreaM2,
        volumeM3: partVolM3,
        name: part.materialName || part.materialId,
      });
    }
  }

  let estimatedSheetCount = 0;

  for (const [matId, usage] of areaByMaterial.entries()) {
    const catalogItem = catalogMap.get(matId);
    if (!catalogItem) {
      if (!warnedMaterials.has(matId)) {
        warnings.push(`Material "${usage.name}" (${matId}) was not found in Plywood/Panel catalog; price unavailable.`);
        warnedMaterials.add(matId);
      }
      continue;
    }

    if (
      catalogItem.pricePerSheet === null ||
      catalogItem.pricePerSheet === undefined ||
      !Number.isFinite(catalogItem.pricePerSheet)
    ) {
      if (!warnedMaterials.has(matId)) {
        warnings.push(`Missing unit sheet price for "${catalogItem.name}". Cost cannot be treated as $0 without verification.`);
        warnedMaterials.add(matId);
      }
      continue;
    }

    const sheetAreaM2 = (catalogItem.widthMm * catalogItem.lengthMm) / 1_000_000;
    const sheetVolM3 = sheetAreaM2 * (catalogItem.thicknessMm / 1000);
    const pricePerM2 = sheetAreaM2 > 0 ? catalogItem.pricePerSheet / sheetAreaM2 : 0;
    const pricePerM3 = sheetVolM3 > 0 ? catalogItem.pricePerSheet / sheetVolM3 : 0;

    const sheetsFromOpt =
      optimization && optimization.projectId === project.id
        ? Math.max(
            1,
            optimization.layouts.filter((l) =>
              l.placedParts.some((pp) => pp.materialId === matId)
            ).length
          )
        : Math.max(1, Math.ceil(usage.areaM2 / Math.max(0.1, sheetAreaM2)));

    estimatedSheetCount += sheetsFromOpt;

    if (pricingModel === 'per-sheet') {
      materialCost += sheetsFromOpt * catalogItem.pricePerSheet;
    } else if (pricingModel === 'per-area') {
      materialCost += usage.areaM2 * pricePerM2;
    } else {
      materialCost += usage.volumeM3 * pricePerM3;
    }
  }

  const edgeResult = calculateEdgeBanding(parts, project.edgeWastePct);
  if (edgeResult.hasMissingPrices) {
    for (const item of edgeResult.missingPriceItems) {
      warnings.push(`Missing edge-banding price per metre for ${item}.`);
    }
  }

  const wasteAllowanceCost =
    pricingModel === 'per-sheet'
      ? 0
      : materialCost * (Math.max(0, project.materialWasteAllowancePct) / 100);

  const edgeBandingCost = edgeResult.totalKnownCost;
  const adhesiveCost = totalPartsAreaM2 * Math.max(0, project.adhesiveCostPerSqm || 0);
  const effectiveSheets =
    optimization && optimization.projectId === project.id
      ? optimization.sheetsRequired
      : estimatedSheetCount;
  const processingCost = effectiveSheets * Math.max(0, project.processingCostPerSheet || 0);
  const additionalExpensesCost = (project.additionalExpenses || []).reduce(
    (sum, e) => sum + (Number.isFinite(e.amount) ? e.amount : 0),
    0
  );

  const totalCost =
    materialCost +
    wasteAllowanceCost +
    edgeBandingCost +
    adhesiveCost +
    processingCost +
    additionalExpensesCost;

  return {
    id: `cost_${project.id}_${Date.now()}`,
    projectId: project.id,
    pricingModel,
    materialCost,
    wasteAllowanceCost,
    edgeBandingCost,
    adhesiveCost,
    processingCost,
    additionalExpensesCost,
    totalCost,
    missingPriceWarnings: warnings,
    calculatedAt: new Date().toISOString(),
  };
}
