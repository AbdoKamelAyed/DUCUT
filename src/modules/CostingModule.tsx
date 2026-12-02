import React, { useMemo, useState } from 'react';
import { AlertTriangle, Plus, Save, Trash2 } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { formatNumber } from '../config/i18n';
import { buildCatalogPriceMap, calculateProjectCost } from '../engines/costing';

export const CostingModule: React.FC = () => {
  const {
    projects,
    activeProjectId,
    parts,
    plywood,
    industrialPanels,
    cuttingLayouts,
    saveRecord,
    settings,
    notify,
  } = useApp();

  const numSys = settings.numerals;
  const activeProject = projects.find((p) => p.id === activeProjectId) || projects[0];
  const [pricingModel, setPricingModel] = useState<'per-sheet' | 'per-area' | 'per-volume'>('per-sheet');
  const [newExpLabel, setNewExpLabel] = useState('');
  const [newExpAmt, setNewExpAmt] = useState('');

  const projectParts = useMemo(
    () => parts.filter((p) => p.projectId === activeProject?.id),
    [parts, activeProject?.id]
  );

  const catalogMap = useMemo(
    () => buildCatalogPriceMap(plywood, industrialPanels),
    [plywood, industrialPanels]
  );

  const latestOpt = useMemo(
    () => cuttingLayouts.find((c) => c.projectId === activeProject?.id) || null,
    [cuttingLayouts, activeProject?.id]
  );

  const cost = useMemo(() => {
    if (!activeProject) return null;
    return calculateProjectCost({
      project: activeProject,
      parts: projectParts,
      catalogMap,
      pricingModel,
      optimization: latestOpt,
    });
  }, [activeProject, projectParts, catalogMap, pricingModel, latestOpt]);

  if (!activeProject || !cost) return null;

  const updateProjectField = async (patch: Partial<typeof activeProject>) => {
    await saveRecord('projects', {
      ...activeProject,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-sm">{activeProject.name}</span>
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
            {(
              [
                ['per-sheet', 'Per-Sheet Model'],
                ['per-area', 'Area-Based (m²)'],
                ['per-volume', 'Volume-Based (m³)'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => setPricingModel(m)}
                className={`px-2.5 py-1 rounded font-medium ${
                  pricingModel === m ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={async () => {
            await saveRecord('cost_records', cost);
            notify('Saved cost estimate record to IndexedDB.', 'success');
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-amber-600 text-white hover:bg-amber-700"
        >
          <Save className="w-3.5 h-3.5" /> Save Cost Record
        </button>
      </div>

      {cost.missingPriceWarnings.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-lg p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-900 dark:text-amber-200">
            <div className="font-semibold text-sm">Missing Material Price Warnings</div>
            <p className="mt-0.5">Missing prices are explicitly excluded rather than silently treated as zero:</p>
            <ul className="mt-1 list-disc list-inside space-y-0.5">
              {cost.missingPriceWarnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3 text-sm">
          <h3 className="font-semibold">Allowance & Processing Parameters</h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="block">
              <span className="text-slate-500">Material Waste Allowance (%)</span>
              <input
                type="number"
                value={activeProject.materialWasteAllowancePct}
                onChange={(e) => void updateProjectField({ materialWasteAllowancePct: Number(e.target.value) })}
                className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
              />
            </label>
            <label className="block">
              <span className="text-slate-500">Edge Waste Allowance (%)</span>
              <input
                type="number"
                value={activeProject.edgeWastePct}
                onChange={(e) => void updateProjectField({ edgeWastePct: Number(e.target.value) })}
                className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
              />
            </label>
            <label className="block">
              <span className="text-slate-500">Adhesive Cost ({activeProject.currency}/m²)</span>
              <input
                type="number"
                step="0.1"
                value={activeProject.adhesiveCostPerSqm}
                onChange={(e) => void updateProjectField({ adhesiveCostPerSqm: Number(e.target.value) })}
                className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
              />
            </label>
            <label className="block">
              <span className="text-slate-500">Saw / CNC Processing ({activeProject.currency}/sheet)</span>
              <input
                type="number"
                step="1"
                value={activeProject.processingCostPerSheet}
                onChange={(e) => void updateProjectField({ processingCostPerSheet: Number(e.target.value) })}
                className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
              />
            </label>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
            <div className="font-semibold">Additional Material Expenses</div>
            <div className="flex gap-2">
              <input
                placeholder="Expense item"
                value={newExpLabel}
                onChange={(e) => setNewExpLabel(e.target.value)}
                className="flex-1 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <input
                type="number"
                placeholder="Amount"
                value={newExpAmt}
                onChange={(e) => setNewExpAmt(e.target.value)}
                className="w-24 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newExpLabel.trim() || !Number.isFinite(Number(newExpAmt))) return;
                  void updateProjectField({
                    additionalExpenses: [
                      ...activeProject.additionalExpenses,
                      { id: `exp_${Date.now()}`, label: newExpLabel.trim(), amount: Number(newExpAmt) },
                    ],
                  });
                  setNewExpLabel('');
                  setNewExpAmt('');
                }}
                className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-600"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            {activeProject.additionalExpenses.map((ex) => (
              <div key={ex.id} className="flex items-center justify-between py-1">
                <span>{ex.label}</span>
                <div className="flex items-center gap-2 font-mono">
                  <span>{activeProject.currency} {formatNumber(ex.amount, 2, numSys)}</span>
                  <button
                    type="button"
                    onClick={() =>
                      void updateProjectField({
                        additionalExpenses: activeProject.additionalExpenses.filter((x) => x.id !== ex.id),
                      })
                    }
                    className="text-red-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
          <h3 className="text-base font-semibold">Cost Breakdown ({activeProject.currency})</h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {[
              ['Sheet / Panel Material Cost', cost.materialCost],
              ['Material Waste Allowance', cost.wasteAllowanceCost],
              ['Edge-Banding Cost (incl. waste)', cost.edgeBandingCost],
              ['Adhesive & Bonding Cost', cost.adhesiveCost],
              ['Processing & Sawing Allowance', cost.processingCost],
              ['Additional Expenses', cost.additionalExpensesCost],
            ].map(([label, amount]) => (
              <div key={String(label)} className="py-2.5 flex justify-between">
                <span className="text-slate-600 dark:text-slate-300">{label}</span>
                <span className="font-mono tabular-nums font-medium">
                  {activeProject.currency} {formatNumber(Number(amount), 2, numSys)}
                </span>
              </div>
            ))}
            <div className="py-3 flex justify-between text-base font-bold">
              <span>Total Estimated Production Cost</span>
              <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400">
                {activeProject.currency} {formatNumber(cost.totalCost, 2, numSys)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
