import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  CircleDollarSign,
  Cloud,
  FileSpreadsheet,
  Layers,
  ListChecks,
  Recycle,
  Rocket,
  Ruler,
  ScanQrCode,
  Scissors,
  Warehouse,
} from 'lucide-react';
import { useApp } from '../app/AppContext';
import { useFirebase } from '../firebase/FirebaseContext';
import { formatInt, formatNumber, MODULE_LABELS } from '../config/i18n';
import { buildCatalogPriceMap, calculateProjectCost } from '../engines/costing';
import { calculateEdgeBanding } from '../engines/edgeBanding';

const PIPELINE_STEPS = [
  {
    route: 'timber-calc',
    icon: Calculator,
    iconBg: 'bg-amber-500/12 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300',
    hoverBorder: 'hover:border-amber-300 dark:hover:border-amber-700/70',
  },
  {
    route: 'cut-list',
    icon: ListChecks,
    iconBg: 'bg-sky-500/12 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300',
    hoverBorder: 'hover:border-sky-300 dark:hover:border-sky-700/70',
  },
  {
    route: 'optimization',
    icon: Scissors,
    iconBg: 'bg-orange-500/12 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300',
    hoverBorder: 'hover:border-orange-300 dark:hover:border-orange-700/70',
  },
  {
    route: 'identification',
    icon: ScanQrCode,
    iconBg: 'bg-cyan-500/12 dark:bg-cyan-500/15 text-cyan-700 dark:text-cyan-300',
    hoverBorder: 'hover:border-cyan-300 dark:hover:border-cyan-700/70',
  },
  {
    route: 'edge-banding',
    icon: Ruler,
    iconBg: 'bg-teal-500/12 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300',
    hoverBorder: 'hover:border-teal-300 dark:hover:border-teal-700/70',
  },
  {
    route: 'offcuts',
    icon: Recycle,
    iconBg: 'bg-emerald-500/12 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    hoverBorder: 'hover:border-emerald-300 dark:hover:border-emerald-700/70',
  },
  {
    route: 'reports',
    icon: FileSpreadsheet,
    iconBg: 'bg-indigo-500/12 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
    hoverBorder: 'hover:border-indigo-300 dark:hover:border-indigo-700/70',
  },
] as const;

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

  const { user, clients } = useFirebase();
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

  const costTotal = activeCost?.totalCost || 0;
  const costSegments = activeCost && costTotal > 0
    ? [
        {
          label: 'Material',
          pct: (activeCost.materialCost / costTotal) * 100,
          barClass: 'bg-cyan-500',
          dotClass: 'text-cyan-600 dark:text-cyan-400',
        },
        {
          label: 'Edge Banding',
          pct: (activeCost.edgeBandingCost / costTotal) * 100,
          barClass: 'bg-emerald-500',
          dotClass: 'text-emerald-600 dark:text-emerald-400',
        },
        {
          label: 'Processing & Bond',
          pct: ((activeCost.processingCost + activeCost.adhesiveCost) / costTotal) * 100,
          barClass: 'bg-amber-500',
          dotClass: 'text-amber-600 dark:text-amber-400',
        },
        {
          label: 'Allowance & Extras',
          pct: ((activeCost.wasteAllowanceCost + activeCost.additionalExpensesCost) / costTotal) * 100,
          barClass: 'bg-violet-500',
          dotClass: 'text-violet-600 dark:text-violet-400',
        },
      ].filter((s) => s.pct > 0.2)
    : [];

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white/95 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              {lang === 'ar' ? 'قطع المشروع النشط' : 'Active Project Parts'}
            </span>
            <span className="w-8 h-8 rounded-lg bg-sky-500/12 dark:bg-sky-500/15 flex items-center justify-center text-sky-700 dark:text-sky-300 shrink-0">
              <Layers className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatInt(totalPieces, numSys)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {formatNumber(totalAreaM2, 2, numSys)} m² net area · {formatInt(projectParts.length, numSys)} line items
          </div>
          <div className="mt-3 h-1 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full w-3/4 rounded-full bg-sky-500" />
          </div>
        </div>

        <div className="bg-white/95 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              {lang === 'ar' ? 'مخزون الألواح والفضلات' : 'Sheet Stock & Offcuts'}
            </span>
            <span className="w-8 h-8 rounded-lg bg-emerald-500/12 dark:bg-emerald-500/15 flex items-center justify-center text-emerald-700 dark:text-emerald-300 shrink-0">
              <Warehouse className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatInt(totalStockSheets, numSys)} / {formatInt(availableOffcuts.length, numSys)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Full/partial sheets · Reusable remnants
          </div>
          <div className="mt-3 h-1 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full w-2/3 rounded-full bg-emerald-500" />
          </div>
        </div>

        <div className="bg-white/95 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              {lang === 'ar' ? 'طول شريط الحافة المطلوب' : 'Edge-Banding Required'}
            </span>
            <span className="w-8 h-8 rounded-lg bg-amber-500/12 dark:bg-amber-500/15 flex items-center justify-center text-amber-700 dark:text-amber-300 shrink-0">
              <Ruler className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatNumber(edgeSummary.totalRequiredMeters, 1, numSys)} m
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Includes {formatInt(activeProject?.edgeWastePct ?? 10, numSys)}% allowance · {formatInt(edgeSummary.groups.length, numSys)} specs
          </div>
          <div className="mt-3 h-1 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full w-4/5 rounded-full bg-amber-500" />
          </div>
        </div>

        <div className="bg-white/95 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              {lang === 'ar' ? 'التكلفة التقديرية للمشروع' : 'Estimated Project Cost'}
            </span>
            <span className="w-8 h-8 rounded-lg bg-indigo-500/12 dark:bg-indigo-500/15 flex items-center justify-center text-indigo-700 dark:text-indigo-300 shrink-0">
              <CircleDollarSign className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {activeProject?.currency || 'USD'} {formatNumber(activeCost?.totalCost ?? 0, 2, numSys)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {timberSpecies.length} species · {plywood.length + industrialPanels.length} sheet specs
          </div>
          <div className="mt-3 h-1 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full w-5/6 rounded-full bg-indigo-500" />
          </div>
        </div>
      </section>

      {activeCost && activeCost.missingPriceWarnings.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-xl p-4 flex items-start gap-3">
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
        <div className="lg:col-span-2 bg-white/95 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div>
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
                className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-sky-600 hover:bg-sky-500 text-white shadow-xs whitespace-nowrap shrink-0"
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
                    const statusTone =
                      prj.status === 'in-production'
                        ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                        : prj.status === 'active'
                        ? 'text-cyan-700 dark:text-cyan-400 font-medium'
                        : prj.status === 'completed'
                        ? 'text-violet-700 dark:text-violet-400 font-medium'
                        : prj.status === 'archived'
                        ? 'text-amber-700 dark:text-amber-400 font-medium'
                        : 'text-slate-600 dark:text-slate-400';
                    return (
                      <tr
                        key={prj.id}
                        className={
                          isSelected
                            ? 'bg-gradient-to-r from-cyan-50/80 to-indigo-50/50 dark:from-cyan-950/35 dark:to-indigo-950/20'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }
                      >
                        <td className="py-2.5 pe-3 font-mono text-xs font-semibold text-cyan-700 dark:text-cyan-300 whitespace-nowrap">
                          {prj.projectCode}
                        </td>
                        <td className="py-2.5 pe-3 font-medium text-slate-900 dark:text-slate-100">{prj.name}</td>
                        <td className="py-2.5 pe-3 text-slate-600 dark:text-slate-400">{prj.client}</td>
                        <td className="py-2.5 pe-3 text-end font-mono tabular-nums font-medium">{formatInt(prjQty, numSys)}</td>
                        <td className={`py-2.5 pe-3 text-xs capitalize whitespace-nowrap ${statusTone}`}>
                          {prj.status} · v{prj.version}
                        </td>
                        <td className="py-2.5 text-end">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveProjectId(prj.id);
                              setRoute('optimization');
                            }}
                            className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline whitespace-nowrap"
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

            {costSegments.length > 0 && (
              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Active Project Cost Allocation ({activeProject?.projectCode})
                  </span>
                  <span className="font-mono text-violet-700 dark:text-violet-300 font-semibold">
                    {activeProject?.currency || 'USD'} {formatNumber(costTotal, 2, numSys)}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full overflow-hidden flex gap-0.5 bg-slate-100 dark:bg-slate-800">
                  {costSegments.map((seg) => (
                    <div
                      key={seg.label}
                      style={{ width: `${seg.pct}%` }}
                      className={`${seg.barClass} h-full`}
                      title={`${seg.label}: ${seg.pct.toFixed(1)}%`}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                  {costSegments.map((seg) => (
                    <span key={seg.label} className="whitespace-nowrap">
                      <strong className={seg.dotClass}>■</strong> {seg.label} ({seg.pct.toFixed(0)}%)
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
              <Cloud className="w-4 h-4 text-cyan-500 shrink-0" />
              <span>
                {user
                  ? `Firebase Client Vault connected (${clients.length} client record(s) synced)`
                  : 'Connect Google Sign-In to store client accounts & quotes in Firebase Firestore'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRoute('clients')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-200 whitespace-nowrap"
              >
                <Cloud className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" /> Clients & APIs
              </button>
              <button
                type="button"
                onClick={() => setRoute('deployment')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-200 whitespace-nowrap"
              >
                <Rocket className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" /> CI/CD & Node.js
              </button>
            </div>
          </div>
        </div>

        <div className="bg-white/95 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'ar' ? 'مسار التحضير الصناعي' : 'Manufacturing Pipeline'}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Connected workflows backed by IndexedDB, Node.js compute APIs, and Firestore.
            </p>
            <div className="mt-4 space-y-2">
              {PIPELINE_STEPS.map(({ route: r, icon: Icon, iconBg, hoverBorder }) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoute(r)}
                  className={`w-full flex items-center justify-between px-3 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-800 ${hoverBorder} hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className={`w-7 h-7 rounded-md flex items-center justify-center shadow-xs shrink-0 ${iconBg}`}>
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <span className="truncate">{MODULE_LABELS[r][lang]}</span>
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
