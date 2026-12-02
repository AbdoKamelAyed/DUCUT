import React, { useMemo, useState } from 'react';
import { Plus, Search, Trash2, Edit2 } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { formatInt, formatNumber } from '../config/i18n';
import type { GrainDirection, SheetInventoryItem, SheetStatus } from '../types/domain';

const STATUSES: SheetStatus[] = ['full', 'partial', 'remnant', 'reserved', 'consumed', 'damaged'];

export const SheetInventoryModule: React.FC = () => {
  const { sheetInventory, industrialPanels, plywood, saveRecord, removeRecord, settings, notify } = useApp();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SheetStatus>('all');
  const [editing, setEditing] = useState<SheetInventoryItem | null>(null);

  const allCatalogMaterials = useMemo(
    () => [
      ...industrialPanels.map((p) => ({
        id: p.id,
        name: p.productName,
        w: p.widthMm,
        l: p.lengthMm,
        t: p.thicknessMm,
        color: p.color,
        grain: p.grainDirection,
        supplier: p.supplier,
        price: p.pricePerSheet,
      })),
      ...plywood.map((p) => ({
        id: p.id,
        name: p.productName,
        w: p.widthMm,
        l: p.lengthMm,
        t: p.thicknessMm,
        color: p.woodSpecies,
        grain: 'length' as GrainDirection,
        supplier: p.supplier,
        price: p.pricePerSheet,
      })),
    ],
    [industrialPanels, plywood]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sheetInventory.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.sheetCode.toLowerCase().includes(q) ||
        item.materialName.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q)
      );
    });
  }, [sheetInventory, query, statusFilter]);

  const openNew = () => {
    const first = allCatalogMaterials[0];
    setEditing({
      id: `inv_${Date.now()}`,
      sheetCode: `STK-${String(sheetInventory.length + 1).padStart(3, '0')}`,
      materialId: first?.id || 'custom',
      materialName: first?.name || 'Custom Sheet',
      widthMm: first?.w || 1220,
      lengthMm: first?.l || 2440,
      thicknessMm: first?.t || 18,
      quantity: 1,
      color: first?.color || 'Natural',
      grainDirection: first?.grain || 'none',
      supplier: first?.supplier || '',
      purchasePrice: first?.price ?? null,
      location: 'Rack A-01',
      status: 'full',
      isCustomDimension: false,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.sheetCode.trim() || !editing.materialName.trim()) {
      notify('Sheet ID code and material name are required.', 'error');
      return;
    }
    if (editing.widthMm <= 0 || editing.lengthMm <= 0 || editing.thicknessMm <= 0 || editing.quantity < 0) {
      notify('Dimensions must be positive and quantity non-negative.', 'error');
      return;
    }
    await saveRecord('sheet_inventory', { ...editing, updatedAt: new Date().toISOString() });
    setEditing(null);
    notify(`Saved sheet stock "${editing.sheetCode}".`, 'success');
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-2.5" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search sheet ID, material, rack..."
              className="w-full ps-9 pe-3 py-1.5 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-2.5 py-1 text-xs font-medium rounded ${statusFilter === 'all' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}
            >
              All
            </button>
            {STATUSES.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 text-xs font-medium rounded capitalize ${statusFilter === st ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-amber-600 text-white hover:bg-amber-700"
        >
          <Plus className="w-3.5 h-3.5" /> Register Sheet Stock
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
        <table className="w-full text-sm text-start">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              <th className="py-2.5 px-4 text-start font-medium">Sheet ID</th>
              <th className="py-2.5 px-3 text-start font-medium">Material</th>
              <th className="py-2.5 px-3 text-end font-medium">Dimensions (mm)</th>
              <th className="py-2.5 px-3 text-end font-medium">Qty</th>
              <th className="py-2.5 px-3 text-start font-medium">Location</th>
              <th className="py-2.5 px-3 text-start font-medium">Status</th>
              <th className="py-2.5 px-3 text-end font-medium">Unit Price</th>
              <th className="py-2.5 px-4 text-end font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((item) => (
              <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="py-3 px-4 font-mono text-xs font-semibold">{item.sheetCode}</td>
                <td className="py-3 px-3">
                  <div className="font-medium">{item.materialName}</div>
                  <div className="text-xs text-slate-500">{item.color} · Grain: {item.grainDirection}</div>
                </td>
                <td className="py-3 px-3 text-end font-mono tabular-nums text-xs">
                  {item.lengthMm}×{item.widthMm}×{item.thicknessMm}
                </td>
                <td className="py-3 px-3 text-end font-mono tabular-nums font-semibold">
                  {formatInt(item.quantity, settings.numerals)}
                </td>
                <td className="py-3 px-3 text-xs">{item.location}</td>
                <td className="py-3 px-3 text-xs capitalize">{item.status}</td>
                <td className="py-3 px-3 text-end font-mono tabular-nums text-xs">
                  {item.purchasePrice !== null ? `$${formatNumber(item.purchasePrice, 2, settings.numerals)}` : 'Unpriced'}
                </td>
                <td className="py-3 px-4 text-end whitespace-nowrap">
                  <button type="button" onClick={() => setEditing(item)} aria-label={`Edit ${item.sheetCode}`} className="p-1.5 text-slate-500 hover:text-slate-900">
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await removeRecord('sheet_inventory', item.id);
                      notify(`Removed sheet ${item.sheetCode}.`, 'info');
                    }}
                    aria-label={`Delete ${item.sheetCode}`}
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
          <form onSubmit={handleSave} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-xl p-6 space-y-4">
            <h3 className="text-lg font-semibold">Register / Edit Sheet Stock</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <label className="block">
                <span className="text-xs text-slate-500">Sheet ID Code *</span>
                <input required value={editing.sheetCode} onChange={(e) => setEditing({ ...editing, sheetCode: e.target.value })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Catalog Material</span>
                <select
                  value={editing.materialId}
                  onChange={(e) => {
                    const mat = allCatalogMaterials.find((m) => m.id === e.target.value);
                    if (mat) {
                      setEditing({
                        ...editing,
                        materialId: mat.id,
                        materialName: mat.name,
                        widthMm: mat.w,
                        lengthMm: mat.l,
                        thicknessMm: mat.t,
                        color: mat.color,
                        grainDirection: mat.grain,
                        supplier: mat.supplier,
                        purchasePrice: mat.price,
                      });
                    }
                  }}
                  className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {allCatalogMaterials.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Length (mm)</span>
                <input type="number" value={editing.lengthMm} onChange={(e) => setEditing({ ...editing, lengthMm: Number(e.target.value), isCustomDimension: true })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Width (mm)</span>
                <input type="number" value={editing.widthMm} onChange={(e) => setEditing({ ...editing, widthMm: Number(e.target.value), isCustomDimension: true })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Thickness (mm)</span>
                <input type="number" step="0.1" value={editing.thicknessMm} onChange={(e) => setEditing({ ...editing, thicknessMm: Number(e.target.value) })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Quantity</span>
                <input type="number" min={0} value={editing.quantity} onChange={(e) => setEditing({ ...editing, quantity: Number(e.target.value) })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Status</span>
                <select value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value as SheetStatus })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                  {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Storage Location</span>
                <input value={editing.location} onChange={(e) => setEditing({ ...editing, location: e.target.value })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-xs font-medium rounded border border-slate-200 dark:border-slate-700">Cancel</button>
              <button type="submit" className="px-4 py-2 text-xs font-medium rounded bg-amber-600 text-white hover:bg-amber-700">Save Sheet</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
