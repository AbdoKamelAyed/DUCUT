import type { LengthUnit } from '../types/domain';
import {
  assertPositiveFinite,
  cubicMetersToBoardFeet,
  cubicMetersToCubicFeet,
  toMeters,
} from './units.ts';

export interface TimberCalculationResult {
  method: string;
  formula: string;
  inputUnits: {
    lengthUnit: LengthUnit;
    crossSectionUnit: LengthUnit;
  };
  individualVolumeM3: number;
  totalVolumeM3: number;
  individualVolumeFt3: number;
  totalVolumeFt3: number;
  totalBoardFeet: number;
  estimatedWeightKg: number | null;
  densityUsedKgM3: number | null;
  quantity: number;
  details: Record<string, number | string>;
  accuracyLimitation: string;
}

export interface RectangularTimberInput {
  length: number;
  lengthUnit: LengthUnit;
  width: number;
  height: number;
  crossSectionUnit: LengthUnit;
  quantity: number;
  densityKgM3?: number | null;
}

export function calculateRectangularTimber(
  input: RectangularTimberInput
): TimberCalculationResult {
  assertPositiveFinite(input.length, 'Length');
  assertPositiveFinite(input.width, 'Width');
  assertPositiveFinite(input.height, 'Height');
  assertPositiveFinite(input.quantity, 'Quantity');
  if (!Number.isInteger(input.quantity)) {
    throw new Error('Quantity must be a whole integer.');
  }

  const lM = toMeters(input.length, input.lengthUnit);
  const wM = toMeters(input.width, input.crossSectionUnit);
  const hM = toMeters(input.height, input.crossSectionUnit);

  const individualVolumeM3 = lM * wM * hM;
  const totalVolumeM3 = individualVolumeM3 * input.quantity;
  const density = input.densityKgM3 && input.densityKgM3 > 0 ? input.densityKgM3 : null;
  const estimatedWeightKg = density !== null ? totalVolumeM3 * density : null;

  return {
    method: 'Rectangular Prism Sawn Timber',
    formula: 'V = L × W × H',
    inputUnits: {
      lengthUnit: input.lengthUnit,
      crossSectionUnit: input.crossSectionUnit,
    },
    individualVolumeM3,
    totalVolumeM3,
    individualVolumeFt3: cubicMetersToCubicFeet(individualVolumeM3),
    totalVolumeFt3: cubicMetersToCubicFeet(totalVolumeM3),
    totalBoardFeet: cubicMetersToBoardFeet(totalVolumeM3),
    estimatedWeightKg,
    densityUsedKgM3: density,
    quantity: input.quantity,
    details: {
      lengthMeters: Number(lM.toFixed(6)),
      widthMeters: Number(wM.toFixed(6)),
      heightMeters: Number(hM.toFixed(6)),
    },
    accuracyLimitation:
      'Assumes uniform rectangular cross-section along full length. Rough-sawn timber tolerances (+2–4 mm) and moisture shrinkage are excluded unless specified in dimensions.',
  };
}

export interface CylindricalTimberInput {
  diameter: number;
  diameterUnit: LengthUnit;
  length: number;
  lengthUnit: LengthUnit;
  quantity: number;
  densityKgM3?: number | null;
}

export function calculateCylindricalTimber(
  input: CylindricalTimberInput
): TimberCalculationResult {
  assertPositiveFinite(input.diameter, 'Diameter');
  assertPositiveFinite(input.length, 'Length');
  assertPositiveFinite(input.quantity, 'Quantity');
  if (!Number.isInteger(input.quantity)) {
    throw new Error('Quantity must be a whole integer.');
  }

  const dM = toMeters(input.diameter, input.diameterUnit);
  const lM = toMeters(input.length, input.lengthUnit);
  const rM = dM / 2;
  const crossSectionAreaM2 = Math.PI * rM * rM;
  const individualVolumeM3 = crossSectionAreaM2 * lM;
  const totalVolumeM3 = individualVolumeM3 * input.quantity;
  const density = input.densityKgM3 && input.densityKgM3 > 0 ? input.densityKgM3 : null;

  return {
    method: 'True Cylinder Pole / Dowel Volume',
    formula: 'V = π × (D / 2)² × L',
    inputUnits: {
      lengthUnit: input.lengthUnit,
      crossSectionUnit: input.diameterUnit,
    },
    individualVolumeM3,
    totalVolumeM3,
    individualVolumeFt3: cubicMetersToCubicFeet(individualVolumeM3),
    totalVolumeFt3: cubicMetersToCubicFeet(totalVolumeM3),
    totalBoardFeet: cubicMetersToBoardFeet(totalVolumeM3),
    estimatedWeightKg: density !== null ? totalVolumeM3 * density : null,
    densityUsedKgM3: density,
    quantity: input.quantity,
    details: {
      diameterMeters: Number(dM.toFixed(6)),
      lengthMeters: Number(lM.toFixed(6)),
      crossSectionAreaM2: Number(crossSectionAreaM2.toFixed(6)),
    },
    accuracyLimitation:
      'Assumes zero taper and circular cross-section. For tapered logs use Smalian, Huber, Newton, or Multi-Segment Irregular formulas.',
  };
}

