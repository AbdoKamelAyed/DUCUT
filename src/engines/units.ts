import type { LengthUnit, VolumeUnit } from '../types/domain';

const LENGTH_TO_METERS: Record<LengthUnit, number> = {
  mm: 0.001,
  cm: 0.01,
  m: 1,
  in: 0.0254,
  ft: 0.3048,
};

const VOLUME_TO_CUBIC_METERS: Record<VolumeUnit, number> = {
  m3: 1,
  ft3: 0.028316846592,
};

export function assertPositiveFinite(value: number, label: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be a finite number greater than zero.`);
  }
}

export function assertNonNegativeFinite(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${label} must be a finite number zero or greater.`);
  }
}

export function convertLength(value: number, from: LengthUnit, to: LengthUnit): number {
  if (!Number.isFinite(value)) {
    throw new Error('Length value must be a finite number.');
  }
  if (from === to) return value;
  const meters = value * LENGTH_TO_METERS[from];
  return meters / LENGTH_TO_METERS[to];
}

export function convertVolume(value: number, from: VolumeUnit, to: VolumeUnit): number {
  if (!Number.isFinite(value)) {
    throw new Error('Volume value must be a finite number.');
  }
  if (from === to) return value;
  const m3 = value * VOLUME_TO_CUBIC_METERS[from];
  return m3 / VOLUME_TO_CUBIC_METERS[to];
}

export function toMillimeters(value: number, unit: LengthUnit): number {
  return convertLength(value, unit, 'mm');
}

export function toMeters(value: number, unit: LengthUnit): number {
  return convertLength(value, unit, 'm');
}

export function cubicMetersToCubicFeet(m3: number): number {
  return convertVolume(m3, 'm3', 'ft3');
}

export function cubicMetersToBoardFeet(m3: number): number {
  // 1 board foot = 144 cubic inches = 0.002359737216 m^3
  return m3 / 0.002359737216;
}

export const LENGTH_UNIT_LABELS: Record<LengthUnit, string> = {
  mm: 'mm',
  cm: 'cm',
  m: 'm',
  in: 'in',
  ft: 'ft',
};
