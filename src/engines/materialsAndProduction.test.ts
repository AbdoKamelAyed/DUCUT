import { describe, expect, it } from 'vitest';
import {
  SEED_CUT_LIST_PARTS,
  SEED_INDUSTRIAL_PANELS,
  SEED_LAYERED_TEMPLATES,
  SEED_OFFCUTS,
  SEED_PLYWOOD,
  SEED_PROJECTS,
} from '../data/seedData';
import type { CutListPart } from '../types/domain';
import { buildCatalogPriceMap, calculateProjectCost } from './costing';
import { calculateEdgeBanding } from './edgeBanding';
import { analyzeLayeredMaterial } from './layeredMaterials';
import { matchPartsToOffcuts, transitionOffcutStatus } from './offcuts';
import { buildQrPayload, generatePartCode, parseQrPayload, toCode128SafeValue } from './partIdentification';
import { buildXlsxWorkbook, parseCsv, parseXlsxFirstSheet, serializeCsv } from './xlsx';

describe('Layered Materials, Edge-Banding, Costing, Offcuts, ID & XLSX Engines', () => {
  it('computes 5-layer composite thickness, weight, and cost accurately', () => {
    const analysis = analyzeLayeredMaterial(SEED_LAYERED_TEMPLATES[0]);
    // Thickness: 0.8+0.12 + 0.15 + 18 + 0.25+0.12 + 0.6 = 20.04mm
    expect(analysis.totalThicknessMm).toBeCloseTo(20.04, 2);
    expect(analysis.layerBreakdown).toHaveLength(5);
    expect(analysis.estimatedSheetWeightKg).toBeGreaterThan(35);
    expect(analysis.estimatedSheetCost).toBeGreaterThan(90);
  });

  it('calculates 4-edge banding totals, waste allowance, and roll count', () => {
    const kitchenParts = SEED_CUT_LIST_PARTS.filter((p: CutListPart) => p.projectId === 'prj_exec_kitchen');
    const eb = calculateEdgeBanding(kitchenParts, 10);
    expect(eb.netLengthMeters).toBeGreaterThan(40);
    expect(eb.totalRequiredMeters).toBeCloseTo(eb.netLengthMeters * 1.1, 4);
    expect(eb.groups.length).toBeGreaterThanOrEqual(2);
    expect(eb.hasMissingPrices).toBe(false);
  });

  it('surfaces explicit missing-price warnings instead of silent zero cost', () => {
    const unpricedPart = {
      ...SEED_CUT_LIST_PARTS[0],
      materialId: 'non_existent_material',
      materialName: 'Custom Exotic Veneer',
      edges: {
        ...SEED_CUT_LIST_PARTS[0].edges,
        north: {
          enabled: true,
          thicknessMm: 2,
          material: 'ABS',
          color: 'Gold',
          productCode: 'ABS-GLD',
          pricePerMeter: null,
        },
      },
    };
    const cost = calculateProjectCost({
      project: SEED_PROJECTS[0],
      parts: [unpricedPart],
      catalogMap: buildCatalogPriceMap(SEED_PLYWOOD, SEED_INDUSTRIAL_PANELS),
      pricingModel: 'per-sheet',
    });
    expect(cost.missingPriceWarnings.length).toBeGreaterThanOrEqual(2);
  });

  it('matches cut-list parts to eligible offcuts and tracks history', () => {
    const kitchenParts = SEED_CUT_LIST_PARTS.filter((p) => p.projectId === 'prj_exec_kitchen');
    const matches = matchPartsToOffcuts(kitchenParts, SEED_OFFCUTS, 4, true);
    expect(matches.length).toBeGreaterThanOrEqual(1);

    const reserved = transitionOffcutStatus(SEED_OFFCUTS[0], 'reserved', 'Assigned to job', 'prj_exec_kitchen');
    expect(reserved.status).toBe('reserved');
    expect(reserved.history[0].action).toContain('available -> reserved');
  });

  it('generates and decodes part codes, QR payloads, and Code128 strings', () => {
    const code = generatePartCode({
      mode: 'project',
      index: 7,
      projectCode: 'PRJ-2026',
      materialCode: 'MDF',
    });
    expect(code).toBe('PRJ-2026-P007');
    const payload = buildQrPayload('PRJ-2026', SEED_CUT_LIST_PARTS[0]);
    const decoded = parseQrPayload(payload);
    expect(decoded?.partCode).toBe(SEED_CUT_LIST_PARTS[0].partCode);
    expect(toCode128SafeValue('ABC-123')).toBe('ABC-123');
  });

  it('round-trips XLSX and CSV workbooks cleanly', () => {
    const rows = [
      ['PartCode', 'PartName', 'Length', 'Width', 'Qty'],
      ['P-01', 'Side, "Left"', '2100', '580', '4'],
    ];
    const csv = serializeCsv(rows);
    const parsedCsv = parseCsv(csv);
    expect(parsedCsv[1][1]).toBe('Side, "Left"');

    const xlsxBytes = buildXlsxWorkbook([{ name: 'CutList', rows }]);
    const parsedXlsx = parseXlsxFirstSheet(xlsxBytes);
    expect(parsedXlsx).toHaveLength(2);
    expect(parsedXlsx[1][0]).toBe('P-01');
    expect(parsedXlsx[1][2]).toBe('2100');
  });
});
