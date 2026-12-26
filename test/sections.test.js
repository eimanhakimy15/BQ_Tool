import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { labels, headingText, totals, layout } from '../calc.js';
import { buildWorkbook, workbookBuffer } from '../excel.js';

const items = [
  { type: 'heading', text: 'longkang', textEn: 'drain', numbered: true },
  { type: 'note', text: 'Nota BM.', textEn: 'Excavate commencing from formation level.' },
  { desc: 'Item satu.', unit: 'm³', qty: 2, rate: 10 },
  { desc: 'Item dua.', unit: 'SUM', rate: 5 },
  { type: 'heading', text: 'pagar', numbered: true },
  { desc: 'Item tiga.', unit: 'No', qty: 1, auto: true, build: { mat: 10, pct: 20 } },
  { type: 'heading', text: 'Kerja luar', numbered: false },
];

test('only priced items get letters, restarting under each heading', () => {
  assert.deepEqual(labels(items), ['', '', 'A', 'B', '', 'A', '']);
});

test('numbered headings count up; English falls back to Malay', () => {
  assert.equal(headingText(items, 0), 'ELEMENT NO. 1 - LONGKANG');
  assert.equal(headingText(items, 0, 'en'), 'ELEMENT NO. 1 - DRAIN');
  assert.equal(headingText(items, 4, 'en'), 'ELEMENT NO. 2 - PAGAR');
  assert.equal(headingText(items, 6), 'KERJA LUAR');
});

test('headings and notes add nothing to the total', () => {
  assert.equal(totals(items).total, 37);
});

test('Excel styles headings and notes, and keeps cost-sheet links aligned', async () => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await workbookBuffer(ExcelJS, { items, lang: 'en' }, 'full'));
  const ws = wb.getWorksheet('BQ');
  assert.equal(ws.getCell('B6').value, 'ELEMENT NO. 1 - DRAIN');
  assert.equal(ws.getCell('B6').font.bold, true);
  assert.equal(ws.getCell('B6').font.underline, true);
  assert.equal(ws.getCell('B7').value, 'Excavate commencing from formation level.');
  assert.equal(ws.getCell('B7').font.italic, true);
  assert.equal(ws.getCell('B7').alignment.horizontal, 'justify');
  assert.equal(ws.getCell('F6').value, null);
  assert.equal(ws.getCell('A8').value, 'A');
  assert.deepEqual(ws.getCell('E11').value, { formula: "'Kos Dalaman'!G7", result: 12 });
  assert.deepEqual(ws.getCell('F13').value, { formula: 'SUM(F6:F12)', result: 37 });
  assert.equal(wb.getWorksheet('Kos Dalaman').getCell('G2').value, null);
});

const paged = [
  { type: 'heading', text: 'Longkang', numbered: true },
  { desc: 'Satu.', unit: 'SUM', rate: 100 },
  { type: 'collection', text: 'To collection' },
  { type: 'heading', text: 'Kerja Konkrit', numbered: false },
  { desc: 'Dua.', unit: 'M3', qty: 2, rate: 10 },
  { type: 'heading', text: 'Besi', numbered: false },
  { desc: 'Tiga.', unit: 'SUM', rate: 5 },
];

test('letters restart per page and element, not at sub-headings', () => {
  assert.deepEqual(labels(paged), ['', 'A', '', '', 'A', '', 'B']);
});

test('layout closes each page, repeats the element heading and closes the last page itself', () => {
  const { lines, pages } = layout(paged);
  assert.deepEqual(lines.map(l => l.kind), ['row', 'row', 'closer', 'repeat', 'row', 'row', 'row', 'row', 'closer']);
  assert.deepEqual(pages.map(p => [p.page, p.amount, p.start, p.end]), [[1, 100, 0, 2], [2, 25, 3, 8]]);
  assert.equal(lines[3].index, 0);
  assert.equal(lines[8].index, null);
});

test('no collection row means no pages; a collection with nothing before it is only a title', () => {
  assert.deepEqual(layout(items).pages, []);
  assert.equal(layout(items).lines.length, items.length);
  const top = layout([{ type: 'collection', text: 'TO COLLECTION' }, { desc: 'x', unit: 'SUM', rate: 1 }]);
  assert.deepEqual(top.lines.map(l => l.kind), ['row', 'row']);
});

test('Excel writes page subtotals, page breaks and a collection summary', async () => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await workbookBuffer(ExcelJS, { items: paged }, 'full'));
  const ws = wb.getWorksheet('BQ');
  const at = a => ws.getCell(a).value;
  assert.equal(at('B8'), 'TO COLLECTION/PAGE 1');
  assert.equal(at('E8'), 'RM');
  assert.deepEqual(at('F8'), { formula: 'SUM(F6:F7)', result: 100 });
  assert.equal(at('B9'), 'ELEMENT NO. 1 - LONGKANG');
  assert.equal(at('B14'), 'TO COLLECTION/PAGE 2');
  assert.deepEqual(at('F14'), { formula: 'SUM(F9:F13)', result: 25 });
  assert.equal(at('B15'), 'RUMUSAN');
  assert.equal(at('B16'), 'PAGE 1');
  assert.deepEqual(at('F16'), { formula: 'F8', result: 100 });
  assert.deepEqual(at('F17'), { formula: 'F14', result: 25 });
  assert.equal(at('B18'), 'TO COLLECTION');
  assert.deepEqual(at('F18'), { formula: 'SUM(F16:F17)', result: 125 });
  const built = buildWorkbook(ExcelJS, { items: paged }).getWorksheet('BQ');
  assert.deepEqual(built.rowBreaks.map(b => b.id), [8, 14]);
  assert.deepEqual(wb.getWorksheet('Kos Dalaman').getCell('K3').value, { formula: "'BQ'!F7", result: 100 });
});
