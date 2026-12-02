import type {
  CutLine,
  CutListPart,
  DefectZone,
  GrainDirection,
  ImpossiblePart,
  OffcutItem,
  OptimizationAlgorithm,
  OptimizationInput,
  OptimizationResult,
  PlacedPart,
  RemainingRect,
  SheetLayout,
  SheetMargins,
} from '../types/domain';

interface ExpandedPiece {
  instanceId: string;
  partId: string;
  partCode: string;
  partName: string;
  materialId: string;
  width: number; // along sheet X
  height: number; // along sheet Y
  grainDirection: GrainDirection;
  canRotate: boolean;
  color: string;
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function rectsOverlap(a: Rect, b: Rect, tolerance = 0.001): boolean {
  return (
    a.x < b.x + b.width - tolerance &&
    a.x + a.width > b.x + tolerance &&
    a.y < b.y + b.height - tolerance &&
    a.y + a.height > b.y + tolerance
  );
}

export function expandPartsForOptimization(parts: CutListPart[]): ExpandedPiece[] {
  const expanded: ExpandedPiece[] = [];
  for (const part of parts) {
    const allowance = (part.cuttingAllowanceMm || 0) * 2 + (part.machiningAllowanceMm || 0) * 2;
    const effLen = part.lengthMm + allowance;
    const effWid = part.widthMm + allowance;
    for (let i = 1; i <= part.quantity; i++) {
      expanded.push({
        instanceId: `${part.id}#${i}`,
        partId: part.id,
        partCode: `${part.partCode}-${i}`,
        partName: part.partName,
        materialId: part.materialId,
        width: effLen, // Length maps along X-axis of sheet by default
        height: effWid,
        grainDirection: part.grainDirection,
        canRotate: part.canRotate,
        color: part.color || '#D97706',
      });
    }
  }
  return expanded;
}

function isRotationAllowed(piece: ExpandedPiece, input: OptimizationInput): boolean {
  if (!input.allowRotation || !piece.canRotate) return false;
  if (input.respectGrain && piece.grainDirection !== 'none') return false;
  return true;
}

function canPlaceOnSheet(
  piece: ExpandedPiece,
  x: number,
  y: number,
  w: number,
  h: number,
  sheetW: number,
  sheetL: number,
  margins: SheetMargins,
  placed: PlacedPart[],
  defects: DefectZone[],
  kerfMm: number
): boolean {
  if (x < margins.left - 0.001 || y < margins.top - 0.001) return false;
  if (x + w > sheetL - margins.right + 0.001) return false;
  if (y + h > sheetW - margins.bottom + 0.001) return false;

  const candidateWithKerf: Rect = { x, y, width: w + kerfMm, height: h + kerfMm };
  const candidateExact: Rect = { x, y, width: w, height: h };

  for (const d of defects) {
    if (rectsOverlap(candidateExact, d)) return false;
  }

  for (const p of placed) {
    const pWithKerf: Rect = {
      x: p.x,
      y: p.y,
      width: p.width + kerfMm,
      height: p.height + kerfMm,
    };
    if (rectsOverlap(candidateWithKerf, pWithKerf)) {
      return false;
    }
  }
  return true;
}

class SheetBin {
  public readonly sheetIndex: number;
  public readonly sourceType: 'new-sheet' | 'offcut';
  public readonly sourceId?: string;
  public readonly sourceLabel: string;
  public readonly widthMm: number; // Y-axis height of sheet
  public readonly lengthMm: number; // X-axis width of sheet
  public readonly margins: SheetMargins;
  public readonly kerfMm: number;
  public readonly defectZones: DefectZone[];
  public placedParts: PlacedPart[] = [];
  public freeRects: Rect[] = [];
  public cutSequenceLines: CutLine[] = [];

