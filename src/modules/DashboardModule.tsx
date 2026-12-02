import React from 'react';
import { ArrowRight, AlertTriangle } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { formatInt, formatNumber, MODULE_LABELS } from '../config/i18n';
import { buildCatalogPriceMap, calculateProjectCost } from '../engines/costing';
import { calculateEdgeBanding } from '../engines/edgeBanding';

export const DashboardModule: React.FC = () => {
  const {
    settings,
    projects,
    activeProjectId,
    setActiveProjectId,
    setRoute,
    parts,
    timberSpecies,
    plywood,
    industrialPanels,
    sheetInventory,
    offcuts,
    cuttingLayouts,
  } = useApp();

  const numSys = settings.numerals;
  const lang = settings.language;
  const activeProject = projects.find((p) => p.id === activeProjectId) || projects[0];
  const projectParts = parts.filter((p) => p.projectId === activeProject?.id);
  const totalPieces = projectParts.reduce((s, p) => s + p.quantity, 0);
  const totalAreaM2 = projectParts.reduce(
    (s, p) => s + ((p.widthMm * p.lengthMm) / 1_000_000) * p.quantity,
    0
  );

  const catalogMap = buildCatalogPriceMap(plywood, industrialPanels);
  const activeCost = activeProject
    ? calculateProjectCost({
        project: activeProject,
        parts: projectParts,
        catalogMap,
        pricingModel: 'per-sheet',
        optimization: cuttingLayouts.find((l) => l.projectId === activeProject.id) ?? null,
      })
    : null;

  const edgeSummary = calculateEdgeBanding(projectParts, activeProject?.edgeWastePct ?? 10);
  const availableOffcuts = offcuts.filter((o) => o.status === 'available');
  const totalStockSheets = sheetInventory
    .filter((s) => s.status === 'full' || s.status === 'partial')
    .reduce((s, item) => s + item.quantity, 0);

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {lang === 'ar' ? 'قطع المشروع النشط' : 'Active Project Parts'}
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatInt(totalPieces, numSys)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {formatNumber(totalAreaM2, 2, numSys)} m² net area · {formatInt(projectParts.length, numSys)} line items
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {lang === 'ar' ? 'مخزون الألواح والفضلات' : 'Sheet Stock & Offcuts'}
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatInt(totalStockSheets, numSys)} / {formatInt(availableOffcuts.length, numSys)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Full/partial sheets · Reusable remnants
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {lang === 'ar' ? 'طول شريط الحافة المطلوب' : 'Edge-Banding Required'}
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatNumber(edgeSummary.totalRequiredMeters, 1, numSys)} m
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Includes {formatInt(activeProject?.edgeWastePct ?? 10, numSys)}% allowance · {formatInt(edgeSummary.groups.length, numSys)} specs
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {lang === 'ar' ? 'التكلفة التقديرية للمشروع' : 'Estimated Project Cost'}
          </div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {activeProject?.currency || 'USD'} {formatNumber(activeCost?.totalCost ?? 0, 2, numSys)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {timberSpecies.length} species · {plywood.length + industrialPanels.length} sheet specs
          </div>
        </div>
      </section>

      {activeCost && activeCost.missingPriceWarnings.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-sm text-amber-900 dark:text-amber-200">
            <div className="font-semibold">Missing Material Price Warnings ({activeCost.missingPriceWarnings.length})</div>
            <ul className="mt-1 list-disc list-inside text-xs space-y-0.5">
              {activeCost.missingPriceWarnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Main Split: Active Projects + Engineering Quick Launch */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col">
          <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'ar' ? 'مشاريع التصنيع النشطة' : 'Production Projects'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Select a project to inspect cut lists, cutting layouts, labels, and costing.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRoute('projects')}
              className="px-3 py-1.5 text-xs font-medium rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 whitespace-nowrap shrink-0"
            >
              Manage Projects
            </button>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm text-start">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2 pe-3 font-medium text-start">Code</th>
                  <th className="py-2 pe-3 font-medium text-start">Project</th>
                  <th className="py-2 pe-3 font-medium text-start">Client</th>
                  <th className="py-2 pe-3 font-medium text-end">Parts</th>
                  <th className="py-2 pe-3 font-medium text-start">Status</th>
                  <th className="py-2 font-medium text-end">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {projects.map((prj) => {
                  const prjQty = parts
                    .filter((p) => p.projectId === prj.id)
                    .reduce((s, p) => s + p.quantity, 0);
                  const isSelected = prj.id === activeProject?.id;
                  return (
                    <tr
                      key={prj.id}
                      className={
                        isSelected
                          ? 'bg-amber-50/50 dark:bg-amber-950/20'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }
                    >
                      <td className="py-2.5 pe-3 font-mono text-xs whitespace-nowrap">{prj.projectCode}</td>
                      <td className="py-2.5 pe-3 font-medium text-slate-900 dark:text-slate-100">{prj.name}</td>
                      <td className="py-2.5 pe-3 text-slate-600 dark:text-slate-400">{prj.client}</td>
                      <td className="py-2.5 pe-3 text-end font-mono tabular-nums">{formatInt(prjQty, numSys)}</td>
                      <td className="py-2.5 pe-3 text-xs text-slate-600 dark:text-slate-400 capitalize">
                        {prj.status} · v{prj.version}
                      </td>
                      <td className="py-2.5 text-end">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveProjectId(prj.id);
                            setRoute('optimization');
                          }}
                          className="text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline whitespace-nowrap"
                        >
                          Optimize
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'ar' ? 'مسار التحضير الصناعي' : 'Manufacturing Pipeline'}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Connected workflows backed by local IndexedDB storage.
            </p>
            <div className="mt-4 space-y-2">
              {(
                [
                  'timber-calc',
                  'cut-list',
                  'optimization',
                  'identification',
                  'edge-banding',
                  'offcuts',
                  'reports',
                ] as const
              ).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoute(r)}
                  className="w-full flex items-center justify-between px-3 py-2 text-sm font-medium rounded-md border border-slate-200 dark:border-slate-800 hover:border-amber-500 dark:hover:border-amber-500 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <span>{MODULE_LABELS[r][lang]}</span>
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
