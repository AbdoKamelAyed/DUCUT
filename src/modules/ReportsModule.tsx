import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { buildCatalogPriceMap, calculateProjectCost } from '../engines/costing';
import { calculateEdgeBanding } from '../engines/edgeBanding';
import { formatEdgeSummary } from '../engines/partIdentification';
import {
  exportCsvFile,
  exportJsonFile,
  exportReportPdf,
  exportXlsxFile,
  type PdfSummaryStat,
} from '../services/exportService';

type ReportType =
  | 'project-summary'
  | 'cut-list'
  | 'cutting-optimization'
  | 'waste-report'
  | 'edge-banding'
  | 'material-costing'
  | 'timber-specs'
  | 'plywood-specs'
  | 'industrial-panels'
  | 'sheet-inventory'
  | 'offcut-inventory';

const REPORT_LABELS: Record<ReportType, string> = {
  'project-summary': 'Complete Project Engineering Report',
  'cut-list': 'Cut-List Production Schedule',
  'cutting-optimization': 'Cutting Optimization Report',
  'waste-report': 'Material Waste & Efficiency Report',
  'edge-banding': 'Edge-Banding Consumption Report',
  'material-costing': 'Material Costing Report',
  'timber-specs': 'Timber Species Technical Reference',
  'plywood-specs': 'Plywood Standards Report',
  'industrial-panels': 'Industrial Panel Specifications',
  'sheet-inventory': 'Sheet Stock Inventory Report',
  'offcut-inventory': 'Offcut & Remnant Inventory Report',
};

const STAT_TOP_ACCENT: Record<NonNullable<PdfSummaryStat['accent']>, string> = {
  sky: 'border-t-sky-500',
  emerald: 'border-t-emerald-500',
  amber: 'border-t-amber-500',
  indigo: 'border-t-indigo-500',
};