  constructor(params: {
    sheetIndex: number;
    sourceType: 'new-sheet' | 'offcut';
    sourceId?: string;
    sourceLabel: string;
    widthMm: number;
    lengthMm: number;
    margins: SheetMargins;
    kerfMm: number;
    defectZones: DefectZone[];
  }) {
    this.sheetIndex = params.sheetIndex;
    this.sourceType = params.sourceType;
    this.sourceId = params.sourceId;
    this.sourceLabel = params.sourceLabel;
    this.widthMm = params.widthMm;
    this.lengthMm = params.lengthMm;
    this.margins = params.margins;
    this.kerfMm = params.kerfMm;
    this.defectZones = params.defectZones;

    const usableW = Math.max(0, this.lengthMm - this.margins.left - this.margins.right);
    const usableH = Math.max(0, this.widthMm - this.margins.top - this.margins.bottom);
    this.freeRects = [{ x: this.margins.left, y: this.margins.top, width: usableW, height: usableH }];

    // Subtract defect zones from initial freeRects
    for (const d of this.defectZones) {
      this.splitFreeRectsAround(d);
    }
  }

  private splitFreeRectsAround(used: Rect) {
    const next: Rect[] = [];
    for (const r of this.freeRects) {
      if (!rectsOverlap(r, used, 0.001)) {
        next.push(r);
        continue;
      }
      // Left
      if (used.x > r.x + 0.01) {
        next.push({ x: r.x, y: r.y, width: used.x - r.x, height: r.height });
      }
      // Right
      if (used.x + used.width < r.x + r.width - 0.01) {
        next.push({
          x: used.x + used.width,
          y: r.y,
          width: r.x + r.width - (used.x + used.width),
          height: r.height,
        });
      }
      // Top
      if (used.y > r.y + 0.01) {
        next.push({ x: r.x, y: r.y, width: r.width, height: used.y - r.y });
      }
      // Bottom
      if (used.y + used.height < r.y + r.height - 0.01) {
        next.push({
          x: r.x,
          y: used.y + used.height,
          width: r.width,
          height: r.y + r.height - (used.y + used.height),
        });
      }
    }
    this.freeRects = this.pruneContainedRects(next);
  }

  private pruneContainedRects(rects: Rect[]): Rect[] {
    const pruned: Rect[] = [];
    for (let i = 0; i < rects.length; i++) {
      const a = rects[i];
      if (a.width <= 0.1 || a.height <= 0.1) continue;
      let contained = false;
      for (let j = 0; j < rects.length; j++) {
        if (i === j) continue;
        const b = rects[j];
        if (
          a.x >= b.x - 0.01 &&
          a.y >= b.y - 0.01 &&
          a.x + a.width <= b.x + b.width + 0.01 &&
          a.y + a.height <= b.y + b.height + 0.01
        ) {
          contained = true;
          break;
        }
      }
      if (!contained) pruned.push(a);
    }
    return pruned;
  }

