import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Plus, Search, Trash2 } from 'lucide-react';
import { useApp } from '../app/AppContext';
import type { GrainDirection, IndustrialPanel, IndustrialPanelCategory } from '../types/domain';

const PANEL_CATEGORIES: IndustrialPanelCategory[] = [
  'MDF',
  'HDF',
  'Particleboard',
  'Chipboard',
  'OSB',
  'Plywood',
  'HPL',
  'Compact Laminate',
  'Acrylic',
  'Veneered',
  'Melamine',
  'Solid Surface',
  'Custom',
];

const CELL_INPUT =
  'w-full px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-sky-500 focus:bg-white dark:focus:bg-slate-900';

const PanelEditableRow: React.FC<{
  item: IndustrialPanel;
  onCommit: (next: IndustrialPanel) => Promise<void>;
  onDelete: (item: IndustrialPanel) => Promise<void>;
}> = ({ item, onCommit, onDelete }) => {
  const [draft, setDraft] = useState<IndustrialPanel>(item);

  useEffect(() => {
    setDraft(item);
  }, [item]);

  const commitIfValid = async (candidate: IndustrialPanel) => {
    if (!candidate.materialCode.trim() || !candidate.productName.trim()) {
      setDraft(item);
      return;
    }
    if (candidate.lengthMm <= 0 || candidate.widthMm <= 0 || candidate.thicknessMm <= 0) {
      setDraft(item);
      return;
    }
    if (JSON.stringify(candidate) !== JSON.stringify(item)) {
      await onCommit({ ...candidate, updatedAt: new Date().toISOString() });
    }
  };

  return (
    <tr className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30">
      <td className="py-1.5 px-2.5 w-28">
        <input
          aria-label={`Material code ${item.materialCode}`}
          value={draft.materialCode}
          onChange={(e) => setDraft({ ...draft, materialCode: e.target.value })}
          onBlur={() => void commitIfValid(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={`${CELL_INPUT} font-mono`}
        />
      </td>
      <td className="py-1.5 px-2 min-w-[165px]">
        <input
          aria-label={`Product name for ${item.materialCode}`}
          value={draft.productName}
          onChange={(e) => setDraft({ ...draft, productName: e.target.value })}
          onBlur={() => void commitIfValid(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={`${CELL_INPUT} font-semibold`}
        />
      </td>
      <td className="py-1.5 px-2 w-32">
        <select
          aria-label={`Category for ${item.materialCode}`}
          value={draft.category}
          onChange={(e) => {
            const next = { ...draft, category: e.target.value as IndustrialPanelCategory };
            setDraft(next);
            void commitIfValid(next);
          }}
          className={CELL_INPUT}
        >
          {PANEL_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </td>
      <td className="py-1.5 px-2 min-w-[115px]">
        <input
          aria-label={`Color for ${item.materialCode}`}
          value={draft.color}
          onChange={(e) => setDraft({ ...draft, color: e.target.value })}
          onBlur={() => void commitIfValid(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={CELL_INPUT}
        />
      </td>
      <td className="py-1.5 px-2 w-24">
        <select
          aria-label={`Grain direction for ${item.materialCode}`}
          value={draft.grainDirection}
          onChange={(e) => {
            const next = { ...draft, grainDirection: e.target.value as GrainDirection };
            setDraft(next);
            void commitIfValid(next);
          }}
          className={CELL_INPUT}
        >
          <option value="none">None</option>
          <option value="length">Length</option>
          <option value="width">Width</option>
        </select>
      </td>
      <td className="py-1.5 px-1.5 w-20">
        <input
          type="number"
          min={1}
          aria-label={`Length mm for ${item.materialCode}`}
          value={draft.lengthMm}
          onChange={(e) => setDraft({ ...draft, lengthMm: Number(e.target.value) })}
          onBlur={() => void commitIfValid(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={`${CELL_INPUT} text-end font-mono tabular-nums`}
        />
      </td>
      <td className="py-1.5 px-1.5 w-20">
        <input
          type="number"
          min={1}
          aria-label={`Width mm for ${item.materialCode}`}
          value={draft.widthMm}
          onChange={(e) => setDraft({ ...draft, widthMm: Number(e.target.value) })}
          onBlur={() => void commitIfValid(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={`${CELL_INPUT} text-end font-mono tabular-nums`}
        />
      </td>
      <td className="py-1.5 px-1.5 w-16">
        <input
          type="number"
          min={1}
          step="0.5"
          aria-label={`Thickness mm for ${item.materialCode}`}
          value={draft.thicknessMm}
          onChange={(e) => setDraft({ ...draft, thicknessMm: Number(e.target.value) })}
          onBlur={() => void commitIfValid(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={`${CELL_INPUT} text-end font-mono tabular-nums`}
        />
      </td>
      <td className="py-1.5 px-1.5 w-20">
        <input
          type="number"
          min={100}
          aria-label={`Density for ${item.materialCode}`}
          value={draft.densityKgM3}
          onChange={(e) => setDraft({ ...draft, densityKgM3: Number(e.target.value) })}
          onBlur={() => void commitIfValid(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={`${CELL_INPUT} text-end font-mono tabular-nums`}
        />
      </td>
      <td className="py-1.5 px-1.5 w-24">
        <input
          type="number"
          step="0.01"
          placeholder="Unpriced"
          aria-label={`Price per sheet for ${item.materialCode}`}
          value={draft.pricePerSheet ?? ''}
          onChange={(e) =>
            setDraft({
              ...draft,
              pricePerSheet: e.target.value === '' ? null : Number(e.target.value),
            })
          }
          onBlur={() => void commitIfValid(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={`${CELL_INPUT} text-end font-mono tabular-nums`}
        />
      </td>
      <td className="py-1.5 px-2.5 text-end whitespace-nowrap">
        <button
          type="button"
          onClick={() => void onDelete(item)}
          aria-label={`Delete ${item.productName}`}
          className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded hover:bg-red-50 dark:hover:bg-red-950/30"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </td>
    </tr>
  );
};

export const IndustrialPanelsModule: React.FC = () => {
  const { industrialPanels, saveRecord, removeRecord, settings, notify } = useApp();
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | IndustrialPanelCategory>('All');
  const codeRef = useRef<HTMLInputElement | null>(null);

  const buildBlank = (): IndustrialPanel => ({
    id: `pan_${Date.now()}`,
    materialCode: `PAN-${String(industrialPanels.length + 1).padStart(3, '0')}`,
    productName: '',
    category: 'MDF',
    manufacturer: 'TIMIS Custom',
    origin: 'Workshop',
    supplier: 'Direct',
    thicknessMm: 18,
    widthMm: 1220,
    lengthMm: 2440,
    weightKg: 38,
    densityKgM3: 720,
    surfaceType: 'Matte',
    coreType: 'E1 Core',
    color: 'Alpine White',
    colorCode: 'W1000',
    texture: 'ST9 Smooth',
    grainDirection: 'none',
    pricePerSheet: null,
    currency: settings.defaultCurrency,
    technicalSpecs: '',
    isCustom: true,
    updatedAt: new Date().toISOString(),
  });

  const [newRow, setNewRow] = useState<IndustrialPanel>(() => buildBlank());

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return industrialPanels.filter((p) => {
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.productName.toLowerCase().includes(q) ||
        p.materialCode.toLowerCase().includes(q) ||
        p.colorCode.toLowerCase().includes(q) ||
        p.manufacturer.toLowerCase().includes(q)
      );
    });
  }, [industrialPanels, query, categoryFilter]);

  const handleAddRow = async () => {
    if (!newRow.productName.trim() || !newRow.materialCode.trim()) {
      notify('Enter Material Code and Product Name in the quick-entry row.', 'error');
      codeRef.current?.focus();
      return;
    }
    if (newRow.widthMm <= 0 || newRow.lengthMm <= 0 || newRow.thicknessMm <= 0) {
      notify('Panel dimensions must be positive.', 'error');
      return;
    }
    await saveRecord('industrial_panels', {
      ...newRow,
      id: `pan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      updatedAt: new Date().toISOString(),
    });
    notify(`Saved industrial panel "${newRow.productName}".`, 'success');
    setNewRow(buildBlank());
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative min-w-[220px] flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-2.5" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search code, color code, panel..."
              aria-label="Search industrial panels"
              className="w-full ps-9 pe-3 py-1.5 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <select
            aria-label="Filter by panel category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'All' | IndustrialPanelCategory)}
            className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            <option value="All">All Categories</option>
            {PANEL_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => codeRef.current?.focus()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-sky-600 text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" /> Quick Entry Row
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
        <table className="w-full text-xs text-start">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <th className="py-2.5 px-2.5 text-start font-semibold">Code</th>
              <th className="py-2.5 px-2 text-start font-semibold">Product Name</th>
              <th className="py-2.5 px-2 text-start font-semibold">Category</th>
              <th className="py-2.5 px-2 text-start font-semibold">Color</th>
              <th className="py-2.5 px-2 text-start font-semibold">Grain</th>
              <th className="py-2.5 px-1.5 text-end font-semibold">L (mm)</th>
              <th className="py-2.5 px-1.5 text-end font-semibold">W (mm)</th>
              <th className="py-2.5 px-1.5 text-end font-semibold">T (mm)</th>
              <th className="py-2.5 px-1.5 text-end font-semibold">kg/m³</th>
              <th className="py-2.5 px-1.5 text-end font-semibold">Price ({settings.defaultCurrency})</th>
              <th className="py-2.5 px-2.5 text-end font-semibold">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            <tr data-testid="panel-new-row" className="bg-sky-50/50 dark:bg-sky-950/20">
              <td className="py-2 px-2.5 w-28">
                <input
                  ref={codeRef}
                  aria-label="New panel code"
                  value={newRow.materialCode}
                  onChange={(e) => setNewRow({ ...newRow, materialCode: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddRow()}
                  className={`${CELL_INPUT} font-mono`}
                />
              </td>
              <td className="py-2 px-2 min-w-[165px]">
                <input
                  aria-label="New panel product name"
                  placeholder="+ Product name & Enter"
                  value={newRow.productName}
                  onChange={(e) => setNewRow({ ...newRow, productName: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddRow()}
                  className={CELL_INPUT}
                />
              </td>
              <td className="py-2 px-2 w-32">
                <select
                  aria-label="New panel category"
                  value={newRow.category}
                  onChange={(e) => setNewRow({ ...newRow, category: e.target.value as IndustrialPanelCategory })}
                  className={CELL_INPUT}
                >
                  {PANEL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </td>
              <td className="py-2 px-2 min-w-[115px]">
                <input
                  aria-label="New panel color"
                  value={newRow.color}
                  onChange={(e) => setNewRow({ ...newRow, color: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddRow()}
                  className={CELL_INPUT}
                />
              </td>
              <td className="py-2 px-2 w-24">
                <select
                  aria-label="New panel grain"
                  value={newRow.grainDirection}
                  onChange={(e) => setNewRow({ ...newRow, grainDirection: e.target.value as GrainDirection })}
                  className={CELL_INPUT}
                >
                  <option value="none">None</option>
                  <option value="length">Length</option>
                  <option value="width">Width</option>
                </select>
              </td>
              <td className="py-2 px-1.5 w-20">
                <input
                  type="number"
                  min={1}
                  aria-label="New panel length"
                  value={newRow.lengthMm}
                  onChange={(e) => setNewRow({ ...newRow, lengthMm: Number(e.target.value) })}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddRow()}
                  className={`${CELL_INPUT} text-end font-mono tabular-nums`}
                />
              </td>
              <td className="py-2 px-1.5 w-20">
                <input
                  type="number"
                  min={1}
                  aria-label="New panel width"
                  value={newRow.widthMm}
                  onChange={(e) => setNewRow({ ...newRow, widthMm: Number(e.target.value) })}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddRow()}
                  className={`${CELL_INPUT} text-end font-mono tabular-nums`}
                />
              </td>
              <td className="py-2 px-1.5 w-16">
                <input
                  type="number"
                  min={1}
                  step="0.5"
                  aria-label="New panel thickness"
                  value={newRow.thicknessMm}
                  onChange={(e) => setNewRow({ ...newRow, thicknessMm: Number(e.target.value) })}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddRow()}
                  className={`${CELL_INPUT} text-end font-mono tabular-nums`}
                />
              </td>
              <td className="py-2 px-1.5 w-20">
                <input
                  type="number"
                  min={100}
                  aria-label="New panel density"
                  value={newRow.densityKgM3}
                  onChange={(e) => setNewRow({ ...newRow, densityKgM3: Number(e.target.value) })}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddRow()}
                  className={`${CELL_INPUT} text-end font-mono tabular-nums`}
                />
              </td>
              <td className="py-2 px-1.5 w-24">
                <input
                  type="number"
                  step="0.01"
                  placeholder="Price"
                  aria-label="New panel price"
                  value={newRow.pricePerSheet ?? ''}
                  onChange={(e) =>
                    setNewRow({
                      ...newRow,
                      pricePerSheet: e.target.value === '' ? null : Number(e.target.value),
                    })
                  }
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddRow()}
                  className={`${CELL_INPUT} text-end font-mono tabular-nums`}
                />
              </td>
              <td className="py-2 px-2.5 text-end">
                <button
                  type="button"
                  onClick={() => void handleAddRow()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded bg-sky-600 text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
                >
                  <Check className="w-3.5 h-3.5" /> Add
                </button>
              </td>
            </tr>

            {filtered.map((p) => (
              <PanelEditableRow
                key={p.id}
                item={p}
                onCommit={async (next) => {
                  await saveRecord('industrial_panels', next);
                  notify(`Saved industrial panel "${next.productName}".`, 'success');
                }}
                onDelete={async (target) => {
                  await removeRecord('industrial_panels', target.id);
                  notify(`Deleted "${target.productName}".`, 'info');
                }}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
