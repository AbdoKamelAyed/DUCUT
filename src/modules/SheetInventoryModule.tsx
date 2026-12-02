import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Plus, Search, Trash2 } from 'lucide-react';
import { useApp } from '../app/AppContext';
import type { GrainDirection, SheetInventoryItem, SheetStatus } from '../types/domain';

const STATUSES: SheetStatus[] = ['full', 'partial', 'remnant', 'reserved', 'consumed', 'damaged'];

const CELL_INPUT =
  'w-full px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-sky-500 focus:bg-white dark:focus:bg-slate-900';

interface CatalogSheetOption {
  id: string;
  name: string;
  w: number;
  l: number;
  t: number;
  color: string;
  grain: GrainDirection;
  supplier: string;
  price: number | null;
}

const SheetInventoryRow: React.FC<{
  item: SheetInventoryItem;
  catalogMaterials: CatalogSheetOption[];
  onCommit: (next: SheetInventoryItem) => Promise<void>;
  onDelete: (item: SheetInventoryItem) => Promise<void>;
}> = ({ item, catalogMaterials, onCommit, onDelete }) => {
  const [draft, setDraft] = useState<SheetInventoryItem>(item);

  useEffect(() => {
    setDraft(item);
  }, [item]);

  const commitIfValid = async (candidate: SheetInventoryItem) => {
    if (!candidate.sheetCode.trim() || !candidate.materialName.trim()) {
      setDraft(item);
      return;
    }
    if (candidate.lengthMm <= 0 || candidate.widthMm <= 0 || candidate.thicknessMm <= 0 || candidate.quantity < 0) {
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
          aria-label={`Sheet ID ${item.sheetCode}`}
          value={draft.sheetCode}
          onChange={(e) => setDraft({ ...draft, sheetCode: e.target.value })}
          onBlur={() => void commitIfValid(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={`${CELL_INPUT} font-mono font-semibold`}
        />
      </td>
      <td className="py-1.5 px-2 min-w-[180px]">
        <select
          aria-label={`Material for ${item.sheetCode}`}
          value={draft.materialId}
          onChange={(e) => {
            const mat = catalogMaterials.find((m) => m.id === e.target.value);
            if (!mat) return;
            const next: SheetInventoryItem = {
              ...draft,
              materialId: mat.id,
              materialName: mat.name,
              widthMm: mat.w,
              lengthMm: mat.l,
              thicknessMm: mat.t,
              color: mat.color,
              grainDirection: mat.grain,
              supplier: mat.supplier,
              purchasePrice: mat.price,
            };
            setDraft(next);
            void commitIfValid(next);
          }}
          className={CELL_INPUT}
        >
          {!catalogMaterials.some((m) => m.id === draft.materialId) && (
            <option value={draft.materialId}>{draft.materialName}</option>
          )}
          {catalogMaterials.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </td>
      <td className="py-1.5 px-1.5 w-20">
        <input
          type="number"
          min={1}
          aria-label={`Length mm for ${item.sheetCode}`}
          value={draft.lengthMm}
          onChange={(e) => setDraft({ ...draft, lengthMm: Number(e.target.value), isCustomDimension: true })}
          onBlur={() => void commitIfValid(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={`${CELL_INPUT} text-end font-mono tabular-nums`}
        />
      </td>
      <td className="py-1.5 px-1.5 w-20">
        <input
          type="number"
          min={1}
          aria-label={`Width mm for ${item.sheetCode}`}
          value={draft.widthMm}
          onChange={(e) => setDraft({ ...draft, widthMm: Number(e.target.value), isCustomDimension: true })}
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
          aria-label={`Thickness mm for ${item.sheetCode}`}
          value={draft.thicknessMm}
          onChange={(e) => setDraft({ ...draft, thicknessMm: Number(e.target.value) })}
          onBlur={() => void commitIfValid(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={`${CELL_INPUT} text-end font-mono tabular-nums`}
        />
      </td>
      <td className="py-1.5 px-1.5 w-16">
        <input
          type="number"
          min={0}
          aria-label={`Quantity for ${item.sheetCode}`}
          value={draft.quantity}
          onChange={(e) => setDraft({ ...draft, quantity: Number(e.target.value) })}
          onBlur={() => void commitIfValid(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={`${CELL_INPUT} text-end font-mono tabular-nums font-semibold`}
        />
      </td>
      <td className="py-1.5 px-2 min-w-[110px]">
        <input
          aria-label={`Location for ${item.sheetCode}`}
          value={draft.location}
          onChange={(e) => setDraft({ ...draft, location: e.target.value })}
          onBlur={() => void commitIfValid(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={CELL_INPUT}
        />
      </td>
      <td className="py-1.5 px-2 w-28">
        <select
          aria-label={`Status for ${item.sheetCode}`}
          value={draft.status}
          onChange={(e) => {
            const next = { ...draft, status: e.target.value as SheetStatus };
            setDraft(next);
            void commitIfValid(next);
          }}
          className={`${CELL_INPUT} capitalize`}
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </td>
      <td className="py-1.5 px-1.5 w-24">
        <input
          type="number"
          step="0.01"
          placeholder="Unpriced"
          aria-label={`Unit price for ${item.sheetCode}`}
          value={draft.purchasePrice ?? ''}
          onChange={(e) =>
            setDraft({
              ...draft,
              purchasePrice: e.target.value === '' ? null : Number(e.target.value),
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
          aria-label={`Delete ${item.sheetCode}`}
          className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded hover:bg-red-50 dark:hover:bg-red-950/30"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </td>
    </tr>
  );
};

export const SheetInventoryModule: React.FC = () => {
  const { sheetInventory, industrialPanels, plywood, saveRecord, removeRecord, notify } = useApp();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SheetStatus>('all');
  const codeInputRef = useRef<HTMLInputElement | null>(null);

  const allCatalogMaterials: CatalogSheetOption[] = useMemo(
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

  const buildNewRow = (): SheetInventoryItem => {
    const first = allCatalogMaterials[0];
    return {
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
    };
  };

  const [newRow, setNewRow] = useState<SheetInventoryItem>(() => buildNewRow());

  useEffect(() => {
    setNewRow((prev) => ({
      ...prev,
      sheetCode: `STK-${String(sheetInventory.length + 1).padStart(3, '0')}`,
    }));
  }, [sheetInventory.length]);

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

  const handleAddRow = async () => {
    if (!newRow.sheetCode.trim() || !newRow.materialName.trim()) {
      notify('Sheet ID code and material name are required.', 'error');
      codeInputRef.current?.focus();
      return;
    }
    if (newRow.widthMm <= 0 || newRow.lengthMm <= 0 || newRow.thicknessMm <= 0 || newRow.quantity < 0) {
      notify('Dimensions must be positive and quantity non-negative.', 'error');
      return;
    }
    await saveRecord('sheet_inventory', {
      ...newRow,
      id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      updatedAt: new Date().toISOString(),
    });
    notify(`Registered sheet stock "${newRow.sheetCode}".`, 'success');
    setNewRow({
      ...buildNewRow(),
      sheetCode: `STK-${String(sheetInventory.length + 2).padStart(3, '0')}`,
    });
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
              className="w-full ps-9 pe-3 py-1.5 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-2.5 py-1 text-xs font-medium rounded ${
                statusFilter === 'all' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              All
            </button>
            {STATUSES.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 text-xs font-medium rounded capitalize ${
                  statusFilter === st ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => codeInputRef.current?.focus()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-sky-600 text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" /> Quick Entry Row
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
        <table className="w-full text-xs text-start">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <th className="py-2.5 px-2.5 text-start font-semibold">Sheet ID</th>
              <th className="py-2.5 px-2 text-start font-semibold">Material</th>
              <th className="py-2.5 px-1.5 text-end font-semibold">L (mm)</th>
              <th className="py-2.5 px-1.5 text-end font-semibold">W (mm)</th>
              <th className="py-2.5 px-1.5 text-end font-semibold">T (mm)</th>
              <th className="py-2.5 px-1.5 text-end font-semibold">Qty</th>
              <th className="py-2.5 px-2 text-start font-semibold">Location</th>
              <th className="py-2.5 px-2 text-start font-semibold">Status</th>
              <th className="py-2.5 px-1.5 text-end font-semibold">Unit Price</th>
              <th className="py-2.5 px-2.5 text-end font-semibold">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            <tr data-testid="inventory-new-row" className="bg-sky-50/50 dark:bg-sky-950/20">
              <td className="py-2 px-2.5 w-28">
                <input
                  ref={codeInputRef}
                  aria-label="New sheet ID"
                  value={newRow.sheetCode}
                  onChange={(e) => setNewRow({ ...newRow, sheetCode: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddRow()}
                  className={`${CELL_INPUT} font-mono font-semibold`}
                />
              </td>
              <td className="py-2 px-2 min-w-[180px]">
                <select
                  aria-label="New sheet catalog material"
                  value={newRow.materialId}
                  onChange={(e) => {
                    const mat = allCatalogMaterials.find((m) => m.id === e.target.value);
                    if (!mat) return;
                    setNewRow({
                      ...newRow,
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
                  }}
                  className={CELL_INPUT}
                >
                  {allCatalogMaterials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </td>
              <td className="py-2 px-1.5 w-20">
                <input
                  type="number"
                  min={1}
                  aria-label="New sheet length"
                  value={newRow.lengthMm}
                  onChange={(e) => setNewRow({ ...newRow, lengthMm: Number(e.target.value), isCustomDimension: true })}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddRow()}
                  className={`${CELL_INPUT} text-end font-mono tabular-nums`}
                />
              </td>
              <td className="py-2 px-1.5 w-20">
                <input
                  type="number"
                  min={1}
                  aria-label="New sheet width"
                  value={newRow.widthMm}
                  onChange={(e) => setNewRow({ ...newRow, widthMm: Number(e.target.value), isCustomDimension: true })}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddRow()}
                  className={`${CELL_INPUT} text-end font-mono tabular-nums`}
                />
              </td>
              <td className="py-2 px-1.5 w-16">
                <input
                  type="number"
                  min={1}
                  step="0.5"
                  aria-label="New sheet thickness"
                  value={newRow.thicknessMm}
                  onChange={(e) => setNewRow({ ...newRow, thicknessMm: Number(e.target.value) })}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddRow()}
                  className={`${CELL_INPUT} text-end font-mono tabular-nums`}
                />
              </td>
              <td className="py-2 px-1.5 w-16">
                <input
                  type="number"
                  min={0}
                  aria-label="New sheet quantity"
                  value={newRow.quantity}
                  onChange={(e) => setNewRow({ ...newRow, quantity: Number(e.target.value) })}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddRow()}
                  className={`${CELL_INPUT} text-end font-mono tabular-nums font-semibold`}
                />
              </td>
              <td className="py-2 px-2 min-w-[110px]">
                <input
                  aria-label="New sheet rack location"
                  value={newRow.location}
                  onChange={(e) => setNewRow({ ...newRow, location: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddRow()}
                  className={CELL_INPUT}
                />
              </td>
              <td className="py-2 px-2 w-28">
                <select
                  aria-label="New sheet status"
                  value={newRow.status}
                  onChange={(e) => setNewRow({ ...newRow, status: e.target.value as SheetStatus })}
                  className={`${CELL_INPUT} capitalize`}
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </td>
              <td className="py-2 px-1.5 w-24">
                <input
                  type="number"
                  step="0.01"
                  placeholder="Price"
                  aria-label="New sheet unit price"
                  value={newRow.purchasePrice ?? ''}
                  onChange={(e) =>
                    setNewRow({
                      ...newRow,
                      purchasePrice: e.target.value === '' ? null : Number(e.target.value),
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

            {filtered.map((item) => (
              <SheetInventoryRow
                key={item.id}
                item={item}
                catalogMaterials={allCatalogMaterials}
                onCommit={async (next) => {
                  await saveRecord('sheet_inventory', next);
                  notify(`Saved sheet stock "${next.sheetCode}".`, 'success');
                }}
                onDelete={async (target) => {
                  await removeRecord('sheet_inventory', target.id);
                  notify(`Removed sheet ${target.sheetCode}.`, 'info');
                }}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
