import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FolderPlus,
  History,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../app/AppContext';
import { formatInt } from '../config/i18n';
import { exportJsonFile } from '../services/exportService';
import type { NumeralSystem, ProjectRecord, ProjectStatus, ProjectVersionSnapshot } from '../types/domain';

const CELL_INPUT =
  'w-full px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-sky-500 focus:bg-white dark:focus:bg-slate-900';

const ProjectEditableRow: React.FC<{
  project: ProjectRecord;
  pieceCount: number;
  selected: boolean;
  canDelete: boolean;
  numerals: NumeralSystem;
  onSelectActive: () => void;
  onCommit: (next: ProjectRecord) => Promise<void>;
  onDuplicate: () => Promise<void>;
  onExport: () => void;
  onDelete: () => Promise<void>;
}> = ({
  project,
  pieceCount,
  selected,
  canDelete,
  numerals,
  onSelectActive,
  onCommit,
  onDuplicate,
  onExport,
  onDelete,
}) => {
  const [draft, setDraft] = useState<ProjectRecord>(project);

  useEffect(() => {
    setDraft(project);
  }, [project]);

  const commitIfValid = async (candidate: ProjectRecord) => {
    if (!candidate.name.trim() || !candidate.projectCode.trim()) {
      setDraft(project);
      return;
    }
    if (JSON.stringify(candidate) !== JSON.stringify(project)) {
      await onCommit({ ...candidate, updatedAt: new Date().toISOString() });
    }
  };

  return (
    <tr className={selected ? 'bg-sky-50/60 dark:bg-sky-950/20' : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/30'}>
      <td className="py-1.5 px-2.5 min-w-[112px]">
        <input
          aria-label={`Project code ${project.projectCode}`}
          value={draft.projectCode}
          onChange={(e) => setDraft({ ...draft, projectCode: e.target.value })}
          onBlur={() => void commitIfValid(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={`${CELL_INPUT} font-mono`}
        />
      </td>
      <td className="py-1.5 px-2 min-w-[165px]">
        <input
          aria-label={`Project name ${project.name}`}
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          onBlur={() => void commitIfValid(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={`${CELL_INPUT} font-semibold`}
        />
      </td>
      <td className="py-1.5 px-2 min-w-[125px]">
        <input
          aria-label={`Client for ${project.projectCode}`}
          value={draft.client}
          onChange={(e) => setDraft({ ...draft, client: e.target.value })}
          onBlur={() => void commitIfValid(draft)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={CELL_INPUT}
        />
      </td>
      <td className="py-1.5 px-2 min-w-[118px]">
        <select
          aria-label={`Status for ${project.projectCode}`}
          value={draft.status}
          onChange={(e) => {
            const next = { ...draft, status: e.target.value as ProjectStatus };
            setDraft(next);
            void commitIfValid(next);
          }}
          className={`${CELL_INPUT} capitalize`}
        >
          {(['draft', 'active', 'in-production', 'completed', 'archived'] as const).map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </td>
      <td className="py-1.5 px-2 text-end font-mono tabular-nums text-xs">
        {formatInt(pieceCount, numerals)}
      </td>
      <td className="py-1.5 px-3 text-end whitespace-nowrap space-x-1">
        <button
          type="button"
          onClick={onSelectActive}
          className={`text-xs px-2 py-1 rounded border font-medium whitespace-nowrap ${
            selected
              ? 'bg-sky-600 text-white border-sky-600'
              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          {selected ? 'Active' : 'Open'}
        </button>
        <button
          type="button"
          onClick={() => void onDuplicate()}
          title="Duplicate"
          aria-label={`Duplicate ${project.name}`}
          className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
        >
          <Copy className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onExport}
          title="Export JSON"
          aria-label={`Export ${project.name}`}
          className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
        >
          <Download className="w-3.5 h-3.5" />
        </button>
        {canDelete && (
          <button
            type="button"
            onClick={() => void onDelete()}
            aria-label={`Delete ${project.name}`}
            className="p-1.5 text-slate-500 hover:text-red-600 dark:hover:text-red-400"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </td>
    </tr>
  );
};

export const ProjectsModule: React.FC = () => {
  const {
    projects,
    parts,
    projectVersions,
    activeProjectId,
    setActiveProjectId,
    saveRecord,
    removeRecord,
    settings,
    notify,
  } = useApp();

  const [compareIds, setCompareIds] = useState<[string, string]>(['', '']);
  const [snapshotLabel, setSnapshotLabel] = useState('');
  const newNameRef = useRef<HTMLInputElement | null>(null);

  const buildBlank = (): ProjectRecord => {
    const now = new Date().toISOString();
    return {
      id: `prj_${Date.now()}`,
      projectCode: `PRJ-${String(projects.length + 1).padStart(3, '0')}`,
      name: '',
      client: '',
      description: '',
      status: 'draft',
      createdAt: now,
      updatedAt: now,
      version: 1,
      currency: settings.defaultCurrency,
      edgeWastePct: 10,
      materialWasteAllowancePct: 5,
      adhesiveCostPerSqm: 1.0,
      processingCostPerSheet: 12,
      additionalExpenses: [],
      notes: '',
      attachments: [],
    };
  };

  const [newRow, setNewRow] = useState<ProjectRecord>(() => buildBlank());

  const activeProject = projects.find((p) => p.id === activeProjectId) || projects[0];
  const activeVersions = projectVersions
    .filter((v) => v.projectId === activeProject?.id)
    .sort((a, b) => b.versionNumber - a.versionNumber);

  const handleAddInlineProject = async () => {
    if (!newRow.name.trim() || !newRow.projectCode.trim()) {
      notify('Enter Project Code and Project Name in the quick-entry row.', 'error');
      newNameRef.current?.focus();
      return;
    }
    const now = new Date().toISOString();
    const record: ProjectRecord = {
      ...newRow,
      id: `prj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: now,
      updatedAt: now,
    };
    await saveRecord('projects', record);
    setActiveProjectId(record.id);
    notify(`Saved project "${record.name}".`, 'success');
    setNewRow(buildBlank());
  };

  const handleDuplicate = async (prj: ProjectRecord) => {
    const now = new Date().toISOString();
    const newId = `prj_${Date.now()}`;
    const copy: ProjectRecord = {
      ...prj,
      id: newId,
      projectCode: `${prj.projectCode}-COPY`,
      name: `${prj.name} (Copy)`,
      createdAt: now,
      updatedAt: now,
      version: 1,
    };
    await saveRecord('projects', copy);
    const prjParts = parts.filter((pt) => pt.projectId === prj.id);
    for (const pt of prjParts) {
      await saveRecord('parts', {
        ...pt,
        id: `prt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        projectId: newId,
      });
    }
    setActiveProjectId(newId);
    notify(`Duplicated project with ${prjParts.length} cut-list parts.`, 'success');
  };

  const handleSaveSnapshot = async () => {
    if (!activeProject) return;
    const prjParts = parts.filter((pt) => pt.projectId === activeProject.id);
    const nextVer = activeProject.version + 1;
    const { version: _v, ...projBase } = activeProject;
    const snap: ProjectVersionSnapshot = {
      id: `ver_${activeProject.id}_${Date.now()}`,
      projectId: activeProject.id,
      versionNumber: nextVer,
      label: snapshotLabel.trim() || `v${nextVer}.0 Production Snapshot`,
      createdAt: new Date().toISOString(),
      summary: {
        partCount: prjParts.length,
        totalPieceQty: prjParts.reduce((s, p) => s + p.quantity, 0),
        materialIds: Array.from(new Set(prjParts.map((p) => p.materialId))),
        estimatedTotalCost: null,
      },
      snapshotData: {
        project: projBase,
        parts: prjParts,
      },
    };
    await saveRecord('project_versions', snap);
    await saveRecord('projects', { ...activeProject, version: nextVer, updatedAt: new Date().toISOString() });
    setSnapshotLabel('');
    notify(`Saved snapshot ${snap.label}.`, 'success');
  };

  const handleRestoreSnapshot = async (snap: ProjectVersionSnapshot) => {
    const existingParts = parts.filter((p) => p.projectId === snap.projectId);
    for (const ep of existingParts) {
      await removeRecord('parts', ep.id);
    }
    for (const sp of snap.snapshotData.parts) {
      await saveRecord('parts', sp);
    }
    await saveRecord('projects', {
      ...snap.snapshotData.project,
      version: snap.versionNumber,
      updatedAt: new Date().toISOString(),
    });
    notify(`Restored project to ${snap.label}.`, 'success');
  };

  const handleImportProject = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text()) as { project: ProjectRecord; parts: typeof parts };
      if (!data.project || !data.project.name) throw new Error('Invalid project export JSON.');
      const newId = `prj_imp_${Date.now()}`;
      await saveRecord('projects', { ...data.project, id: newId, updatedAt: new Date().toISOString() });
      if (Array.isArray(data.parts)) {
        for (const p of data.parts) {
          await saveRecord('parts', { ...p, id: `prt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, projectId: newId });
        }
      }
      setActiveProjectId(newId);
      notify(`Imported project "${data.project.name}".`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Project import failed.', 'error');
    }
    e.target.value = '';
  };

  const snapA = activeVersions.find((v) => v.id === compareIds[0]);
  const snapB = activeVersions.find((v) => v.id === compareIds[1]);

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold">Projects & Revision Control (Inline Table)</h2>
        <div className="flex flex-wrap items-center gap-2">
          <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0">
            <Upload className="w-3.5 h-3.5" /> Import Project JSON
            <input type="file" accept=".json" onChange={handleImportProject} className="hidden" />
          </label>
          <button
            type="button"
            onClick={() => newNameRef.current?.focus()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-sky-600 text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
          >
            <FolderPlus className="w-3.5 h-3.5" /> Quick Entry Row
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Inline Editable Project Table */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
          <table className="w-full text-xs text-start">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-2.5 text-start font-semibold">Code</th>
                <th className="py-2.5 px-2 text-start font-semibold">Project Name</th>
                <th className="py-2.5 px-2 text-start font-semibold">Client</th>
                <th className="py-2.5 px-2 text-start font-semibold">Status</th>
                <th className="py-2.5 px-2 text-end font-semibold">Parts</th>
                <th className="py-2.5 px-3 text-end font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              <tr data-testid="project-new-row" className="bg-sky-50/50 dark:bg-sky-950/20">
                <td className="py-2 px-2.5 min-w-[112px]">
                  <input
                    aria-label="New project code"
                    value={newRow.projectCode}
                    onChange={(e) => setNewRow({ ...newRow, projectCode: e.target.value })}
                    onKeyDown={(e) => e.key === 'Enter' && void handleAddInlineProject()}
                    className={`${CELL_INPUT} font-mono`}
                  />
                </td>
                <td className="py-2 px-2 min-w-[165px]">
                  <input
                    ref={newNameRef}
                    aria-label="New project name"
                    placeholder="+ Project name & Enter"
                    value={newRow.name}
                    onChange={(e) => setNewRow({ ...newRow, name: e.target.value })}
                    onKeyDown={(e) => e.key === 'Enter' && void handleAddInlineProject()}
                    className={CELL_INPUT}
                  />
                </td>
                <td className="py-2 px-2 min-w-[125px]">
                  <input
                    aria-label="New project client"
                    placeholder="Client"
                    value={newRow.client}
                    onChange={(e) => setNewRow({ ...newRow, client: e.target.value })}
                    onKeyDown={(e) => e.key === 'Enter' && void handleAddInlineProject()}
                    className={CELL_INPUT}
                  />
                </td>
                <td className="py-2 px-2 min-w-[118px]">
                  <select
                    aria-label="New project status"
                    value={newRow.status}
                    onChange={(e) => setNewRow({ ...newRow, status: e.target.value as ProjectStatus })}
                    className={`${CELL_INPUT} capitalize`}
                  >
                    {(['draft', 'active', 'in-production', 'completed', 'archived'] as const).map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-2 px-2 text-end font-mono text-slate-400">—</td>
                <td className="py-2 px-3 text-end">
                  <button
                    type="button"
                    onClick={() => void handleAddInlineProject()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded bg-sky-600 text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" /> Add
                  </button>
                </td>
              </tr>

              {projects.map((p) => {
                const prjParts = parts.filter((pt) => pt.projectId === p.id);
                const pieceCount = prjParts.reduce((s, i) => s + i.quantity, 0);
                return (
                  <ProjectEditableRow
                    key={p.id}
                    project={p}
                    pieceCount={pieceCount}
                    selected={p.id === activeProject?.id}
                    canDelete={projects.length > 1}
                    numerals={settings.numerals}
                    onSelectActive={() => setActiveProjectId(p.id)}
                    onCommit={async (next) => {
                      await saveRecord('projects', next);
                      notify(`Saved project "${next.name}".`, 'success');
                    }}
                    onDuplicate={() => handleDuplicate(p)}
                    onExport={() => exportJsonFile({ project: p, parts: prjParts }, `${p.projectCode}.json`)}
                    onDelete={async () => {
                      await removeRecord('projects', p.id);
                      notify(`Deleted "${p.name}".`, 'info');
                    }}
                  />
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Version Snapshots & Comparison */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <h3 className="text-sm font-semibold">
              Version Snapshots — {activeProject?.projectCode}
            </h3>
          </div>

          <div className="flex gap-2">
            <input
              value={snapshotLabel}
              onChange={(e) => setSnapshotLabel(e.target.value)}
              placeholder="Snapshot note (e.g. Pre-CNC release)"
              className="flex-1 px-3 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <button
              type="button"
              onClick={handleSaveSnapshot}
              className="px-3 py-1.5 text-xs font-medium rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 whitespace-nowrap"
            >
              Save Snapshot
            </button>
          </div>

          <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
            {activeVersions.length === 0 ? (
              <li className="py-3 text-xs text-slate-500">No version snapshots saved yet.</li>
            ) : (
              activeVersions.map((v) => (
                <li key={v.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold">{v.label}</div>
                    <div className="text-slate-500 font-mono">
                      {v.createdAt.slice(0, 16).replace('T', ' ')} · {v.summary.totalPieceQty} pcs
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRestoreSnapshot(v)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <RotateCcw className="w-3 h-3" /> Restore
                  </button>
                </li>
              ))
            )}
          </ul>

          {activeVersions.length >= 2 && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <div className="font-semibold">Compare Project Versions</div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={compareIds[0]}
                  onChange={(e) => setCompareIds([e.target.value, compareIds[1]])}
                  className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="">Select Version A</option>
                  {activeVersions.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <select
                  value={compareIds[1]}
                  onChange={(e) => setCompareIds([compareIds[0], e.target.value])}
                  className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="">Select Version B</option>
                  {activeVersions.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
              {snapA && snapB && (
                <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-800 font-mono space-y-1">
                  <div>Line items: {snapA.summary.partCount} → {snapB.summary.partCount} (Δ {snapB.summary.partCount - snapA.summary.partCount})</div>
                  <div>Total pieces: {snapA.summary.totalPieceQty} → {snapB.summary.totalPieceQty} (Δ {snapB.summary.totalPieceQty - snapA.summary.totalPieceQty})</div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
