import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Download, Plus, Trash2, Upload } from 'lucide-react';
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

interface CatalogMaterialOption {
  id: string;
  name: string;
  thicknessMm: number;
  color: string;
  grain: GrainDirection;
}

const EDGE_SIDES: { key: EdgeSide; short: string }[] = [
  { key: 'north', short: 'N' },
  { key: 'south', short: 'S' },
  { key: 'east', short: 'E' },
  { key: 'west', short: 'W' },
];

const EDGE_THICKNESS_OPTIONS = [0.4, 0.8, 1, 2];

const EdgeBandingCell: React.FC<{
  part: CutListPart;
  onChange: (nextEdges: CutListPart['edges']) => void;
}> = ({ part, onChange }) => {
  const activeThickness =
    EDGE_SIDES.map((s) => part.edges[s.key]).find((e) => e.enabled)?.thicknessMm ??
    part.edges.north.thicknessMm ??
    1;

  const toggleSide = (side: EdgeSide) => {
    const cur = part.edges[side];
    onChange({
      ...part.edges,
      [side]: { ...cur, enabled: !cur.enabled },
    });
  };

  const changeThickness = (mm: number) => {
    onChange({
      north: { ...part.edges.north, thicknessMm: mm },
      south: { ...part.edges.south, thicknessMm: mm },
      east: { ...part.edges.east, thicknessMm: mm },
      west: { ...part.edges.west, thicknessMm: mm },
    });
  };

  return (
    <div className="flex items-center gap-1 flex-nowrap">
      {EDGE_SIDES.map((s) => {
        const enabled = part.edges[s.key].enabled;
        return (
          <button
            key={s.key}
            type="button"
            onClick={() => toggleSide(s.key)}
            aria-label={`Toggle ${s.key} edge banding for ${part.partCode || 'new part'}`}
            aria-pressed={enabled}
            className={`w-6 h-6 text-[11px] font-mono font-semibold rounded border transition-colors shrink-0 ${
              enabled
                ? 'bg-sky-600 text-white border-sky-600'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-slate-400'
            }`}
          >
            {s.short}
          </button>
        );
      })}
      <select
        aria-label={`Edge thickness for ${part.partCode || 'new part'}`}
        value={activeThickness}
        onChange={(e) => changeThickness(Number(e.target.value))}
        className="px-1 py-0.5 text-[11px] font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
      >
        {EDGE_THICKNESS_OPTIONS.map((t) => (
          <option key={t} value={t}>
            {t}mm
          </option>
        ))}
      </select>
    </div>
  );
};

const CELL_INPUT =
  'w-full px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-sky-500 focus:bg-white dark:focus:bg-slate-900';

interface CutListRowProps {
  part: CutListPart;
  catalogMaterials: CatalogMaterialOption[];
  isSelected: boolean;
  isDuplicate: boolean;
  onToggleSelect: (checked: boolean) => void;
  onCommit: (next: CutListPart) => Promise<void>;
  onDelete: (part: CutListPart) => Promise<void>;
}

