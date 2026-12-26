// ExcelJS dihantar masuk: global dalam browser, package dalam test.
import { amountOf, rateOf, buildRate, subAmountOf, isLump, round2 } from './calc.js';

const MONEY = '#,##0.00';
const thin = { style: 'thin', color: { argb: 'FF9AA5B1' } };
const BOX = { top: thin, left: thin, bottom: thin, right: thin };

const letter = i => (i < 26 ? '' : letter(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));
// Teks bermula "=" kekal teks; exceljs hanya anggap formula bila diberi objek.
const text = v => String(v ?? '');

function header(row) {
  row.eachCell(cell => {
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E8C' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = BOX;
  });
  row.height = 22;
}

function body(row, columns) {
  for (let c = 1; c <= columns; c++) {
    const cell = row.getCell(c);
    cell.font = { name: 'Arial', size: 10 };
    cell.alignment = { vertical: 'top', wrapText: true, horizontal: c === 1 || c === 3 ? 'center' : undefined };
    cell.border = BOX;
  }
}

const lines = (s, perLine) => text(s).split('\n').reduce((n, part) => n + Math.max(1, Math.ceil(part.length / perLine)), 0);

export function buildWorkbook(ExcelJS, project, mode = 'client') {
  const items = project.items ?? [];
  const full = mode === 'full';
  const en = project.lang === 'en';
  const describe = item => (en && item.descEn) || item.desc;
  const unitLabel = unit => (en && unit === 'keping' ? 'pcs' : unit);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('BQ', {
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      printTitlesRow: '5:5', margins: { left: 0.5, right: 0.4, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 } },
    headerFooter: { oddFooter: `&R&8${en ? 'Page' : 'Muka'} &P / &N` },
    views: [{ state: 'frozen', ySplit: 5, showGridLines: false }],
  });
  ws.columns = [{ width: 6 }, { width: 52 }, { width: 8 }, { width: 10 }, { width: 13 }, { width: 15 }];
  [[1, project.company, 14], [2, project.title, 12], [3, [project.client && `Client: ${project.client}`, project.date && `${en ? 'Date' : 'Tarikh'}: ${project.date}`].filter(Boolean).join('     '), 10]]
    .forEach(([r, value, size]) => {
      ws.mergeCells(`A${r}:F${r}`);
      ws.getCell(`A${r}`).value = text(value);
      ws.getCell(`A${r}`).font = { name: 'Arial', size, bold: r < 3 };
    });
  ws.getRow(5).values = ['No.', 'DESCRIPTION', 'UNIT', 'QTY', 'RATE (RM)', 'AMOUNT (RM)'];
  header(ws.getRow(5));

  const first = 6;
  items.forEach((item, i) => {
    const r = first + i;
    const row = ws.getRow(r);
    row.getCell(1).value = letter(i);
    row.getCell(2).value = text(describe(item));
    row.getCell(3).value = text(unitLabel(item.unit));
    if (isLump(item)) {
      row.getCell(6).value = item.auto && full ? { formula: `'Kos Dalaman'!G${i + 2}`, result: amountOf(item) } : amountOf(item);
    } else {
      row.getCell(4).value = Number(item.qty) || 0;
      row.getCell(5).value = item.auto && full ? { formula: `'Kos Dalaman'!G${i + 2}`, result: rateOf(item) } : rateOf(item);
      row.getCell(6).value = { formula: `ROUND(D${r}*E${r},2)`, result: amountOf(item) };
    }
    body(row, 6);
    for (const c of [4, 5, 6]) row.getCell(c).numFmt = MONEY;
    row.height = Math.max(2, lines(describe(item), 58) + 1) * 13;
  });

  const totalRow = first + items.length;
  const total = round2(items.reduce((sum, item) => sum + amountOf(item), 0));
  const row = ws.getRow(totalRow);
  row.getCell(2).value = en ? 'TOTAL (RM)' : 'JUMLAH (RM)';
  row.getCell(6).value = items.length ? { formula: `SUM(F${first}:F${totalRow - 1})`, result: total } : 0;
  body(row, 6);
  row.eachCell(cell => { cell.font = { name: 'Arial', size: 10, bold: true }; });
  row.getCell(6).numFmt = MONEY;
  ws.pageSetup.printArea = `A1:F${totalRow}`;

  if (full) addCostSheet(wb, items, first, describe);
  return wb;
}

function addCostSheet(wb, items, first, describe) {
  const ws = wb.addWorksheet('Kos Dalaman', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    views: [{ state: 'frozen', ySplit: 1, showGridLines: false }],
  });
  ws.columns = [6, 40, 10, 10, 10, 7, 12, 12, 13, 13, 13, 12].map(width => ({ width }));
  ws.getRow(1).values = ['No.', 'Description', 'Mat', 'Labour', 'Mc', '+%', 'Prop. rate', 'Qty subkon', 'Rate subkon', 'Amt subkon', 'Amt kita', 'Beza'];
  header(ws.getRow(1));
  ws.getRow(1).height = 30;
  items.forEach((item, i) => {
    const r = i + 2, bq = first + i, b = item.build ?? {};
    const row = ws.getRow(r);
    row.getCell(1).value = letter(i);
    row.getCell(2).value = text(describe(item));
    [b.mat, b.labour, b.mc, b.pct].forEach((v, k) => { row.getCell(3 + k).value = Number(v) || 0; });
    row.getCell(7).value = { formula: `ROUND((C${r}+D${r}+E${r})*(1+F${r}/100),2)`, result: buildRate(b) };
    const sub = subAmountOf(item);
    if (sub !== null) {
      if (isLump(item)) row.getCell(10).value = sub;
      else {
        row.getCell(8).value = Number(item.subQty || item.qty) || 0;
        row.getCell(9).value = Number(item.subRate);
        row.getCell(10).value = { formula: `ROUND(H${r}*I${r},2)`, result: sub };
      }
      row.getCell(12).value = { formula: `K${r}-J${r}`, result: round2(amountOf(item) - sub) };
    }
    row.getCell(11).value = { formula: `'BQ'!F${bq}`, result: amountOf(item) };
    body(row, 12);
    for (let c = 3; c <= 12; c++) if (c !== 6) row.getCell(c).numFmt = MONEY;
    row.height = Math.max(2, lines(describe(item), 45) + 1) * 13;
  });
}

export const workbookBuffer = (ExcelJS, project, mode) => buildWorkbook(ExcelJS, project, mode).xlsx.writeBuffer();
