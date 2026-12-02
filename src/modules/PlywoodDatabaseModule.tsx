import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, Plus, Search, Trash2 } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { exportCsvFile } from '../services/exportService';
import type { PlywoodProduct, PlywoodType } from '../types/domain';

const PLYWOOD_TYPES: PlywoodType[] = [
  'Softwood',
  'Hardwood',
  'Birch',
  'Marine',
  'Film-faced',
  'Flexible',
  'Structural',
  'Decorative',
];

const CELL_INPUT =
  'w-full px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-sky-500 focus:bg-white dark:focus:bg-slate-900';

const PlywoodEditableRow: React.FC<{
  item: PlywoodProduct;
  onCommit: (next: PlywoodProduct) => Promise<void>;
  onDelete: (item: PlywoodProduct) => Promise<void>;
}> = ({ item, onCommit, onDelete }) => {
  const [draft, setDraft] = useState<PlywoodProduct>(item);

  useEffect(() => {
    setDraft(item);
  }, [item]);

  const commitIfValid = async (candidate: PlywoodProduct) => {
    if (!candidate.productCode.trim() || !candidate.productName.trim()) {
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
          aria-label={`Product code ${item.productCode}`}
          value={draft.productCode}
          onChange={(e) => setDraft({ ...draft, productCode: e.target.value })}
          onBlur={() => void commitIfValid(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={`${CELL_INPUT} font-mono`}
        />
      </td>
      <td className="py-1.5 px-2 min-w-[165px]">
        <input
          aria-label={`Product name for ${item.productCode}`}
          value={draft.productName}
          onChange={(e) => setDraft({ ...draft, productName: e.target.value })}
          onBlur={() => void commitIfValid(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={`${CELL_INPUT} font-semibold`}
        />
      </td>
      <td className="py-1.5 px-2 w-28">
        <select
          aria-label={`Plywood type for ${item.productCode}`}
          value={draft.plywoodType}
          onChange={(e) => {
            const next = { ...draft, plywoodType: e.target.value as PlywoodType };
            setDraft(next);
            void commitIfValid(next);
          }}
          className={CELL_INPUT}
        >
          {PLYWOOD_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </td>
      <td className="py-1.5 px-2 min-w-[115px]">
        <input
          aria-label={`Species for ${item.productCode}`}
          value={draft.woodSpecies}
          onChange={(e) => setDraft({ ...draft, woodSpecies: e.target.value })}
          onBlur={() => void commitIfValid(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={CELL_INPUT}
        />
      </td>
      <td className="py-1.5 px-2 min-w-[125px]">
        <input
          aria-label={`Manufacturer for ${item.productCode}`}
          value={draft.manufacturer}
          onChange={(e) => setDraft({ ...draft, manufacturer: e.target.value })}
          onBlur={() => void commitIfValid(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={CELL_INPUT}
        />
      </td>
      <td className="py-1.5 px-1.5 w-20">
        <input
          type="number"
          min={1}
          aria-label={`Length mm for ${item.productCode}`}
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
          aria-label={`Width mm for ${item.productCode}`}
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
          aria-label={`Thickness mm for ${item.productCode}`}
          value={draft.thicknessMm}
          onChange={(e) => setDraft({ ...draft, thicknessMm: Number(e.target.value) })}
          onBlur={() => void commitIfValid(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={`${CELL_INPUT} text-end font-mono tabular-nums`}
        />
      </td>
      <td className="py-1.5 px-2 w-24">
        <input
          aria-label={`Grade for ${item.productCode}`}
          value={draft.grade}
          onChange={(e) => setDraft({ ...draft, grade: e.target.value })}
          onBlur={() => void commitIfValid(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={`${CELL_INPUT} font-mono`}
        />
      </td>
      <td className="py-1.5 px-1.5 w-24">
        <input
          type="number"
          step="0.01"
          placeholder="Unpriced"
          aria-label={`Price per sheet for ${item.productCode}`}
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

export const PlywoodDatabaseModule: React.FC = () => {
  const { plywood, saveRecord, removeRecord, settings, notify } = useApp();
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'All' | PlywoodType>('All');
  const [countryFilter, setCountryFilter] = useState('All');
  const [mfrFilter, setMfrFilter] = useState('All');
  const codeRef = useRef<HTMLInputElement | null>(null);

  const buildBlank = (): PlywoodProduct => ({
    id: `ply_${Date.now()}`,
    productName: '',
    productCode: `PLY-${String(plywood.length + 1).padStart(3, '0')}`,
    manufacturer: 'Nordic Mill',
    originCountry: 'Finland',
    supplier: 'TIMIS Timber Trade',
    plywoodType: 'Birch',
    woodSpecies: 'Baltic Birch',
    faceVeneer: 'BB Rotary',
    coreMaterial: 'Crossband Birch',
    glueClass: 'EN 314-2 Class 2',
    moistureResistance: 'Interior humid',
    thicknessMm: 18,
    widthMm: 1220,
    lengthMm: 2440,
    isCustomDimension: false,
    weightPerSheetKg: 35,
    densityKgM3: 650,
    surfaceQuality: 'Sanded',
    grade: 'BB/BB',
    pricePerSheet: null,
    currency: settings.defaultCurrency,
    notes: '',
    technicalDocRef: '',
    updatedAt: new Date().toISOString(),
  });

  const [newRow, setNewRow] = useState<PlywoodProduct>(() => buildBlank());

  const countries = useMemo(
    () => ['All', ...Array.from(new Set(plywood.map((p) => p.originCountry).filter(Boolean)))],
    [plywood]
  );
  const manufacturers = useMemo(
    () => ['All', ...Array.from(new Set(plywood.map((p) => p.manufacturer).filter(Boolean)))],
    [plywood]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return plywood.filter((p) => {
      if (typeFilter !== 'All' && p.plywoodType !== typeFilter) return false;
      if (countryFilter !== 'All' && p.originCountry !== countryFilter) return false;
      if (mfrFilter !== 'All' && p.manufacturer !== mfrFilter) return false;
      if (!q) return true;
      return (
        p.productName.toLowerCase().includes(q) ||
        p.productCode.toLowerCase().includes(q) ||
        p.woodSpecies.toLowerCase().includes(q)
      );
    });
  }, [plywood, query, typeFilter, countryFilter, mfrFilter]);

  const handleAddRow = async () => {
    if (!newRow.productName.trim() || !newRow.productCode.trim()) {
      notify('Enter both Product Code and Product Name in the quick-entry row.', 'error');
      codeRef.current?.focus();
      return;
    }
    if (newRow.widthMm <= 0 || newRow.lengthMm <= 0 || newRow.thicknessMm <= 0) {
      notify('Sheet dimensions and thickness must be positive.', 'error');
      return;
    }
    await saveRecord('plywood', {
      ...newRow,
      id: `ply_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      updatedAt: new Date().toISOString(),
    });
    notify(`Added plywood spec "${newRow.productName}".`, 'success');
    setNewRow(buildBlank());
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
              placeholder="Search plywood name, code, species..."
              aria-label="Search plywood database"
              className="w-full ps-9 pe-3 py-1.5 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <select
            aria-label="Filter by plywood type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'All' | PlywoodType)}
            className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            <option value="All">All Types</option>
            {PLYWOOD_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by origin country"
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            {countries.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'All Countries' : c}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by manufacturer"
            value={mfrFilter}
            onChange={(e) => setMfrFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            {manufacturers.map((m) => (
              <option key={m} value={m}>
                {m === 'All' ? 'All Manufacturers' : m}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              exportCsvFile(
                [
                  ['Code', 'Name', 'Type', 'Manufacturer', 'Country', 'Width mm', 'Length mm', 'Thickness mm', 'Grade', 'Glue', 'Price'],
                  ...filtered.map((p) => [
                    p.productCode,
                    p.productName,
                    p.plywoodType,
                    p.manufacturer,
                    p.originCountry,
                    p.widthMm,
                    p.lengthMm,
                    p.thicknessMm,
                    p.grade,
                    p.glueClass,
                    p.pricePerSheet ?? 'UNPRICED',
                  ]),
                ],
                'timis-plywood-standards.csv'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => codeRef.current?.focus()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-sky-600 text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" /> Quick Entry Row
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
        <table className="w-full text-xs text-start">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <th className="py-2.5 px-2.5 text-start font-semibold">Code</th>
              <th className="py-2.5 px-2 text-start font-semibold">Product Name</th>
              <th className="py-2.5 px-2 text-start font-semibold">Type</th>
              <th className="py-2.5 px-2 text-start font-semibold">Species</th>
              <th className="py-2.5 px-2 text-start font-semibold">Manufacturer</th>
              <th className="py-2.5 px-1.5 text-end font-semibold">L (mm)</th>
              <th className="py-2.5 px-1.5 text-end font-semibold">W (mm)</th>
              <th className="py-2.5 px-1.5 text-end font-semibold">T (mm)</th>
              <th className="py-2.5 px-2 text-start font-semibold">Grade</th>
              <th className="py-2.5 px-1.5 text-end font-semibold">Price ({settings.defaultCurrency})</th>
              <th className="py-2.5 px-2.5 text-end font-semibold">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            <tr data-testid="plywood-new-row" className="bg-sky-50/50 dark:bg-sky-950/20">
              <td className="py-2 px-2.5 w-28">
                <input
                  ref={codeRef}
                  aria-label="New plywood code"
                  value={newRow.productCode}
                  onChange={(e) => setNewRow({ ...newRow, productCode: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddRow()}
                  className={`${CELL_INPUT} font-mono`}
                />
              </td>
              <td className="py-2 px-2 min-w-[165px]">
                <input
                  aria-label="New plywood product name"
                  placeholder="+ Product name & Enter"
                  value={newRow.productName}
                  onChange={(e) => setNewRow({ ...newRow, productName: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddRow()}
                  className={CELL_INPUT}
                />
              </td>
              <td className="py-2 px-2 w-28">
                <select
                  aria-label="New plywood type"
                  value={newRow.plywoodType}
                  onChange={(e) => setNewRow({ ...newRow, plywoodType: e.target.value as PlywoodType })}
                  className={CELL_INPUT}
                >
                  {PLYWOOD_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </td>
              <td className="py-2 px-2 min-w-[115px]">
                <input
                  aria-label="New plywood species"
                  value={newRow.woodSpecies}
                  onChange={(e) => setNewRow({ ...newRow, woodSpecies: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddRow()}
                  className={CELL_INPUT}
                />
              </td>
              <td className="py-2 px-2 min-w-[125px]">
                <input
                  aria-label="New plywood manufacturer"
                  value={newRow.manufacturer}
                  onChange={(e) => setNewRow({ ...newRow, manufacturer: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddRow()}
                  className={CELL_INPUT}
                />
              </td>
              <td className="py-2 px-1.5 w-20">
                <input
                  type="number"
                  min={1}
                  aria-label="New plywood length"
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
                  aria-label="New plywood width"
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
                  aria-label="New plywood thickness"
                  value={newRow.thicknessMm}
                  onChange={(e) => setNewRow({ ...newRow, thicknessMm: Number(e.target.value) })}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddRow()}
                  className={`${CELL_INPUT} text-end font-mono tabular-nums`}
                />
              </td>
              <td className="py-2 px-2 w-24">
                <input
                  aria-label="New plywood grade"
                  value={newRow.grade}
                  onChange={(e) => setNewRow({ ...newRow, grade: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddRow()}
                  className={`${CELL_INPUT} font-mono`}
                />
              </td>
              <td className="py-2 px-1.5 w-24">
                <input
                  type="number"
                  step="0.01"
                  placeholder="Price"
                  aria-label="New plywood price"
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
              <PlywoodEditableRow
                key={p.id}
                item={p}
                onCommit={async (next) => {
                  await saveRecord('plywood', next);
                  notify(`Saved plywood spec "${next.productName}".`, 'success');
                }}
                onDelete={async (target) => {
                  await removeRecord('plywood', target.id);
                  notify(`Removed "${target.productName}".`, 'info');
                }}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