const CutListEditableRow: React.FC<CutListRowProps> = ({
  part,
  catalogMaterials,
  isSelected,
  isDuplicate,
  onToggleSelect,
  onCommit,
  onDelete,
}) => {
  const [draft, setDraft] = useState<CutListPart>(part);

  useEffect(() => {
    setDraft(part);
  }, [part]);

  const commitDraft = async (candidate: CutListPart) => {
    if (!candidate.partCode.trim() || !candidate.partName.trim()) {
      setDraft(part);
      return;
    }
    if (candidate.lengthMm <= 0 || candidate.widthMm <= 0 || candidate.thicknessMm <= 0 || candidate.quantity <= 0) {
      setDraft(part);
      return;
    }
    if (JSON.stringify(candidate) !== JSON.stringify(part)) {
      await onCommit(candidate);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur();
    }
  };

  return (
    <tr className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30">
      <td className="py-2 px-2.5">
        <input
          type="checkbox"
          aria-label={`Select ${part.partCode}`}
          checked={isSelected}
          onChange={(e) => onToggleSelect(e.target.checked)}
        />
      </td>
      <td className="py-1.5 px-2 min-w-[105px]">
        <input
          aria-label={`Part code for ${part.partName}`}
          value={draft.partCode}
          onChange={(e) => setDraft({ ...draft, partCode: e.target.value })}
          onBlur={() => void commitDraft(draft)}
          onKeyDown={handleKeyDown}
          className={`${CELL_INPUT} font-mono`}
        />
      </td>
      <td className="py-1.5 px-2 min-w-[165px]">
        <input
          aria-label={`Part name for ${part.partCode}`}
          value={draft.partName}
          onChange={(e) => setDraft({ ...draft, partName: e.target.value })}
          onBlur={() => void commitDraft(draft)}
          onKeyDown={handleKeyDown}
          className={`${CELL_INPUT} font-medium`}
        />
        {isDuplicate && (
          <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5">Duplicate dims</div>
        )}
      </td>
      <td className="py-1.5 px-2 min-w-[165px]">
        <select
          aria-label={`Material for ${part.partCode}`}
          value={draft.materialId}
          onChange={(e) => {
            const mat = catalogMaterials.find((m) => m.id === e.target.value);
            if (!mat) return;
            const next: CutListPart = {
              ...draft,
              materialId: mat.id,
              materialName: mat.name,
              thicknessMm: mat.thicknessMm,
              color: mat.color,
              grainDirection: mat.grain,
              canRotate: mat.grain === 'none',
            };
            setDraft(next);
            void commitDraft(next);
          }}
          className={CELL_INPUT}
        >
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
          aria-label={`Length mm for ${part.partCode}`}
          value={draft.lengthMm}
          onChange={(e) => setDraft({ ...draft, lengthMm: Number(e.target.value) })}
          onBlur={() => void commitDraft(draft)}
          onKeyDown={handleKeyDown}
          className={`${CELL_INPUT} text-end font-mono tabular-nums`}
        />
      </td>
      <td className="py-1.5 px-1.5 w-20">
        <input
          type="number"
          min={1}
          aria-label={`Width mm for ${part.partCode}`}
          value={draft.widthMm}
          onChange={(e) => setDraft({ ...draft, widthMm: Number(e.target.value) })}
          onBlur={() => void commitDraft(draft)}
          onKeyDown={handleKeyDown}
          className={`${CELL_INPUT} text-end font-mono tabular-nums`}
        />
      </td>
      <td className="py-1.5 px-1.5 w-16">
        <input
          type="number"
          min={1}
          step="0.5"
          aria-label={`Thickness mm for ${part.partCode}`}
          value={draft.thicknessMm}
          onChange={(e) => setDraft({ ...draft, thicknessMm: Number(e.target.value) })}
          onBlur={() => void commitDraft(draft)}
          onKeyDown={handleKeyDown}
          className={`${CELL_INPUT} text-end font-mono tabular-nums`}
        />
      </td>
      <td className="py-1.5 px-1.5 w-16">
        <input
          type="number"
          min={1}
          aria-label={`Quantity for ${part.partCode}`}
          value={draft.quantity}
          onChange={(e) => setDraft({ ...draft, quantity: Number(e.target.value) })}
          onBlur={() => void commitDraft(draft)}
          onKeyDown={handleKeyDown}
          className={`${CELL_INPUT} text-end font-mono tabular-nums font-semibold`}
        />
      </td>
      <td className="py-1.5 px-2 min-w-[105px]">
        <select
          aria-label={`Grain direction for ${part.partCode}`}
          value={draft.grainDirection}
          onChange={(e) => {
            const g = e.target.value as GrainDirection;
            const next: CutListPart = { ...draft, grainDirection: g, canRotate: g === 'none' };
            setDraft(next);
            void commitDraft(next);
          }}
          className={CELL_INPUT}
        >
          <option value="length">Length</option>
          <option value="width">Width</option>
          <option value="none">None</option>
        </select>
      </td>
      <td className="py-1.5 px-2">
        <EdgeBandingCell
          part={draft}
          onChange={(nextEdges) => {
            const next = { ...draft, edges: nextEdges };
            setDraft(next);
            void commitDraft(next);
          }}
        />
      </td>
      <td className="py-1.5 px-2.5 text-end whitespace-nowrap">
        <button
          type="button"
          onClick={() => void onDelete(part)}
          aria-label={`Delete ${part.partName}`}
          className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded hover:bg-red-50 dark:hover:bg-red-950/30"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </td>
    </tr>
  );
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

  const catalogMaterials: CatalogMaterialOption[] = useMemo(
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

  const createEmptyRow = (): CutListPart => {
    const mat = catalogMaterials[0];
    return {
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
      canRotate: (mat?.grain || 'none') === 'none',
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
    };
  };

  const [newRow, setNewRow] = useState<CutListPart>(() => createEmptyRow());
  const newNameInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkGrain, setBulkGrain] = useState<GrainDirection>('length');

  useEffect(() => {
    setNewRow((prev) => ({
      ...prev,
      projectId: activeProject?.id || '',
      partCode: generatePartCode({
        mode: 'project',
        index: projectParts.length + 1,
        projectCode: activeProject?.projectCode || 'PRJ',
        materialCode: prev.materialId || 'MAT',
      }),
    }));
  }, [activeProject?.id, activeProject?.projectCode, projectParts.length]);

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

  const handleAddInlineRow = async () => {
    if (!newRow.partCode.trim() || !newRow.partName.trim()) {
      notify('Enter a Part Name in the quick-entry row to add.', 'error');
      newNameInputRef.current?.focus();
      return;
    }
    if (newRow.widthMm <= 0 || newRow.lengthMm <= 0 || newRow.thicknessMm <= 0 || newRow.quantity <= 0) {
      notify('Dimensions, thickness, and quantity must be positive.', 'error');
      return;
    }
    const record: CutListPart = {
      ...newRow,
      id: `prt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      projectId: activeProject?.id || '',
    };
    await saveRecord('parts', record);
    notify(`Added "${record.partName}" (${record.partCode}) to cut list.`, 'success');
    const mat = catalogMaterials[0];
    setNewRow({
      ...createEmptyRow(),
      materialId: newRow.materialId || mat?.id || 'custom',
      materialName: newRow.materialName || mat?.name || 'Custom Material',
      thicknessMm: newRow.thicknessMm || mat?.thicknessMm || 18,
      partCode: generatePartCode({
        mode: 'project',
        index: projectParts.length + 2,
        projectCode: activeProject?.projectCode || 'PRJ',
        materialCode: newRow.materialId || 'MAT',
      }),
    });
    newNameInputRef.current?.focus();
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
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Inline Cut-List Sheet · {activeProject?.projectCode}
          </div>
          <div className="font-semibold text-slate-900 dark:text-slate-100">
            {activeProject?.name}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0">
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" /> XLSX
          </button>
          <button
            type="button"
            onClick={() => newNameInputRef.current?.focus()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-sky-600 text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" /> Quick Entry Row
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
            <select
              value={bulkGrain}
              onChange={(e) => setBulkGrain(e.target.value as GrainDirection)}
              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
            >
              <option value="length">Grain: Length</option>
              <option value="width">Grain: Width</option>
              <option value="none">Grain: None (Allow Rotation)</option>
            </select>
            <button
              type="button"
              onClick={handleBulkApplyGrain}
              className="px-3 py-1 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium whitespace-nowrap shrink-0"
            >
              Apply Bulk Grain
            </button>
          </div>
        </div>
      )}

      {/* Spreadsheet-style Inline Editable Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
        <table className="w-full text-xs text-start">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <th className="py-2.5 px-2.5 text-start">
                <input
                  type="checkbox"
                  aria-label="Select all parts"
                  checked={projectParts.length > 0 && selectedIds.length === projectParts.length}
                  onChange={(e) =>
                    setSelectedIds(e.target.checked ? projectParts.map((p) => p.id) : [])
                  }
                />
              </th>
              <th className="py-2.5 px-2 text-start font-semibold">Part Code</th>
              <th className="py-2.5 px-2 text-start font-semibold">Part Name</th>
              <th className="py-2.5 px-2 text-start font-semibold">Material</th>
              <th className="py-2.5 px-1.5 text-end font-semibold">L (mm)</th>
              <th className="py-2.5 px-1.5 text-end font-semibold">W (mm)</th>
              <th className="py-2.5 px-1.5 text-end font-semibold">T (mm)</th>
              <th className="py-2.5 px-1.5 text-end font-semibold">Qty</th>
              <th className="py-2.5 px-2 text-start font-semibold">Grain</th>
              <th className="py-2.5 px-2 text-start font-semibold">Edges (N/S/E/W)</th>
              <th className="py-2.5 px-2.5 text-end font-semibold">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {/* Inline New Part Row */}
            <tr data-testid="cutlist-new-row" className="bg-sky-50/50 dark:bg-sky-950/20">
              <td className="py-2 px-2.5 text-sky-600 dark:text-sky-400 font-mono text-[11px] font-bold">
                NEW
              </td>
              <td className="py-2 px-2 min-w-[105px]">
                <input
                  aria-label="New part code"
                  value={newRow.partCode}
                  onChange={(e) => setNewRow({ ...newRow, partCode: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleAddInlineRow();
                  }}
                  className={`${CELL_INPUT} font-mono`}
                />
              </td>
              <td className="py-2 px-2 min-w-[165px]">
                <input
                  ref={newNameInputRef}
                  aria-label="New part name"
                  placeholder="+ Type part name & Enter"
                  value={newRow.partName}
                  onChange={(e) => setNewRow({ ...newRow, partName: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleAddInlineRow();
                  }}
                  className={CELL_INPUT}
                />
              </td>
              <td className="py-2 px-2 min-w-[165px]">
                <select
                  aria-label="New part material"
                  value={newRow.materialId}
                  onChange={(e) => {
                    const mat = catalogMaterials.find((m) => m.id === e.target.value);
                    if (!mat) return;
                    setNewRow({
                      ...newRow,
                      materialId: mat.id,
                      materialName: mat.name,
                      thicknessMm: mat.thicknessMm,
                      color: mat.color,
                      grainDirection: mat.grain,
                      canRotate: mat.grain === 'none',
                    });
                  }}
                  className={CELL_INPUT}
                >
                  {catalogMaterials.map((m) => (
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
                  aria-label="New part length mm"
                  value={newRow.lengthMm}
                  onChange={(e) => setNewRow({ ...newRow, lengthMm: Number(e.target.value) })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleAddInlineRow();
                  }}
                  className={`${CELL_INPUT} text-end font-mono tabular-nums`}
                />
              </td>
              <td className="py-2 px-1.5 w-20">
                <input
                  type="number"
                  min={1}
                  aria-label="New part width mm"
                  value={newRow.widthMm}
                  onChange={(e) => setNewRow({ ...newRow, widthMm: Number(e.target.value) })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleAddInlineRow();
                  }}
                  className={`${CELL_INPUT} text-end font-mono tabular-nums`}
                />
              </td>
              <td className="py-2 px-1.5 w-16">
                <input
                  type="number"
                  min={1}
                  step="0.5"
                  aria-label="New part thickness mm"
                  value={newRow.thicknessMm}
                  onChange={(e) => setNewRow({ ...newRow, thicknessMm: Number(e.target.value) })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleAddInlineRow();
                  }}
                  className={`${CELL_INPUT} text-end font-mono tabular-nums`}
                />
              </td>
              <td className="py-2 px-1.5 w-16">
                <input
                  type="number"
                  min={1}
                  aria-label="New part quantity"
                  value={newRow.quantity}
                  onChange={(e) => setNewRow({ ...newRow, quantity: Number(e.target.value) })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleAddInlineRow();
                  }}
                  className={`${CELL_INPUT} text-end font-mono tabular-nums font-semibold`}
                />
              </td>
              <td className="py-2 px-2 min-w-[105px]">
                <select
                  aria-label="New part grain"
                  value={newRow.grainDirection}
                  onChange={(e) => {
                    const g = e.target.value as GrainDirection;
                    setNewRow({ ...newRow, grainDirection: g, canRotate: g === 'none' });
                  }}
                  className={CELL_INPUT}
                >
                  <option value="length">Length</option>
                  <option value="width">Width</option>
                  <option value="none">None</option>
                </select>
              </td>
              <td className="py-2 px-2">
                <EdgeBandingCell
                  part={newRow}
                  onChange={(nextEdges) => setNewRow({ ...newRow, edges: nextEdges })}
                />
              </td>
              <td className="py-2 px-2.5 text-end">
                <button
                  type="button"
                  onClick={() => void handleAddInlineRow()}
                  aria-label="Add part row"
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded bg-sky-600 text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
                >
                  <Check className="w-3.5 h-3.5" /> Add
                </button>
              </td>
            </tr>

            {projectParts.length === 0 ? (
              <tr>
                <td colSpan={11} className="py-8 text-center text-sm text-slate-500">
                  Use the inline row above to type your first cut-list part or import CSV/XLSX/JSON.
                </td>
              </tr>
            ) : (
              projectParts.map((p) => {
                const dupKey = `${p.partName.toLowerCase()}::${p.lengthMm}::${p.widthMm}::${p.materialId}`;
                return (
                  <CutListEditableRow
                    key={p.id}
                    part={p}
                    catalogMaterials={catalogMaterials}
                    isSelected={selectedIds.includes(p.id)}
                    isDuplicate={duplicateKeys.has(dupKey)}
                    onToggleSelect={(checked) =>
                      setSelectedIds((prev) =>
                        checked ? [...prev, p.id] : prev.filter((id) => id !== p.id)
                      )
                    }
                    onCommit={async (next) => {
                      await saveRecord('parts', next);
                      notify(`Updated "${next.partName}".`, 'success');
                    }}
                    onDelete={async (target) => {
                      await removeRecord('parts', target.id);
                      notify(`Deleted "${target.partName}".`, 'info');
                    }}
                  />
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
    </div>
  );
};
