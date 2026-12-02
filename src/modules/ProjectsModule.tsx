import React, { useState } from 'react';
import { Copy, Download, FolderPlus, History, RotateCcw, Trash2, Upload } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { formatInt } from '../config/i18n';
import { exportJsonFile } from '../services/exportService';
import type { ProjectRecord, ProjectStatus, ProjectVersionSnapshot } from '../types/domain';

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

  const [editing, setEditing] = useState<ProjectRecord | null>(null);
  const [compareIds, setCompareIds] = useState<[string, string]>(['', '']);
  const [snapshotLabel, setSnapshotLabel] = useState('');

  const activeProject = projects.find((p) => p.id === activeProjectId) || projects[0];
  const activeVersions = projectVersions
    .filter((v) => v.projectId === activeProject?.id)
    .sort((a, b) => b.versionNumber - a.versionNumber);

  const openNew = () => {
    const now = new Date().toISOString();
    setEditing({
      id: `prj_${Date.now()}`,
      projectCode: `PRJ-2026-${Math.floor(Math.random() * 900 + 100)}`,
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
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name.trim()) {
      notify('Project name is required.', 'error');
      return;
    }
    await saveRecord('projects', { ...editing, updatedAt: new Date().toISOString() });
    setActiveProjectId(editing.id);
    setEditing(null);
    notify(`Saved project "${editing.name}".`, 'success');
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
        <h2 className="text-base font-semibold">Projects & Revision Control</h2>
        <div className="flex flex-wrap items-center gap-2">
          <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
            <Upload className="w-3.5 h-3.5" /> Import Project JSON
            <input type="file" accept=".json" onChange={handleImportProject} className="hidden" />
          </label>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-amber-600 text-white hover:bg-amber-700"
          >
            <FolderPlus className="w-3.5 h-3.5" /> New Project
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Project Table */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
          <table className="w-full text-sm text-start">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                <th className="py-2.5 px-4 text-start font-medium">Project</th>
                <th className="py-2.5 px-3 text-start font-medium">Client</th>
                <th className="py-2.5 px-3 text-start font-medium">Status</th>
                <th className="py-2.5 px-3 text-end font-medium">Parts</th>
                <th className="py-2.5 px-4 text-end font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {projects.map((p) => {
                const prjParts = parts.filter((pt) => pt.projectId === p.id);
                const selected = p.id === activeProject?.id;
                return (
                  <tr
                    key={p.id}
                    className={selected ? 'bg-amber-50/60 dark:bg-amber-950/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}
                  >
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => setActiveProjectId(p.id)}
                        className="text-start font-semibold text-slate-900 dark:text-slate-100 hover:underline"
                      >
                        {p.name}
                      </button>
                      <div className="font-mono text-xs text-slate-500">{p.projectCode} · v{p.version}</div>
                    </td>
                    <td className="py-3 px-3 text-xs">{p.client}</td>
                    <td className="py-3 px-3 text-xs capitalize">{p.status}</td>
                    <td className="py-3 px-3 text-end font-mono tabular-nums text-xs">
                      {formatInt(prjParts.reduce((s, i) => s + i.quantity, 0), settings.numerals)}
                    </td>
                    <td className="py-3 px-4 text-end whitespace-nowrap space-x-1">
                      <button type="button" onClick={() => setEditing(p)} className="text-xs px-2 py-1 rounded border border-slate-200 dark:border-slate-700">Edit</button>
                      <button type="button" onClick={() => handleDuplicate(p)} title="Duplicate" aria-label={`Duplicate ${p.name}`} className="p-1.5 text-slate-500 hover:text-slate-900"><Copy className="w-3.5 h-3.5" /></button>
                      <button
                        type="button"
                        onClick={() => exportJsonFile({ project: p, parts: prjParts }, `${p.projectCode}.json`)}
                        title="Export JSON"
                        aria-label={`Export ${p.name}`}
                        className="p-1.5 text-slate-500 hover:text-slate-900"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      {projects.length > 1 && (
                        <button
                          type="button"
                          onClick={async () => {
                            await removeRecord('projects', p.id);
                            notify(`Deleted "${p.name}".`, 'info');
                          }}
                          aria-label={`Delete ${p.name}`}
                          className="p-1.5 text-slate-500 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Version Snapshots & Comparison */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-amber-600" />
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
                  {activeVersions.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
                </select>
                <select
                  value={compareIds[1]}
                  onChange={(e) => setCompareIds([compareIds[0], e.target.value])}
                  className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="">Select Version B</option>
                  {activeVersions.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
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

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleSave} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-lg p-6 space-y-4">
            <h3 className="text-lg font-semibold">Project Details</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <label className="block">
                <span className="text-xs text-slate-500">Project Code</span>
                <input required value={editing.projectCode} onChange={(e) => setEditing({ ...editing, projectCode: e.target.value })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Status</span>
                <select value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value as ProjectStatus })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                  {(['draft', 'active', 'in-production', 'completed', 'archived'] as const).map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs text-slate-500">Project Name *</span>
                <input required value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs text-slate-500">Client</span>
                <input value={editing.client} onChange={(e) => setEditing({ ...editing, client: e.target.value })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs text-slate-500">Description</span>
                <textarea rows={2} value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-xs rounded border border-slate-200 dark:border-slate-700">Cancel</button>
              <button type="submit" className="px-4 py-2 text-xs font-medium rounded bg-amber-600 text-white hover:bg-amber-700">Save Project</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
