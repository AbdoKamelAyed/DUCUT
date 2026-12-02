export interface ComputedColumnSpec {
  header: string;
  widthMm: number;
  align: 'left' | 'right';
}

export function isNumericColumnValue(value: string | number | null | undefined): boolean {
  if (typeof value === 'number') return Number.isFinite(value);
  const str = String(value ?? '').trim();
  if (!str) return false;
  if (/^-?\d+(\.\d+)?(\s*(mm|cm|m|m²|m³|kg|kg\/m³|%|pcs|N))?$/i.test(str)) {
    return true;
  }
  if (/^[A-Z]{3}\s+-?\d+(\.\d+)?$/i.test(str)) {
    return true;
  }
  return false;
}

export function computeProportionalColWidths(
  headers: string[],
  rows: (string | number | null | undefined)[][],
  availableWidthMm: number
): ComputedColumnSpec[] {
  const colCount = Math.max(1, headers.length);
  const minColMm = Math.min(20, availableWidthMm / colCount);

  const rawWeights = headers.map((h, ci) => {
    let maxLen = String(h).length;
    let numericHits = 0;
    let nonEmptyHits = 0;
    const sampleRows = rows.slice(0, 60);
    for (const r of sampleRows) {
      const val = r[ci];
      const text = String(val ?? '').trim();
      if (text) {
        nonEmptyHits += 1;
        if (isNumericColumnValue(val)) numericHits += 1;
        if (text.length > maxLen) maxLen = text.length;
      }
    }
    const clampedWeight = Math.max(6, Math.min(34, maxLen));
    const align: 'left' | 'right' =
      nonEmptyHits > 0 && numericHits / nonEmptyHits >= 0.75 ? 'right' : 'left';
    return { header: h, weight: clampedWeight, align };
  });

  const totalWeight = rawWeights.reduce((s, c) => s + c.weight, 0) || colCount;
  const rawWidths = rawWeights.map((c) => Math.max(minColMm, (c.weight / totalWeight) * availableWidthMm));
  const rawSum = rawWidths.reduce((s, w) => s + w, 0) || availableWidthMm;
  const scale = availableWidthMm / rawSum;

  return rawWeights.map((c, i) => ({
    header: c.header,
    widthMm: Number((rawWidths[i] * scale).toFixed(2)),
    align: c.align,
  }));
}

export interface GridPlacement {
  index: number;
  page: number;
  col: number;
  row: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export function planStickerSheetGrid(params: {
  count: number;
  columns: number;
  rowsPerPage: number;
  marginX: number;
  marginY: number;
  gapX: number;
  gapY: number;
  cellWidth: number;
  cellHeight: number;
}): GridPlacement[] {
  const {
    count,
    columns,
    rowsPerPage,
    marginX,
    marginY,
    gapX,
    gapY,
    cellWidth,
    cellHeight,
  } = params;
  const perPage = Math.max(1, columns * rowsPerPage);
  const placements: GridPlacement[] = [];
  for (let i = 0; i < count; i += 1) {
    const page = Math.floor(i / perPage);
    const indexInPage = i % perPage;
    const col = indexInPage % columns;
    const row = Math.floor(indexInPage / columns);
    placements.push({
      index: i,
      page,
      col,
      row,
      x: marginX + col * (cellWidth + gapX),
      y: marginY + row * (cellHeight + gapY),
      width: cellWidth,
      height: cellHeight,
    });
  }
  return placements;
}
