import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Plus, Search } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { formatNumber } from '../config/i18n';
import { matchPartsToOffcuts, transitionOffcutStatus } from '../engines/offcuts';
import type { GrainDirection, OffcutItem, OffcutStatus } from '../types/domain';

const CELL_INPUT =
  'w-full px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-sky-500 focus:bg-white dark:focus:bg-slate-900';

const OffcutEditableRow: React.FC<{
  item: OffcutItem;
  onCommit: (next: OffcutItem) => Promise<void>;
  onStatusChange: (item: OffcutItem, nextStatus: OffcutStatus) => Promise<void>;
  onViewHistory: (item: OffcutItem) => void;
}> = ({ item, onCommit, onStatusChange, onViewHistory }) => {
  const [draft, setDraft] = useState<OffcutItem>(item);

  useEffect(() => {
    setDraft(item);
  }, [item]);

  const commitIfValid = async (candidate: OffcutItem) => {
    if (!candidate.offcutCode.trim() || candidate.lengthMm <= 0 || candidate.widthMm <= 0) {
      setDraft(item);
      return;
    }
    if (JSON.stringify(candidate) !== JSON.stringify(item)) {
      await onCommit(candidate);
    }
  };

  return (
    <tr className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30">
      <td className="py-1.5 px-2.5 min-w-[122px]">
        <input
          aria-label={`Offcut ID ${item.offcutCode}`}
          value={draft.offcutCode}
          onChange={(e) => setDraft({ ...draft, offcutCode: e.target.value })}
          onBlur={() => void commitIfValid(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={`${CELL_INPUT} font-mono font-semibold`}
        />
      </td>
      <td className="py-1.5 px-2 min-w-[165px]">
        <div className="font-medium text-slate-900 dark:text-slate-100">{item.materialName}</div>
        <div className="text-[11px] text-slate-500">
          {item.color} · {item.thicknessMm}mm · Grain: {item.grainDirection}
        </div>
      </td>
      <td className="py-1.5 px-1.5 w-20">
        <input
          type="number"
          min={1}
          aria-label={`Length mm for ${item.offcutCode}`}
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
          aria-label={`Width mm for ${item.offcutCode}`}
          value={draft.widthMm}
          onChange={(e) => setDraft({ ...draft, widthMm: Number(e.target.value) })}
          onBlur={() => void commitIfValid(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={`${CELL_INPUT} text-end font-mono tabular-nums`}
        />
      </td>
      <td className="py-1.5 px-2 min-w-[125px]">
        <input
          aria-label={`Location for ${item.offcutCode}`}
          value={draft.location}
          onChange={(e) => setDraft({ ...draft, location: e.target.value })}
          onBlur={() => void commitIfValid(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={CELL_INPUT}
        />
      </td>
      <td className="py-1.5 px-2 text-xs capitalize font-medium text-slate-700 dark:text-slate-200">
        {item.status}
      </td>
      <td className="py-1.5 px-3 text-end whitespace-nowrap space-x-1">
        {item.status === 'available' && (
          <button
            type="button"
            onClick={() => void onStatusChange(item, 'reserved')}
            className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Reserve
          </button>
        )}
        {(item.status === 'available' || item.status === 'reserved') && (
          <button
            type="button"
            onClick={() => void onStatusChange(item, 'consumed')}
            className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Consume
          </button>
        )}
        {item.status !== 'damaged' && (
          <button
            type="button"
            onClick={() => void onStatusChange(item, 'damaged')}
            className="px-2 py-1 text-xs rounded border border-red-200 text-red-700 dark:border-red-900 dark:text-red-400"
          >
            Damaged
          </button>
        )}
        <button
          type="button"
          onClick={() => onViewHistory(item)}
          className="px-2 py-1 text-xs rounded text-slate-600 dark:text-slate-300 underline"
        >
          History
        </button>
      </td>
    </tr>
  );
};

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
  const [selectedHistory, setSelectedHistory] = useState<OffcutItem | null>(null);
  const codeRef = useRef<HTMLInputElement | null>(null);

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

  const buildBlank = (): OffcutItem => ({
    id: `off_${Date.now()}`,
    offcutCode: `OFF-${String(offcuts.length + 1).padStart(3, '0')}`,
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
  });

  const [newOffcut, setNewOffcut] = useState<OffcutItem>(() => buildBlank());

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

  const handleAddOffcut = async () => {
    if (!newOffcut.offcutCode.trim() || newOffcut.widthMm <= 0 || newOffcut.lengthMm <= 0) {
      notify('Enter a valid offcut code and positive dimensions.', 'error');
      codeRef.current?.focus();
      return;
    }
    await saveRecord('offcuts', {
      ...newOffcut,
      id: `off_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
      history: [
        {
          date: new Date().toISOString(),
          action: 'Registered remnant offcut',
          note: `Stored at ${newOffcut.location}`,
        },
      ],
    });
    notify(`Registered offcut ${newOffcut.offcutCode}.`, 'success');
    setNewOffcut(buildBlank());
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
              className="w-full ps-9 pe-3 py-1.5 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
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
          onClick={() => codeRef.current?.focus()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-sky-600 text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" /> Quick Entry Row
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

      {/* Offcuts Inline Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
        <table className="w-full text-xs text-start">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <th className="py-2.5 px-2.5 text-start font-semibold">Offcut ID</th>
              <th className="py-2.5 px-2 text-start font-semibold">Material</th>
              <th className="py-2.5 px-1.5 text-end font-semibold">L (mm)</th>
              <th className="py-2.5 px-1.5 text-end font-semibold">W (mm)</th>
              <th className="py-2.5 px-2 text-start font-semibold">Location</th>
              <th className="py-2.5 px-2 text-start font-semibold">Status</th>
              <th className="py-2.5 px-3 text-end font-semibold">Workflow Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            <tr data-testid="offcut-new-row" className="bg-sky-50/50 dark:bg-sky-950/20">
              <td className="py-2 px-2.5 min-w-[122px]">
                <input
                  ref={codeRef}
                  aria-label="New offcut code"
                  value={newOffcut.offcutCode}
                  onChange={(e) => setNewOffcut({ ...newOffcut, offcutCode: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddOffcut()}
                  className={`${CELL_INPUT} font-mono font-semibold`}
                />
              </td>
              <td className="py-2 px-2 min-w-[165px]">
                <select
                  aria-label="New offcut material"
                  value={newOffcut.materialId}
                  onChange={(e) => {
                    const m = allMaterials.find((x) => x.id === e.target.value);
                    if (!m) return;
                    setNewOffcut({
                      ...newOffcut,
                      materialId: m.id,
                      materialName: m.name,
                      thicknessMm: m.t,
                      color: m.color,
                      grainDirection: m.grain,
                    });
                  }}
                  className={CELL_INPUT}
                >
                  {allMaterials.map((m) => (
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
                  aria-label="New offcut length"
                  value={newOffcut.lengthMm}
                  onChange={(e) => setNewOffcut({ ...newOffcut, lengthMm: Number(e.target.value) })}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddOffcut()}
                  className={`${CELL_INPUT} text-end font-mono tabular-nums`}
                />
              </td>
              <td className="py-2 px-1.5 w-20">
                <input
                  type="number"
                  min={1}
                  aria-label="New offcut width"
                  value={newOffcut.widthMm}
                  onChange={(e) => setNewOffcut({ ...newOffcut, widthMm: Number(e.target.value) })}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddOffcut()}
                  className={`${CELL_INPUT} text-end font-mono tabular-nums`}
                />
              </td>
              <td className="py-2 px-2 min-w-[125px]">
                <input
                  aria-label="New offcut rack location"
                  value={newOffcut.location}
                  onChange={(e) => setNewOffcut({ ...newOffcut, location: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && void handleAddOffcut()}
                  className={CELL_INPUT}
                />
              </td>
              <td className="py-2 px-2 text-xs text-sky-700 dark:text-sky-400 font-medium">
                available
              </td>
              <td className="py-2 px-3 text-end">
                <button
                  type="button"
                  onClick={() => void handleAddOffcut()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded bg-sky-600 text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
                >
                  <Check className="w-3.5 h-3.5" /> Add
                </button>
              </td>
            </tr>

            {filtered.map((o) => (
              <OffcutEditableRow
                key={o.id}
                item={o}
                onCommit={async (next) => {
                  await saveRecord('offcuts', next);
                  notify(`Updated offcut "${next.offcutCode}".`, 'success');
                }}
                onStatusChange={handleStatusChange}
                onViewHistory={(target) => setSelectedHistory(target)}
              />
            ))}
          </tbody>
        </table>
      </div>

      {selectedHistory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-md p-5 space-y-3">
            <h3 className="text-base font-semibold">Offcut Audit Trail — {selectedHistory.offcutCode}</h3>
            <ul className="space-y-2 text-xs max-h-60 overflow-y-auto">
              {selectedHistory.history.map((h, i) => (
                <li key={i} className="p-2 rounded bg-slate-50 dark:bg-slate-800">
                  <div className="font-semibold">{h.action}</div>
                  <div className="text-slate-500">
                    {h.date.slice(0, 16).replace('T', ' ')} · {h.note}
                  </div>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setSelectedHistory(null)}
              className="w-full py-2 text-xs font-medium rounded bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
