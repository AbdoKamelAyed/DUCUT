import { describe, expect, it } from 'vitest';
import { SEED_CUT_LIST_PARTS, SEED_OFFCUTS } from '../data/seedData';
import {
  compareOptimizationAlgorithms,
  runCuttingOptimization,
  validateLayoutNoOverlaps,
} from './cuttingOptimization';
import type { CutListPart, OffcutItem, OptimizationInput } from '../types/domain';

const kitchenOakParts = SEED_CUT_LIST_PARTS.filter(
  (p: CutListPart) => p.projectId === 'prj_exec_kitchen'
);

const BASE_BENCHMARK_INPUT: Omit<OptimizationInput, 'algorithm'> = {
  projectId: 'prj_exec_kitchen',
  sheetWidthMm: 2070,
  sheetLengthMm: 2800,
  kerfMm: 4,
  margins: { top: 10, right: 10, bottom: 10, left: 10 },
  allowRotation: true,
  respectGrain: true,
  useOffcutsFirst: true,
  minOffcutWidthMm: 250,
  minOffcutLengthMm: 400,
  defectZones: [],
  parts: kitchenOakParts,
  availableOffcuts: SEED_OFFCUTS.filter((o: OffcutItem) => o.materialId === 'pan_mfc_oak_18'),
};

describe('2D Sheet Cutting Optimization Engine & Benchmarks', () => {
  it('runs MaxRects, Guillotine, and FFD benchmark comparison with zero overlaps', () => {
    const results = compareOptimizationAlgorithms(BASE_BENCHMARK_INPUT);
    expect(results).toHaveLength(4);

    for (const res of results) {
      expect(res.impossibleParts).toHaveLength(0);
      expect(res.sheetsRequired).toBeGreaterThanOrEqual(2);
      expect(res.efficiencyPct).toBeGreaterThan(40);
      expect(res.efficiencyPct + res.wastePct).toBeCloseTo(100, 4);

      for (const layout of res.layouts) {
        const validation = validateLayoutNoOverlaps(layout);
        expect(validation.valid, validation.reason).toBe(true);
      }
    }
  });

  it('enforces grain direction lock so grained parts never rotate', () => {
    const grainedPart: CutListPart = {
      ...kitchenOakParts[0],
      id: 'grain_lock_test',
      widthMm: 600,
      lengthMm: 2100, // Only fits without rotation if sheetLength >= 2120; must NOT rotate onto narrow side
      quantity: 2,
      grainDirection: 'length',
      canRotate: false,
    };

    const res = runCuttingOptimization({
      ...BASE_BENCHMARK_INPUT,
      algorithm: 'maxrects-bssf',
      useOffcutsFirst: false,
      parts: [grainedPart],
    });

    expect(res.impossibleParts).toHaveLength(0);
    for (const layout of res.layouts) {
      for (const placed of layout.placedParts) {
        expect(placed.rotated).toBe(false);
        expect(placed.width).toBe(2100);
        expect(placed.height).toBe(600);
      }
    }
  });

  it('reuses eligible offcuts before opening new full sheets', () => {
    const smallPart: CutListPart = {
      ...kitchenOakParts[4], // 790 x 140mm
      quantity: 3,
    };
    const res = runCuttingOptimization({
      ...BASE_BENCHMARK_INPUT,
      algorithm: 'maxrects-bssf',
      useOffcutsFirst: true,
      parts: [smallPart],
    });

    expect(res.offcutsUsedCount).toBe(1);
    expect(res.newSheetsCount).toBe(0);
    expect(res.layouts[0].sourceType).toBe('offcut');
  });

  it('avoids defect zones and reports impossible oversized parts', () => {
    const oversized: CutListPart = {
      ...kitchenOakParts[0],
      id: 'oversized_part',
      partCode: 'BIG-01',
      partName: 'Oversized Countertop',
      lengthMm: 3500,
      widthMm: 900,
      quantity: 1,
    };

    const res = runCuttingOptimization({
      ...BASE_BENCHMARK_INPUT,
      algorithm: 'maxrects-bssf',
      useOffcutsFirst: false,
      defectZones: [
        { id: 'def1', sheetIndex: 0, x: 10, y: 10, width: 400, height: 400 },
      ],
      parts: [kitchenOakParts[1], oversized],
    });

    expect(res.impossibleParts).toHaveLength(1);
    expect(res.impossibleParts[0].partCode).toContain('BIG-01');
    for (const layout of res.layouts) {
      expect(validateLayoutNoOverlaps(layout).valid).toBe(true);
    }
  });
});
