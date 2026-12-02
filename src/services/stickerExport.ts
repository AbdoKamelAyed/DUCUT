import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import { jsPDF } from 'jspdf';
import {
  buildQrPayload,
  formatEdgeSummary,
  toCode128SafeValue,
} from '../engines/partIdentification';
import { downloadBlob } from './exportService';
import { planStickerSheetGrid } from './pdfLayout';
import type { CutListPart } from '../types/domain';

export type StickerLabelMode = 'combined' | 'qr-only' | 'barcode-only';

async function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed loading generated code image.'));
    img.src = dataUrl;
  });
}

function generateBarcodeDataUrl(partCode: string, heightPx = 72, barWidth = 2.6): string {
  const canvas = document.createElement('canvas');
  JsBarcode(canvas, toCode128SafeValue(partCode), {
    format: 'CODE128',
    width: barWidth,
    height: heightPx,
    displayValue: true,
    fontSize: 18,
    margin: 8,
    background: '#ffffff',
    lineColor: '#0f172a',
  });
  return canvas.toDataURL('image/png');
}

async function generateQrDataUrl(payload: string, sizePx = 240): Promise<string> {
  return QRCode.toDataURL(payload, {
    width: sizePx,
    margin: 1,
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function renderPartStickerCanvas(
  part: CutListPart,
  projectCode: string,
  labelMode: StickerLabelMode
): Promise<HTMLCanvasElement> {
  const width = 920;
  const height = 560;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  // Crisp sticker sheet card background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Outer card frame
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 8, 8, width - 16, height - 16, 18);
  ctx.stroke();

  // Header band
  ctx.fillStyle = '#0f172a';
  drawRoundedRect(ctx, 8, 8, width - 16, 94, 18);
  ctx.fill();
  ctx.fillRect(8, 72, width - 16, 30);

  // Top accent bar
  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(28, 22, 6, 62);

  // Project Code & App label
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 19px monospace';
  ctx.fillText(projectCode || 'TIMIS', 48, 44);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  const titleText = part.partName.slice(0, 34);
  ctx.fillText(titleText, 48, 82);

  // Qty badge right side
  ctx.fillStyle = '#1e293b';
  drawRoundedRect(ctx, width - 196, 26, 164, 58, 12);
  ctx.fill();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('QTY PCS', width - 176, 49);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 26px monospace';
  ctx.fillText(String(part.quantity), width - 176, 75);

  // Part Code Row
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 32px monospace';
  ctx.fillText(part.partCode, 34, 152);

  ctx.fillStyle = '#475569';
  ctx.font = '20px sans-serif';
  ctx.fillText(`Grain: ${part.grainDirection.toUpperCase()}`, 34, 184);

  // Specs Grid
  const textAreaMaxW = labelMode === 'barcode-only' ? width - 68 : width - 290;
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(34, 206);
  ctx.lineTo(34 + textAreaMaxW, 206);
  ctx.stroke();

  const fitCanvasText = (text: string, maxW: number): string => {
    if (ctx.measureText(text).width <= maxW) return text;
    let trimmed = text;
    while (trimmed.length > 3 && ctx.measureText(trimmed + '…').width > maxW) {
      trimmed = trimmed.slice(0, -1);
    }
    return trimmed + '…';
  };

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 26px monospace';
  ctx.fillText(`${part.lengthMm} × ${part.widthMm} × ${part.thicknessMm} mm`, 34, 248);

  ctx.fillStyle = '#334155';
  ctx.font = '20px sans-serif';
  const matLabel = part.color ? `${part.materialName} (${part.color})` : part.materialName;
  ctx.fillText(fitCanvasText(`Material: ${matLabel}`, textAreaMaxW - 8), 34, 286);

  ctx.fillStyle = '#0369a1';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(fitCanvasText(`Edges: ${formatEdgeSummary(part)}`, textAreaMaxW - 8), 34, 322);

  if (part.notes) {
    ctx.fillStyle = '#64748b';
    ctx.font = 'italic 18px sans-serif';
    ctx.fillText(fitCanvasText(`Note: ${part.notes}`, textAreaMaxW - 8), 34, 356);
  }

  // QR Code
  if (labelMode === 'combined' || labelMode === 'qr-only') {
    const qrPayload = buildQrPayload(projectCode, part);
    const qrUrl = await generateQrDataUrl(qrPayload, 220);
    const qrImg = await loadImageFromDataUrl(qrUrl);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, width - 246, 126, 212, 212, 12);
    ctx.fill();
    ctx.stroke();
    ctx.drawImage(qrImg, width - 236, 136, 192, 192);
  }

  // Code-128 Barcode at Bottom
  if (labelMode === 'combined' || labelMode === 'barcode-only') {
    const bcUrl = generateBarcodeDataUrl(part.partCode, 78, 3);
    const bcImg = await loadImageFromDataUrl(bcUrl);
    const targetH = 128;
    const scale = targetH / bcImg.height;
    const targetW = Math.min(width - 80, bcImg.width * scale);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, 34, 386, width - 68, 144, 12);
    ctx.fill();
    ctx.stroke();
    ctx.drawImage(bcImg, (width - targetW) / 2, 394, targetW, targetH);
  } else {
    ctx.fillStyle = '#64748b';
    ctx.font = '18px monospace';
    ctx.fillText(`TIMIS ID · ${projectCode} · ${part.partCode}`, 34, 512);
  }

  return canvas;
}

