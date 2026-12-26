// ExcelJS dihantar masuk: global dalam browser, package dalam test.
import { amountOf, rateOf, buildRate, subAmountOf, isLump, exact, isItem, labels, headingText, layout } from './calc.js';

const MONEY = '#,##0.00';
const PRECISE = '#,##0.00####'; // qty dan rate: tunjuk perpuluhan sebenar
const thin = { style: 'thin', color: { argb: 'FF9AA5B1' } };
const BOX = { top: thin, left: thin, bottom: thin, right: thin };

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

function section(row, columns, type, value) {
  body(row, columns);
  const cell = row.getCell(2);
  cell.value = text(value);
  cell.font = { name: 'Arial', size: 10, underline: type !== 'collection', bold: type !== 'note', italic: type === 'note' };
  cell.alignment = { vertical: 'top', wrapText: true, horizontal: { note: 'justify', collection: 'center' }[type] ?? 'left' };
  row.height = Math.max(2, lines(value, 55) + 1) * 13;
}

const lines = (s, perLine) => text(s).split('\n').reduce((n, part) => n + Math.max(1, Math.ceil(part.length / perLine)), 0);

export function buildWorkbook(ExcelJS, project, mode = 'client') {
  const items = project.items ?? [];
  const full = mode === 'full';
  const en = project.lang === 'en';
  const describe = item => (en && item.descEn) || item.desc;
  const letters = labels(items);
  const sectionText = i => (items[i].type === 'heading'
    ? headingText(items, i, en ? 'en' : 'ms')
    : items[i].type === 'collection' ? ((en && items[i].textEn) || items[i].text).toUpperCase()
    : (en && items[i].textEn) || items[i].text);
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
  const { lines: rows, pages } = layout(items);
  const sheetRow = i => first + i;
  const put = (r, value, formula, result) => {
    const row = ws.getRow(r);
    body(row, 6);
    row.getCell(2).value = value;
    if (formula) {
      row.getCell(5).value = 'RM';
      row.getCell(6).value = { formula, result };
      row.getCell(6).numFmt = MONEY;
    }
    row.eachCell(cell => { cell.font = { name: 'Arial', size: 10, bold: true }; });
    row.getCell(2).alignment = { horizontal: 'center', vertical: 'top', wrapText: true };
    return row;
  };

  rows.forEach((line, n) => {
    const r = sheetRow(n);
    const row = ws.getRow(r);
    if (line.kind === 'closer') {
      const title = line.index === null ? 'TO COLLECTION' : sectionText(line.index);
      put(r, `${title}/PAGE ${line.page}`, `SUM(F${sheetRow(line.start)}:F${r - 1})`, line.amount);
      // Rumusan atau page seterusnya bermula di muka baru.
      if (n < rows.length - 1 || pages.length) row.addPageBreak();
      return;
    }
    const i = line.index, item = items[i];
    if (!isItem(item)) {
      section(row, 6, item.type, sectionText(i));
      return;
    }
    const cost = `'Kos Dalaman'!G${n + 2}`;
    row.getCell(1).value = letters[i];
    row.getCell(2).value = text(describe(item));
    row.getCell(3).value = text(unitLabel(item.unit));
    if (isLump(item)) {
      row.getCell(6).value = item.auto && full ? { formula: cost, result: amountOf(item) } : amountOf(item);
    } else {
      row.getCell(4).value = Number(item.qty) || 0;
      row.getCell(5).value = item.auto && full ? { formula: cost, result: rateOf(item) } : rateOf(item);
      row.getCell(6).value = { formula: `D${r}*E${r}`, result: amountOf(item) };
    }
    body(row, 6);
    for (const c of [4, 5, 6]) row.getCell(c).numFmt = c === 6 ? MONEY : PRECISE;
    row.height = Math.max(2, lines(describe(item), 58) + 1) * 13;
  });

  let next = sheetRow(rows.length);
  const total = exact(items.reduce((sum, item) => sum + amountOf(item), 0));
  if (pages.length) {
    put(next++, en ? 'SUMMARY' : 'RUMUSAN');
    const from = next;
    pages.forEach(page => put(next++, `PAGE ${page.page}`, `F${sheetRow(page.end)}`, page.amount));
    put(next, 'TO COLLECTION', `SUM(F${from}:F${next - 1})`, total);
  } else {
    const row = ws.getRow(next);
    row.getCell(2).value = en ? 'TOTAL (RM)' : 'JUMLAH (RM)';
    row.getCell(6).value = items.length ? { formula: `SUM(F${first}:F${next - 1})`, result: total } : 0;
    body(row, 6);
    row.eachCell(cell => { cell.font = { name: 'Arial', size: 10, bold: true }; });
    row.getCell(6).numFmt = MONEY;
  }
  ws.pageSetup.printArea = `A1:F${next}`;

  if (full) addCostSheet(wb, items, rows, first, describe, letters, sectionText);
  return wb;
}

function addCostSheet(wb, items, rows, first, describe, letters, sectionText) {
  const ws = wb.addWorksheet('Kos Dalaman', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    views: [{ state: 'frozen', ySplit: 1, showGridLines: false }],
  });
  ws.columns = [6, 40, 10, 10, 10, 7, 12, 12, 13, 13, 13, 12].map(width => ({ width }));
  ws.getRow(1).values = ['No.', 'Description', 'Mat', 'Labour', 'Mc', '+%', 'Prop. rate', 'Qty subkon', 'Rate subkon', 'Amt subkon', 'Amt kita', 'Beza'];
  header(ws.getRow(1));
  ws.getRow(1).height = 30;
  rows.forEach((line, n) => {
    // Baris sama kedudukan dengan sheet BQ supaya formula dua-dua hala kekal betul.
    if (line.kind === 'closer') return;
    const i = line.index, item = items[i];
    const r = n + 2, bq = first + n, b = item.build ?? {};
    const row = ws.getRow(r);
    if (!isItem(item)) {
      section(row, 12, item.type, sectionText(i));
      return;
    }
    row.getCell(1).value = letters[i];
    row.getCell(2).value = text(describe(item));
    [b.mat, b.labour, b.mc, b.pct].forEach((v, k) => { row.getCell(3 + k).value = Number(v) || 0; });
    row.getCell(7).value = { formula: `(C${r}+D${r}+E${r})*(1+F${r}/100)`, result: buildRate(b) };
    const sub = subAmountOf(item);
    if (sub !== null) {
      if (isLump(item)) row.getCell(10).value = sub;
      else {
        row.getCell(8).value = Number(item.subQty || item.qty) || 0;
        row.getCell(9).value = Number(item.subRate);
        row.getCell(10).value = { formula: `H${r}*I${r}`, result: sub };
      }
      row.getCell(12).value = { formula: `K${r}-J${r}`, result: exact(amountOf(item) - sub) };
    }
    row.getCell(11).value = { formula: `'BQ'!F${bq}`, result: amountOf(item) };
    body(row, 12);
    for (let c = 3; c <= 12; c++) if (c !== 6) row.getCell(c).numFmt = c <= 9 ? PRECISE : MONEY;
    row.height = Math.max(2, lines(describe(item), 45) + 1) * 13;
  });
}

export const workbookBuffer = (ExcelJS, project, mode) => buildWorkbook(ExcelJS, project, mode).xlsx.writeBuffer();
