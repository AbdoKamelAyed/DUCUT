import React, { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { formatNumber } from '../config/i18n';
import { matchPartsToOffcuts, transitionOffcutStatus } from '../engines/offcuts';
import type { GrainDirection, OffcutItem, OffcutStatus } from '../types/domain';

export const OffcutsModule: React.FC = () => {
  const {
    offcuts,
    parts,
    projects,
    activeProjectId,
    industrialPanels,
    plywood,
    saveRecord,
    settings,
    notify,
  } = useApp();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OffcutStatus>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [selectedHistory, setSelectedHistory] = useState<OffcutItem | null>(null);

  const allMaterials = useMemo(
    () => [
      ...industrialPanels.map((p) => ({
        id: p.id,
        name: p.productName,
        t: p.thicknessMm,
        color: p.color,
        grain: p.grainDirection,
      })),
      ...plywood.map((p) => ({
        id: p.id,
        name: p.productName,
        t: p.thicknessMm,
        color: p.woodSpecies,
        grain: 'length' as GrainDirection,
      })),
    ],
    [industrialPanels, plywood]
  );

  const [newOffcut, setNewOffcut] = useState<OffcutItem>(() => ({
    id: `off_${Date.now()}`,
    offcutCode: `OFF-${Math.floor(Math.random() * 900 + 100)}`,
    originalSheetId: 'manual',
    materialId: allMaterials[0]?.id || '',
    materialName: allMaterials[0]?.name || '',
    widthMm: 600,
    lengthMm: 1200,
    thicknessMm: allMaterials[0]?.t || 18,
    grainDirection: allMaterials[0]?.grain || 'none',
    color: allMaterials[0]?.color || 'Standard',
    location: 'Remnant Bin R1',
    createdAt: new Date().toISOString(),
    status: 'available',
    history: [],
  }));

  const activeProject = projects.find((p) => p.id === activeProjectId) || projects[0];
  const projectParts = parts.filter((p) => p.projectId === activeProject?.id);

  const matches = useMemo(
    () => matchPartsToOffcuts(projectParts, offcuts, settings.defaultKerfMm, true),
    [projectParts, offcuts, settings.defaultKerfMm]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return offcuts.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.offcutCode.toLowerCase().includes(q) ||
        o.materialName.toLowerCase().includes(q) ||
        o.location.toLowerCase().includes(q)
      );
    });
  }, [offcuts, query, statusFilter]);

  const handleStatusChange = async (item: OffcutItem, nextStatus: OffcutStatus) => {
    const updated = transitionOffcutStatus(
      item,
      nextStatus,
      `Manual status update on ${activeProject?.projectCode || 'workshop floor'}`,
      activeProject?.id
    );
    await saveRecord('offcuts', updated);
    notify(`Offcut ${item.offcutCode} marked ${nextStatus}.`, 'success');
  };

  const handleAddOffcut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newOffcut.widthMm <= 0 || newOffcut.lengthMm <= 0) {
      notify('Offcut dimensions must be positive.', 'error');
      return;
    }
    await saveRecord('offcuts', {
      ...newOffcut,
      id: `off_${Date.now()}`,
      createdAt: new Date().toISOString(),
      history: [
        {
          date: new Date().toISOString(),
          action: 'Registered remnant offcut',
          note: `Stored at ${newOffcut.location}`,
        },
      ],
    });
    setShowAdd(false);
    notify(`Registered offcut ${newOffcut.offcutCode}.`, 'success');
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
              placeholder="Search offcut code, material, rack..."
              className="w-full ps-9 pe-3 py-1.5 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
            {(['all', 'available', 'reserved', 'consumed', 'damaged'] as const).map((st) => (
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
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-amber-600 text-white hover:bg-amber-700"
        >
          <Plus className="w-3.5 h-3.5" /> Register Offcut
        </button>
      </div>

      {/* Active Cut List Matches */}
      {matches.length > 0 && (
        <div className="bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 rounded-lg p-4">
          <h3 className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">
            Offcut Matches Found for {activeProject?.projectCode} ({matches.length})
          </h3>
          <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
            {matches.map((m) => (
              <div key={`${m.offcutId}-${m.partId}`} className="flex items-center justify-between bg-white dark:bg-slate-900 px-3 py-2 rounded border border-emerald-200 dark:border-emerald-900">
                <div>
                  <span className="font-mono font-semibold">{m.offcutCode}</span> →{' '}
                  <span className="font-medium">{m.partName}</span> ({m.partCode})
                  {m.rotated && ' · Rotated 90°'}
                </div>
                <span className="font-mono text-emerald-700 dark:text-emerald-400">
                  {formatNumber(m.fitEfficiencyPct, 1, settings.numerals)}% fit
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Offcuts Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
        <table className="w-full text-sm text-start">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              <th className="py-2.5 px-4 text-start font-medium">Offcut ID</th>
              <th className="py-2.5 px-3 text-start font-medium">Material</th>
              <th className="py-2.5 px-3 text-end font-medium">Dimensions (mm)</th>
              <th className="py-2.5 px-3 text-start font-medium">Location</th>
              <th className="py-2.5 px-3 text-start font-medium">Status</th>
              <th className="py-2.5 px-4 text-end font-medium">Workflow Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((o) => (
              <tr key={o.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="py-3 px-4 font-mono text-xs font-semibold">{o.offcutCode}</td>
                <td className="py-3 px-3">
                  <div className="font-medium">{o.materialName}</div>
                  <div className="text-xs text-slate-500">{o.color} · Grain: {o.grainDirection}</div>
                </td>
                <td className="py-3 px-3 text-end font-mono tabular-nums text-xs">
                  {o.lengthMm}×{o.widthMm}×{o.thicknessMm}
                </td>
                <td className="py-3 px-3 text-xs">{o.location}</td>
                <td className="py-3 px-3 text-xs capitalize">{o.status}</td>
                <td className="py-3 px-4 text-end whitespace-nowrap space-x-1">
                  {o.status === 'available' && (
                    <button type="button" onClick={() => handleStatusChange(o, 'reserved')} className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700">Reserve</button>
                  )}
                  {(o.status === 'available' || o.status === 'reserved') && (
                    <button type="button" onClick={() => handleStatusChange(o, 'consumed')} className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700">Consume</button>
                  )}
                  {o.status !== 'damaged' && (
                    <button type="button" onClick={() => handleStatusChange(o, 'damaged')} className="px-2 py-1 text-xs rounded border border-red-200 text-red-700 dark:border-red-900 dark:text-red-400">Damaged</button>
                  )}
                  <button type="button" onClick={() => setSelectedHistory(o)} className="px-2 py-1 text-xs rounded text-slate-600 dark:text-slate-300 underline">History</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleAddOffcut} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-lg p-6 space-y-4">
            <h3 className="text-lg font-semibold">Register Remnant Offcut</h3>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <label className="block">
                <span className="text-xs text-slate-500">Offcut Code</span>
                <input required value={newOffcut.offcutCode} onChange={(e) => setNewOffcut({ ...newOffcut, offcutCode: e.target.value })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Material</span>
                <select
                  value={newOffcut.materialId}
                  onChange={(e) => {
                    const m = allMaterials.find((x) => x.id === e.target.value);
                    if (m) {
                      setNewOffcut({
                        ...newOffcut,
                        materialId: m.id,
                        materialName: m.name,
                        thicknessMm: m.t,
                        color: m.color,
                        grainDirection: m.grain,
                      });
                    }
                  }}
                  className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {allMaterials.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Length (mm)</span>
                <input type="number" min={1} value={newOffcut.lengthMm} onChange={(e) => setNewOffcut({ ...newOffcut, lengthMm: Number(e.target.value) })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Width (mm)</span>
                <input type="number" min={1} value={newOffcut.widthMm} onChange={(e) => setNewOffcut({ ...newOffcut, widthMm: Number(e.target.value) })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label className="block col-span-2">
                <span className="text-xs text-slate-500">Rack / Storage Location</span>
                <input value={newOffcut.location} onChange={(e) => setNewOffcut({ ...newOffcut, location: e.target.value })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-xs rounded border border-slate-200 dark:border-slate-700">Cancel</button>
              <button type="submit" className="px-4 py-2 text-xs font-medium rounded bg-amber-600 text-white hover:bg-amber-700">Register Offcut</button>
            </div>
          </form>
        </div>
      )}

      {selectedHistory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-md p-5 space-y-3">
            <h3 className="text-base font-semibold">Offcut Audit Trail — {selectedHistory.offcutCode}</h3>
            <ul className="space-y-2 text-xs max-h-60 overflow-y-auto">
              {selectedHistory.history.map((h, i) => (
                <li key={i} className="p-2 rounded bg-slate-50 dark:bg-slate-800">
                  <div className="font-semibold">{h.action}</div>
                  <div className="text-slate-500">{h.date.slice(0, 16).replace('T', ' ')} · {h.note}</div>
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => setSelectedHistory(null)} className="w-full py-2 text-xs font-medium rounded bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900">Close</button>
          </div>
        </div>
      )}
    </div>
  );
};
