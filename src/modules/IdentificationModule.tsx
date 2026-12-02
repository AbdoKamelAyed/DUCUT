import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import {
  Barcode,
  FileDown,
  ImageDown,
  Printer,
  QrCode,
  Search,
  Tags,
} from 'lucide-react';
import { useApp } from '../app/AppContext';
import {
  buildQrPayload,
  formatEdgeSummary,
  generatePartCode,
  parseQrPayload,
  toCode128SafeValue,
  type NumberingMode,
} from '../engines/partIdentification';
import {
  exportPartStickerPng,
  exportStandaloneBarcodePng,
  exportStickerSheetPng,
  exportStickersPdf,
  type StickerLabelMode,
} from '../services/stickerExport';
import type { CutListPart } from '../types/domain';

const LabelBarcode: React.FC<{ value: string }> = ({ value }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  useEffect(() => {
    if (!svgRef.current) return;
    try {
      JsBarcode(svgRef.current, toCode128SafeValue(value), {
        format: 'CODE128',
        width: 1.4,
        height: 32,
        displayValue: true,
        fontSize: 10,
        margin: 2,
      });
    } catch {
      // Ignore invalid barcode chars
    }
  }, [value]);
  return <svg ref={svgRef} className="max-w-full h-11" />;
};

const LabelQr: React.FC<{ payload: string }> = ({ payload }) => {
  const [svgMarkup, setSvgMarkup] = useState<string>('');
  useEffect(() => {
    let active = true;
    QRCode.toString(payload, { type: 'svg', margin: 1, width: 88 })
      .then((svg) => {
        if (active) setSvgMarkup(svg);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [payload]);

  return (
    <div
      className="w-24 h-24 shrink-0 bg-white p-1.5 rounded border border-slate-200 flex items-center justify-center overflow-hidden [&>svg]:w-full [&>svg]:h-full"
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
};

export const IdentificationModule: React.FC = () => {
  const { projects, activeProjectId, parts, saveRecord, notify } = useApp();
  const activeProject = projects.find((p) => p.id === activeProjectId) || projects[0];
  const projectCode = activeProject?.projectCode || 'PRJ';
  const projectParts = useMemo(
    () => parts.filter((p) => p.projectId === activeProject?.id),
    [parts, activeProject?.id]
  );

  const [numberingMode, setNumberingMode] = useState<NumberingMode>('project');
  const [customPrefix, setCustomPrefix] = useState('FAB');
  const [labelMode, setLabelMode] = useState<StickerLabelMode>('combined');
  const [scanInput, setScanInput] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<{
    part?: CutListPart;
    decoded?: ReturnType<typeof parseQrPayload>;
  } | null>(null);

  const handleRenumberAll = async () => {
    for (let i = 0; i < projectParts.length; i++) {
      const p = projectParts[i];
      const nextCode = generatePartCode({
        mode: numberingMode,
        index: i + 1,
        projectCode,
        materialCode: p.materialId,
        customPrefix,
      });
      await saveRecord('parts', { ...p, partCode: nextCode });
    }
    notify(`Renumbered ${projectParts.length} part(s) using ${numberingMode} scheme.`, 'success');
  };

  const handleScanLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = scanInput.trim();
    if (!raw) return;
    const decoded = parseQrPayload(raw);
    const matched = parts.find(
      (p) =>
        p.partCode.toLowerCase() === raw.toLowerCase() ||
        (decoded && p.partCode.toLowerCase() === decoded.partCode.toLowerCase())
    );
    setLookupResult({ part: matched, decoded });
  };

  const runExport = async (key: string, action: () => Promise<void>, successMessage: string) => {
    setBusyKey(key);
    try {
      await action();
      notify(successMessage, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Image/PDF export failed.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Part numbering scheme"
            value={numberingMode}
            onChange={(e) => setNumberingMode(e.target.value as NumberingMode)}
            className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            <option value="auto">Automatic (PRT-001)</option>
            <option value="project">Project-Based ({projectCode}-P001)</option>
            <option value="material">Material-Based</option>
            <option value="custom">Custom Prefix</option>
          </select>
          {numberingMode === 'custom' && (
            <input
              value={customPrefix}
              onChange={(e) => setCustomPrefix(e.target.value)}
              placeholder="Prefix"
              className="w-24 px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-slate-100"
            />
          )}
          <button
            type="button"
            onClick={handleRenumberAll}
            className="px-3 py-1.5 font-medium rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            Apply Numbering
          </button>

          <select
            aria-label="Label template style"
            value={labelMode}
            onChange={(e) => setLabelMode(e.target.value as StickerLabelMode)}
            className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            <option value="combined">Combined QR + Code128 Barcode</option>
            <option value="qr-only">QR Code Only</option>
            <option value="barcode-only">Code128 Barcode Only</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={projectParts.length === 0 || busyKey !== null}
            onClick={() =>
              runExport(
                'batch-png',
                () => exportStickerSheetPng(projectParts, projectCode, labelMode),
                `Exported ${projectParts.length} stickers as batch PNG sheet.`
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <ImageDown className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            {busyKey === 'batch-png' ? 'Rendering PNG...' : 'Sticker Sheet PNG'}
          </button>
          <button
            type="button"
            disabled={projectParts.length === 0 || busyKey !== null}
            onClick={() =>
              runExport(
                'batch-pdf',
                () => exportStickersPdf(projectParts, projectCode, labelMode),
                `Exported multi-up A4 sticker sheet PDF for ${projectParts.length} parts.`
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <FileDown className="w-3.5 h-3.5" />
            {busyKey === 'batch-pdf' ? 'Building PDF...' : 'Stickers PDF'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" /> Print Labels
          </button>
        </div>
      </div>

      {/* QR / Barcode Scanner Lookup */}
      <form
        onSubmit={handleScanLookup}
        className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-2.5" />
            <input
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              placeholder="Scan QR JSON payload or enter part code (e.g. PRJ101-P001)..."
              className="w-full ps-9 pe-3 py-1.5 text-sm rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-slate-100"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-1.5 text-xs font-medium rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 whitespace-nowrap shrink-0"
          >
            Lookup Part
          </button>
        </div>
        {lookupResult && (
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-800 text-xs">
            {lookupResult.part ? (
              <div>
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">Verified Part Found: </span>
                <span className="font-mono font-semibold">{lookupResult.part.partCode}</span> — {lookupResult.part.partName} ({lookupResult.part.lengthMm}×{lookupResult.part.widthMm}×{lookupResult.part.thicknessMm} mm, {lookupResult.part.materialName})
              </div>
            ) : lookupResult.decoded ? (
              <div>
                <span className="font-semibold">Decoded QR Payload: </span>
                {lookupResult.decoded.partCode} · {lookupResult.decoded.partName} ({lookupResult.decoded.dims} mm)
              </div>
            ) : (
              <div className="text-red-600 dark:text-red-400">No matching part or valid TIMIS QR payload found.</div>
            )}
          </div>
        )}
      </form>

      {/* Printable Label Grid */}
      {projectParts.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          Add parts to the active project Cut List to generate barcodes, QR labels, and downloadable sticker PNGs.
        </div>
      ) : (
        <div className="print-label-grid grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {projectParts.map((part) => {
            const qrPayload = buildQrPayload(projectCode, part);
            return (
              <div
                key={part.id}
                className="print-label-card bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden flex flex-col justify-between text-xs shadow-xs"
              >
                <div className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {projectCode}
                      </div>
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {part.partName}
                      </div>
                      <div className="font-mono font-semibold text-sky-700 dark:text-sky-400">
                        {part.partCode} · Qty {part.quantity}
                      </div>
                    </div>
                    {(labelMode === 'combined' || labelMode === 'qr-only') && (
                      <LabelQr payload={qrPayload} />
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-1 pt-2 border-t border-slate-100 dark:border-slate-800 font-mono text-slate-700 dark:text-slate-300">
                    <div>Size: {part.lengthMm}×{part.widthMm}×{part.thicknessMm}</div>
                    <div>Grain: {part.grainDirection}</div>
                    <div className="col-span-2 truncate font-sans">Material: {part.materialName} ({part.color})</div>
                    <div className="col-span-2 text-sky-700 dark:text-sky-400">Edges: {formatEdgeSummary(part)}</div>
                    {part.notes && (
                      <div className="col-span-2 font-sans text-slate-500 dark:text-slate-400 truncate">
                        Note: {part.notes}
                      </div>
                    )}
                  </div>

                  {(labelMode === 'combined' || labelMode === 'barcode-only') && (
                    <div className="pt-1 flex justify-center bg-white rounded p-1.5 border border-slate-100 dark:border-slate-800">
                      <LabelBarcode value={part.partCode} />
                    </div>
                  )}
                </div>

                {/* Image Export Actions per Part Sticker */}
                <div className="no-print px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-1.5">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    Export PNG
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyKey !== null}
                      onClick={() =>
                        runExport(
                          `stk-${part.id}`,
                          () => exportPartStickerPng(part, projectCode, labelMode),
                          `Downloaded sticker image for ${part.partCode}.`
                        )
                      }
                      aria-label={`Download Sticker PNG for ${part.partCode}`}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium whitespace-nowrap shrink-0"
                    >
                      <Tags className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                      Sticker
                    </button>
                    <button
                      type="button"
                      disabled={busyKey !== null}
                      onClick={() =>
                        runExport(
                          `bc-${part.id}`,
                          () => exportStandaloneBarcodePng(part, projectCode, 'code128'),
                          `Downloaded Code128 barcode PNG for ${part.partCode}.`
                        )
                      }
                      aria-label={`Download Barcode PNG for ${part.partCode}`}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium whitespace-nowrap shrink-0"
                    >
                      <Barcode className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      Barcode
                    </button>
                    <button
                      type="button"
                      disabled={busyKey !== null}
                      onClick={() =>
                        runExport(
                          `qr-${part.id}`,
                          () => exportStandaloneBarcodePng(part, projectCode, 'qr'),
                          `Downloaded QR code PNG for ${part.partCode}.`
                        )
                      }
                      aria-label={`Download QR PNG for ${part.partCode}`}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium whitespace-nowrap shrink-0"
                    >
                      <QrCode className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                      QR
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
