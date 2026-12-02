import { describe, expect, it } from 'vitest';
import {
  calculateCylindricalTimber,
  calculateIrregularTimber,
  calculateLogVolume,
  calculateRectangularTimber,
} from './timberCalculator';
import { convertLength, convertVolume } from './units';

describe('Unit Conversions & Timber Engineering Formulas', () => {
  it('converts lengths accurately across mm, cm, m, in, ft without silent mixing', () => {
    expect(convertLength(1000, 'mm', 'm')).toBeCloseTo(1, 6);
    expect(convertLength(12, 'in', 'ft')).toBeCloseTo(1, 6);
    expect(convertLength(1, 'ft', 'mm')).toBeCloseTo(304.8, 4);
    expect(convertVolume(1, 'm3', 'ft3')).toBeCloseTo(35.3146667, 4);
  });

  it('calculates rectangular sawn timber volume and density weight accurately', () => {
    // 10 boards of 3.0m × 150mm × 50mm = 0.0225 m3 each = 0.225 m3 total
    const res = calculateRectangularTimber({
      length: 3.0,
      lengthUnit: 'm',
      width: 150,
      height: 50,
      crossSectionUnit: 'mm',
      quantity: 10,
      densityKgM3: 755,
    });
    expect(res.individualVolumeM3).toBeCloseTo(0.0225, 6);
    expect(res.totalVolumeM3).toBeCloseTo(0.225, 6);
    expect(res.estimatedWeightKg).toBeCloseTo(0.225 * 755, 4);
  });

  it('calculates cylindrical timber volume accurately', () => {
    const res = calculateCylindricalTimber({
      diameter: 200,
      diameterUnit: 'mm',
      length: 2,
      lengthUnit: 'm',
      quantity: 1,
    });
    expect(res.individualVolumeM3).toBeCloseTo(Math.PI * 0.1 * 0.1 * 2, 6);
  });

  it('integrates multi-station tapered irregular timber via frustum segments', () => {
    const res = calculateIrregularTimber({
      stations: [
        { position: 0, diameter: 400 },
        { position: 2, diameter: 350 },
        { position: 4, diameter: 300 },
      ],
      stationUnit: 'm',
      diameterUnit: 'mm',
      quantity: 1,
    });
    // Frustum 1: r1=0.2, r2=0.175, h=2 -> 0.2212205
    // Frustum 2: r1=0.175, r2=0.15, h=2 -> 0.1662426
    expect(res.individualVolumeM3).toBeCloseTo(0.387463, 4);
  });

  it('computes Smalian, Huber, Newton, and Hoppus log formulas accurately', () => {
    const common = {
      length: 4,
      lengthUnit: 'm' as const,
      diameterUnit: 'mm' as const,
      smallEndDiameter: 300,
      midDiameter: 350,
      largeEndDiameter: 400,
      quantity: 1,
    };
    const smalian = calculateLogVolume({ ...common, method: 'smalian' });
    const huber = calculateLogVolume({ ...common, method: 'huber' });
    const newton = calculateLogVolume({ ...common, method: 'newton' });
    const hoppus = calculateLogVolume({ ...common, method: 'hoppus' });

    const a1 = Math.PI * 0.15 * 0.15;
    const am = Math.PI * 0.175 * 0.175;
    const a2 = Math.PI * 0.2 * 0.2;

    expect(smalian.individualVolumeM3).toBeCloseTo(((a1 + a2) / 2) * 4, 6);
    expect(huber.individualVolumeM3).toBeCloseTo(am * 4, 6);
    expect(newton.individualVolumeM3).toBeCloseTo(((a1 + 4 * am + a2) / 6) * 4, 6);
    // Hoppus is π/4 of true cylinder at mid diameter
    expect(hoppus.individualVolumeM3).toBeCloseTo(huber.individualVolumeM3 * (Math.PI / 4), 6);
  });

  it('rejects invalid zero, negative, or non-integer inputs', () => {
    expect(() =>
      calculateRectangularTimber({
        length: 0,
        lengthUnit: 'm',
        width: 100,
        height: 50,
        crossSectionUnit: 'mm',
        quantity: 1,
      })
    ).toThrow();
    expect(() =>
      calculateRectangularTimber({
        length: 2,
        lengthUnit: 'm',
        width: 100,
        height: 50,
        crossSectionUnit: 'mm',
        quantity: 1.5,
      })
    ).toThrow();
    expect(() =>
      calculateIrregularTimber({
        stations: [
          { position: 2, diameter: 300 },
          { position: 2, diameter: 280 },
        ],
        stationUnit: 'm',
        diameterUnit: 'mm',
        quantity: 1,
      })
    ).toThrow();
  });
});