  public tryPlaceMaxRects(
    piece: ExpandedPiece,
    strategy: 'bssf' | 'baf',
    allowRot: boolean
  ): boolean {
    let bestScore1 = Infinity;
    let bestScore2 = Infinity;
    let bestPlacement: { x: number; y: number; w: number; h: number; rotated: boolean } | null = null;

    const orientations: { w: number; h: number; rotated: boolean }[] = [
      { w: piece.width, h: piece.height, rotated: false },
    ];
    if (allowRot && Math.abs(piece.width - piece.height) > 0.01) {
      orientations.push({ w: piece.height, h: piece.width, rotated: true });
    }

    for (const r of this.freeRects) {
      for (const ori of orientations) {
        const effW = ori.w;
        const effH = ori.h;
        if (effW <= r.width + 0.001 && effH <= r.height + 0.001) {
          if (
            !canPlaceOnSheet(
              piece,
              r.x,
              r.y,
              effW,
              effH,
              this.widthMm,
              this.lengthMm,
              this.margins,
              this.placedParts,
              this.defectZones,
              this.kerfMm
            )
          ) {
            continue;
          }

          const leftoverX = r.width - effW;
          const leftoverY = r.height - effH;
          const shortSide = Math.min(leftoverX, leftoverY);
          const longSide = Math.max(leftoverX, leftoverY);
          const areaFit = r.width * r.height - effW * effH;

          const s1 = strategy === 'bssf' ? shortSide : areaFit;
          const s2 = strategy === 'bssf' ? longSide : shortSide;

          if (s1 < bestScore1 || (s1 === bestScore1 && s2 < bestScore2)) {
            bestScore1 = s1;
            bestScore2 = s2;
            bestPlacement = { x: r.x, y: r.y, w: effW, h: effH, rotated: ori.rotated };
          }
        }
      }
    }

    if (!bestPlacement) return false;

    this.placedParts.push({
      instanceId: piece.instanceId,
      partId: piece.partId,
      partCode: piece.partCode,
      partName: piece.partName,
      materialId: piece.materialId,
      x: bestPlacement.x,
      y: bestPlacement.y,
      width: bestPlacement.w,
      height: bestPlacement.h,
      rotated: bestPlacement.rotated,
      grainDirection: piece.grainDirection,
      canRotate: piece.canRotate,
      color: piece.color,
      cutSequence: this.placedParts.length + 1,
    });

    this.splitFreeRectsAround({
      x: bestPlacement.x,
      y: bestPlacement.y,
      width: bestPlacement.w + this.kerfMm,
      height: bestPlacement.h + this.kerfMm,
    });
    return true;
  }

