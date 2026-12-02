import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate';

function xmlEscape(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(index: number): string {
  let s = '';
  let n = index + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

export interface XlsxSheetInput {
  name: string;
  rows: (string | number | boolean | null | undefined)[][];
}

export function buildXlsxWorkbook(sheets: XlsxSheetInput[]): Uint8Array {
  const safeSheets = sheets.length > 0 ? sheets : [{ name: 'Sheet1', rows: [['Empty']] }];
  const files: Record<string, Uint8Array> = {};

  const sheetOverrides = safeSheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('');

  files['[Content_Types].xml'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  ${sheetOverrides}
</Types>`
  );

  files['_rels/.rels'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
  );

  const workbookSheetsXml = safeSheets
    .map(
      (s, i) =>
        `<sheet name="${xmlEscape(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
    )
    .join('');

  files['xl/workbook.xml'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${workbookSheetsXml}</sheets>
</workbook>`
  );

  const relsXml = safeSheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    )
    .join('');

  files['xl/_rels/workbook.xml.rels'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${relsXml}
</Relationships>`
  );

  safeSheets.forEach((sheet, idx) => {
    const rowsXml = sheet.rows
      .map((row, rIdx) => {
        const cellsXml = row
          .map((cell, cIdx) => {
            const ref = `${colLetter(cIdx)}${rIdx + 1}`;
            if (typeof cell === 'number' && Number.isFinite(cell)) {
              return `<c r="${ref}"><v>${cell}</v></c>`;
            }
            if (typeof cell === 'boolean') {
              return `<c r="${ref}" t="b"><v>${cell ? 1 : 0}</v></c>`;
            }
            return `<c r="${ref}" t="inlineStr"><is><t>${xmlEscape(cell)}</t></is></c>`;
          })
          .join('');
        return `<row r="${rIdx + 1}">${cellsXml}</row>`;
      })
      .join('');

    files[`xl/worksheets/sheet${idx + 1}.xml`] = strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${rowsXml}</sheetData>
</worksheet>`
    );
  });

  return zipSync(files, { level: 6 });
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function colRefToIndex(ref: string): number {
  const letters = ref.replace(/[0-9]/g, '').toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, col - 1);
}

export function parseXlsxFirstSheet(bytes: Uint8Array): string[][] {
  const archive = unzipSync(bytes);

  // Parse sharedStrings if present (standard Excel files use sharedStrings)
  const sharedStrings: string[] = [];
  const ssFile = archive['xl/sharedStrings.xml'];
  if (ssFile) {
    const ssXml = strFromU8(ssFile);
    const siMatches = ssXml.match(/<si[\s>][\s\S]*?<\/si>/g) ?? [];
    for (const si of siMatches) {
      const tMatches = si.match(/<t[^>]*>([\s\S]*?)<\/t>/g) ?? [];
      const combined = tMatches
        .map((m) => decodeXmlEntities(m.replace(/<t[^>]*>/, '').replace(/<\/t>/, '')))
        .join('');
      sharedStrings.push(combined);
    }
  }

  const sheetKey =
    Object.keys(archive).find((k) => /^xl\/worksheets\/sheet1\.xml$/i.test(k)) ||
    Object.keys(archive).find((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k));

  if (!sheetKey) {
    throw new Error('Invalid XLSX workbook: no worksheet found.');
  }

  const sheetXml = strFromU8(archive[sheetKey]);
  const rows: string[][] = [];
  const rowMatches = sheetXml.match(/<row[\s>][\s\S]*?<\/row>/g) ?? [];

  for (const rowXml of rowMatches) {
    const rowArr: string[] = [];
    const cellMatches = rowXml.match(/<c\s[^>]*>[\s\S]*?<\/c>/g) ?? [];
    for (const cellXml of cellMatches) {
      const refMatch = cellXml.match(/r="([A-Z0-9]+)"/i);
      const typeMatch = cellXml.match(/t="([^"]+)"/i);
      const colIdx = refMatch ? colRefToIndex(refMatch[1]) : rowArr.length;
      const cellType = typeMatch ? typeMatch[1] : '';

      let value = '';
      if (cellType === 'inlineStr') {
        const tMatch = cellXml.match(/<t[^>]*>([\s\S]*?)<\/t>/);
        value = tMatch ? decodeXmlEntities(tMatch[1]) : '';
      } else {
        const vMatch = cellXml.match(/<v>([\s\S]*?)<\/v>/);
        const rawV = vMatch ? vMatch[1] : '';
        if (cellType === 's') {
          value = sharedStrings[Number(rawV)] ?? '';
        } else {
          value = decodeXmlEntities(rawV);
        }
      }

      while (rowArr.length <= colIdx) rowArr.push('');
      rowArr[colIdx] = value;
    }
    if (rowArr.some((c) => c !== '')) rows.push(rowArr);
  }

  return rows;
}

export function serializeCsv(rows: (string | number | null | undefined)[][]): string {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const str = cell === null || cell === undefined ? '' : String(cell);
          if (/[",\n\r]/.test(str)) {
            return `"${str.replace(/"/g, '""')}"`;
          }
          return str;
        })
        .join(',')
    )
    .join('\n');
}

export function parseCsv(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell);
        cell = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((v) => v.trim() !== ''));
}
