import { jsPDF } from 'jspdf';
import { buildXlsxWorkbook, serializeCsv, type XlsxSheetInput } from '../engines/xlsx';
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

export function exportReportPdf(params: {
  title: string;
  projectName: string;
  methodology: string;
  units: string;
  warnings: string[];
  headers: string[];
  rows: (string | number)[][];
  totalsLine?: string;
  filename: string;
}): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 16;

  doc.setFontSize(15);
  doc.text(params.title, 14, y);
  y += 7;

  doc.setFontSize(9);
  doc.setTextColor(80);
  doc.text(`Project: ${params.projectName}  |  Generated: ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`, 14, y);
  y += 5;
  doc.text(`Methodology: ${params.methodology}  |  Units: ${params.units}`, 14, y);
  y += 7;

  if (params.warnings.length > 0) {
    doc.setTextColor(180, 50, 20);
    doc.text(`Warnings: ${params.warnings.join(' ; ')}`, 14, y, { maxWidth: pageWidth - 28 });
    y += 8;
  }

  doc.setTextColor(15, 23, 42);
  const colCount = Math.max(1, params.headers.length);
  const colW = (pageWidth - 28) / colCount;

  doc.setFillColor(241, 245, 249);
  doc.rect(14, y - 4, pageWidth - 28, 7, 'F');
  doc.setFontSize(8.5);
  params.headers.forEach((h, i) => {
    doc.text(String(h).slice(0, 24), 15 + i * colW, y);
  });
  y += 6;

  doc.setFontSize(8);
  for (const row of params.rows) {
    if (y > 190) {
      doc.addPage();
      y = 16;
    }
    row.forEach((cell, i) => {
      doc.text(String(cell ?? '').slice(0, 26), 15 + i * colW, y);
    });
    y += 5.5;
  }

  if (params.totalsLine) {
    y += 4;
    doc.setFontSize(10);
    doc.text(params.totalsLine, 14, y);
  }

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
  const margin = 16;
  const drawW = pageW - margin * 2;
  const drawH = pageH - 42;
  const scale = Math.min(drawW / layout.lengthMm, drawH / layout.widthMm);
  const ox = margin;
  const oy = 26;

  doc.setFontSize(13);
  doc.text(
    `Cutting Layout: ${layout.sourceLabel} (${layout.lengthMm} × ${layout.widthMm} mm) — Efficiency ${layout.efficiencyPct.toFixed(1)}%`,
    margin,
    15
  );
  doc.setFontSize(8.5);
  doc.text(`Kerf: ${layout.kerfMm} mm | Placed Parts: ${layout.placedParts.length}`, margin, 21);

  doc.setDrawColor(15, 23, 42);
  doc.setFillColor(248, 250, 252);
  doc.rect(ox, oy, layout.lengthMm * scale, layout.widthMm * scale, 'FD');

  for (const p of layout.placedParts) {
    doc.setFillColor(254, 243, 199);
    doc.setDrawColor(180, 83, 9);
    doc.rect(ox + p.x * scale, oy + p.y * scale, p.width * scale, p.height * scale, 'FD');
    doc.setFontSize(6.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `${p.partCode}`,
      ox + (p.x + 12) * scale,
      oy + (p.y + Math.min(p.height / 2, 45)) * scale
    );
  }

  doc.save(filename);
}