export const ReportsModule: React.FC = () => {
  const {
    projects,
    activeProjectId,
    parts,
    timberSpecies,
    plywood,
    industrialPanels,
    sheetInventory,
    offcuts,
    cuttingLayouts,
    notify,
  } = useApp();

  const [reportType, setReportType] = useState<ReportType>('project-summary');
  const activeProject = projects.find((p) => p.id === activeProjectId) || projects[0];
  const projectParts = parts.filter((p) => p.projectId === activeProject?.id);
  const opt = cuttingLayouts.find((c) => c.projectId === activeProject?.id) || null;
  const catalogMap = useMemo(
    () => buildCatalogPriceMap(plywood, industrialPanels),
    [plywood, industrialPanels]
  );

  const built = useMemo(() => {
    const warnings: string[] = [];
    let methodology = 'IndexedDB Live Production Dataset';
    let units = 'mm, m², m³, kg';
    let headers: string[] = [];
    let rows: (string | number)[][] = [];
    let totalsLine = '';
    let summaryStats: PdfSummaryStat[] = [];

    if (reportType === 'timber-specs') {
      methodology = 'USDA / EN 350 / CIRAD Reference & Certified Specifications';
      units = 'kg/m³, N, % MC';
      headers = ['Common Name', 'Scientific Name', 'Class', 'Origin', 'Density kg/m³', 'Status'];
      rows = timberSpecies.map((t) => [
        t.commonName,
        t.scientificName,
        t.classification,
        t.originCountry,
        t.avgDensityKgM3,
        t.specStatus,
      ]);
      const avgDensity =
        timberSpecies.length > 0
          ? Math.round(timberSpecies.reduce((s, t) => s + t.avgDensityKgM3, 0) / timberSpecies.length)
          : 0;
      const certifiedCount = timberSpecies.filter((t) => t.specStatus === 'certified').length;
      summaryStats = [
        { label: 'Total Species', value: `${timberSpecies.length}`, accent: 'sky' },
        { label: 'Certified Specs', value: `${certifiedCount}`, accent: 'emerald' },
        { label: 'Mean Density', value: `${avgDensity} kg/m³`, accent: 'indigo' },
      ];
      totalsLine = `Total Species: ${rows.length} | Certified: ${certifiedCount}`;
    } else if (reportType === 'plywood-specs') {
      headers = ['Code', 'Product', 'Type', 'Manufacturer', 'Dimensions mm', 'Glue Class', 'Price'];
      rows = plywood.map((p) => [
        p.productCode,
        p.productName,
        p.plywoodType,
        p.manufacturer,
        `${p.lengthMm}×${p.widthMm}×${p.thicknessMm}`,
        p.glueClass,
        p.pricePerSheet ?? 'UNPRICED',
      ]);
      const priced = plywood.filter((p) => p.pricePerSheet !== null).length;
      summaryStats = [
        { label: 'Plywood Standards', value: `${rows.length}`, accent: 'sky' },
        { label: 'Priced Catalog SKUs', value: `${priced}/${rows.length}`, accent: 'emerald' },
        { label: 'Types Covered', value: `${new Set(plywood.map((p) => p.plywoodType)).size}`, accent: 'indigo' },
      ];
      totalsLine = `Total Plywood Specs: ${rows.length}`;
    } else if (reportType === 'industrial-panels') {
      headers = ['Code', 'Product', 'Category', 'Color', 'Dimensions mm', 'Density', 'Price'];
      rows = industrialPanels.map((p) => [
        p.materialCode,
        p.productName,
        p.category,
        p.colorCode,
        `${p.lengthMm}×${p.widthMm}×${p.thicknessMm}`,
        p.densityKgM3,
        p.pricePerSheet ?? 'UNPRICED',
      ]);
      summaryStats = [
        { label: 'Panel Grades', value: `${rows.length}`, accent: 'sky' },
        { label: 'Categories', value: `${new Set(industrialPanels.map((p) => p.category)).size}`, accent: 'indigo' },
        { label: 'Priced SKUs', value: `${industrialPanels.filter((p) => p.pricePerSheet !== null).length}`, accent: 'emerald' },
      ];
      totalsLine = `Total Panel Specs: ${rows.length}`;
    } else if (reportType === 'sheet-inventory') {
      headers = ['Sheet ID', 'Material', 'Dimensions mm', 'Qty', 'Location', 'Status'];
      rows = sheetInventory.map((s) => [
        s.sheetCode,
        s.materialName,
        `${s.lengthMm}×${s.widthMm}×${s.thicknessMm}`,
        s.quantity,
        s.location,
        s.status,
      ]);
      const totalQty = sheetInventory.reduce((a, b) => a + b.quantity, 0);
      const totalArea = sheetInventory.reduce(
        (a, b) => a + ((b.lengthMm * b.widthMm) / 1_000_000) * b.quantity,
        0
      );
      summaryStats = [
        { label: 'Stock Lines', value: `${rows.length}`, accent: 'sky' },
        { label: 'Total Sheets', value: `${totalQty} pcs`, accent: 'emerald' },
        { label: 'Stock Area', value: `${totalArea.toFixed(1)} m²`, accent: 'indigo' },
      ];
      totalsLine = `Total Sheet Stock Quantity: ${totalQty} pcs | Total Area: ${totalArea.toFixed(2)} m²`;
    } else if (reportType === 'offcut-inventory') {
      headers = ['Offcut ID', 'Material', 'Dimensions mm', 'Location', 'Status', 'Created'];
      rows = offcuts.map((o) => [
        o.offcutCode,
        o.materialName,
        `${o.lengthMm}×${o.widthMm}×${o.thicknessMm}`,
        o.location,
        o.status,
        o.createdAt.slice(0, 10),
      ]);
      const avail = offcuts.filter((o) => o.status === 'available').length;
      summaryStats = [
        { label: 'Total Offcuts', value: `${rows.length}`, accent: 'sky' },
        { label: 'Available Remnants', value: `${avail}`, accent: 'emerald' },
        { label: 'Reserved/Used', value: `${rows.length - avail}`, accent: 'amber' },
      ];
      totalsLine = `Total Offcuts: ${rows.length} (${avail} available)`;
    } else if (reportType === 'edge-banding') {
      const eb = calculateEdgeBanding(projectParts, activeProject?.edgeWastePct ?? 10);
      methodology = `4-edge perimeter sum + ${eb.wastePct}% waste`;
      units = 'Metres (m), mm';
      if (eb.hasMissingPrices) warnings.push(`Missing prices: ${eb.missingPriceItems.join(', ')}`);
      headers = ['Material', 'Thickness', 'Color', 'Net m', 'Total m', 'Rolls (100m)', 'Est Cost'];
      rows = eb.groups.map((g) => [
        g.material,
        `${g.thicknessMm}mm`,
        g.color,
        g.netLengthMeters.toFixed(2),
        g.totalRequiredMeters.toFixed(2),
        g.rollsNeeded100m,
        g.estimatedCost !== null ? g.estimatedCost.toFixed(2) : 'UNPRICED',
      ]);
      const totalRolls = eb.groups.reduce((s, g) => s + g.rollsNeeded100m, 0);
      summaryStats = [
        { label: 'Net Length', value: `${eb.netLengthMeters.toFixed(1)} m`, accent: 'sky' },
        { label: `With ${eb.wastePct}% Waste`, value: `${eb.totalRequiredMeters.toFixed(1)} m`, accent: 'emerald' },
        { label: '100m Rolls', value: `${totalRolls} rolls`, accent: 'amber' },
        { label: 'Known Cost', value: `${activeProject?.currency || 'USD'} ${eb.totalKnownCost.toFixed(2)}`, accent: 'indigo' },
      ];
      totalsLine = `Total Required: ${eb.totalRequiredMeters.toFixed(2)} m | Rolls: ${totalRolls} | Known Cost: ${eb.totalKnownCost.toFixed(2)}`;
    } else if (reportType === 'material-costing' && activeProject) {
      const cost = calculateProjectCost({
        project: activeProject,
        parts: projectParts,
        catalogMap,
        pricingModel: 'per-sheet',
        optimization: opt,
      });
      warnings.push(...cost.missingPriceWarnings);
      methodology = 'Per-Sheet Catalog Costing + Allowances';
      units = activeProject.currency;
      headers = ['Cost Category', 'Amount'];
      rows = [
        ['Material Cost', cost.materialCost.toFixed(2)],
        ['Waste Allowance', cost.wasteAllowanceCost.toFixed(2)],
        ['Edge-Banding Cost', cost.edgeBandingCost.toFixed(2)],
        ['Adhesive Cost', cost.adhesiveCost.toFixed(2)],
        ['Processing Cost', cost.processingCost.toFixed(2)],
        ['Additional Expenses', cost.additionalExpensesCost.toFixed(2)],
      ];
      summaryStats = [
        { label: 'Material Base', value: `${activeProject.currency} ${cost.materialCost.toFixed(2)}`, accent: 'sky' },
        { label: 'Edge & Adhesive', value: `${activeProject.currency} ${(cost.edgeBandingCost + cost.adhesiveCost).toFixed(2)}`, accent: 'amber' },
        { label: 'Processing', value: `${activeProject.currency} ${cost.processingCost.toFixed(2)}`, accent: 'indigo' },
        { label: 'Grand Total', value: `${activeProject.currency} ${cost.totalCost.toFixed(2)}`, accent: 'emerald' },
      ];
      totalsLine = `Total Cost: ${activeProject.currency} ${cost.totalCost.toFixed(2)}`;
    } else if (reportType === 'cutting-optimization' || reportType === 'waste-report') {
      if (!opt) {
        warnings.push('No saved cutting optimization run found for the active project.');
      }
      methodology = opt ? `2D Optimization (${opt.algorithm})` : 'Pending Optimization';
      units = 'mm, m², %';
      headers = ['Sheet', 'Source', 'Dimensions mm', 'Parts Placed', 'Efficiency %', 'Waste m²'];
      rows = opt
        ? opt.layouts.map((l) => [
            l.sourceLabel,
            l.sourceType,
            `${l.lengthMm}×${l.widthMm}`,
            l.placedParts.length,
            l.efficiencyPct.toFixed(1),
            (l.wasteAreaMm2 / 1_000_000).toFixed(2),
          ])
        : [];
      summaryStats = opt
        ? [
            { label: 'Sheets Used', value: `${opt.sheetsRequired}`, accent: 'sky' },
            { label: 'Material Yield', value: `${opt.efficiencyPct.toFixed(1)}%`, accent: 'emerald' },
            { label: 'Total Waste', value: `${opt.wastePct.toFixed(1)}%`, accent: 'amber' },
            { label: 'Used Area', value: `${(opt.usedAreaMm2 / 1_000_000).toFixed(2)} m²`, accent: 'indigo' },
          ]
        : [
            { label: 'Sheets Used', value: '0', accent: 'sky' },
            { label: 'Yield Status', value: 'Pending Run', accent: 'amber' },
          ];
      totalsLine = opt
        ? `Sheets: ${opt.sheetsRequired} | Overall Efficiency: ${opt.efficiencyPct.toFixed(1)}% | Waste: ${opt.wastePct.toFixed(1)}%`
        : '';
    } else {
      headers = ['Part Code', 'Part Name', 'Material', 'L×W×T mm', 'Qty', 'Grain', 'Edges'];
      rows = projectParts.map((p) => [
        p.partCode,
        p.partName,
        p.materialName,
        `${p.lengthMm}×${p.widthMm}×${p.thicknessMm}`,
        p.quantity,
        p.grainDirection,
        formatEdgeSummary(p),
      ]);
      const totalPieces = projectParts.reduce((s, p) => s + p.quantity, 0);
      const totalArea = projectParts.reduce(
        (s, p) => s + ((p.lengthMm * p.widthMm) / 1_000_000) * p.quantity,
        0
      );
      summaryStats = [
        { label: 'Line Items', value: `${projectParts.length}`, accent: 'sky' },
        { label: 'Total Pieces', value: `${totalPieces} pcs`, accent: 'emerald' },
        { label: 'Net Part Area', value: `${totalArea.toFixed(2)} m²`, accent: 'indigo' },
        { label: 'Project Rev', value: `v${activeProject?.version ?? 1}`, accent: 'amber' },
      ];
      totalsLine = `Line Items: ${projectParts.length} | Total Pieces: ${totalPieces} | Net Area: ${totalArea.toFixed(2)} m²`;
    }

    return { headers, rows, warnings, methodology, units, totalsLine, summaryStats };
  }, [
    reportType,
    timberSpecies,
    plywood,
    industrialPanels,
    sheetInventory,
    offcuts,
    projectParts,
    activeProject,
    catalogMap,
    opt,
  ]);

  return (
    <div className="space-y-4">
      <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <select
          aria-label="Select report type"
          value={reportType}
          onChange={(e) => setReportType(e.target.value as ReportType)}
          className="px-3 py-1.5 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
        >
          {Object.entries(REPORT_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              exportReportPdf({
                title: REPORT_LABELS[reportType],
                projectName: activeProject?.name || 'TIMIS Catalog',
                methodology: built.methodology,
                units: built.units,
                warnings: built.warnings,
                headers: built.headers,
                rows: built.rows,
                totalsLine: built.totalsLine,
                summaryStats: built.summaryStats,
                filename: `timis-${reportType}.pdf`,
              });
              notify(`Generated executive PDF: timis-${reportType}.pdf`, 'success');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md bg-sky-600 text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5" /> Export PDF
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" /> Print
          </button>
          <button
            type="button"
            onClick={() =>
              exportXlsxFile(
                [{ name: reportType.slice(0, 28), rows: [built.headers, ...built.rows] }],
                `timis-${reportType}.xlsx`
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Excel XLSX
          </button>
          <button
            type="button"
            onClick={() => exportCsvFile([built.headers, ...built.rows], `timis-${reportType}.csv`)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={() => exportJsonFile({ reportType, ...built }, `timis-${reportType}.json`)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" /> JSON
          </button>
        </div>
      </div>

      {/* Executive Report Preview Card matching the PDF design */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden shadow-xs">
        <div className="h-1 grid grid-cols-4">
          <div className="bg-sky-500" />
          <div className="bg-emerald-500" />
          <div className="bg-amber-500" />
          <div className="bg-indigo-500" />
        </div>
        <div className="bg-slate-900 text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-sky-400">
              TIMIS Industrial · Engineering Document Preview
            </div>
            <h2 className="text-base font-bold mt-0.5">{REPORT_LABELS[reportType]}</h2>
          </div>
          <div className="text-xs font-mono text-slate-300 text-end">
            <div>Project: {activeProject?.name || 'Catalog'}</div>
            <div className="text-slate-400">Units: {built.units}</div>
          </div>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-md p-3">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Project / Dataset</div>
              <div className="font-medium text-slate-900 dark:text-slate-100 mt-0.5">{activeProject?.name || 'Catalog'}</div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Methodology</div>
              <div className="font-medium text-slate-900 dark:text-slate-100 mt-0.5">{built.methodology}</div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Measurement Standard</div>
              <div className="font-medium text-slate-900 dark:text-slate-100 mt-0.5">{built.units}</div>
            </div>
          </div>

          {built.summaryStats.length > 0 && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {built.summaryStats.map((st) => (
                <div
                  key={st.label}
                  className={`rounded-md border border-slate-200 dark:border-slate-800 border-t-2 ${
                    STAT_TOP_ACCENT[st.accent || 'sky']
                  } bg-white dark:bg-slate-900 px-3.5 py-2.5`}
                >
                  <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
                    {st.label}
                  </div>
                  <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                    {st.value}
                  </div>
                </div>
              ))}
            </div>
          )}

          {built.warnings.length > 0 && (
            <div className="p-3 rounded bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
              {built.warnings.join(' | ')}
            </div>
          )}

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-md">
            <table className="w-full text-xs text-start">
              <thead>
                <tr className="bg-slate-800 text-white">
                  {built.headers.map((h) => (
                    <th key={h} className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {built.rows.length === 0 ? (
                  <tr>
                    <td colSpan={Math.max(1, built.headers.length)} className="py-6 text-center text-slate-500">
                      No rows available for this report.
                    </td>
                  </tr>
                ) : (
                  built.rows.map((r, i) => (
                    <tr
                      key={i}
                      className={i % 2 === 1 ? 'bg-slate-50/70 dark:bg-slate-800/30' : ''}
                    >
                      {r.map((cell, ci) => (
                        <td key={ci} className="py-2 px-3 font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {String(cell)}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {built.totalsLine && (
            <div className="px-4 py-2.5 rounded-md bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/70 text-xs font-semibold font-mono text-sky-900 dark:text-sky-200">
              {built.totalsLine}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
