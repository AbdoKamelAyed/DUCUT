import React, { useMemo, useState } from 'react';
import { Plus, Trash2, Download } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { formatNumber } from '../config/i18n';
import {
  calculateCylindricalTimber,
  calculateIrregularTimber,
  calculateLogVolume,
  calculateRectangularTimber,
  type LogFormulaMethod,
  type TimberCalculationResult,
} from '../engines/timberCalculator';
import { exportReportPdf } from '../services/exportService';
import type { LengthUnit } from '../types/domain';

type CalcMode = 'rectangular' | 'cylindrical' | 'irregular' | 'log';

export const TimberCalculatorModule: React.FC = () => {
  const { timberSpecies, settings } = useApp();
  const numSys = settings.numerals;

  const [mode, setMode] = useState<CalcMode>('rectangular');
  const [speciesId, setSpeciesId] = useState<string>(timberSpecies[0]?.id || '');
  const [customDensity, setCustomDensity] = useState<string>('');
  const [quantity, setQuantity] = useState<number>(10);

  // Units (never mixed silently)
  const [lengthUnit, setLengthUnit] = useState<LengthUnit>('m');
  const [sectionUnit, setSectionUnit] = useState<LengthUnit>('mm');

  // Rectangular
  const [rectL, setRectL] = useState<number>(3.0);
  const [rectW, setRectW] = useState<number>(150);
  const [rectH, setRectH] = useState<number>(50);

  // Cylindrical
  const [cylD, setCylD] = useState<number>(180);
  const [cylL, setCylL] = useState<number>(4.0);

  // Irregular stations
  const [stations, setStations] = useState<{ position: number; diameter: number }[]>([
    { position: 0, diameter: 420 },
    { position: 2, diameter: 360 },
    { position: 4, diameter: 310 },
  ]);

  // Log formulas
  const [logMethod, setLogMethod] = useState<LogFormulaMethod>('newton');
  const [logLen, setLogLen] = useState<number>(4.5);
  const [logSmallD, setLogSmallD] = useState<number>(320);
  const [logMidD, setLogMidD] = useState<number>(370);
  const [logLargeD, setLogLargeD] = useState<number>(430);

  const selectedSpecies = timberSpecies.find((s) => s.id === speciesId);
  const effectiveDensity = customDensity.trim()
    ? Number(customDensity)
    : selectedSpecies?.avgDensityKgM3 ?? null;

  const calculation: { result: TimberCalculationResult | null; error: string | null } = useMemo(() => {
    try {
      if (mode === 'rectangular') {
        return {
          result: calculateRectangularTimber({
            length: rectL,
            lengthUnit,
            width: rectW,
            height: rectH,
            crossSectionUnit: sectionUnit,
            quantity,
            densityKgM3: effectiveDensity,
          }),
          error: null,
        };
      }
      if (mode === 'cylindrical') {
        return {
          result: calculateCylindricalTimber({
            diameter: cylD,
            diameterUnit: sectionUnit,
            length: cylL,
            lengthUnit,
            quantity,
            densityKgM3: effectiveDensity,
          }),
          error: null,
        };
      }
      if (mode === 'irregular') {
        return {
          result: calculateIrregularTimber({
            stations,
            stationUnit: lengthUnit,
            diameterUnit: sectionUnit,
            quantity,
            densityKgM3: effectiveDensity,
          }),
          error: null,
        };
      }
      return {
        result: calculateLogVolume({
          method: logMethod,
          length: logLen,
          lengthUnit,
          diameterUnit: sectionUnit,
          smallEndDiameter: logSmallD,
          midDiameter: logMidD,
          largeEndDiameter: logLargeD,
          quantity,
          densityKgM3: effectiveDensity,
        }),
        error: null,
      };
    } catch (err) {
      return {
        result: null,
        error: err instanceof Error ? err.message : 'Invalid calculation inputs.',
      };
    }
  }, [
    mode,
    rectL,
    rectW,
    rectH,
    cylD,
    cylL,
    stations,
    logMethod,
    logLen,
    logSmallD,
    logMidD,
    logLargeD,
    lengthUnit,
    sectionUnit,
    quantity,
    effectiveDensity,
  ]);

  const handleExportPdf = () => {
    if (!calculation.result) return;
    const r = calculation.result;
    exportReportPdf({
      title: 'Timber & Log Engineering Calculation Report',
      projectName: selectedSpecies ? `${selectedSpecies.commonName} (${selectedSpecies.scientificName})` : 'Custom Density',
      methodology: `${r.method} — ${r.formula}`,
      units: `Length: ${r.inputUnits.lengthUnit} | Cross-section: ${r.inputUnits.crossSectionUnit} | Output: m³ & ft³`,
      warnings: [r.accuracyLimitation],
      headers: ['Metric', 'Value', 'Unit'],
      rows: [
        ['Quantity', r.quantity, 'pcs'],
        ['Individual Volume', r.individualVolumeM3.toFixed(6), 'm³'],
        ['Total Volume (m³)', r.totalVolumeM3.toFixed(4), 'm³'],
        ['Total Volume (ft³)', r.totalVolumeFt3.toFixed(3), 'ft³'],
        ['Board Feet', r.totalBoardFeet.toFixed(1), 'bd ft'],
        ['Estimated Weight', r.estimatedWeightKg ? r.estimatedWeightKg.toFixed(2) : 'N/A', 'kg'],
      ],
      filename: 'timis-timber-calculation.pdf',
    });
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
          {(
            [
              ['rectangular', 'Rectangular Timber'],
              ['cylindrical', 'Cylindrical Timber'],
              ['irregular', 'Irregular / Tapered'],
              ['log', 'Log Formulas (Smalian / Huber / Newton / Hoppus)'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMode(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                mode === id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={!calculation.result}
          onClick={handleExportPdf}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export PDF Report</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Inputs */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
          <h2 className="text-base font-semibold">Explicit Unit & Dimension Inputs</h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <label className="block">
              <span className="text-xs font-medium text-slate-500">Length Unit</span>
              <select
                value={lengthUnit}
                onChange={(e) => setLengthUnit(e.target.value as LengthUnit)}
                className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="mm">Millimetres (mm)</option>
                <option value="cm">Centimetres (cm)</option>
                <option value="m">Metres (m)</option>
                <option value="in">Inches (in)</option>
                <option value="ft">Feet (ft)</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-500">Section / Dia Unit</span>
              <select
                value={sectionUnit}
                onChange={(e) => setSectionUnit(e.target.value as LengthUnit)}
                className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="mm">Millimetres (mm)</option>
                <option value="cm">Centimetres (cm)</option>
                <option value="m">Metres (m)</option>
                <option value="in">Inches (in)</option>
                <option value="ft">Feet (ft)</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-500">Quantity (pcs)</span>
              <input
                type="number"
                min={1}
                step={1}
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm border-t border-slate-100 dark:border-slate-800 pt-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-500">Species Density Reference</span>
              <select
                value={speciesId}
                onChange={(e) => setSpeciesId(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {timberSpecies.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.commonName} ({s.avgDensityKgM3} kg/m³)
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-500">Override Density (kg/m³)</span>
              <input
                type="number"
                placeholder={selectedSpecies ? String(selectedSpecies.avgDensityKgM3) : '650'}
                value={customDensity}
                onChange={(e) => setCustomDensity(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
              />
            </label>
          </div>

          {mode === 'rectangular' && (
            <div className="grid grid-cols-3 gap-3 text-sm pt-2">
              <label className="block">
                <span className="text-xs font-medium text-slate-500">Length ({lengthUnit})</span>
                <input
                  type="number"
                  step="any"
                  value={rectL}
                  onChange={(e) => setRectL(Number(e.target.value))}
                  className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-500">Width ({sectionUnit})</span>
                <input
                  type="number"
                  step="any"
                  value={rectW}
                  onChange={(e) => setRectW(Number(e.target.value))}
                  className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-500">Height ({sectionUnit})</span>
                <input
                  type="number"
                  step="any"
                  value={rectH}
                  onChange={(e) => setRectH(Number(e.target.value))}
                  className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </label>
            </div>
          )}

          {mode === 'cylindrical' && (
            <div className="grid grid-cols-2 gap-3 text-sm pt-2">
              <label className="block">
                <span className="text-xs font-medium text-slate-500">Diameter ({sectionUnit})</span>
                <input
                  type="number"
                  step="any"
                  value={cylD}
                  onChange={(e) => setCylD(Number(e.target.value))}
                  className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-500">Length ({lengthUnit})</span>
                <input
                  type="number"
                  step="any"
                  value={cylL}
                  onChange={(e) => setCylL(Number(e.target.value))}
                  className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </label>
            </div>
          )}

          {mode === 'irregular' && (
            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  Cross-Section Stations ({lengthUnit} position vs {sectionUnit} diameter)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const last = stations[stations.length - 1];
                    setStations([
                      ...stations,
                      { position: (last?.position ?? 0) + 1, diameter: Math.max(50, (last?.diameter ?? 300) - 30) },
                    ]);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700"
                >
                  <Plus className="w-3 h-3" /> Add Station
                </button>
              </div>
              {stations.map((st, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="number"
                    step="any"
                    aria-label={`Station ${idx + 1} position`}
                    value={st.position}
                    onChange={(e) => {
                      const next = [...stations];
                      next[idx] = { ...st, position: Number(e.target.value) };
                      setStations(next);
                    }}
                    className="col-span-5 px-2.5 py-1 text-sm rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                  />
                  <input
                    type="number"
                    step="any"
                    aria-label={`Station ${idx + 1} diameter`}
                    value={st.diameter}
                    onChange={(e) => {
                      const next = [...stations];
                      next[idx] = { ...st, diameter: Number(e.target.value) };
                      setStations(next);
                    }}
                    className="col-span-5 px-2.5 py-1 text-sm rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                  />
                  <button
                    type="button"
                    disabled={stations.length <= 2}
                    onClick={() => setStations(stations.filter((_, i) => i !== idx))}
                    aria-label={`Remove station ${idx + 1}`}
                    className="col-span-2 p-1.5 text-slate-500 hover:text-red-600 disabled:opacity-30"
                  >
                    <Trash2 className="w-4 h-4 mx-auto" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {mode === 'log' && (
            <div className="space-y-3 pt-2">
              <label className="block text-sm">
                <span className="text-xs font-medium text-slate-500">Log Scaling Formula</span>
                <select
                  value={logMethod}
                  onChange={(e) => setLogMethod(e.target.value as LogFormulaMethod)}
                  className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="smalian">Smalian Formula — ((A_small + A_large)/2) × L</option>
                  <option value="huber">Huber Formula — A_mid × L</option>
                  <option value="newton">Newton Prismoidal — ((A_small + 4·A_mid + A_large)/6) × L</option>
                  <option value="hoppus">Hoppus Quarter-Girth — (C/4)² × L</option>
                </select>
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
                <label className="block">
                  <span className="text-xs text-slate-500">Length ({lengthUnit})</span>
                  <input
                    type="number"
                    step="any"
                    value={logLen}
                    onChange={(e) => setLogLen(Number(e.target.value))}
                    className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                  />
                </label>
                {(logMethod === 'smalian' || logMethod === 'newton') && (
                  <label className="block">
                    <span className="text-xs text-slate-500">Small D ({sectionUnit})</span>
                    <input
                      type="number"
                      step="any"
                      value={logSmallD}
                      onChange={(e) => setLogSmallD(Number(e.target.value))}
                      className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                    />
                  </label>
                )}
                {(logMethod === 'huber' || logMethod === 'newton' || logMethod === 'hoppus') && (
                  <label className="block">
                    <span className="text-xs text-slate-500">Mid D ({sectionUnit})</span>
                    <input
                      type="number"
                      step="any"
                      value={logMidD}
                      onChange={(e) => setLogMidD(Number(e.target.value))}
                      className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                    />
                  </label>
                )}
                {(logMethod === 'smalian' || logMethod === 'newton') && (
                  <label className="block">
                    <span className="text-xs text-slate-500">Large D ({sectionUnit})</span>
                    <input
                      type="number"
                      step="any"
                      value={logLargeD}
                      onChange={(e) => setLogLargeD(Number(e.target.value))}
                      className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                    />
                  </label>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Outputs */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
          <h2 className="text-base font-semibold">Engineering Output & Verification</h2>

          {calculation.error ? (
            <div className="p-4 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
              {calculation.error}
            </div>
          ) : calculation.result ? (
            <div className="space-y-4">
              <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Method: {calculation.result.method}
                </div>
                <div className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {calculation.result.formula}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="p-3 border border-slate-200 dark:border-slate-800 rounded-md">
                  <div className="text-xs text-slate-500">Individual Piece Volume</div>
                  <div className="mt-1 text-lg font-bold font-mono tabular-nums">
                    {formatNumber(calculation.result.individualVolumeM3, 5, numSys)} m³
                  </div>
                  <div className="text-xs text-slate-500 font-mono tabular-nums">
                    {formatNumber(calculation.result.individualVolumeFt3, 3, numSys)} ft³
                  </div>
                </div>
                <div className="p-3 border border-slate-200 dark:border-slate-800 rounded-md">
                  <div className="text-xs text-slate-500">Total Batch Volume ({calculation.result.quantity} pcs)</div>
                  <div className="mt-1 text-lg font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
                    {formatNumber(calculation.result.totalVolumeM3, 4, numSys)} m³
                  </div>
                  <div className="text-xs text-slate-500 font-mono tabular-nums">
                    {formatNumber(calculation.result.totalVolumeFt3, 2, numSys)} ft³ · {formatNumber(calculation.result.totalBoardFeet, 1, numSys)} bd ft
                  </div>
                </div>
                <div className="p-3 border border-slate-200 dark:border-slate-800 rounded-md">
                  <div className="text-xs text-slate-500">Estimated Total Mass</div>
                  <div className="mt-1 text-lg font-bold font-mono tabular-nums">
                    {calculation.result.estimatedWeightKg !== null
                      ? `${formatNumber(calculation.result.estimatedWeightKg, 1, numSys)} kg`
                      : 'No density'}
                  </div>
                  <div className="text-xs text-slate-500 font-mono">
                    Density: {calculation.result.densityUsedKgM3 ?? '—'} kg/m³
                  </div>
                </div>
                <div className="p-3 border border-slate-200 dark:border-slate-800 rounded-md">
                  <div className="text-xs text-slate-500">Calculation Details</div>
                  <div className="mt-1 space-y-0.5 text-xs font-mono">
                    {Object.entries(calculation.result.details).map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-2">
                        <span className="text-slate-500 truncate">{k}:</span>
                        <span>{String(v)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
                <span className="font-semibold">Accuracy & Methodology Note: </span>
                {calculation.result.accuracyLimitation}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