  public tryPlaceGuillotine(piece: ExpandedPiece, allowRot: boolean): boolean {
    // Guillotine split: picks best free rectangle by BAF, splits strictly along X or Y full guillotine line
    let bestIdx = -1;
    let bestAreaDiff = Infinity;
    let bestOri: { w: number; h: number; rotated: boolean } | null = null;

    const orientations: { w: number; h: number; rotated: boolean }[] = [
      { w: piece.width, h: piece.height, rotated: false },
    ];
    if (allowRot && Math.abs(piece.width - piece.height) > 0.01) {
      orientations.push({ w: piece.height, h: piece.width, rotated: true });
    }

    for (let i = 0; i < this.freeRects.length; i++) {
      const r = this.freeRects[i];
      for (const ori of orientations) {
        if (ori.w <= r.width + 0.001 && ori.h <= r.height + 0.001) {
          if (
            !canPlaceOnSheet(
              piece,
              r.x,
              r.y,
              ori.w,
              ori.h,
              this.widthMm,
              this.lengthMm,
              this.margins,
              this.placedParts,
              this.defectZones,
              this.kerfMm
            )
          ) {
            continue;
          }
          const areaDiff = r.width * r.height - ori.w * ori.h;
          if (areaDiff < bestAreaDiff) {
            bestAreaDiff = areaDiff;
            bestIdx = i;
            bestOri = ori;
          }
        }
      }
    }

    if (bestIdx === -1 || !bestOri) return false;
    const target = this.freeRects[bestIdx];
    this.freeRects.splice(bestIdx, 1);

    this.placedParts.push({
      instanceId: piece.instanceId,
      partId: piece.partId,
      partCode: piece.partCode,
      partName: piece.partName,
      materialId: piece.materialId,
      x: target.x,
      y: target.y,
      width: bestOri.w,
      height: bestOri.h,
      rotated: bestOri.rotated,
      grainDirection: piece.grainDirection,
      canRotate: piece.canRotate,
      color: piece.color,
      cutSequence: this.placedParts.length + 1,
    });

    const remW = target.width - bestOri.w - this.kerfMm;
    const remH = target.height - bestOri.h - this.kerfMm;

    // Choose guillotine split axis maximizing larger remaining rectangle area
    const splitHorizFirst = remW * bestOri.h < target.width * remH;
    const stage = this.cutSequenceLines.length + 1;

    if (splitHorizFirst) {
      // Horizontal guillotine cut across target width
      if (remH > 0.5) {
        this.cutSequenceLines.push({
          x1: target.x,
          y1: target.y + bestOri.h + this.kerfMm / 2,
          x2: target.x + target.width,
          y2: target.y + bestOri.h + this.kerfMm / 2,
          stage,
          orientation: 'horizontal',
        });
        this.freeRects.push({
          x: target.x,
          y: target.y + bestOri.h + this.kerfMm,
          width: target.width,
          height: remH,
        });
      }
      if (remW > 0.5) {
        this.cutSequenceLines.push({
          x1: target.x + bestOri.w + this.kerfMm / 2,
          y1: target.y,
          x2: target.x + bestOri.w + this.kerfMm / 2,
          y2: target.y + bestOri.h,
          stage: stage + 1,
          orientation: 'vertical',
        });
        this.freeRects.push({
          x: target.x + bestOri.w + this.kerfMm,
          y: target.y,
          width: remW,
          height: bestOri.h,
        });
      }
    } else {
      if (remW > 0.5) {
        this.cutSequenceLines.push({
          x1: target.x + bestOri.w + this.kerfMm / 2,
          y1: target.y,
          x2: target.x + bestOri.w + this.kerfMm / 2,
          y2: target.y + target.height,
          stage,
          orientation: 'vertical',
        });
        this.freeRects.push({
          x: target.x + bestOri.w + this.kerfMm,
          y: target.y,
          width: remW,
          height: target.height,
        });
      }
      if (remH > 0.5) {
        this.cutSequenceLines.push({
          x1: target.x,
          y1: target.y + bestOri.h + this.kerfMm / 2,
          x2: target.x + bestOri.w,
          y2: target.y + bestOri.h + this.kerfMm / 2,
          stage: stage + 1,
          orientation: 'horizontal',
        });
        this.freeRects.push({
          x: target.x,
          y: target.y + bestOri.h + this.kerfMm,
          width: bestOri.w,
          height: remH,
        });
      }
    }

    return true;
  }
}

function runFFDPacking(
  pieces: ExpandedPiece[],
  bins: SheetBin[],
  input: OptimizationInput,
  newSheetFactory: (index: number) => SheetBin
): ImpossiblePart[] {
  const impossible: ImpossiblePart[] = [];
  // Shelf-based First Fit Decreasing
  interface Shelf {
    bin: SheetBin;
    y: number;
    height: number;
    cursorX: number;
  }
  const shelves: Shelf[] = [];

  for (const bin of bins) {
    shelves.push({
      bin,
      y: bin.margins.top,
      height: 0,
      cursorX: bin.margins.left,
    });
  }

  for (const piece of pieces) {
    const allowRot = isRotationAllowed(piece, input);
    const maxUsableL = input.sheetLengthMm - input.margins.left - input.margins.right;
    const maxUsableW = input.sheetWidthMm - input.margins.top - input.margins.bottom;

    const fitsSheetNormally = piece.width <= maxUsableL && piece.height <= maxUsableW;
    const fitsSheetRot = allowRot && piece.height <= maxUsableL && piece.width <= maxUsableW;

    if (!fitsSheetNormally && !fitsSheetRot) {
      impossible.push({
        partId: piece.partId,
        partCode: piece.partCode,
        partName: piece.partName,
        reason: `Dimensions (${piece.width}×${piece.height} mm) exceed usable sheet bounds (${maxUsableL}×${maxUsableW} mm) under current grain/rotation constraints.`,
      });
      continue;
    }

    let placed = false;
    const tryOrientations: { w: number; h: number; rotated: boolean }[] = [
      { w: piece.width, h: piece.height, rotated: false },
    ];
    if (allowRot) {
      tryOrientations.push({ w: piece.height, h: piece.width, rotated: true });
    }

    for (const shelf of shelves) {
      for (const ori of tryOrientations) {
        const nextY = shelf.height === 0 ? shelf.y : shelf.y;
        const maxShelfH = shelf.height === 0 ? ori.h : shelf.height;
        if (ori.h <= maxShelfH + 0.01) {
          if (
            canPlaceOnSheet(
              piece,
              shelf.cursorX,
              nextY,
              ori.w,
              ori.h,
              shelf.bin.widthMm,
              shelf.bin.lengthMm,
              shelf.bin.margins,
              shelf.bin.placedParts,
              shelf.bin.defectZones,
              input.kerfMm
            )
          ) {
            shelf.bin.placedParts.push({
              instanceId: piece.instanceId,
              partId: piece.partId,
              partCode: piece.partCode,
              partName: piece.partName,
              materialId: piece.materialId,
              x: shelf.cursorX,
              y: nextY,
              width: ori.w,
              height: ori.h,
              rotated: ori.rotated,
              grainDirection: piece.grainDirection,
              canRotate: piece.canRotate,
              color: piece.color,
              cutSequence: shelf.bin.placedParts.length + 1,
            });
            shelf.cursorX += ori.w + input.kerfMm;
            if (shelf.height === 0) shelf.height = ori.h;
            placed = true;
            break;
          }
        }
      }
      if (placed) break;
    }

    if (!placed) {
      // Try starting a new shelf on an existing bin
      for (const bin of bins) {
        const binShelves = shelves.filter((s) => s.bin === bin);
        const lastShelf = binShelves[binShelves.length - 1];
        const newY = lastShelf ? lastShelf.y + lastShelf.height + input.kerfMm : bin.margins.top;
        for (const ori of tryOrientations) {
          if (
            canPlaceOnSheet(
              piece,
              bin.margins.left,
              newY,
              ori.w,
              ori.h,
              bin.widthMm,
              bin.lengthMm,
              bin.margins,
              bin.placedParts,
              bin.defectZones,
              input.kerfMm
            )
          ) {
            bin.placedParts.push({
              instanceId: piece.instanceId,
              partId: piece.partId,
              partCode: piece.partCode,
              partName: piece.partName,
              materialId: piece.materialId,
              x: bin.margins.left,
              y: newY,
              width: ori.w,
              height: ori.h,
              rotated: ori.rotated,
              grainDirection: piece.grainDirection,
              canRotate: piece.canRotate,
              color: piece.color,
              cutSequence: bin.placedParts.length + 1,
            });
            shelves.push({
              bin,
              y: newY,
              height: ori.h,
              cursorX: bin.margins.left + ori.w + input.kerfMm,
            });
            placed = true;
            break;
          }
        }
        if (placed) break;
      }
    }

    if (!placed) {
      const freshBin = newSheetFactory(bins.length);
      bins.push(freshBin);
      const ori = fitsSheetNormally
        ? { w: piece.width, h: piece.height, rotated: false }
        : { w: piece.height, h: piece.width, rotated: true };
      if (
        canPlaceOnSheet(
          piece,
          freshBin.margins.left,
          freshBin.margins.top,
          ori.w,
          ori.h,
          freshBin.widthMm,
          freshBin.lengthMm,
          freshBin.margins,
          freshBin.placedParts,
          freshBin.defectZones,
          input.kerfMm
        )
      ) {
        freshBin.placedParts.push({
          instanceId: piece.instanceId,
          partId: piece.partId,
          partCode: piece.partCode,
          partName: piece.partName,
          materialId: piece.materialId,
          x: freshBin.margins.left,
          y: freshBin.margins.top,
          width: ori.w,
          height: ori.h,
          rotated: ori.rotated,
          grainDirection: piece.grainDirection,
          canRotate: piece.canRotate,
          color: piece.color,
          cutSequence: 1,
        });
        shelves.push({
          bin: freshBin,
          y: freshBin.margins.top,
          height: ori.h,
          cursorX: freshBin.margins.left + ori.w + input.kerfMm,
        });
      } else {
        impossible.push({
          partId: piece.partId,
          partCode: piece.partCode,
          partName: piece.partName,
          reason: 'Blocked by sheet defect zone or margins.',
        });
      }
    }
  }

  return impossible;
}

export function runCuttingOptimization(input: OptimizationInput): OptimizationResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const expanded = expandPartsForOptimization(input.parts);

