import React, { useMemo, useState } from 'react';
import { Plus, Search, Trash2, Edit2, Download } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { formatNumber } from '../config/i18n';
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

const STANDARD_DIMS: [number, number][] = [
  [1220, 2440],
  [1250, 2500],
  [1525, 1525],
  [1500, 3000],
];

export const PlywoodDatabaseModule: React.FC = () => {
  const { plywood, saveRecord, removeRecord, settings, notify } = useApp();
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'All' | PlywoodType>('All');
  const [countryFilter, setCountryFilter] = useState('All');
  const [mfrFilter, setMfrFilter] = useState('All');
  const [editing, setEditing] = useState<PlywoodProduct | null>(null);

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

  const openNew = () => {
    setEditing({
      id: `ply_${Date.now()}`,
      productName: '',
      productCode: '',
      manufacturer: '',
      originCountry: '',
      supplier: '',
      plywoodType: 'Birch',
      woodSpecies: '',
      faceVeneer: '',
      coreMaterial: '',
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
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.productName.trim() || !editing.productCode.trim()) {
      notify('Product name and code are required.', 'error');
      return;
    }
    if (editing.widthMm <= 0 || editing.lengthMm <= 0 || editing.thicknessMm <= 0) {
      notify('Sheet dimensions and thickness must be positive.', 'error');
      return;
    }
    await saveRecord('plywood', { ...editing, updatedAt: new Date().toISOString() });
    setEditing(null);
    notify(`Saved plywood spec "${editing.productName}".`, 'success');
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
              className="w-full ps-9 pe-3 py-1.5 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <select
            aria-label="Filter by plywood type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'All' | PlywoodType)}
            className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            <option value="All">All Types</option>
            {PLYWOOD_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <select
            aria-label="Filter by origin country"
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            {countries.map((c) => (
              <option key={c} value={c}>{c === 'All' ? 'All Countries' : c}</option>
            ))}
          </select>
          <select
            aria-label="Filter by manufacturer"
            value={mfrFilter}
            onChange={(e) => setMfrFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            {manufacturers.map((m) => (
              <option key={m} value={m}>{m === 'All' ? 'All Manufacturers' : m}</option>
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-amber-600 text-white hover:bg-amber-700"
          >
            <Plus className="w-3.5 h-3.5" /> Add Plywood Standard
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
        <table className="w-full text-sm text-start">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              <th className="py-2.5 px-4 text-start font-medium">Code & Product</th>
              <th className="py-2.5 px-3 text-start font-medium">Type & Species</th>
              <th className="py-2.5 px-3 text-start font-medium">Manufacturer / Origin</th>
              <th className="py-2.5 px-3 text-end font-medium">Sheet (mm)</th>
              <th className="py-2.5 px-3 text-end font-medium">Weight</th>
              <th className="py-2.5 px-3 text-start font-medium">Glue / Grade</th>
              <th className="py-2.5 px-3 text-end font-medium">Price / Sheet</th>
              <th className="py-2.5 px-4 text-end font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="py-3 px-4">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{p.productName}</div>
                  <div className="font-mono text-xs text-slate-500">{p.productCode}</div>
                </td>
                <td className="py-3 px-3 text-xs">
                  <div className="font-medium">{p.plywoodType}</div>
                  <div className="text-slate-500">{p.woodSpecies}</div>
                </td>
                <td className="py-3 px-3 text-xs">
                  <div>{p.manufacturer}</div>
                  <div className="text-slate-500">{p.originCountry} · {p.supplier}</div>
                </td>
                <td className="py-3 px-3 text-end font-mono tabular-nums text-xs">
                  {p.lengthMm}×{p.widthMm}×{p.thicknessMm}
                </td>
                <td className="py-3 px-3 text-end font-mono tabular-nums text-xs">
                  {formatNumber(p.weightPerSheetKg, 1, settings.numerals)} kg
                </td>
                <td className="py-3 px-3 text-xs">
                  <div>{p.grade}</div>
                  <div className="text-slate-500">{p.glueClass}</div>
                </td>
                <td className="py-3 px-3 text-end font-mono tabular-nums text-xs">
                  {p.pricePerSheet !== null ? (
                    <span>{p.currency} {formatNumber(p.pricePerSheet, 2, settings.numerals)}</span>
                  ) : (
                    <span className="text-amber-700 dark:text-amber-400">Unpriced</span>
                  )}
                </td>
                <td className="py-3 px-4 text-end whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setEditing(p)}
                    aria-label={`Edit ${p.productName}`}
                    className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await removeRecord('plywood', p.id);
                      notify(`Removed "${p.productName}".`, 'info');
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
          <form
            onSubmit={handleSave}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-2xl p-6 space-y-4 my-8"
          >
            <h3 className="text-lg font-semibold">Plywood Technical Specification</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <label className="block">
                <span className="text-xs text-slate-500">Product Name *</span>
                <input required value={editing.productName} onChange={(e) => setEditing({ ...editing, productName: e.target.value })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Product Code *</span>
                <input required value={editing.productCode} onChange={(e) => setEditing({ ...editing, productCode: e.target.value })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Plywood Type</span>
                <select value={editing.plywoodType} onChange={(e) => setEditing({ ...editing, plywoodType: e.target.value as PlywoodType })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                  {PLYWOOD_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Manufacturer</span>
                <input value={editing.manufacturer} onChange={(e) => setEditing({ ...editing, manufacturer: e.target.value })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Origin Country</span>
                <input value={editing.originCountry} onChange={(e) => setEditing({ ...editing, originCountry: e.target.value })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Wood Species</span>
                <input value={editing.woodSpecies} onChange={(e) => setEditing({ ...editing, woodSpecies: e.target.value })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
              <div className="sm:col-span-2 flex flex-wrap gap-2 items-center">
                <span className="text-xs text-slate-500">Standard Presets:</span>
                {STANDARD_DIMS.map(([w, l]) => (
                  <button
                    key={`${w}x${l}`}
                    type="button"
                    onClick={() => setEditing({ ...editing, widthMm: w, lengthMm: l, isCustomDimension: false })}
                    className="px-2 py-1 text-xs font-mono rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {l}×{w}mm
                  </button>
                ))}
              </div>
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
                <span className="text-xs text-slate-500">Price / Sheet ({editing.currency})</span>
                <input type="number" step="0.01" placeholder="Leave blank if unpriced" value={editing.pricePerSheet ?? ''} onChange={(e) => setEditing({ ...editing, pricePerSheet: e.target.value === '' ? null : Number(e.target.value) })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-xs font-medium rounded border border-slate-200 dark:border-slate-700">Cancel</button>
              <button type="submit" className="px-4 py-2 text-xs font-medium rounded bg-amber-600 text-white hover:bg-amber-700">Save Standard</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
