import React, { useMemo, useState } from 'react';
import { Plus, Trash2, Save } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { formatNumber } from '../config/i18n';
import { analyzeLayeredMaterial } from '../engines/layeredMaterials';
import type { LayeredMaterialTemplate, MaterialLayer } from '../types/domain';

export const LayeredMaterialsModule: React.FC = () => {
  const { layeredTemplates, saveRecord, removeRecord, settings, notify } = useApp();
  const numSys = settings.numerals;

  const [draft, setDraft] = useState<LayeredMaterialTemplate>(
    () =>
      layeredTemplates[0] ?? {
        id: `lay_${Date.now()}`,
        name: 'Custom Composite Stack',
        code: 'COMP-01',
        description: 'Multi-layer industrial panel lamination stack',
        sheetWidthMm: 1220,
        sheetLengthMm: 2440,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        layers: [
          {
            id: 'l1',
            position: 1,
            materialType: 'Decorative Laminate',
            name: 'Top HPL 0.8mm',
            manufacturer: 'Egger',
            thicknessMm: 0.8,
            adhesiveThicknessMm: 0.1,
            densityKgM3: 1400,
            surfaceCharacteristics: 'Matte',
            costPerSqm: 12,
            notes: '',
          },
        ],
      }
  );

  const analysis = useMemo(() => {
    try {
      return { data: analyzeLayeredMaterial(draft), error: null };
    } catch (err) {
      return { data: null, error: err instanceof Error ? err.message : 'Invalid layer configuration' };
    }
  }, [draft]);

  const addLayer = () => {
    const nextPos = draft.layers.length + 1;
    const newLayer: MaterialLayer = {
      id: `layer_${Date.now()}`,
      position: nextPos,
      materialType: 'Core Substrate',
      name: `Layer ${nextPos}`,
      manufacturer: 'Generic',
      thicknessMm: 18,
      adhesiveThicknessMm: 0.1,
      densityKgM3: 720,
      surfaceCharacteristics: 'Calibrated',
      costPerSqm: 10,
      notes: '',
    };
    setDraft({ ...draft, layers: [...draft.layers, newLayer] });
  };

  const handleSaveTemplate = async () => {
    if (!draft.name.trim()) {
      notify('Template name is required.', 'error');
      return;
    }
    if (analysis.error) {
      notify(analysis.error, 'error');
      return;
    }
    const saved: LayeredMaterialTemplate = {
      ...draft,
      updatedAt: new Date().toISOString(),
    };
    await saveRecord('layered_materials', saved);
    notify(`Saved layered template "${saved.name}".`, 'success');
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Load saved layered template"
            value={draft.id}
            onChange={(e) => {
              const found = layeredTemplates.find((t) => t.id === e.target.value);
              if (found) setDraft(found);
            }}
            className="px-3 py-1.5 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            {layeredTemplates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.code} · {t.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() =>
              setDraft({
                ...draft,
                id: `lay_${Date.now()}`,
                name: `${draft.name} (Copy)`,
                code: `COMP-${Math.floor(Math.random() * 900 + 100)}`,
              })
            }
            className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            New Template
          </button>
          {layeredTemplates.length > 1 && (
            <button
              type="button"
              onClick={async () => {
                await removeRecord('layered_materials', draft.id);
                notify('Template removed.', 'info');
              }}
              className="px-2.5 py-1.5 text-xs font-medium rounded-md text-red-600 border border-red-200 dark:border-red-900"
            >
              Delete
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleSaveTemplate}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-sky-600 text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
        >
          <Save className="w-3.5 h-3.5" /> Save Reusable Template
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-sm">
            <label className="sm:col-span-2 block">
              <span className="text-xs text-slate-500">Configuration Name</span>
              <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            </label>
            <label className="block">
              <span className="text-xs text-slate-500">Sheet Length (mm)</span>
              <input type="number" value={draft.sheetLengthMm} onChange={(e) => setDraft({ ...draft, sheetLengthMm: Number(e.target.value) })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
            </label>
            <label className="block">
              <span className="text-xs text-slate-500">Sheet Width (mm)</span>
              <input type="number" value={draft.sheetWidthMm} onChange={(e) => setDraft({ ...draft, sheetWidthMm: Number(e.target.value) })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
            </label>
          </div>

          <div className="flex items-center justify-between pt-2">
            <h3 className="text-sm font-semibold">Layer Stack (Top to Bottom)</h3>
            <button
              type="button"
              onClick={addLayer}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Plus className="w-3.5 h-3.5" /> Add Layer
            </button>
          </div>

          <div className="space-y-2">
            {draft.layers.map((layer, idx) => (
              <div
                key={layer.id}
                className="grid grid-cols-12 gap-2 items-end p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs"
              >
                <div className="col-span-12 sm:col-span-3">
                  <span className="text-slate-500">Layer {idx + 1} Name</span>
                  <input
                    value={layer.name}
                    onChange={(e) => {
                      const next = [...draft.layers];
                      next[idx] = { ...layer, name: e.target.value };
                      setDraft({ ...draft, layers: next });
                    }}
                    className="mt-1 w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div className="col-span-6 sm:col-span-2">
                  <span className="text-slate-500">Type</span>
                  <input
                    value={layer.materialType}
                    onChange={(e) => {
                      const next = [...draft.layers];
                      next[idx] = { ...layer, materialType: e.target.value };
                      setDraft({ ...draft, layers: next });
                    }}
                    className="mt-1 w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div className="col-span-6 sm:col-span-2">
                  <span className="text-slate-500">Thick (mm)</span>
                  <input
                    type="number"
                    step="0.05"
                    value={layer.thicknessMm}
                    onChange={(e) => {
                      const next = [...draft.layers];
                      next[idx] = { ...layer, thicknessMm: Number(e.target.value) };
                      setDraft({ ...draft, layers: next });
                    }}
                    className="mt-1 w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                  />
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <span className="text-slate-500">Glue (mm)</span>
                  <input
                    type="number"
                    step="0.01"
                    value={layer.adhesiveThicknessMm}
                    onChange={(e) => {
                      const next = [...draft.layers];
                      next[idx] = { ...layer, adhesiveThicknessMm: Number(e.target.value) };
                      setDraft({ ...draft, layers: next });
                    }}
                    className="mt-1 w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                  />
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <span className="text-slate-500">Cost / m²</span>
                  <input
                    type="number"
                    step="0.1"
                    value={layer.costPerSqm ?? ''}
                    onChange={(e) => {
                      const next = [...draft.layers];
                      next[idx] = {
                        ...layer,
                        costPerSqm: e.target.value === '' ? null : Number(e.target.value),
                      };
                      setDraft({ ...draft, layers: next });
                    }}
                    className="mt-1 w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                  />
                </div>
                <div className="col-span-4 sm:col-span-1 text-end">
                  <button
                    type="button"
                    disabled={draft.layers.length <= 1}
                    onClick={() =>
                      setDraft({
                        ...draft,
                        layers: draft.layers
                          .filter((l) => l.id !== layer.id)
                          .map((l, i) => ({ ...l, position: i + 1 })),
                      })
                    }
                    aria-label={`Remove ${layer.name}`}
                    className="p-1.5 text-slate-500 hover:text-red-600 disabled:opacity-30"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
          <h3 className="text-base font-semibold">Composite Stack Summary</h3>
          {analysis.error ? (
            <div className="p-3 text-xs rounded bg-red-50 text-red-700 border border-red-200">
              {analysis.error}
            </div>
          ) : analysis.data ? (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded border border-slate-200 dark:border-slate-800">
                  <div className="text-xs text-slate-500">Total Thickness</div>
                  <div className="font-mono text-lg font-bold tabular-nums">
                    {formatNumber(analysis.data.totalThicknessMm, 2, numSys)} mm
                  </div>
                </div>
                <div className="p-3 rounded border border-slate-200 dark:border-slate-800">
                  <div className="text-xs text-slate-500">Sheet Weight</div>
                  <div className="font-mono text-lg font-bold tabular-nums">
                    {formatNumber(analysis.data.estimatedSheetWeightKg, 1, numSys)} kg
                  </div>
                </div>
                <div className="p-3 rounded border border-slate-200 dark:border-slate-800">
                  <div className="text-xs text-slate-500">Cost / m²</div>
                  <div className="font-mono text-lg font-bold tabular-nums">
                    {analysis.data.costPerSqm !== null
                      ? `$${formatNumber(analysis.data.costPerSqm, 2, numSys)}`
                      : 'Unpriced'}
                  </div>
                </div>
                <div className="p-3 rounded border border-slate-200 dark:border-slate-800">
                  <div className="text-xs text-slate-500">Sheet Cost</div>
                  <div className="font-mono text-lg font-bold tabular-nums">
                    {analysis.data.estimatedSheetCost !== null
                      ? `$${formatNumber(analysis.data.estimatedSheetCost, 2, numSys)}`
                      : 'Unpriced'}
                  </div>
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-500 mb-1.5">Layer Contribution</div>
                <div className="space-y-1.5">
                  {analysis.data.layerBreakdown.map((lb) => (
                    <div key={lb.layerId} className="text-xs">
                      <div className="flex justify-between">
                        <span className="truncate">{lb.name}</span>
                        <span className="font-mono tabular-nums">
                          {formatNumber(lb.effectiveThicknessMm, 2, numSys)}mm ({formatNumber(lb.thicknessSharePct, 1, numSys)}%)
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded overflow-hidden mt-0.5">
                        <div
                          className="h-full bg-amber-600"
                          style={{ width: `${Math.max(2, lb.thicknessSharePct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {analysis.data.missingPriceLayers.length > 0 && (
                <div className="p-2.5 text-xs rounded bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300">
                  Missing cost/m² on: {analysis.data.missingPriceLayers.join(', ')}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