  // Sort pieces by area descending (largest first, tie-break by max side)
  expanded.sort((a, b) => {
    const areaDiff = b.width * b.height - a.width * a.height;
    if (Math.abs(areaDiff) > 0.1) return areaDiff;
    return Math.max(b.width, b.height) - Math.max(a.width, a.height);
  });

  const bins: SheetBin[] = [];

  if (input.useOffcutsFirst && input.availableOffcuts.length > 0) {
    const eligibleOffcuts = input.availableOffcuts.filter((o) => o.status === 'available');
    for (const off of eligibleOffcuts) {
      bins.push(
        new SheetBin({
          sheetIndex: bins.length,
          sourceType: 'offcut',
          sourceId: off.id,
          sourceLabel: `Offcut ${off.offcutCode}`,
          widthMm: off.widthMm,
          lengthMm: off.lengthMm,
          margins: { top: 0, right: 0, bottom: 0, left: 0 },
          kerfMm: input.kerfMm,
          defectZones: [],
        })
      );
    }
  }

  const createNewSheetBin = (idx: number) =>
    new SheetBin({
      sheetIndex: idx,
      sourceType: 'new-sheet',
      sourceLabel: `Sheet #${idx + 1}`,
      widthMm: input.sheetWidthMm,
      lengthMm: input.sheetLengthMm,
      margins: input.margins,
      kerfMm: input.kerfMm,
      defectZones: input.defectZones.filter((d) => d.sheetIndex === idx),
    });

