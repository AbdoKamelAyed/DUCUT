import React, { useMemo, useState } from 'react';
import { Plus, Search, Trash2, Edit2, Download, Upload } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { formatInt } from '../config/i18n';
import { exportJsonFile } from '../services/exportService';
import type { SpecClassification, TimberSpecies } from '../types/domain';

const EMPTY_SPECIES: Omit<TimberSpecies, 'id' | 'updatedAt'> = {
  commonName: '',
  scientificName: '',
  localNames: [],
  originCountry: '',
  distribution: '',
  classification: 'Hardwood',
  avgDensityKgM3: 650,
  densityRangeKgM3: [600, 700],
  jankaHardnessN: undefined,
  moistureContentPct: 10,
  shrinkageRadialPct: 4.5,
  shrinkageTangentialPct: 8.0,
  durabilityClass: 'Class 3 (Moderately durable)',
  naturalColor: '',
  grainCharacteristics: '',
  texture: '',
  workability: '',
  dryingCharacteristics: '',
  applications: [],
  imageUrl: '',
  technicalReferences: '',
  specStatus: 'reference',
  customSpecs: {},
  notes: '',
};

export const TimberDatabaseModule: React.FC = () => {
  const { timberSpecies, saveRecord, removeRecord, settings, notify } = useApp();
  const [query, setQuery] = useState('');
  const [classFilter, setClassFilter] = useState<'All' | 'Hardwood' | 'Softwood'>('All');
  const [specFilter, setSpecFilter] = useState<'All' | SpecClassification>('All');
  const [selectedId, setSelectedId] = useState<string>('');
  const [editing, setEditing] = useState<TimberSpecies | null>(null);
  const [customSpecKey, setCustomSpecKey] = useState('');
  const [customSpecVal, setCustomSpecVal] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return timberSpecies
      .filter((s) => {
        if (classFilter !== 'All' && s.classification !== classFilter) return false;
        if (specFilter !== 'All' && s.specStatus !== specFilter) return false;
        if (!q) return true;
        return (
          s.commonName.toLowerCase().includes(q) ||
          s.scientificName.toLowerCase().includes(q) ||
          s.originCountry.toLowerCase().includes(q) ||
          s.localNames.some((n) => n.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => (b.imageUrl ? 1 : 0) - (a.imageUrl ? 1 : 0) || a.commonName.localeCompare(b.commonName));
  }, [timberSpecies, query, classFilter, specFilter]);

  const selected =
    filtered.find((s) => s.id === selectedId) || filtered[0] || timberSpecies[0] || null;

  const openNew = () => {
    setEditing({
      ...EMPTY_SPECIES,
      id: `tim_${Date.now()}`,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.commonName.trim() || !editing.scientificName.trim()) {
      notify('Common name and scientific name are required.', 'error');
      return;
    }
    if (editing.avgDensityKgM3 <= 0) {
      notify('Average density must be greater than zero.', 'error');
      return;
    }
    await saveRecord('timber_species', {
      ...editing,
      updatedAt: new Date().toISOString(),
    });
    setSelectedId(editing.id);
    setEditing(null);
    notify(`Saved timber species "${editing.commonName}".`, 'success');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as TimberSpecies[];
      if (!Array.isArray(parsed)) throw new Error('Expected JSON array of timber species.');
      let imported = 0;
      for (const item of parsed) {
        if (item.commonName && item.scientificName) {
          await saveRecord('timber_species', {
            ...EMPTY_SPECIES,
            ...item,
            id: item.id || `tim_imp_${Date.now()}_${imported}`,
            updatedAt: new Date().toISOString(),
          });
          imported++;
        }
      }
      notify(`Imported ${imported} timber species records.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed importing timber JSON.', 'error');
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-2.5" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search species, scientific name, origin..."
              aria-label="Search timber species"
              className="w-full ps-9 pe-3 py-1.5 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
            {(['All', 'Hardwood', 'Softwood'] as const).map((cls) => (
              <button
                key={cls}
                type="button"
                onClick={() => setClassFilter(cls)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                  classFilter === cls
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {cls}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by specification status"
            value={specFilter}
            onChange={(e) => setSpecFilter(e.target.value as 'All' | SpecClassification)}
            className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            <option value="All">All Specs</option>
            <option value="certified">Certified Technical Specs</option>
            <option value="reference">Reference Dataset Only</option>
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
            <Upload className="w-3.5 h-3.5" />
            <span>Import JSON</span>
            <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
          </label>
          <button
            type="button"
            onClick={() => exportJsonFile(timberSpecies, 'timis-timber-species.json')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-amber-600 text-white hover:bg-amber-700"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Species</span>
          </button>
        </div>
      </div>

      {/* Master-Detail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-6 text-sm text-slate-500 dark:text-slate-400">
              No timber species match your filters.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[640px] overflow-y-auto">
              {filtered.map((sp) => {
                const active = selected?.id === sp.id;
                return (
                  <li key={sp.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(sp.id)}
                      className={`w-full text-start px-4 py-3 transition-colors ${
                        active
                          ? 'bg-amber-50/70 dark:bg-amber-950/30'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                          {sp.commonName}
                        </span>
                        <span className="font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400">
                          {formatInt(sp.avgDensityKgM3, settings.numerals)} kg/m³
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span className="italic">{sp.scientificName}</span>
                        <span> · </span>
                        <span>{sp.classification}</span>
                        <span> · </span>
                        <span>{sp.originCountry}</span>
                        <span> · </span>
                        <span className={sp.specStatus === 'certified' ? 'text-emerald-700 dark:text-emerald-400 font-medium' : ''}>
                          {sp.specStatus === 'certified' ? 'Certified Spec' : 'Reference'}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          {selected ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {selected.classification} · {selected.originCountry} ·{' '}
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {selected.specStatus === 'certified'
                        ? 'Certified Technical Specification'
                        : 'Reference Dataset Value'}
                    </span>
                  </div>
                  <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
                    {selected.commonName}
                  </h2>
                  <div className="text-sm italic text-slate-500 dark:text-slate-400">
                    {selected.scientificName}
                    {selected.localNames.length > 0 && ` — ${selected.localNames.join(', ')}`}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(selected)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await removeRecord('timber_species', selected.id);
                      notify(`Deleted "${selected.commonName}".`, 'info');
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>

              {selected.imageUrl && (
                <div className="rounded-md overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 max-h-52">
                  <img
                    src={selected.imageUrl}
                    alt={`${selected.commonName} grain specimen`}
                    referrerPolicy="no-referrer"
                    className="w-full h-52 object-cover"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
                <div>
                  <div className="text-xs text-slate-500">Average Density</div>
                  <div className="font-mono font-semibold tabular-nums">
                    {formatInt(selected.avgDensityKgM3, settings.numerals)} kg/m³
                  </div>
                  <div className="text-xs text-slate-500 font-mono">
                    Range: {selected.densityRangeKgM3[0]}–{selected.densityRangeKgM3[1]}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Janka Hardness</div>
                  <div className="font-mono font-semibold tabular-nums">
                    {selected.jankaHardnessN ? `${formatInt(selected.jankaHardnessN, settings.numerals)} N` : 'Not specified'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Shrinkage (Rad / Tan)</div>
                  <div className="font-mono font-semibold tabular-nums">
                    {selected.shrinkageRadialPct}% / {selected.shrinkageTangentialPct}%
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Target Moisture</div>
                  <div className="font-mono font-semibold tabular-nums">{selected.moistureContentPct}% MC</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Durability</div>
                  <div className="font-medium">{selected.durabilityClass}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Distribution</div>
                  <div className="font-medium">{selected.distribution}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Color & Grain: </span>
                  <span className="text-slate-600 dark:text-slate-400">
                    {selected.naturalColor}; {selected.grainCharacteristics}
                  </span>
                </div>
                <div>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Texture & Workability: </span>
                  <span className="text-slate-600 dark:text-slate-400">
                    {selected.texture}. {selected.workability}
                  </span>
                </div>
                <div>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Drying: </span>
                  <span className="text-slate-600 dark:text-slate-400">{selected.dryingCharacteristics}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Applications: </span>
                  <span className="text-slate-600 dark:text-slate-400">{selected.applications.join(', ')}</span>
                </div>
                <div className="sm:col-span-2">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Technical Reference: </span>
                  <span className="text-slate-600 dark:text-slate-400">{selected.technicalReferences || '—'}</span>
                </div>
                {selected.notes && (
                  <div className="sm:col-span-2">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Engineering Notes: </span>
                    <span className="text-slate-600 dark:text-slate-400">{selected.notes}</span>
                  </div>
                )}
                {selected.customSpecs && Object.keys(selected.customSpecs).length > 0 && (
                  <div className="sm:col-span-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">Custom Specifications</div>
                    <div className="grid grid-cols-2 gap-2">
                      {Object.entries(selected.customSpecs).map(([k, v]) => (
                        <div key={k} className="flex justify-between bg-slate-50 dark:bg-slate-800 px-2.5 py-1 rounded">
                          <span className="text-slate-500">{k}</span>
                          <span className="font-mono">{v}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="text-sm text-slate-500">Select a species to view technical specifications.</div>
          )}
        </div>
      </div>

      {/* Add / Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <form
            onSubmit={handleSave}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-2xl p-6 space-y-4 my-8"
          >
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {timberSpecies.some((t) => t.id === editing.id) ? 'Edit Timber Species' : 'Add Timber Species'}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Common Name *</span>
                <input
                  required
                  value={editing.commonName}
                  onChange={(e) => setEditing({ ...editing, commonName: e.target.value })}
                  className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Scientific Name *</span>
                <input
                  required
                  value={editing.scientificName}
                  onChange={(e) => setEditing({ ...editing, scientificName: e.target.value })}
                  className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Origin Country</span>
                <input
                  value={editing.originCountry}
                  onChange={(e) => setEditing({ ...editing, originCountry: e.target.value })}
                  className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Classification</span>
                <select
                  value={editing.classification}
                  onChange={(e) =>
                    setEditing({ ...editing, classification: e.target.value as 'Hardwood' | 'Softwood' })
                  }
                  className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="Hardwood">Hardwood</option>
                  <option value="Softwood">Softwood</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Avg Density (kg/m³)</span>
                <input
                  type="number"
                  min={100}
                  max={1600}
                  value={editing.avgDensityKgM3}
                  onChange={(e) => setEditing({ ...editing, avgDensityKgM3: Number(e.target.value) })}
                  className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Specification Status</span>
                <select
                  value={editing.specStatus}
                  onChange={(e) =>
                    setEditing({ ...editing, specStatus: e.target.value as SpecClassification })
                  }
                  className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="reference">Reference Dataset</option>
                  <option value="certified">Certified Technical Spec</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Janka Hardness (N)</span>
                <input
                  type="number"
                  value={editing.jankaHardnessN ?? ''}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      jankaHardnessN: e.target.value ? Number(e.target.value) : undefined,
                    })
                  }
                  className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Technical Reference</span>
                <input
                  value={editing.technicalReferences}
                  onChange={(e) => setEditing({ ...editing, technicalReferences: e.target.value })}
                  className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Engineering Notes</span>
                <textarea
                  rows={2}
                  value={editing.notes}
                  onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                  className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
            </div>

            <div className="border-t border-slate-200 dark:border-slate-800 pt-3">
              <div className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
                Add Custom Technical Property
              </div>
              <div className="flex gap-2">
                <input
                  placeholder="Property (e.g. MOE GPa)"
                  value={customSpecKey}
                  onChange={(e) => setCustomSpecKey(e.target.value)}
                  className="flex-1 px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <input
                  placeholder="Value (e.g. 12.1 GPa)"
                  value={customSpecVal}
                  onChange={(e) => setCustomSpecVal(e.target.value)}
                  className="flex-1 px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!customSpecKey.trim() || !customSpecVal.trim()) return;
                    setEditing({
                      ...editing,
                      customSpecs: { ...(editing.customSpecs || {}), [customSpecKey.trim()]: customSpecVal.trim() },
                    });
                    setCustomSpecKey('');
                    setCustomSpecVal('');
                  }}
                  className="px-3 py-1 text-xs font-medium rounded border border-slate-300 dark:border-slate-600"
                >
                  Add Spec
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium rounded-md bg-amber-600 text-white hover:bg-amber-700"
              >
                Save Species
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
