import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Download,
  Play,
  Plus,
  Redo2,
  RotateCw,
  RotateCcw,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useApp } from '../app/AppContext';
import { formatInt, formatNumber } from '../config/i18n';
import {
  compareOptimizationAlgorithms,
  runCuttingOptimization,
  validateLayoutNoOverlaps,
} from '../engines/cuttingOptimization';
import {
  exportJsonFile,
  exportLayoutPdf,
  exportLayoutPng,
  exportLayoutSvg,
} from '../services/exportService';
import type {
  DefectZone,
  OptimizationAlgorithm,
  OptimizationInput,
  OptimizationResult,
  PlacedPart,
  SheetLayout,
} from '../types/domain';
import type { WorkerResponse } from '../workers/optimization.worker';

const ALGO_LABELS: Record<OptimizationAlgorithm, string> = {
  'maxrects-bssf': 'MaxRects — Best Short Side Fit',
  'maxrects-baf': 'MaxRects — Best Area Fit',
  guillotine: 'Guillotine Cutting (Stage Cuts)',
  ffd: 'First Fit Decreasing (Shelf)',
};

export const CuttingOptimizationModule: React.FC = () => {
  const {
    projects,
    activeProjectId,
    parts,
    industrialPanels,
    plywood,
    offcuts,
    cuttingLayouts,
    saveRecord,
    settings,
    notify,
  } = useApp();

  const numSys = settings.numerals;
  const activeProject = projects.find((p) => p.id === activeProjectId) || projects[0];
  const projectParts = useMemo(
    () => parts.filter((p) => p.projectId === activeProject?.id),
    [parts, activeProject?.id]
  );

  // Material grouping filter so optimization runs on matching sheet material or all
  const projectMaterialIds = useMemo(
    () => Array.from(new Set(projectParts.map((p) => p.materialId))),
    [projectParts]
  );
  const [selectedMaterialId, setSelectedMaterialId] = useState<string>(
    projectMaterialIds[0] || 'ALL'
  );

  const activeCatalogSheet = useMemo(() => {
    const id = selectedMaterialId === 'ALL' ? projectMaterialIds[0] : selectedMaterialId;
    const pan = industrialPanels.find((p) => p.id === id);
    if (pan) return { widthMm: pan.widthMm, lengthMm: pan.lengthMm, name: pan.productName };
    const ply = plywood.find((p) => p.id === id);
    if (ply) return { widthMm: ply.widthMm, lengthMm: ply.lengthMm, name: ply.productName };
    return { widthMm: 2070, lengthMm: 2800, name: 'Standard Sheet' };
  }, [selectedMaterialId, projectMaterialIds, industrialPanels, plywood]);

  const [algorithm, setAlgorithm] = useState<OptimizationAlgorithm>('maxrects-bssf');
  const [sheetLengthMm, setSheetLengthMm] = useState<number>(activeCatalogSheet.lengthMm);
  const [sheetWidthMm, setSheetWidthMm] = useState<number>(activeCatalogSheet.widthMm);
  const [kerfMm, setKerfMm] = useState<number>(settings.defaultKerfMm);
  const [marginAllMm, setMarginAllMm] = useState<number>(10);
  const [allowRotation, setAllowRotation] = useState<boolean>(true);
  const [respectGrain, setRespectGrain] = useState<boolean>(true);
  const [useOffcutsFirst, setUseOffcutsFirst] = useState<boolean>(true);
  const [defectZones, setDefectZones] = useState<DefectZone[]>([]);

  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<OptimizationResult | null>(
    () => cuttingLayouts.find((c) => c.projectId === activeProject?.id) || null
  );
  const [benchmarks, setBenchmarks] = useState<OptimizationResult[]>([]);

  // Interactive Editor State
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [selectedPartIds, setSelectedPartIds] = useState<string[]>([]);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [undoStack, setUndoStack] = useState<SheetLayout[][]>([]);
  const [redoStack, setRedoStack] = useState<SheetLayout[][]>([]);
  const [dragState, setDragState] = useState<{
    instanceId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    currentX: number;
    currentY: number;
    valid: boolean;
  } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    setSheetLengthMm(activeCatalogSheet.lengthMm);
    setSheetWidthMm(activeCatalogSheet.widthMm);
  }, [activeCatalogSheet.lengthMm, activeCatalogSheet.widthMm]);

  const filteredParts = useMemo(() => {
    if (selectedMaterialId === 'ALL') return projectParts;
    return projectParts.filter((p) => p.materialId === selectedMaterialId);
  }, [projectParts, selectedMaterialId]);

  const matchingOffcuts = useMemo(() => {
    if (selectedMaterialId === 'ALL') return offcuts.filter((o) => o.status === 'available');
    return offcuts.filter((o) => o.status === 'available' && o.materialId === selectedMaterialId);
  }, [offcuts, selectedMaterialId]);

  const buildInput = (algo: OptimizationAlgorithm): OptimizationInput => ({
    projectId: activeProject?.id || 'default',
    algorithm: algo,
    sheetWidthMm,
    sheetLengthMm,
    kerfMm,
    margins: { top: marginAllMm, right: marginAllMm, bottom: marginAllMm, left: marginAllMm },
    allowRotation,
    respectGrain,
    useOffcutsFirst,
    minOffcutWidthMm: 250,
    minOffcutLengthMm: 400,
    defectZones,
    parts: filteredParts,
    availableOffcuts: matchingOffcuts,
  });

  const runViaWorker = (mode: 'optimize' | 'compare') => {
    if (filteredParts.length === 0) {
      notify('No parts selected for optimization.', 'error');
      return;
    }
    setRunning(true);
    const input = buildInput(algorithm);

    const finalizeSingle = async (res: OptimizationResult) => {
      setResult(res);
      setActiveSheetIdx(0);
      setSelectedPartIds([]);
      setUndoStack([]);
      setRedoStack([]);
      await saveRecord('cutting_layouts', res);
      setRunning(false);
      notify(
        `Optimized ${res.sheetsRequired} sheet(s) at ${res.efficiencyPct.toFixed(1)}% efficiency.`,
        'success'
      );
    };

    try {
      const worker = new Worker(
        new URL('../workers/optimization.worker.ts', import.meta.url),
        { type: 'module' }
      );
      worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
        worker.terminate();
        if (e.data.type === 'error') {
          notify(e.data.message, 'error');
          setRunning(false);
        } else if (e.data.type === 'optimize-result') {
          void finalizeSingle(e.data.payload);
        } else if (e.data.type === 'compare-result') {
          const all = e.data.payload;
          setBenchmarks(all);
          const best = [...all].sort((a, b) => b.efficiencyPct - a.efficiencyPct)[0];
          if (best) void finalizeSingle(best);
          else setRunning(false);
        }
      };
      worker.onerror = () => {
        worker.terminate();
        if (mode === 'optimize') {
          void finalizeSingle(runCuttingOptimization(input));
        } else {
          const all = compareOptimizationAlgorithms(input);
          setBenchmarks(all);
          const best = [...all].sort((a, b) => b.efficiencyPct - a.efficiencyPct)[0];
          if (best) void finalizeSingle(best);
          setRunning(false);
        }
      };

      if (mode === 'optimize') {
        worker.postMessage({ type: 'optimize', payload: input });
      } else {
        const { algorithm: _a, ...base } = input;
        worker.postMessage({ type: 'compare', payload: base });
      }
    } catch {
      if (mode === 'optimize') {
        void finalizeSingle(runCuttingOptimization(input));
      } else {
        const all = compareOptimizationAlgorithms(input);
        setBenchmarks(all);
        const best = [...all].sort((a, b) => b.efficiencyPct - a.efficiencyPct)[0];
        if (best) void finalizeSingle(best);
        setRunning(false);
      }
    }
  };

  const activeLayout: SheetLayout | null = result?.layouts[activeSheetIdx] || null;

  const commitLayoutsUpdate = (nextLayouts: SheetLayout[]) => {
    if (!result) return;
    setUndoStack((prev) => [...prev.slice(-19), result.layouts]);
    setRedoStack([]);
    const totalArea = nextLayouts.reduce((s, l) => s + l.widthMm * l.lengthMm, 0);
    const usedArea = nextLayouts.reduce((s, l) => s + l.usedAreaMm2, 0);
    const eff = totalArea > 0 ? (usedArea / totalArea) * 100 : 0;
    setResult({
      ...result,
      layouts: nextLayouts,
      usedAreaMm2: usedArea,
      wasteAreaMm2: Math.max(0, totalArea - usedArea),
      efficiencyPct: eff,
      wastePct: totalArea > 0 ? 100 - eff : 0,
    });
  };

  const handleUndo = () => {
    if (!result || undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, result.layouts]);
    setUndoStack((u) => u.slice(0, -1));
    setResult({ ...result, layouts: prev });
  };

  const handleRedo = () => {
    if (!result || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, result.layouts]);
    setRedoStack((r) => r.slice(0, -1));
    setResult({ ...result, layouts: next });
  };

  const handleRotateSelected = () => {
    if (!result || !activeLayout || selectedPartIds.length === 0) return;
    const nextParts = activeLayout.placedParts.map((p) => {
      if (!selectedPartIds.includes(p.instanceId)) return p;
      if (!p.canRotate || (respectGrain && p.grainDirection !== 'none')) {
        notify(`Part ${p.partCode} has locked grain direction and cannot rotate.`, 'error');
        return p;
      }
      return { ...p, width: p.height, height: p.width, rotated: !p.rotated };
    });
    const candidateLayout: SheetLayout = { ...activeLayout, placedParts: nextParts };
    const check = validateLayoutNoOverlaps(candidateLayout);
    if (!check.valid) {
      notify(check.reason || 'Rotation causes overlap or boundary overflow.', 'error');
      return;
    }
    const nextLayouts = result.layouts.map((l, idx) =>
      idx === activeSheetIdx ? candidateLayout : l
    );
    commitLayoutsUpdate(nextLayouts);
  };

  const startPartDrag = (e: React.PointerEvent, part: PlacedPart) => {
    e.stopPropagation();
    if (e.shiftKey) {
      setSelectedPartIds((prev) =>
        prev.includes(part.instanceId)
          ? prev.filter((id) => id !== part.instanceId)
          : [...prev, part.instanceId]
      );
    } else {
      setSelectedPartIds([part.instanceId]);
    }
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setDragState({
      instanceId: part.instanceId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: part.x,
      origY: part.y,
      currentX: part.x,
      currentY: part.y,
      valid: true,
    });
  };

  const movePartDrag = (e: React.PointerEvent) => {
    if (!dragState || !activeLayout || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const scaleX = (activeLayout.lengthMm + 80) / rect.width;
    const scaleY = (activeLayout.widthMm + 80) / rect.height;
    const dxMm = (e.clientX - dragState.startClientX) * scaleX;
    const dyMm = (e.clientY - dragState.startClientY) * scaleY;
    const nextX = Math.max(0, Math.round(dragState.origX + dxMm));
    const nextY = Math.max(0, Math.round(dragState.origY + dyMm));

    const testLayout: SheetLayout = {
      ...activeLayout,
      placedParts: activeLayout.placedParts.map((p) =>
        p.instanceId === dragState.instanceId ? { ...p, x: nextX, y: nextY } : p
      ),
    };
    const check = validateLayoutNoOverlaps(testLayout);
    setDragState({
      ...dragState,
      currentX: nextX,
      currentY: nextY,
      valid: check.valid,
    });
  };

  const endPartDrag = () => {
    if (!dragState || !result || !activeLayout) return;
    if (
      dragState.valid &&
      (dragState.currentX !== dragState.origX || dragState.currentY !== dragState.origY)
    ) {
      const nextLayouts = result.layouts.map((l, idx) =>
        idx === activeSheetIdx
          ? {
              ...l,
              placedParts: l.placedParts.map((p) =>
                p.instanceId === dragState.instanceId
                  ? { ...p, x: dragState.currentX, y: dragState.currentY }
                  : p
              ),
            }
          : l
      );
      commitLayoutsUpdate(nextLayouts);
    } else if (!dragState.valid) {
      notify('Placement reverted: overlaps another part, defect zone, or sheet margin.', 'error');
    }
    setDragState(null);
  };

  const handleRegisterOffcuts = async () => {
    if (!activeLayout || activeLayout.remainingOffcuts.length === 0) {
      notify('No usable remaining offcuts on this sheet.', 'info');
      return;
    }
    const matId = activeLayout.placedParts[0]?.materialId || selectedMaterialId;
    const matName =
      industrialPanels.find((p) => p.id === matId)?.productName ||
      plywood.find((p) => p.id === matId)?.productName ||
      'Panel Remnant';

    for (let i = 0; i < activeLayout.remainingOffcuts.length; i++) {
      const r = activeLayout.remainingOffcuts[i];
      await saveRecord('offcuts', {
        id: `off_${Date.now()}_${i}`,
        offcutCode: `REM-${activeProject?.projectCode.slice(-3) || 'OPT'}-${activeSheetIdx + 1}-${i + 1}`,
        originalSheetId: activeLayout.sourceLabel,
        materialId: matId,
        materialName: matName,
        widthMm: r.height,
        lengthMm: r.width,
        thicknessMm: filteredParts[0]?.thicknessMm || 18,
        grainDirection: filteredParts[0]?.grainDirection || 'none',
        color: filteredParts[0]?.color || 'Standard',
        location: 'Saw Output Rack',
        createdAt: new Date().toISOString(),
        status: 'available',
        history: [
          {
            date: new Date().toISOString(),
            action: `Generated from ${activeProject?.projectCode} ${activeLayout.sourceLabel}`,
            projectId: activeProject?.id,
            note: `${r.width}×${r.height} mm usable remnant`,
          },
        ],
      });
    }
    notify(`Registered ${activeLayout.remainingOffcuts.length} offcut(s) into inventory.`, 'success');
  };

  const selectedInspectorPart = activeLayout?.placedParts.find(
    (p) => p.instanceId === selectedPartIds[0]
  );

  return (
    <div className="space-y-4">
      {/* Configuration Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 text-xs">
          <label className="block col-span-2">
            <span className="text-slate-500">Material Group</span>
            <select
              value={selectedMaterialId}
              onChange={(e) => setSelectedMaterialId(e.target.value)}
              className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="ALL">All Project Materials ({projectParts.length})</option>
              {projectMaterialIds.map((id) => {
                const name =
                  projectParts.find((p) => p.materialId === id)?.materialName || id;
                return <option key={id} value={id}>{name}</option>;
              })}
            </select>
          </label>
          <label className="block col-span-2">
            <span className="text-slate-500">Optimization Strategy</span>
            <select
              value={algorithm}
              onChange={(e) => setAlgorithm(e.target.value as OptimizationAlgorithm)}
              className="mt-1 w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              {Object.entries(ALGO_LABELS).map(([k, label]) => (
                <option key={k} value={k}>{label}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-slate-500">Sheet L (mm)</span>
            <input type="number" value={sheetLengthMm} onChange={(e) => setSheetLengthMm(Number(e.target.value))} className="mt-1 w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
          </label>
          <label className="block">
            <span className="text-slate-500">Sheet W (mm)</span>
            <input type="number" value={sheetWidthMm} onChange={(e) => setSheetWidthMm(Number(e.target.value))} className="mt-1 w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
          </label>
          <label className="block">
            <span className="text-slate-500">Kerf (mm)</span>
            <input type="number" step="0.5" value={kerfMm} onChange={(e) => setKerfMm(Number(e.target.value))} className="mt-1 w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
          </label>
          <label className="block">
            <span className="text-slate-500">Trim Margin (mm)</span>
            <input type="number" min={0} value={marginAllMm} onChange={(e) => setMarginAllMm(Number(e.target.value))} className="mt-1 w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={allowRotation} onChange={(e) => setAllowRotation(e.target.checked)} />
              <span>Allow Rotation</span>
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={respectGrain} onChange={(e) => setRespectGrain(e.target.checked)} />
              <span>Enforce Grain Direction</span>
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={useOffcutsFirst} onChange={(e) => setUseOffcutsFirst(e.target.checked)} />
              <span>Use Eligible Offcuts First ({matchingOffcuts.length})</span>
            </label>
            <button
              type="button"
              onClick={() =>
                setDefectZones((prev) => [
                  ...prev,
                  {
                    id: `def_${Date.now()}`,
                    sheetIndex: activeSheetIdx,
                    x: 100,
                    y: 100,
                    width: 220,
                    height: 160,
                    label: 'Defect',
                  },
                ])
              }
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700"
            >
              <Plus className="w-3 h-3" /> Add Defect Zone ({defectZones.length})
            </button>
            {defectZones.length > 0 && (
              <button
                type="button"
                onClick={() => setDefectZones([])}
                className="text-red-600 hover:underline inline-flex items-center gap-1"
              >
                <Trash2 className="w-3 h-3" /> Clear Defects
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={running}
              onClick={() => runViaWorker('compare')}
              className="px-3 py-1.5 font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              Compare All Algorithms
            </button>
            <button
              type="button"
              disabled={running}
              onClick={() => runViaWorker('optimize')}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 font-medium rounded-md bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" /> {running ? 'Optimizing...' : 'Run Optimization'}
            </button>
          </div>
        </div>
      </div>

      {/* Benchmark Comparison Table */}
      {benchmarks.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 overflow-x-auto">
          <h3 className="text-sm font-semibold mb-2">Algorithm Benchmark Comparison</h3>
          <table className="w-full text-xs text-start">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-1.5 text-start">Algorithm</th>
                <th className="py-1.5 text-end">Sheets</th>
                <th className="py-1.5 text-end">Offcuts Used</th>
                <th className="py-1.5 text-end">Efficiency</th>
                <th className="py-1.5 text-end">Waste %</th>
                <th className="py-1.5 text-end">Runtime</th>
                <th className="py-1.5 text-end">Select</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {benchmarks.map((b) => (
                <tr key={b.id}>
                  <td className="py-2 font-medium">{ALGO_LABELS[b.algorithm]}</td>
                  <td className="py-2 text-end font-mono tabular-nums">{b.sheetsRequired}</td>
                  <td className="py-2 text-end font-mono tabular-nums">{b.offcutsUsedCount}</td>
                  <td className="py-2 text-end font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                    {formatNumber(b.efficiencyPct, 1, numSys)}%
                  </td>
                  <td className="py-2 text-end font-mono tabular-nums">
                    {formatNumber(b.wastePct, 1, numSys)}%
                  </td>
                  <td className="py-2 text-end font-mono tabular-nums">{b.executionTimeMs.toFixed(1)} ms</td>
                  <td className="py-2 text-end">
                    <button
                      type="button"
                      onClick={() => {
                        setResult(b);
                        setActiveSheetIdx(0);
                      }}
                      className="text-amber-700 dark:text-amber-400 hover:underline font-medium"
                    >
                      Load Layout
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Impossible Parts Alert */}
      {result && result.impossibleParts.length > 0 && (
        <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 rounded-lg p-3 text-xs text-red-800 dark:text-red-200">
          <div className="font-semibold flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" /> Impossible Part Placements Detected ({result.impossibleParts.length})
          </div>
          <ul className="mt-1 list-disc list-inside space-y-0.5">
            {result.impossibleParts.map((ip, idx) => (
              <li key={idx}>
                {ip.partCode} ({ip.partName}): {ip.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Results & Interactive Layout Editor */}
      {result && activeLayout ? (
        <div className="space-y-4">
          {/* Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
              <div className="text-xs text-slate-500">Total Sheets</div>
              <div className="text-lg font-bold font-mono tabular-nums">
                {formatInt(result.sheetsRequired, numSys)}{' '}
                <span className="text-xs font-normal text-slate-500">
                  ({result.offcutsUsedCount} offcut)
                </span>
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
              <div className="text-xs text-slate-500">Cutting Efficiency</div>
              <div className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {formatNumber(result.efficiencyPct, 1, numSys)}%
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
              <div className="text-xs text-slate-500">Waste Percentage</div>
              <div className="text-lg font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
                {formatNumber(result.wastePct, 1, numSys)}%
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
              <div className="text-xs text-slate-500">Used / Waste Area</div>
              <div className="text-sm font-bold font-mono tabular-nums mt-1">
                {formatNumber(result.usedAreaMm2 / 1_000_000, 2, numSys)} /{' '}
                {formatNumber(result.wasteAreaMm2 / 1_000_000, 2, numSys)} m²
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
              <div className="text-xs text-slate-500">Usable Remnants</div>
              <div className="text-lg font-bold font-mono tabular-nums">
                {formatInt(activeLayout.remainingOffcuts.length, numSys)}
              </div>
            </div>
          </div>

          {/* Interactive SVG Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-9 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
              {/* Sheet Tabs & Editor Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
                  {result.layouts.map((l, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setActiveSheetIdx(idx);
                        setSelectedPartIds([]);
                      }}
                      className={`px-2.5 py-1 text-xs font-medium rounded ${
                        idx === activeSheetIdx
                          ? 'bg-white dark:bg-slate-900 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {l.sourceLabel} ({l.efficiencyPct.toFixed(0)}%)
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button type="button" onClick={handleRotateSelected} disabled={selectedPartIds.length === 0} title="Rotate Selected 90°" className="p-1.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"><RotateCw className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={handleUndo} disabled={undoStack.length === 0} title="Undo" className="p-1.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"><Undo2 className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={handleRedo} disabled={redoStack.length === 0} title="Redo" className="p-1.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"><Redo2 className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => setZoom((z) => Math.min(2.5, z + 0.25))} title="Zoom In" className="p-1.5 rounded border border-slate-200 dark:border-slate-700"><ZoomIn className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => setZoom((z) => Math.max(0.6, z - 0.25))} title="Zoom Out" className="p-1.5 rounded border border-slate-200 dark:border-slate-700"><ZoomOut className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }} title="Reset View" className="p-1.5 rounded border border-slate-200 dark:border-slate-700"><RotateCcw className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => exportLayoutSvg(activeLayout, `${activeLayout.sourceLabel}.svg`)} className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700">SVG</button>
                  <button type="button" onClick={() => void exportLayoutPng(activeLayout, `${activeLayout.sourceLabel}.png`)} className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700">PNG</button>
                  <button type="button" onClick={() => exportLayoutPdf(activeLayout, `${activeLayout.sourceLabel}.pdf`)} className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700">PDF</button>
                  <button type="button" onClick={() => exportJsonFile(result, `optimization-${activeProject?.projectCode}.json`)} className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700">JSON</button>
                </div>
              </div>

              {/* SVG Interactive Canvas */}
              <div className="overflow-hidden border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 select-none">
                <svg
                  ref={svgRef}
                  data-testid="cutting-layout-svg"
                  viewBox={`-40 -40 ${activeLayout.lengthMm + 80} ${activeLayout.widthMm + 80}`}
                  className="w-full h-[440px] touch-none"
                  style={{
                    transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                    transformOrigin: 'center center',
                  }}
                  onPointerMove={movePartDrag}
                  onPointerUp={endPartDrag}
                  onClick={() => setSelectedPartIds([])}
                >
                  {/* Sheet Boundary */}
                  <rect
                    x={0}
                    y={0}
                    width={activeLayout.lengthMm}
                    height={activeLayout.widthMm}
                    fill="#FFFFFF"
                    stroke="#0F172A"
                    strokeWidth={4}
                  />
                  {/* Usable Margin Box */}
                  <rect
                    x={activeLayout.margins.left}
                    y={activeLayout.margins.top}
                    width={Math.max(0, activeLayout.lengthMm - activeLayout.margins.left - activeLayout.margins.right)}
                    height={Math.max(0, activeLayout.widthMm - activeLayout.margins.top - activeLayout.margins.bottom)}
                    fill="none"
                    stroke="#94A3B8"
                    strokeWidth={2}
                    strokeDasharray="12 8"
                  />

                  {/* Defect Zones */}
                  {activeLayout.defectZones.map((d) => (
                    <g key={d.id}>
                      <rect
                        x={d.x}
                        y={d.y}
                        width={d.width}
                        height={d.height}
                        fill="#FEE2E2"
                        stroke="#DC2626"
                        strokeWidth={3}
                        strokeDasharray="10 6"
                      />
                      <text x={d.x + 10} y={d.y + 30} fontSize={26} fill="#B91C1C" fontFamily="monospace">
                        DEFECT
                      </text>
                    </g>
                  ))}

                  {/* Guillotine Cut Lines */}
                  {activeLayout.cutSequenceLines.map((line, i) => (
                    <line
                      key={i}
                      x1={line.x1}
                      y1={line.y1}
                      x2={line.x2}
                      y2={line.y2}
                      stroke="#0284C7"
                      strokeWidth={2}
                      strokeDasharray="14 8"
                    />
                  ))}

                  {/* Remaining Offcut Rectangles */}
                  {activeLayout.remainingOffcuts.map((rem, i) => (
                    <rect
                      key={i}
                      x={rem.x}
                      y={rem.y}
                      width={rem.width}
                      height={rem.height}
                      fill="#ECFDF5"
                      fillOpacity={0.7}
                      stroke="#059669"
                      strokeWidth={2}
                      strokeDasharray="8 6"
                    />
                  ))}

                  {/* Placed Parts (Draggable) */}
                  {activeLayout.placedParts.map((part) => {
                    const isDragging = dragState?.instanceId === part.instanceId;
                    const drawX = isDragging ? dragState.currentX : part.x;
                    const drawY = isDragging ? dragState.currentY : part.y;
                    const isSelected = selectedPartIds.includes(part.instanceId);
                    const fontSize = Math.max(20, Math.min(44, Math.min(part.width, part.height) / 5.5));

                    return (
                      <g
                        key={part.instanceId}
                        onPointerDown={(e) => startPartDrag(e, part)}
                        onClick={(e) => e.stopPropagation()}
                        className="cursor-grab active:cursor-grabbing"
                      >
                        <rect
                          x={drawX}
                          y={drawY}
                          width={part.width}
                          height={part.height}
                          fill={isDragging && !dragState.valid ? '#FCA5A5' : isSelected ? '#FDE68A' : '#FEF3C7'}
                          stroke={isDragging && !dragState.valid ? '#DC2626' : isSelected ? '#0F172A' : '#B45309'}
                          strokeWidth={isSelected ? 5 : 2.5}
                        />
                        <text
                          x={drawX + part.width / 2}
                          y={drawY + part.height / 2 - fontSize * 0.4}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fontSize={fontSize}
                          fontWeight="600"
                          fontFamily="monospace"
                          fill="#0F172A"
                        >
                          {part.partCode}
                        </text>
                        <text
                          x={drawX + part.width / 2}
                          y={drawY + part.height / 2 + fontSize * 0.75}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fontSize={fontSize * 0.78}
                          fontFamily="monospace"
                          fill="#475569"
                        >
                          {Math.round(part.width)}×{Math.round(part.height)}{part.rotated ? ' ↻' : ''}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* Part Coordinate Inspector & Offcut Registration */}
            <div className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-4 text-xs">
              <div>
                <h3 className="text-sm font-semibold">Part Inspector</h3>
                {selectedInspectorPart ? (
                  <div className="mt-2 space-y-1.5 font-mono">
                    <div className="font-sans font-semibold text-sm">{selectedInspectorPart.partName}</div>
                    <div>Code: {selectedInspectorPart.partCode}</div>
                    <div>X: {Math.round(selectedInspectorPart.x)} mm · Y: {Math.round(selectedInspectorPart.y)} mm</div>
                    <div>Size: {Math.round(selectedInspectorPart.width)} × {Math.round(selectedInspectorPart.height)} mm</div>
                    <div>Grain: {selectedInspectorPart.grainDirection} · Rotated: {selectedInspectorPart.rotated ? 'Yes' : 'No'}</div>
                  </div>
                ) : (
                  <p className="mt-1 text-slate-500">
                    Click or drag any part in the layout to inspect coordinates, rotate, or adjust placement.
                  </p>
                )}
              </div>

              <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
                <h3 className="text-sm font-semibold">Remaining Offcuts ({activeLayout.remainingOffcuts.length})</h3>
                <ul className="mt-2 space-y-1 max-h-40 overflow-y-auto font-mono">
                  {activeLayout.remainingOffcuts.map((r, i) => (
                    <li key={i} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span>#{i + 1}: {r.width}×{r.height} mm</span>
                      <span>{(r.areaMm2 / 1_000_000).toFixed(2)} m²</span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  disabled={activeLayout.remainingOffcuts.length === 0}
                  onClick={handleRegisterOffcuts}
                  className="mt-3 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium disabled:opacity-40"
                >
                  <Archive className="w-3.5 h-3.5" /> Register Remnants to Inventory
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-8 text-center">
          <p className="text-sm text-slate-500">
            Configure sheet parameters and click <strong>Run Optimization</strong> to compute 2D cutting layouts in a Web Worker.
          </p>
        </div>
      )}
    </div>
  );
};