export interface IrregularSectionStation {
  position: number;
  diameter: number;
}

export interface IrregularTimberInput {
  stations: IrregularSectionStation[];
  stationUnit: LengthUnit;
  diameterUnit: LengthUnit;
  quantity: number;
  densityKgM3?: number | null;
}

export function calculateIrregularTimber(
  input: IrregularTimberInput
): TimberCalculationResult {
  if (!input.stations || input.stations.length < 2) {
    throw new Error('At least 2 cross-sectional stations are required for irregular/tapered timber.');
  }
  assertPositiveFinite(input.quantity, 'Quantity');
  if (!Number.isInteger(input.quantity)) {
    throw new Error('Quantity must be a whole integer.');
  }

  const sorted = [...input.stations].sort((a, b) => a.position - b.position);
  for (let i = 0; i < sorted.length; i++) {
    assertPositiveFinite(sorted[i].diameter, `Station ${i + 1} diameter`);
    if (i > 0 && sorted[i].position <= sorted[i - 1].position) {
      throw new Error('Station positions must be strictly increasing.');
    }
  }

  let individualVolumeM3 = 0;
  for (let i = 0; i < sorted.length - 1; i++) {
    const pos1 = toMeters(sorted[i].position, input.stationUnit);
    const pos2 = toMeters(sorted[i + 1].position, input.stationUnit);
    const segLen = pos2 - pos1;
    const r1 = toMeters(sorted[i].diameter, input.diameterUnit) / 2;
    const r2 = toMeters(sorted[i + 1].diameter, input.diameterUnit) / 2;
    // Truncated cone (frustum) volume for accurate tapered segment integration
    individualVolumeM3 += (Math.PI * segLen * (r1 * r1 + r1 * r2 + r2 * r2)) / 3;
  }

  const totalLenM = toMeters(
    sorted[sorted.length - 1].position - sorted[0].position,
    input.stationUnit
  );
  const totalVolumeM3 = individualVolumeM3 * input.quantity;
  const density = input.densityKgM3 && input.densityKgM3 > 0 ? input.densityKgM3 : null;

  return {
    method: 'Multi-Segment Tapered Frustum Integration',
    formula: 'V = Σ (π × ΔL / 3) × (r₁² + r₁·r₂ + r₂²)',
    inputUnits: {
      lengthUnit: input.stationUnit,
      crossSectionUnit: input.diameterUnit,
    },
    individualVolumeM3,
    totalVolumeM3,
    individualVolumeFt3: cubicMetersToCubicFeet(individualVolumeM3),
    totalVolumeFt3: cubicMetersToCubicFeet(totalVolumeM3),
    totalBoardFeet: cubicMetersToBoardFeet(totalVolumeM3),
    estimatedWeightKg: density !== null ? totalVolumeM3 * density : null,
    densityUsedKgM3: density,
    quantity: input.quantity,
    details: {
      segmentsCount: sorted.length - 1,
      totalSpanMeters: Number(totalLenM.toFixed(6)),
    },
    accuracyLimitation:
      'Uses frustum integration across measured stations. Accuracy improves with closer station spacing around butt flare, knots, or sweep.',
  };
}

export type LogFormulaMethod = 'smalian' | 'huber' | 'newton' | 'hoppus';

export interface LogMeasurementInput {
  method: LogFormulaMethod;
  length: number;
  lengthUnit: LengthUnit;
  diameterUnit: LengthUnit;
  smallEndDiameter?: number;
  largeEndDiameter?: number;
  midDiameter?: number;
  quantity: number;
  densityKgM3?: number | null;
}

function circleAreaM2(diameter: number, unit: LengthUnit): number {
  const dM = toMeters(diameter, unit);
  const r = dM / 2;
  return Math.PI * r * r;
}

