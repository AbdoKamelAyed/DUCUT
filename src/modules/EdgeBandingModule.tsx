import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { formatInt, formatNumber } from '../config/i18n';
import { calculateEdgeBanding } from '../engines/edgeBanding';
import { exportCsvFile, exportReportPdf } from '../services/exportService';

export const EdgeBandingModule: React.FC = () => {
  const { projects, activeProjectId, parts, saveRecord, settings, notify } = useApp();
  const numSys = settings.numerals;
  const activeProject = projects.find((p) => p.id === activeProjectId) || projects[0];
  const [wastePct, setWastePct] = useState<number>(activeProject?.edgeWastePct ?? 10);

  const projectParts = useMemo(
    () => parts.filter((p) => p.projectId === activeProject?.id),
    [parts, activeProject?.id]
  );

  const result = useMemo(
    () => calculateEdgeBanding(projectParts, Math.max(0, wastePct)),
    [projectParts, wastePct]
  );

  const saveProjectWaste = async () => {
    if (!activeProject) return;
    await saveRecord('projects', {
      ...activeProject,
      edgeWastePct: wastePct,
      updatedAt: new Date().toISOString(),
    });
    notify('Saved edge-banding waste percentage to project.', 'success');
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs font-medium">
            <span>Edge Waste Allowance (%):</span>
            <input
              type="number"
              min={0}
              max={50}
              value={wastePct}
              onChange={(e) => setWastePct(Number(e.target.value))}
              className="w-20 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
            />
          </label>
          <button
            type="button"
            onClick={saveProjectWaste}
            className="px-3 py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Save to Project
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportCsvFile(
                [
                  ['Material', 'Thickness mm', 'Color', 'Code', 'Net (m)', 'Waste (m)', 'Total (m)', 'Rolls (100m)', 'Est Cost'],
                  ...result.groups.map((g) => [
                    g.material,
                    g.thicknessMm,
                    g.color,
                    g.productCode,
                    g.netLengthMeters.toFixed(2),
                    g.wasteLengthMeters.toFixed(2),
                    g.totalRequiredMeters.toFixed(2),
                    g.rollsNeeded100m,
                    g.estimatedCost !== null ? g.estimatedCost.toFixed(2) : 'MISSING PRICE',
                  ]),
                ],
                'timis-edge-banding.csv'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={() =>
              exportReportPdf({
                title: 'Edge-Banding Consumption & Cost Report',
                projectName: activeProject?.name || 'Active Project',
                methodology: `4-edge N/S/E/W perimeter sum + ${wastePct}% trimmer/lead-in allowance`,
                units: 'Metres (m), Millimetres (mm)',
                warnings: result.missingPriceItems.map((m) => `Missing price/m: ${m}`),
                summaryStats: [
                  { label: 'Net Length', value: `${result.netLengthMeters.toFixed(1)} m`, accent: 'sky' },
                  { label: `Total (+${wastePct}%)`, value: `${result.totalRequiredMeters.toFixed(1)} m`, accent: 'emerald' },
                  { label: 'Total 100m Rolls', value: `${result.groups.reduce((s, g) => s + g.rollsNeeded100m, 0)}`, accent: 'amber' },
                  { label: 'Known Cost', value: `${activeProject?.currency || 'USD'} ${result.totalKnownCost.toFixed(2)}`, accent: 'indigo' },
                ],
                headers: ['Material', 'Thickness', 'Color', 'Code', 'Total (m)', '100m Rolls', 'Cost'],
                rows: result.groups.map((g) => [
                  g.material,
                  `${g.thicknessMm} mm`,
                  g.color,
                  g.productCode,
                  g.totalRequiredMeters.toFixed(2),
                  g.rollsNeeded100m,
                  g.estimatedCost !== null ? g.estimatedCost.toFixed(2) : 'MISSING',
                ]),
                totalsLine: `Total Required: ${result.totalRequiredMeters.toFixed(2)} m | Known Cost: ${result.totalKnownCost.toFixed(2)}`,
                filename: 'timis-edge-banding-report.pdf',
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-sky-600 text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" /> Export PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-500">Net Edge Length</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums">
            {formatNumber(result.netLengthMeters, 2, numSys)} m
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-500">Total Required (+{wastePct}% waste)</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
            {formatNumber(result.totalRequiredMeters, 2, numSys)} m
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-500">Estimated Banding Cost</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums">
            {activeProject?.currency || 'USD'} {formatNumber(result.totalKnownCost, 2, numSys)}
          </div>
        </div>
      </div>

      {result.hasMissingPrices && (
        <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
          Missing price per metre for: {result.missingPriceItems.join(', ')}
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
        <table className="w-full text-sm text-start">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              <th className="py-2.5 px-4 text-start font-medium">Material & Code</th>
              <th className="py-2.5 px-3 text-end font-medium">Thickness</th>
              <th className="py-2.5 px-3 text-start font-medium">Color</th>
              <th className="py-2.5 px-3 text-end font-medium">Net (m)</th>
              <th className="py-2.5 px-3 text-end font-medium">Total w/ Waste (m)</th>
              <th className="py-2.5 px-3 text-end font-medium">100m Rolls</th>
              <th className="py-2.5 px-4 text-end font-medium">Cost</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {result.groups.map((g) => (
              <tr key={g.key}>
                <td className="py-3 px-4">
                  <div className="font-medium">{g.material}</div>
                  <div className="font-mono text-xs text-slate-500">{g.productCode}</div>
                </td>
                <td className="py-3 px-3 text-end font-mono tabular-nums text-xs">{g.thicknessMm} mm</td>
                <td className="py-3 px-3 text-xs">{g.color}</td>
                <td className="py-3 px-3 text-end font-mono tabular-nums">{formatNumber(g.netLengthMeters, 2, numSys)}</td>
                <td className="py-3 px-3 text-end font-mono tabular-nums font-semibold">{formatNumber(g.totalRequiredMeters, 2, numSys)}</td>
                <td className="py-3 px-3 text-end font-mono tabular-nums">{formatInt(g.rollsNeeded100m, numSys)}</td>
                <td className="py-3 px-4 text-end font-mono tabular-nums">
                  {g.estimatedCost !== null ? formatNumber(g.estimatedCost, 2, numSys) : 'Unpriced'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
