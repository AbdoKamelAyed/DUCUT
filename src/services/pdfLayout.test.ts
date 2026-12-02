import { describe, expect, it } from 'vitest';
import {
  computeProportionalColWidths,
  isNumericColumnValue,
  planStickerSheetGrid,
} from './pdfLayout';

describe('PDF Layout & Sticker Grid Geometry', () => {
  it('computes proportional column widths summing cleanly to available table width', () => {
    const specs = computeProportionalColWidths(
      ['Code', 'Part Name', 'Qty', 'Total'],
      [
        ['PRJ-P001', 'Modular Pantry Tall Cabinet Side Panel', 4, 'USD 142.50'],
        ['PRJ-P002', 'Shelf', 8, 'USD 84.00'],
      ],
      269
    );

    expect(specs.length).toBe(4);
    const total = specs.reduce((s, c) => s + c.widthMm, 0);
    expect(Math.abs(total - 269)).toBeLessThan(0.5);
    expect(specs[1].widthMm).toBeGreaterThan(specs[2].widthMm);
    expect(specs[2].align).toBe('right');
    expect(specs[3].align).toBe('right');
    expect(specs[1].align).toBe('left');
  });

  it('detects numeric and unit-qualified values accurately', () => {
    expect(isNumericColumnValue(42)).toBe(true);
    expect(isNumericColumnValue('18.5 m²')).toBe(true);
    expect(isNumericColumnValue('USD 505.21')).toBe(true);
    expect(isNumericColumnValue('Birch Plywood 18mm')).toBe(false);
  });

  it('paginates sticker grid coordinates accurately across multi-page A4 sheets', () => {
    const grid = planStickerSheetGrid({
      count: 10,
      columns: 2,
      rowsPerPage: 4,
      marginX: 12,
      marginY: 28,
      gapX: 8,
      gapY: 8,
      cellWidth: 89,
      cellHeight: 56,
    });
    expect(grid.length).toBe(10);
    expect(grid[0].page).toBe(0);
    expect(grid[7].page).toBe(0);
    expect(grid[8].page).toBe(1);
    expect(grid[8].x).toBe(12);
    expect(grid[8].y).toBe(28);
    expect(grid[1].x).toBe(12 + 89 + 8);
  });
});