  const impossibleParts: ImpossiblePart[] = [];

  if (input.algorithm === 'ffd') {
    const imp = runFFDPacking(expanded, bins, input, createNewSheetBin);
    impossibleParts.push(...imp);
  } else {
    const maxUsableL = input.sheetLengthMm - input.margins.left - input.margins.right;
    const maxUsableW = input.sheetWidthMm - input.margins.top - input.margins.bottom;

    for (const piece of expanded) {
      const allowRot = isRotationAllowed(piece, input);
      const fitsNormally = piece.width <= maxUsableL && piece.height <= maxUsableW;
      const fitsRot = allowRot && piece.height <= maxUsableL && piece.width <= maxUsableW;

      if (!fitsNormally && !fitsRot) {
        impossibleParts.push({
          partId: piece.partId,
          partCode: piece.partCode,
          partName: piece.partName,
          reason: `Part (${piece.width}×${piece.height} mm) exceeds usable sheet dimensions (${maxUsableL}×${maxUsableW} mm).`,
        });
        continue;
      }

      let placed = false;
      for (const bin of bins) {
        if (input.algorithm === 'guillotine') {
          placed = bin.tryPlaceGuillotine(piece, allowRot);
        } else {
          placed = bin.tryPlaceMaxRects(
            piece,
            input.algorithm === 'maxrects-baf' ? 'baf' : 'bssf',
            allowRot
          );
        }
        if (placed) break;
      }

      if (!placed) {
        const freshBin = createNewSheetBin(bins.length);
        bins.push(freshBin);
        if (input.algorithm === 'guillotine') {
          placed = freshBin.tryPlaceGuillotine(piece, allowRot);
        } else {
          placed = freshBin.tryPlaceMaxRects(
            piece,
            input.algorithm === 'maxrects-baf' ? 'baf' : 'bssf',
            allowRot
          );
        }
        if (!placed) {
          impossibleParts.push({
            partId: piece.partId,
            partCode: piece.partCode,
            partName: piece.partName,
            reason: 'Could not place on sheet due to defect zones or boundary constraints.',
          });
        }
      }
    }
  }

