import React, { useMemo, useState } from 'react';
import { Plus, Trash2, Edit2, Upload, Download, AlertCircle } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { formatInt, formatNumber } from '../config/i18n';
import { calculateEdgeBanding } from '../engines/edgeBanding';
import { formatEdgeSummary, generatePartCode } from '../engines/partIdentification';
import { parseCsv, parseXlsxFirstSheet } from '../engines/xlsx';
import { exportCsvFile, exportXlsxFile } from '../services/exportService';
import type { CutListPart, EdgeSide, EdgeSpec, GrainDirection } from '../types/domain';

const DEFAULT_EDGE: EdgeSpec = {
  enabled: false,
  thicknessMm: 1,
  material: 'ABS',
  color: 'Matching',
  productCode: 'ABS-10',
  pricePerMeter: 0.9,
};

export const CutListModule: React.FC = () => {
  const {
    parts,
    projects,
    activeProjectId,
    industrialPanels,
    plywood,
    saveRecord,
    removeRecord,
    settings,
    notify,
  } = useApp();

  const numSys = settings.numerals;
  const activeProject = projects.find((p) => p.id === activeProjectId) || projects[0];
  const projectParts = useMemo(
    () => parts.filter((p) => p.projectId === activeProject?.id),
    [parts, activeProject?.id]
  );

  const catalogMaterials = useMemo(
    () => [
      ...industrialPanels.map((p) => ({
        id: p.id,
        name: p.productName,
        thicknessMm: p.thicknessMm,
        color: p.color,
        grain: p.grainDirection,
      })),
      ...plywood.map((p) => ({
        id: p.id,
        name: p.productName,
        thicknessMm: p.thicknessMm,
        color: p.woodSpecies,
        grain: 'length' as GrainDirection,
      })),
    ],
    [industrialPanels, plywood]
  );

  const [editing, setEditing] = useState<CutListPart | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkGrain, setBulkGrain] = useState<GrainDirection>('length');

  // Duplicate detection: parts sharing same name + length + width + material
  const duplicateKeys = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of projectParts) {
      const k = `${p.partName.toLowerCase()}::${p.lengthMm}::${p.widthMm}::${p.materialId}`;
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    return new Set(
      Array.from(counts.entries())
        .filter(([, c]) => c > 1)
        .map(([k]) => k)
    );
  }, [projectParts]);

  const summaries = useMemo(() => {
    const byMaterial: Record<string, { qty: number; areaM2: number; volM3: number }> = {};
    for (const p of projectParts) {
      const area = ((p.widthMm * p.lengthMm) / 1_000_000) * p.quantity;
      const vol = area * (p.thicknessMm / 1000);
      const cur = byMaterial[p.materialName] ?? { qty: 0, areaM2: 0, volM3: 0 };
      byMaterial[p.materialName] = {
        qty: cur.qty + p.quantity,
        areaM2: cur.areaM2 + area,
        volM3: cur.volM3 + vol,
      };
    }
    const edgeSum = calculateEdgeBanding(projectParts, activeProject?.edgeWastePct ?? 10);
    return { byMaterial, edgeSum };
  }, [projectParts, activeProject?.edgeWastePct]);

  const openNew = () => {
    const mat = catalogMaterials[0];
    setEditing({
      id: `prt_${Date.now()}`,
      partCode: generatePartCode({
        mode: 'project',
        index: projectParts.length + 1,
        projectCode: activeProject?.projectCode || 'PRJ',
        materialCode: mat?.id || 'MAT',
      }),
      partName: '',
      projectId: activeProject?.id || '',
      materialId: mat?.id || 'custom',
      materialName: mat?.name || 'Custom Material',
      widthMm: 500,
      lengthMm: 800,
      thicknessMm: mat?.thicknessMm || 18,
      quantity: 1,
      grainDirection: mat?.grain || 'none',
      canRotate: mat?.grain === 'none',
      edges: {
        north: { ...DEFAULT_EDGE },
        south: { ...DEFAULT_EDGE },
        east: { ...DEFAULT_EDGE },
        west: { ...DEFAULT_EDGE },
      },
      surfaceDirection: 'Front Face',
      color: mat?.color || 'Standard',
      cuttingAllowanceMm: 0,
      machiningAllowanceMm: 0,
      notes: '',
    });
  };

  const handleSavePart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.partName.trim() || !editing.partCode.trim()) {
      notify('Part code and part name are required.', 'error');
      return;
    }
    if (editing.widthMm <= 0 || editing.lengthMm <= 0 || editing.thicknessMm <= 0 || editing.quantity <= 0) {
      notify('Dimensions, thickness, and quantity must be positive.', 'error');
      return;
    }
    await saveRecord('parts', editing);
    setEditing(null);
    notify(`Saved part "${editing.partName}".`, 'success');
  };

  const handleBulkApplyGrain = async () => {
    if (selectedIds.length === 0) return;
    for (const id of selectedIds) {
      const part = projectParts.find((p) => p.id === id);
      if (part) {
        await saveRecord('parts', {
          ...part,
          grainDirection: bulkGrain,
          canRotate: bulkGrain === 'none',
        });
      }
    }
    notify(`Updated grain direction on ${selectedIds.length} selected part(s).`, 'success');
    setSelectedIds([]);
  };

  const handleImportRows = async (rows: string[][]) => {
    if (rows.length < 2) throw new Error('File must include a header row and at least one data row.');
    const mat = catalogMaterials[0];
    let count = 0;
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      const name = (r[1] || r[0] || '').trim();
      const lengthMm = Number(r[2]);
      const widthMm = Number(r[3]);
      const thicknessMm = Number(r[4]) || mat?.thicknessMm || 18;
      const qty = Number(r[5]) || 1;
      if (!name || !Number.isFinite(lengthMm) || !Number.isFinite(widthMm) || lengthMm <= 0 || widthMm <= 0) {
        continue;
      }
      await saveRecord('parts', {
        id: `prt_imp_${Date.now()}_${i}`,
        partCode: (r[0] || `IMP-${i}`).trim(),
        partName: name,
        projectId: activeProject?.id || '',
        materialId: mat?.id || 'custom',
        materialName: (r[6] || mat?.name || 'Imported Material').trim(),
        lengthMm,
        widthMm,
        thicknessMm,
        quantity: Math.max(1, Math.round(qty)),
        grainDirection: 'none',
        canRotate: true,
        edges: {
          north: { ...DEFAULT_EDGE },
          south: { ...DEFAULT_EDGE },
          east: { ...DEFAULT_EDGE },
          west: { ...DEFAULT_EDGE },
        },
        surfaceDirection: 'Standard',
        color: mat?.color || 'Standard',
        cuttingAllowanceMm: 0,
        machiningAllowanceMm: 0,
        notes: 'Imported cut-list row',
      });
      count++;
    }
    notify(`Imported ${count} cut-list part(s) into ${activeProject?.projectCode}.`, 'success');
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const name = file.name.toLowerCase();
      if (name.endsWith('.json')) {
        const parsed = JSON.parse(await file.text()) as CutListPart[];
        if (!Array.isArray(parsed)) throw new Error('Expected JSON array of parts.');
        for (const p of parsed) {
          await saveRecord('parts', {
            ...p,
            id: `prt_imp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            projectId: activeProject?.id || '',
          });
        }
        notify(`Imported ${parsed.length} parts from JSON.`, 'success');
      } else if (name.endsWith('.csv')) {
        await handleImportRows(parseCsv(await file.text()));
      } else if (name.endsWith('.xlsx')) {
        const buf = new Uint8Array(await file.arrayBuffer());
        await handleImportRows(parseXlsxFirstSheet(buf));
      } else {
        throw new Error('Supported formats: .csv, .xlsx, .json');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Cut-list import failed.', 'error');
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs text-slate-500">Project Cut List · {activeProject?.projectCode}</div>
          <div className="font-semibold text-slate-900 dark:text-slate-100">{activeProject?.name}</div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
            <Upload className="w-3.5 h-3.5" /> Import CSV / XLSX / JSON
            <input type="file" accept=".csv,.xlsx,.json" onChange={handleFileImport} className="hidden" />
          </label>
          <button
            type="button"
            onClick={() =>
              exportCsvFile(
                [
                  ['PartCode', 'PartName', 'LengthMm', 'WidthMm', 'ThicknessMm', 'Quantity', 'Material', 'Grain', 'Edges'],
                  ...projectParts.map((p) => [
                    p.partCode,
                    p.partName,
                    p.lengthMm,
                    p.widthMm,
                    p.thicknessMm,
                    p.quantity,
                    p.materialName,
                    p.grainDirection,
                    formatEdgeSummary(p),
                  ]),
                ],
                `${activeProject?.projectCode || 'cutlist'}.csv`
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={() =>
              exportXlsxFile(
                [
                  {
                    name: 'CutList',
                    rows: [
                      ['PartCode', 'PartName', 'LengthMm', 'WidthMm', 'ThicknessMm', 'Quantity', 'Material', 'Grain', 'Edges'],
                      ...projectParts.map((p) => [
                        p.partCode,
                        p.partName,
                        p.lengthMm,
                        p.widthMm,
                        p.thicknessMm,
                        p.quantity,
                        p.materialName,
                        p.grainDirection,
                        formatEdgeSummary(p),
                      ]),
                    ],
                  },
                ],
                `${activeProject?.projectCode || 'cutlist'}.xlsx`
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700"
          >
            <Download className="w-3.5 h-3.5" /> XLSX
          </button>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-amber-600 text-white hover:bg-amber-700"
          >
            <Plus className="w-3.5 h-3.5" /> Add Part
          </button>
        </div>
      </div>

      {duplicateKeys.size > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg p-3 flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>Duplicate dimension & part-name combinations detected. Consolidate quantities if identical.</span>
        </div>
      )}

      {selectedIds.length > 0 && (
        <div className="bg-slate-100 dark:bg-slate-800 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium">{selectedIds.length} part(s) selected for bulk edit</span>
          <div className="flex items-center gap-2">
            <select value={bulkGrain} onChange={(e) => setBulkGrain(e.target.value as GrainDirection)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900">
              <option value="length">Grain: Length</option>
              <option value="width">Grain: Width</option>
              <option value="none">Grain: None (Allow Rotation)</option>
            </select>
            <button type="button" onClick={handleBulkApplyGrain} className="px-3 py-1 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium">
              Apply Bulk Grain
            </button>
          </div>
        </div>
      )}

      {/* Parts Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
        <table className="w-full text-sm text-start">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              <th className="py-2.5 px-3 text-start">
                <input
                  type="checkbox"
                  aria-label="Select all parts"
                  checked={projectParts.length > 0 && selectedIds.length === projectParts.length}
                  onChange={(e) =>
                    setSelectedIds(e.target.checked ? projectParts.map((p) => p.id) : [])
                  }
                />
              </th>
              <th className="py-2.5 px-3 text-start font-medium">Part Code & Name</th>
              <th className="py-2.5 px-3 text-start font-medium">Material</th>
              <th className="py-2.5 px-3 text-end font-medium">L × W × T (mm)</th>
              <th className="py-2.5 px-3 text-end font-medium">Qty</th>
              <th className="py-2.5 px-3 text-start font-medium">Grain</th>
              <th className="py-2.5 px-3 text-start font-medium">Edge Banding</th>
              <th className="py-2.5 px-4 text-end font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {projectParts.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-sm text-slate-500">
                  No parts in this project yet. Add a part manually or import CSV/XLSX/JSON.
                </td>
              </tr>
            ) : (
              projectParts.map((p) => {
                const dupKey = `${p.partName.toLowerCase()}::${p.lengthMm}::${p.widthMm}::${p.materialId}`;
                return (
                  <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-3">
                      <input
                        type="checkbox"
                        aria-label={`Select ${p.partCode}`}
                        checked={selectedIds.includes(p.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id)
                          )
                        }
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {p.partName}
                        {duplicateKeys.has(dupKey) && (
                          <span className="ms-2 text-xs text-amber-700 dark:text-amber-400 font-normal">
                            · Duplicate
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-xs text-slate-500">{p.partCode}</div>
                    </td>
                    <td className="py-2.5 px-3 text-xs">{p.materialName}</td>
                    <td className="py-2.5 px-3 text-end font-mono tabular-nums text-xs">
                      {p.lengthMm} × {p.widthMm} × {p.thicknessMm}
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono tabular-nums font-semibold">
                      {formatInt(p.quantity, numSys)}
                    </td>
                    <td className="py-2.5 px-3 text-xs capitalize">
                      {p.grainDirection} {p.canRotate ? '(Rot OK)' : '(Locked)'}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs">{formatEdgeSummary(p)}</td>
                    <td className="py-2.5 px-4 text-end whitespace-nowrap">
                      <button type="button" onClick={() => setEditing(p)} aria-label={`Edit ${p.partName}`} className="p-1.5 text-slate-500 hover:text-slate-900">
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await removeRecord('parts', p.id);
                          notify(`Deleted "${p.partName}".`, 'info');
                        }}
                        aria-label={`Delete ${p.partName}`}
                        className="p-1.5 text-slate-500 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Material & Edge Summaries */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <h3 className="text-sm font-semibold mb-2">Summary by Material</h3>
          <div className="space-y-1.5 text-xs">
            {Object.entries(summaries.byMaterial).map(([mat, stats]) => (
              <div key={mat} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800 last:border-0">
                <span className="font-medium truncate pe-2">{mat}</span>
                <span className="font-mono tabular-nums whitespace-nowrap">
                  {formatInt(stats.qty, numSys)} pcs · {formatNumber(stats.areaM2, 2, numSys)} m² · {formatNumber(stats.volM3, 3, numSys)} m³
                </span>
              </div>
            ))}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <h3 className="text-sm font-semibold mb-2">Edge-Banding Demand Summary</h3>
          <div className="text-xs text-slate-500 mb-2">
            Total including {activeProject?.edgeWastePct ?? 10}% waste:{' '}
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
              {formatNumber(summaries.edgeSum.totalRequiredMeters, 2, numSys)} m
            </span>
          </div>
          <div className="space-y-1 text-xs">
            {summaries.edgeSum.groups.map((g) => (
              <div key={g.key} className="flex justify-between">
                <span>{g.material} {g.thicknessMm}mm ({g.color})</span>
                <span className="font-mono tabular-nums">{formatNumber(g.totalRequiredMeters, 1, numSys)} m</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Add / Edit Part Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <form onSubmit={handleSavePart} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full max-w-2xl p-6 space-y-4 my-8">
            <h3 className="text-lg font-semibold">Cut-List Part Specification</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
              <label className="block">
                <span className="text-xs text-slate-500">Part Code *</span>
                <input required value={editing.partCode} onChange={(e) => setEditing({ ...editing, partCode: e.target.value })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs text-slate-500">Part Name *</span>
                <input required value={editing.partName} onChange={(e) => setEditing({ ...editing, partName: e.target.value })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs text-slate-500">Material</span>
                <select
                  value={editing.materialId}
                  onChange={(e) => {
                    const mat = catalogMaterials.find((m) => m.id === e.target.value);
                    if (mat) {
                      setEditing({
                        ...editing,
                        materialId: mat.id,
                        materialName: mat.name,
                        thicknessMm: mat.thicknessMm,
                        color: mat.color,
                        grainDirection: mat.grain,
                        canRotate: mat.grain === 'none',
                      });
                    }
                  }}
                  className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {catalogMaterials.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Grain Direction</span>
                <select
                  value={editing.grainDirection}
                  onChange={(e) => {
                    const g = e.target.value as GrainDirection;
                    setEditing({ ...editing, grainDirection: g, canRotate: g === 'none' });
                  }}
                  className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="length">Lengthwise (Locked)</option>
                  <option value="width">Widthwise (Locked)</option>
                  <option value="none">None (Rotatable)</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Length (mm)</span>
                <input type="number" min={1} value={editing.lengthMm} onChange={(e) => setEditing({ ...editing, lengthMm: Number(e.target.value) })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Width (mm)</span>
                <input type="number" min={1} value={editing.widthMm} onChange={(e) => setEditing({ ...editing, widthMm: Number(e.target.value) })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">Quantity</span>
                <input type="number" min={1} value={editing.quantity} onChange={(e) => setEditing({ ...editing, quantity: Number(e.target.value) })} className="mt-1 w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
              </label>
            </div>

            <div className="border-t border-slate-200 dark:border-slate-800 pt-3">
              <div className="text-xs font-semibold mb-2">4-Edge Banding Configuration (N / S / E / W)</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {(['north', 'south', 'east', 'west'] as EdgeSide[]).map((side) => {
                  const edge = editing.edges[side];
                  return (
                    <div key={side} className="p-2.5 rounded border border-slate-200 dark:border-slate-700 flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={edge.enabled}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            edges: { ...editing.edges, [side]: { ...edge, enabled: e.target.checked } },
                          })
                        }
                      />
                      <span className="w-12 font-semibold capitalize">{side}</span>
                      <input
                        type="number"
                        step="0.2"
                        disabled={!edge.enabled}
                        value={edge.thicknessMm}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            edges: { ...editing.edges, [side]: { ...edge, thicknessMm: Number(e.target.value) } },
                          })
                        }
                        className="w-14 px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                      />
                      <input
                        disabled={!edge.enabled}
                        value={edge.material}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            edges: { ...editing.edges, [side]: { ...edge, material: e.target.value } },
                          })
                        }
                        className="w-16 px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                      <input
                        type="number"
                        step="0.05"
                        disabled={!edge.enabled}
                        placeholder="$/m"
                        value={edge.pricePerMeter ?? ''}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            edges: {
                              ...editing.edges,
                              [side]: {
                                ...edge,
                                pricePerMeter: e.target.value === '' ? null : Number(e.target.value),
                              },
                            },
                          })
                        }
                        className="w-16 px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-xs rounded border border-slate-200 dark:border-slate-700">Cancel</button>
              <button type="submit" className="px-4 py-2 text-xs font-medium rounded bg-amber-600 text-white hover:bg-amber-700">Save Part</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
