import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { buildCatalogPriceMap, calculateProjectCost } from '../engines/costing';
import { calculateEdgeBanding } from '../engines/edgeBanding';
import { formatEdgeSummary } from '../engines/partIdentification';
import {
  exportCsvFile,
  exportJsonFile,
  exportReportPdf,
  exportXlsxFile,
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

    if (reportType === 'timber-specs') {
      methodology = 'USDA / EN 350 / CIRAD Reference & Certified Specifications';
      units = 'kg/m³, N, % MC';
      headers = ['Common Name', 'Scientific Name', 'Class', 'Origin', 'Density kg/m³', 'Status'];
      rows = timberSpecies.map((t) => [t.commonName, t.scientificName, t.classification, t.originCountry, t.avgDensityKgM3, t.specStatus]);
      totalsLine = `Total Species: ${rows.length}`;
    } else if (reportType === 'plywood-specs') {
      headers = ['Code', 'Product', 'Type', 'Manufacturer', 'Dimensions mm', 'Glue Class', 'Price'];
      rows = plywood.map((p) => [p.productCode, p.productName, p.plywoodType, p.manufacturer, `${p.lengthMm}×${p.widthMm}×${p.thicknessMm}`, p.glueClass, p.pricePerSheet ?? 'UNPRICED']);
      totalsLine = `Total Plywood Specs: ${rows.length}`;
    } else if (reportType === 'industrial-panels') {
      headers = ['Code', 'Product', 'Category', 'Color', 'Dimensions mm', 'Density', 'Price'];
      rows = industrialPanels.map((p) => [p.materialCode, p.productName, p.category, p.colorCode, `${p.lengthMm}×${p.widthMm}×${p.thicknessMm}`, p.densityKgM3, p.pricePerSheet ?? 'UNPRICED']);
      totalsLine = `Total Panel Specs: ${rows.length}`;
    } else if (reportType === 'sheet-inventory') {
      headers = ['Sheet ID', 'Material', 'Dimensions mm', 'Qty', 'Location', 'Status'];
      rows = sheetInventory.map((s) => [s.sheetCode, s.materialName, `${s.lengthMm}×${s.widthMm}×${s.thicknessMm}`, s.quantity, s.location, s.status]);
      totalsLine = `Total Sheet Stock Quantity: ${sheetInventory.reduce((a, b) => a + b.quantity, 0)}`;
    } else if (reportType === 'offcut-inventory') {
      headers = ['Offcut ID', 'Material', 'Dimensions mm', 'Location', 'Status', 'Created'];
      rows = offcuts.map((o) => [o.offcutCode, o.materialName, `${o.lengthMm}×${o.widthMm}×${o.thicknessMm}`, o.location, o.status, o.createdAt.slice(0, 10)]);
      totalsLine = `Total Offcuts: ${rows.length}`;
    } else if (reportType === 'edge-banding') {
      const eb = calculateEdgeBanding(projectParts, activeProject?.edgeWastePct ?? 10);
      methodology = `4-edge perimeter sum + ${eb.wastePct}% waste`;
      units = 'Metres (m), mm';
      if (eb.hasMissingPrices) warnings.push(`Missing prices: ${eb.missingPriceItems.join(', ')}`);
      headers = ['Material', 'Thickness', 'Color', 'Net m', 'Total m', 'Rolls (100m)', 'Est Cost'];
      rows = eb.groups.map((g) => [g.material, `${g.thicknessMm}mm`, g.color, g.netLengthMeters.toFixed(2), g.totalRequiredMeters.toFixed(2), g.rollsNeeded100m, g.estimatedCost !== null ? g.estimatedCost.toFixed(2) : 'UNPRICED']);
      totalsLine = `Total Required: ${eb.totalRequiredMeters.toFixed(2)} m | Known Cost: ${eb.totalKnownCost.toFixed(2)}`;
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
      totalsLine = opt
        ? `Sheets: ${opt.sheetsRequired} | Overall Efficiency: ${opt.efficiencyPct.toFixed(1)}% | Waste: ${opt.wastePct.toFixed(1)}%`
        : '';
    } else {
      // cut-list or project-summary
      headers = ['Part Code', 'Part Name', 'Material', 'L×W×T mm', 'Qty', 'Grain', 'Edges'];
      rows = projectParts.map((p) => [p.partCode, p.partName, p.materialName, `${p.lengthMm}×${p.widthMm}×${p.thicknessMm}`, p.quantity, p.grainDirection, formatEdgeSummary(p)]);
      totalsLine = `Line Items: ${projectParts.length} | Total Pieces: ${projectParts.reduce((s, p) => s + p.quantity, 0)}`;
    }

    return { headers, rows, warnings, methodology, units, totalsLine };
  }, [reportType, timberSpecies, plywood, industrialPanels, sheetInventory, offcuts, projectParts, activeProject, catalogMap, opt]);

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <select
          aria-label="Select report type"
          value={reportType}
          onChange={(e) => setReportType(e.target.value as ReportType)}
          className="px-3 py-1.5 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
        >
          {Object.entries(REPORT_LABELS).map(([k, label]) => (
            <option key={k} value={k}>{label}</option>
          ))}
        </select>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportReportPdf({
                title: REPORT_LABELS[reportType],
                projectName: activeProject?.name || 'TIMIS Catalog',
                methodology: built.methodology,
                units: built.units,
                warnings: built.warnings,
                headers: built.headers,
                rows: built.rows,
                totalsLine: built.totalsLine,
                filename: `timis-${reportType}.pdf`,
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-amber-600 text-white hover:bg-amber-700"
          >
            <Download className="w-3.5 h-3.5" /> PDF
          </button>
          <button
            type="button"
            onClick={() =>
              exportXlsxFile(
                [{ name: reportType.slice(0, 28), rows: [built.headers, ...built.rows] }],
                `timis-${reportType}.xlsx`
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700"
          >
            <Download className="w-3.5 h-3.5" /> Excel XLSX
          </button>
          <button
            type="button"
            onClick={() => exportCsvFile([built.headers, ...built.rows], `timis-${reportType}.csv`)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={() => exportJsonFile({ reportType, ...built }, `timis-${reportType}.json`)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700"
          >
            <Download className="w-3.5 h-3.5" /> JSON
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
        <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
          <h2 className="text-base font-bold">{REPORT_LABELS[reportType]}</h2>
          <div className="text-xs text-slate-500 mt-0.5">
            Project: {activeProject?.name} · Methodology: {built.methodology} · Units: {built.units}
          </div>
        </div>

        {built.warnings.length > 0 && (
          <div className="p-3 rounded bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
            {built.warnings.join(' | ')}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-start">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                {built.headers.map((h) => (
                  <th key={h} className="py-2 px-3 text-start font-medium">{h}</th>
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
                  <tr key={i}>
                    {r.map((cell, ci) => (
                      <td key={ci} className="py-2 px-3 font-mono">{String(cell)}</td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {built.totalsLine && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs font-semibold font-mono">
            {built.totalsLine}
          </div>
        )}
      </div>
    </div>
  );
};