  // Keep only bins that actually received placed parts
  const activeBins = bins.filter((b) => b.placedParts.length > 0);
  const layouts: SheetLayout[] = activeBins.map((b, idx) => {
    const sheetArea = b.widthMm * b.lengthMm;
    const usedArea = b.placedParts.reduce((s, p) => s + p.width * p.height, 0);
    const wasteArea = Math.max(0, sheetArea - usedArea);
    const efficiencyPct = sheetArea > 0 ? (usedArea / sheetArea) * 100 : 0;

    const remainingOffcuts: RemainingRect[] = b.freeRects
      .filter(
        (r) =>
          (r.width >= input.minOffcutLengthMm && r.height >= input.minOffcutWidthMm) ||
          (r.height >= input.minOffcutLengthMm && r.width >= input.minOffcutWidthMm)
      )
      .map((r) => ({
        x: Math.round(r.x),
        y: Math.round(r.y),
        width: Math.round(r.width),
        height: Math.round(r.height),
        areaMm2: Math.round(r.width * r.height),
      }));

    return {
      sheetIndex: idx,
      sourceType: b.sourceType,
      sourceId: b.sourceId,
      sourceLabel: b.sourceType === 'offcut' ? b.sourceLabel : `Sheet #${idx + 1}`,
      widthMm: b.widthMm,
      lengthMm: b.lengthMm,
      margins: b.margins,
      kerfMm: b.kerfMm,
      placedParts: b.placedParts,
      defectZones: b.defectZones,
      remainingOffcuts,
      cutSequenceLines: b.cutSequenceLines,
      usedAreaMm2: usedArea,
      wasteAreaMm2: wasteArea,
      efficiencyPct,
    };
  });

  const totalMaterialAreaMm2 = layouts.reduce((s, l) => s + l.widthMm * l.lengthMm, 0);
  const usedAreaMm2 = layouts.reduce((s, l) => s + l.usedAreaMm2, 0);
  const wasteAreaMm2 = Math.max(0, totalMaterialAreaMm2 - usedAreaMm2);
  const efficiencyPct =
    totalMaterialAreaMm2 > 0 ? (usedAreaMm2 / totalMaterialAreaMm2) * 100 : 0;
  const wastePct = totalMaterialAreaMm2 > 0 ? 100 - efficiencyPct : 0;

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    id: `opt_${input.algorithm}_${Date.now()}`,
    projectId: input.projectId,
    algorithm: input.algorithm,
    createdAt: new Date().toISOString(),
    sheetsRequired: layouts.length,
    newSheetsCount: layouts.filter((l) => l.sourceType === 'new-sheet').length,
    offcutsUsedCount: layouts.filter((l) => l.sourceType === 'offcut').length,
    totalMaterialAreaMm2,
    usedAreaMm2,
    wasteAreaMm2,
    wastePct,
    efficiencyPct,
    layouts,
    impossibleParts,
    executionTimeMs: Math.max(0.1, t1 - t0),
  };
}

export function compareOptimizationAlgorithms(
  baseInput: Omit<OptimizationInput, 'algorithm'>
): OptimizationResult[] {
  const algos: OptimizationAlgorithm[] = [
    'maxrects-bssf',
    'maxrects-baf',
    'guillotine',
    'ffd',
  ];
  return algos.map((algorithm) => runCuttingOptimization({ ...baseInput, algorithm }));
}

export function validateLayoutNoOverlaps(layout: SheetLayout): {
  valid: boolean;
  reason?: string;
} {
  for (let i = 0; i < layout.placedParts.length; i++) {
    const a = layout.placedParts[i];
    if (
      a.x < layout.margins.left - 0.01 ||
      a.y < layout.margins.top - 0.01 ||
      a.x + a.width > layout.lengthMm - layout.margins.right + 0.01 ||
      a.y + a.height > layout.widthMm - layout.margins.bottom + 0.01
    ) {
      return { valid: false, reason: `Part ${a.partCode} exceeds usable sheet boundaries.` };
    }
    for (const d of layout.defectZones) {
      if (rectsOverlap(a, d)) {
        return { valid: false, reason: `Part ${a.partCode} overlaps a defect zone.` };
      }
    }
    for (let j = i + 1; j < layout.placedParts.length; j++) {
      const b = layout.placedParts[j];
      if (rectsOverlap(a, b)) {
        return { valid: false, reason: `Part ${a.partCode} overlaps with ${b.partCode}.` };
      }
    }
  }
  return { valid: true };
}