export function calculateLogVolume(input: LogMeasurementInput): TimberCalculationResult {
  assertPositiveFinite(input.length, 'Log length');
  assertPositiveFinite(input.quantity, 'Quantity');
  if (!Number.isInteger(input.quantity)) {
    throw new Error('Quantity must be a whole integer.');
  }

  const lM = toMeters(input.length, input.lengthUnit);
  const density = input.densityKgM3 && input.densityKgM3 > 0 ? input.densityKgM3 : null;
  let individualVolumeM3 = 0;
  let formula = '';
  let methodName = '';
  let accuracyLimitation = '';
  const details: Record<string, number | string> = {
    lengthMeters: Number(lM.toFixed(6)),
  };

  if (input.method === 'smalian') {
    assertPositiveFinite(input.smallEndDiameter ?? NaN, 'Small-end diameter');
    assertPositiveFinite(input.largeEndDiameter ?? NaN, 'Large-end diameter');
    const a1 = circleAreaM2(input.smallEndDiameter!, input.diameterUnit);
    const a2 = circleAreaM2(input.largeEndDiameter!, input.diameterUnit);
    individualVolumeM3 = ((a1 + a2) / 2) * lM;
    methodName = "Smalian's Log Formula";
    formula = 'V = ((A_small + A_large) / 2) × L';
    details.smallEndAreaM2 = Number(a1.toFixed(6));
    details.largeEndAreaM2 = Number(a2.toFixed(6));
    accuracyLimitation =
      'Tends to slightly overestimate volume on logs with strong butt swell or paraboloid taper, especially for long logs.';
  } else if (input.method === 'huber') {
    assertPositiveFinite(input.midDiameter ?? NaN, 'Mid-point diameter');
    const am = circleAreaM2(input.midDiameter!, input.diameterUnit);
    individualVolumeM3 = am * lM;
    methodName = "Huber's Log Formula";
    formula = 'V = A_mid × L';
    details.midAreaM2 = Number(am.toFixed(6));
    accuracyLimitation =
      'Requires bark/mid-point access on stacked logs; assumes quadratic paraboloid stem form and underestimates neiloid butt logs.';
  } else if (input.method === 'newton') {
    assertPositiveFinite(input.smallEndDiameter ?? NaN, 'Small-end diameter');
    assertPositiveFinite(input.midDiameter ?? NaN, 'Mid-point diameter');
    assertPositiveFinite(input.largeEndDiameter ?? NaN, 'Large-end diameter');
    const a1 = circleAreaM2(input.smallEndDiameter!, input.diameterUnit);
    const am = circleAreaM2(input.midDiameter!, input.diameterUnit);
    const a2 = circleAreaM2(input.largeEndDiameter!, input.diameterUnit);
    individualVolumeM3 = ((a1 + 4 * am + a2) / 6) * lM;
    methodName = "Newton's Prismoidal Log Formula";
    formula = 'V = ((A_small + 4·A_mid + A_large) / 6) × L';
    details.smallEndAreaM2 = Number(a1.toFixed(6));
    details.midAreaM2 = Number(am.toFixed(6));
    details.largeEndAreaM2 = Number(a2.toFixed(6));
    accuracyLimitation =
      'Exact for cylinders, paraboloids, cones, and neiloids; highest geometric accuracy among classical end/mid-diameter rules.';
  } else {
    // Hoppus measurement: quarter-girth squared × length
    // Circumference C = π * D_mid; Quarter-girth q = C / 4; Hoppus volume = q^2 * L
    // Note: 1 Hoppus unit = π/4 ≈ 0.785398 of true cylinder volume (true = 1.27324 × Hoppus)
    assertPositiveFinite(input.midDiameter ?? NaN, 'Mid-point diameter');
    const dM = toMeters(input.midDiameter!, input.diameterUnit);
    const circumferenceM = Math.PI * dM;
    const quarterGirthM = circumferenceM / 4;
    const hoppusM3 = quarterGirthM * quarterGirthM * lM;
    const trueCylinderM3 = Math.PI * (dM / 2) * (dM / 2) * lM;
    individualVolumeM3 = hoppusM3;
    methodName = 'Hoppus Quarter-Girth Measurement';
    formula = 'V_hoppus = (C / 4)² × L  (≈ 0.7854 × True Cylinder)';
    details.midCircumferenceM = Number(circumferenceM.toFixed(6));
    details.quarterGirthM = Number(quarterGirthM.toFixed(6));
    details.trueCylinderEquivalentM3 = Number((trueCylinderM3 * input.quantity).toFixed(6));
    details.hoppusConversionFactor = 1.27324;
    accuracyLimitation =
      'Hoppus intentionally discounts ~21.46% (1 - π/4) as traditional sawmilling slab/kerf allowance. Do not compare directly to true geometric m³ without multiplying by 1.27324.';
  }

  const totalVolumeM3 = individualVolumeM3 * input.quantity;

  return {
    method: methodName,
    formula,
    inputUnits: {
      lengthUnit: input.lengthUnit,
      crossSectionUnit: input.diameterUnit,
    },
    individualVolumeM3,
    totalVolumeM3,
    individualVolumeFt3: cubicMetersToCubicFeet(individualVolumeM3),
    totalVolumeFt3: cubicMetersToCubicFeet(totalVolumeM3),
    totalBoardFeet: cubicMetersToBoardFeet(totalVolumeM3),
    estimatedWeightKg: density !== null ? totalVolumeM3 * density : null,
    densityUsedKgM3: density,
    quantity: input.quantity,
    details,
    accuracyLimitation,
  };
}