export async function exportPartStickerPng(
  part: CutListPart,
  projectCode: string,
  labelMode: StickerLabelMode,
  filename?: string
): Promise<void> {
  const canvas = await renderPartStickerCanvas(part, projectCode, labelMode);
  await new Promise<void>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Failed generating PNG sticker image.'));
        return;
      }
      downloadBlob(blob, filename || `${part.partCode}-sticker.png`);
      resolve();
    }, 'image/png');
  });
}

export async function exportStandaloneBarcodePng(
  part: CutListPart,
  projectCode: string,
  kind: 'code128' | 'qr',
  filename?: string
): Promise<void> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  if (kind === 'qr') {
    canvas.width = 480;
    canvas.height = 540;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const qrUrl = await generateQrDataUrl(buildQrPayload(projectCode, part), 400);
    const img = await loadImageFromDataUrl(qrUrl);
    ctx.drawImage(img, 40, 24, 400, 400);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(part.partCode, 240, 464);
    ctx.fillStyle = '#475569';
    ctx.font = '18px sans-serif';
    ctx.fillText(`${part.partName} (${part.lengthMm}×${part.widthMm})`.slice(0, 38), 240, 498);
  } else {
    const bcUrl = generateBarcodeDataUrl(part.partCode, 110, 3.2);
    const img = await loadImageFromDataUrl(bcUrl);
    canvas.width = Math.max(520, img.width + 64);
    canvas.height = img.height + 92;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${projectCode} · ${part.partName}`.slice(0, 44), canvas.width / 2, 36);
    ctx.drawImage(img, (canvas.width - img.width) / 2, 54);
  }

  await new Promise<void>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Failed generating barcode image.'));
        return;
      }
      downloadBlob(blob, filename || `${part.partCode}-${kind}.png`);
      resolve();
    }, 'image/png');
  });
}

export async function exportStickerSheetPng(
  parts: CutListPart[],
  projectCode: string,
  labelMode: StickerLabelMode,
  filename?: string
): Promise<void> {
  if (parts.length === 0) throw new Error('No parts available to export.');
  const cols = 2;
  const cellW = 920;
  const cellH = 560;
  const pad = 44;
  const gap = 32;
  const headerH = 100;
  const rows = Math.ceil(parts.length / cols);

  const sheetCanvas = document.createElement('canvas');
  sheetCanvas.width = pad * 2 + cols * cellW + (cols - 1) * gap;
  sheetCanvas.height = pad * 2 + headerH + rows * cellH + (rows - 1) * gap;
  const ctx = sheetCanvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, sheetCanvas.width, sheetCanvas.height);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(`TIMIS Production Sticker Sheet · ${projectCode}`, pad, pad + 38);
  ctx.fillStyle = '#475569';
  ctx.font = '22px monospace';
  ctx.fillText(`${parts.length} part templates · ${new Date().toISOString().slice(0, 10)}`, pad, pad + 74);

  for (let i = 0; i < parts.length; i += 1) {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const x = pad + c * (cellW + gap);
    const y = pad + headerH + r * (cellH + gap);
    const card = await renderPartStickerCanvas(parts[i], projectCode, labelMode);
    ctx.drawImage(card, x, y, cellW, cellH);
  }

  await new Promise<void>((resolve, reject) => {
    sheetCanvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Failed exporting batch sticker sheet PNG.'));
        return;
      }
      downloadBlob(blob, filename || `${projectCode}-stickers-sheet.png`);
      resolve();
    }, 'image/png');
  });
}

export async function exportStickersPdf(
  parts: CutListPart[],
  projectCode: string,
  labelMode: StickerLabelMode,
  filename?: string
): Promise<void> {
  if (parts.length === 0) throw new Error('No parts available to export.');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const marginX = 12;
  const marginY = 26;
  const gapX = 6;
  const gapY = 6;
  const cellW = (pageW - marginX * 2 - gapX) / 2;
  const cellH = cellW * (560 / 920);

  const placements = planStickerSheetGrid({
    count: parts.length,
    columns: 2,
    rowsPerPage: 4,
    marginX,
    marginY,
    gapX,
    gapY,
    cellWidth: cellW,
    cellHeight: cellH,
  });

  const drawPageHeader = (pageNum: number) => {
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageW, 18, 'F');
    doc.setFillColor(14, 165, 233);
    doc.rect(0, 0, pageW, 1.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(`TIMIS Part Stickers · ${projectCode}`, marginX, 11.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(`Sheet ${pageNum} · ${parts.length} labels`, pageW - marginX, 11.5, { align: 'right' });
  };

  let currentPage = 0;
  drawPageHeader(1);

  for (const spot of placements) {
    if (spot.page > currentPage) {
      doc.addPage();
      currentPage = spot.page;
      drawPageHeader(currentPage + 1);
    }
    const canvas = await renderPartStickerCanvas(parts[spot.index], projectCode, labelMode);
    const dataUrl = canvas.toDataURL('image/png');
    doc.addImage(dataUrl, 'PNG', spot.x, spot.y, spot.width, spot.height);
  }

  doc.save(filename || `${projectCode}-stickers.pdf`);
}
