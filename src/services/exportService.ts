import { jsPDF } from 'jspdf';
import { buildXlsxWorkbook, serializeCsv, type XlsxSheetInput } from '../engines/xlsx';
import { computeProportionalColWidths } from './pdfLayout';
import type { SheetLayout } from '../types/domain';

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportJsonFile(data: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  downloadBlob(blob, filename);
}

export function exportCsvFile(
  rows: (string | number | null | undefined)[][],
  filename: string
): void {
  const csv = serializeCsv(rows);
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, filename);
}

export function exportXlsxFile(sheets: XlsxSheetInput[], filename: string): void {
  const bytes = buildXlsxWorkbook(sheets);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  downloadBlob(blob, filename);
}

export interface PdfSummaryStat {
  label: string;
  value: string;
  accent?: 'sky' | 'emerald' | 'amber' | 'indigo';
}

function drawExecutiveHeader(
  doc: jsPDF,
  title: string,
  subtitle: string,
  metaRight: string
): number {
  const pageW = doc.internal.pageSize.getWidth();

  // Dark Slate Header Band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageW, 24, 'F');

  // Top precision color accent segments
  const segW = pageW / 4;
  doc.setFillColor(14, 165, 233);
  doc.rect(0, 0, segW, 1.8, 'F');
  doc.setFillColor(16, 185, 129);
  doc.rect(segW, 0, segW, 1.8, 'F');
  doc.setFillColor(245, 158, 11);
  doc.rect(segW * 2, 0, segW, 1.8, 'F');
  doc.setFillColor(99, 102, 241);
  doc.rect(segW * 3, 0, segW, 1.8, 'F');

  doc.setTextColor(56, 189, 248);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('TIMIS INDUSTRIAL · MATERIAL INTELLIGENCE SYSTEM', 14, 7.5);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.text(title, 14, 14.8);

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(subtitle, 14, 20.4);

  doc.setTextColor(148, 163, 184);
  doc.setFontSize(8);
  doc.text(metaRight, pageW - 14, 14.8, { align: 'right' });

  return 30;
}

function stampPdfFooters(doc: jsPDF, footerNote: string): void {
  const pageCount = doc.getNumberOfPages();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(14, pageH - 12, pageW - 14, pageH - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(footerNote, 14, pageH - 7.5);
    doc.text(`Page ${i} of ${pageCount}`, pageW - 14, pageH - 7.5, { align: 'right' });
  }
}

