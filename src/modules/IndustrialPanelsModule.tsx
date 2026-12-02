import React, { useMemo, useState } from 'react';
import { Plus, Search, Trash2, Edit2 } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { formatNumber } from '../config/i18n';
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

export const IndustrialPanelsModule: React.FC = () => {
  const { industrialPanels, saveRecord, removeRecord, settings, notify } = useApp();
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | IndustrialPanelCategory>('All');
  const [editing, setEditing] = useState<IndustrialPanel | null>(null);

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

  const openNew = () => {
    setEditing({
      id: `pan_${Date.now()}`,
      materialCode: '',
      productName: '',
      category: 'MDF',
      manufacturer: '',
      origin: '',
      supplier: '',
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
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.productName.trim() || !editing.materialCode.trim()) {
      notify('Material code and product name are required.', 'error');
      return;
    }
    await saveRecord('industrial_panels', { ...editing, updatedAt: new Date().toISOString() });
    setEditing(null);
    notify(`Saved industrial panel "${editing.productName}".`, 'success');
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
              className="w-full ps-9 pe-3 py-1.5 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <select
            aria-label="Filter by panel category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'All' | IndustrialPanelCategory)}
            className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            <option value="All">All Categories</option>
            {PANEL_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-amber-600 text-white hover:bg-amber-700"
        >
          <Plus className="w-3.5 h-3.5" /> Create Custom Material
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
        <table className="w-full text-sm text-start">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              <th className="py-2.5 px-4 text-start font-medium">Material & Code</th>
              <th className="py-2.5 px-3 text-start font-medium">Category</th>
              <th className="py-2.5 px-3 text-start font-medium">Color / Texture / Grain</th>
              <th className="py-2.5 px-3 text-end font-medium">Format (mm)</th>
              <th className="py-2.5 px-3 text-end font-medium">Density</th>
              <th className="py-2.5 px-3 text-end font-medium">Price / Sheet</th>
              <th className="py-2.5 px-4 text-end font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="py-3 px-4">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{p.productName}</div>
                  <div className="font-mono text-xs text-slate-500">{p.materialCode} · {p.manufacturer}</div>
                </td>
                <td className="py-3 px-3 text-xs">{p.category}</td>
                <td className="py-3 px-3 text-xs">
                  <div>{p.color} ({p.colorCode})</div>
                  <div className="text-slate-500">{p.texture} · Grain: {p.grainDirection}</div>
                </td>
                <td className="py-3 px-3 text-end font-mono tabular-nums text-xs">
                  {p.lengthMm}×{p.widthMm}×{p.thicknessMm}
                </td>
                <td className="py-3 px-3 text-end font-mono tabular-nums text-xs">
                  {p.densityKgM3} kg/m³
                </td>
                <td className="py-3 px-3 text-end font-mono tabular-nums text-xs">
                  {p.pricePerSheet !== null ? `${p.currency} ${formatNumber(p.pricePerSheet, 2, settings.numerals)}` : 'Unpriced'}
                </td>
                <td className="py-3 px-4 text-end whitespace-nowrap">
                  <button type="button" onClick={() => setEditing(p)} aria-label={`Edit ${p.productName}`} className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100">
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await removeRecord('industrial_panels', p.id);
                      notify(`Deleted "${p.productName}".`, 'info');
                    }}
                    aria-label={`Delete ${p.productName}`}
                    className="p-1.5 text-slate-500 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <form onSubmit={handleSave} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-2xl p-6 space-y-4 my-8">
            <h3 className="text-lg font-semibold">Industrial Panel Specification</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <label className="block">
                <span className="text-xs text-slate-500">Material Code *</span>
                <input required value={editing.materialCode} onChange={(e) => setEditing({ ...editing, materialCode: e.target.value })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Product Name *</span>
                <input required value={editing.productName} onChange={(e) => setEditing({ ...editing, productName: e.target.value })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Category</span>
                <select value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value as IndustrialPanelCategory })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                  {PANEL_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Grain Direction</span>
                <select value={editing.grainDirection} onChange={(e) => setEditing({ ...editing, grainDirection: e.target.value as GrainDirection })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                  <option value="none">None (Non-directional)</option>
                  <option value="length">Lengthwise</option>
                  <option value="width">Widthwise</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Color & Code</span>
                <input value={editing.color} onChange={(e) => setEditing({ ...editing, color: e.target.value })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Color Code</span>
                <input value={editing.colorCode} onChange={(e) => setEditing({ ...editing, colorCode: e.target.value })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Length (mm)</span>
                <input type="number" value={editing.lengthMm} onChange={(e) => setEditing({ ...editing, lengthMm: Number(e.target.value) })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Width (mm)</span>
                <input type="number" value={editing.widthMm} onChange={(e) => setEditing({ ...editing, widthMm: Number(e.target.value) })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Thickness (mm)</span>
                <input type="number" step="0.1" value={editing.thicknessMm} onChange={(e) => setEditing({ ...editing, thicknessMm: Number(e.target.value) })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Price / Sheet ({editing.currency})</span>
                <input type="number" step="0.01" placeholder="Leave blank if unpriced" value={editing.pricePerSheet ?? ''} onChange={(e) => setEditing({ ...editing, pricePerSheet: e.target.value === '' ? null : Number(e.target.value) })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-xs font-medium rounded border border-slate-200 dark:border-slate-700">Cancel</button>
              <button type="submit" className="px-4 py-2 text-xs font-medium rounded bg-amber-600 text-white hover:bg-amber-700">Save Material</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