export function exportReportPdf(params: {
  title: string;
  projectName: string;
  methodology: string;
  units: string;
  warnings: string[];
  headers: string[];
  rows: (string | number)[][];
  totalsLine?: string;
  summaryStats?: PdfSummaryStat[];
  filename: string;
}): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;
  const generatedAt = new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  const docRef = `DOC-${Date.now().toString().slice(-6)}`;

  let y = drawExecutiveHeader(
    doc,
    params.title,
    `Project: ${params.projectName}`,
    `${docRef} · ${generatedAt}`
  );

  // Structured Metadata Strip (3 balanced cells)
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentW, 13, 1.5, 1.5, 'FD');

  const metaCellW = contentW / 3;
  const metaItems = [
    { label: 'PROJECT / DATASET', value: params.projectName },
    { label: 'CALCULATION METHODOLOGY', value: params.methodology },
    { label: 'UNITS & STANDARD', value: params.units },
  ];
  metaItems.forEach((m, idx) => {
    const mx = margin + 4 + idx * metaCellW;
    if (idx > 0) {
      doc.setDrawColor(226, 232, 240);
      doc.line(margin + idx * metaCellW, y + 2.5, margin + idx * metaCellW, y + 10.5);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(m.label, mx, y + 4.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    const valLines = doc.splitTextToSize(m.value, metaCellW - 8);
    doc.text(valLines[0] || '', mx, y + 9.5);
  });
  y += 17;

  // Optional KPI Summary Cards
  if (params.summaryStats && params.summaryStats.length > 0) {
    const stats = params.summaryStats.slice(0, 4);
    const gap = 4;
    const cardW = (contentW - gap * (stats.length - 1)) / stats.length;
    stats.forEach((st, idx) => {
      const cx = margin + idx * (cardW + gap);
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(cx, y, cardW, 14, 1.5, 1.5, 'FD');

      const accentRgb: [number, number, number] =
        st.accent === 'emerald'
          ? [16, 185, 129]
          : st.accent === 'amber'
          ? [245, 158, 11]
          : st.accent === 'indigo'
          ? [99, 102, 241]
          : [14, 165, 233];
      doc.setFillColor(accentRgb[0], accentRgb[1], accentRgb[2]);
      doc.rect(cx, y, cardW, 1.2, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      doc.text(st.label.toUpperCase(), cx + 3.5, y + 5.2);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      doc.text(String(st.value), cx + 3.5, y + 11.2);
    });
    y += 18;
  }

  // Warnings Callout Box
  if (params.warnings.length > 0) {
    const warnText = params.warnings.join('  •  ');
    doc.setFontSize(8);
    const warnLines = doc.splitTextToSize(warnText, contentW - 10);
    const boxH = Math.max(9, warnLines.length * 4 + 4);
    doc.setFillColor(255, 251, 235);
    doc.setDrawColor(252, 211, 77);
    doc.roundedRect(margin, y, contentW, boxH, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(180, 83, 9);
    doc.text('ENGINEERING NOTICE:', margin + 4, y + 4.5);
    doc.setFont('helvetica', 'normal');
    doc.text(warnLines, margin + 39, y + 4.5);
    y += boxH + 4;
  }

  // Proportional Auto-Wrapped Table
  const colSpecs = computeProportionalColWidths(params.headers, params.rows, contentW);

  const drawTableHeader = (startY: number): number => {
    doc.setFillColor(30, 41, 59);
    doc.rect(margin, startY, contentW, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(255, 255, 255);
    let x = margin;
    for (const col of colSpecs) {
      const tx = col.align === 'right' ? x + col.widthMm - 2.5 : x + 2.5;
      doc.text(col.header, tx, startY + 5.3, {
        align: col.align === 'right' ? 'right' : 'left',
      });
      x += col.widthMm;
    }
    return startY + 8;
  };

  y = drawTableHeader(y);

  const lineH = 3.9;
  const maxContentY = pageH - 22;

  if (params.rows.length === 0) {
    doc.setFillColor(248, 250, 252);
    doc.rect(margin, y, contentW, 10, 'F');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No data rows recorded for this specification view.', margin + 4, y + 6.3);
    y += 12;
  } else {
    params.rows.forEach((row, rowIdx) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      const wrappedCells = colSpecs.map((col, ci) => {
        const text = String(row[ci] ?? '');
        return doc.splitTextToSize(text, Math.max(8, col.widthMm - 5));
      });
      const maxLines = Math.max(1, ...wrappedCells.map((lines) => lines.length));
      const rowH = Math.max(6.8, maxLines * lineH + 2.8);

      if (y + rowH > maxContentY) {
        doc.addPage();
        y = drawExecutiveHeader(
          doc,
          `${params.title} (Continued)`,
          `Project: ${params.projectName}`,
          `${docRef} · ${generatedAt}`
        );
        y = drawTableHeader(y);
      }

      if (rowIdx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentW, rowH, 'F');
      }

      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.line(margin, y + rowH, margin + contentW, y + rowH);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(15, 23, 42);

      let x = margin;
      colSpecs.forEach((col, ci) => {
        const lines = wrappedCells[ci];
        const tx = col.align === 'right' ? x + col.widthMm - 2.5 : x + 2.5;
        lines.forEach((line: string, li: number) => {
          doc.text(line, tx, y + 4.4 + li * lineH, {
            align: col.align === 'right' ? 'right' : 'left',
          });
        });
        x += col.widthMm;
      });

      y += rowH;
    });
  }

  if (params.totalsLine) {
    if (y + 12 > maxContentY) {
      doc.addPage();
      y = drawExecutiveHeader(
        doc,
        `${params.title} (Summary)`,
        `Project: ${params.projectName}`,
        `${docRef} · ${generatedAt}`
      );
    }
    y += 3.5;
    doc.setFillColor(240, 249, 255);
    doc.setDrawColor(125, 211, 252);
    doc.setLineWidth(0.35);
    doc.roundedRect(margin, y, contentW, 9.5, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(12, 74, 110);
    doc.text(params.totalsLine, margin + 4, y + 6.2);
  }

  stampPdfFooters(doc, `TIMIS Engineering Report · ${params.projectName} · ${docRef}`);
  doc.save(params.filename);
}

export function buildLayoutSvgString(layout: SheetLayout): string {
  const pad = 40;
  const vbW = layout.lengthMm + pad * 2;
  const vbH = layout.widthMm + pad * 2;

  const defectsSvg = layout.defectZones
    .map(
      (d) =>
        `<rect x="${pad + d.x}" y="${pad + d.y}" width="${d.width}" height="${d.height}" fill="#FEE2E2" stroke="#DC2626" stroke-width="3" stroke-dasharray="10 6"/>`
    )
    .join('');

  const partsSvg = layout.placedParts
    .map(
      (p) =>
        `<g>
          <rect x="${pad + p.x}" y="${pad + p.y}" width="${p.width}" height="${p.height}" fill="#FEF3C7" stroke="#B45309" stroke-width="2"/>
          <text x="${pad + p.x + p.width / 2}" y="${pad + p.y + p.height / 2}" text-anchor="middle" dominant-baseline="middle" font-family="monospace" font-size="${Math.max(18, Math.min(42, Math.min(p.width, p.height) / 5))}" fill="#0F172A">${p.partCode} (${Math.round(p.width)}×${Math.round(p.height)})</text>
        </g>`
    )
    .join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbW} ${vbH}" width="1200" height="${Math.round((1200 * vbH) / vbW)}">
  <rect width="${vbW}" height="${vbH}" fill="#FFFFFF"/>
  <rect x="${pad}" y="${pad}" width="${layout.lengthMm}" height="${layout.widthMm}" fill="#F8FAFC" stroke="#0F172A" stroke-width="4"/>
  ${defectsSvg}
  ${partsSvg}
  <text x="${pad}" y="${pad - 12}" font-family="sans-serif" font-size="24" fill="#0F172A">${layout.sourceLabel} — ${layout.lengthMm}×${layout.widthMm} mm (Efficiency: ${layout.efficiencyPct.toFixed(1)}%)</text>
</svg>`;
}

export function exportLayoutSvg(layout: SheetLayout, filename: string): void {
  const svg = buildLayoutSvgString(layout);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  downloadBlob(blob, filename);
}

export async function exportLayoutPng(layout: SheetLayout, filename: string): Promise<void> {
  const svg = buildLayoutSvgString(layout);
  const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Failed rendering SVG to PNG.'));
    img.src = url;
  });
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = Math.round((1600 * (layout.widthMm + 80)) / (layout.lengthMm + 80));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  URL.revokeObjectURL(url);
  await new Promise<void>((resolve) => {
    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, filename);
      resolve();
    }, 'image/png');
  });
}

export function exportLayoutPdf(layout: SheetLayout, filename: string): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;
  const generatedAt = new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';

  let y = drawExecutiveHeader(
    doc,
    `2D Panel Cutting Diagram · ${layout.sourceLabel}`,
    `${layout.lengthMm} × ${layout.widthMm} mm · Saw Kerf ${layout.kerfMm} mm`,
    generatedAt
  );

  // KPI strip
  const kpis: PdfSummaryStat[] = [
    { label: 'Sheet Size', value: `${layout.lengthMm} × ${layout.widthMm} mm`, accent: 'sky' },
    { label: 'Placed Parts', value: `${layout.placedParts.length} pcs`, accent: 'indigo' },
    { label: 'Efficiency', value: `${layout.efficiencyPct.toFixed(1)}%`, accent: 'emerald' },
    {
      label: 'Waste Area',
      value: `${(layout.wasteAreaMm2 / 1_000_000).toFixed(2)} m²`,
      accent: 'amber',
    },
  ];
  const gap = 4;
  const cardW = (contentW - gap * 3) / 4;
  kpis.forEach((k, idx) => {
    const cx = margin + idx * (cardW + gap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(cx, y, cardW, 12.5, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(k.label.toUpperCase(), cx + 3, y + 4.5);
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(k.value, cx + 3, y + 10);
  });
  y += 16;

  const drawW = contentW;
  const drawH = pageH - y - 20;
  const scale = Math.min(drawW / layout.lengthMm, drawH / layout.widthMm);
  const sheetDrawW = layout.lengthMm * scale;
  const sheetDrawH = layout.widthMm * scale;
  const ox = margin + (contentW - sheetDrawW) / 2;
  const oy = y;

  // Sheet border & fill
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.5);
  doc.setFillColor(248, 250, 252);
  doc.rect(ox, oy, sheetDrawW, sheetDrawH, 'FD');

  // Defect Zones
  for (const d of layout.defectZones) {
    doc.setFillColor(254, 226, 226);
    doc.setDrawColor(220, 38, 38);
    doc.setLineWidth(0.3);
    doc.rect(ox + d.x * scale, oy + d.y * scale, d.width * scale, d.height * scale, 'FD');
  }

  // Placed Parts
  const fills: [number, number, number][] = [
    [224, 242, 254],
    [209, 250, 229],
    [254, 243, 199],
    [224, 231, 255],
  ];
  const strokes: [number, number, number][] = [
    [2, 132, 199],
    [5, 150, 105],
    [217, 119, 6],
    [79, 70, 229],
  ];
  layout.placedParts.forEach((p, idx) => {
    const fill = fills[idx % fills.length];
    const stroke = strokes[idx % strokes.length];
    doc.setFillColor(fill[0], fill[1], fill[2]);
    doc.setDrawColor(stroke[0], stroke[1], stroke[2]);
    doc.setLineWidth(0.3);
    const px = ox + p.x * scale;
    const py = oy + p.y * scale;
    const pw = p.width * scale;
    const ph = p.height * scale;
    doc.rect(px, py, pw, ph, 'FD');
    if (pw > 14 && ph > 7) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(15, 23, 42);
      doc.text(`${p.partCode}`, px + pw / 2, py + ph / 2 - 1, { align: 'center' });
      if (ph > 12) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(5.8);
        doc.setTextColor(71, 85, 105);
        doc.text(`${Math.round(p.width)}×${Math.round(p.height)}`, px + pw / 2, py + ph / 2 + 2.5, {
          align: 'center',
        });
      }
    }
  });

  // Page 2: Parts Cut Schedule Table for this Sheet
  if (layout.placedParts.length > 0) {
    doc.addPage();
    let py = drawExecutiveHeader(
      doc,
      `Sheet Cut Schedule · ${layout.sourceLabel}`,
      `${layout.placedParts.length} placed pieces · ${layout.lengthMm} × ${layout.widthMm} mm`,
      generatedAt
    );

    const headers = ['Part Code', 'Part Name', 'X (mm)', 'Y (mm)', 'Cut L × W (mm)', 'Rotated'];
    const rows = layout.placedParts.map((p) => [
      p.partCode,
      p.partName,
      Math.round(p.x),
      Math.round(p.y),
      `${Math.round(p.width)} × ${Math.round(p.height)}`,
      p.rotated ? 'Yes (90°)' : 'No',
    ]);
    const cols = computeProportionalColWidths(headers, rows, contentW);

    doc.setFillColor(30, 41, 59);
    doc.rect(margin, py, contentW, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(255, 255, 255);
    let hx = margin;
    cols.forEach((c) => {
      doc.text(c.header, c.align === 'right' ? hx + c.widthMm - 2.5 : hx + 2.5, py + 5.2, {
        align: c.align === 'right' ? 'right' : 'left',
      });
      hx += c.widthMm;
    });
    py += 8;

    rows.forEach((r, idx) => {
      if (py > pageH - 20) {
        doc.addPage();
        py = 18;
      }
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, py, contentW, 7, 'F');
      }
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, py + 7, margin + contentW, py + 7);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(15, 23, 42);
      let cx = margin;
      cols.forEach((c, ci) => {
        doc.text(String(r[ci]), c.align === 'right' ? cx + c.widthMm - 2.5 : cx + 2.5, py + 4.8, {
          align: c.align === 'right' ? 'right' : 'left',
        });
        cx += c.widthMm;
      });
      py += 7;
    });
  }

  stampPdfFooters(doc, `TIMIS Cutting Plan · ${layout.sourceLabel}`);
  doc.save(filename);
}
