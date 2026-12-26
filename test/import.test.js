import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { readWorkbook } from '../importer.js';
import { workbookBuffer } from '../excel.js';
import { createStore } from '../store.js';

const reload = async buffer => { const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buffer); return wb; };

// Bentuk BQ buatan tangan: header ITEM/DESCRIPTION, sub-tajuk, page dan rumusan.
function handMade() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Table 8');
  const add = (values, font) => { const row = ws.addRow(values); if (font) row.getCell(2).font = font; return row; };
  add(['FASA B PAGAR']);
  add(['ITEM', 'DESCRIPTION', 'UNIT', 'QTY', 'RATE', 'AMOUNT']);
  add(['', 'TO COLLECTION', '', '', 'RM']);
  add(['', 'ELEMENT\u00a0NO.\u00a01 - LONGKANG'], { bold: true, underline: true });
  add(['', 'Excavate  commencing  from level.'], { italic: true });
  add(['A', 'Excavate trench', 'M3', { formula: '1*42.525', result: 42.525 }, 52.32, { formula: 'D6*E6', result: 2224.908 }]);
  add(['', 'Kerja Acuan Kayu', '', '', 97.6], { bold: true, underline: true });
  add(['B', 'Huruf signage', 'SUM']);
  add(['', 'TO COLLECTION/PAGE 1', '', '', 'RM', 2224.91], { bold: true });
  add(['', 'ELEMENT NO. 1 - LONGKANG'], { bold: true, underline: true });
  add(['C', 'Kerja tambahan', 'NO.', 2, 10, 25]);
  add(['', 'TO COLLECTION/PAGE 2', '', '', 'RM', 25]);
  add(['', 'PAGE 1', '', '', '', 2224.91]);
  add(['', 'PAGE 2', '', '', '', 25]);
  add(['', 'TO COLLECTION', '', '', 'RM', 2249.91]);
  wb.addWorksheet('Kosong').addRow(['nota sahaja']);
  return wb;
}

test('reads a hand-made BQ into headings, notes, items and page breaks', async () => {
  const sheets = readWorkbook(await reload(await handMade().xlsx.writeBuffer()));
  assert.equal(sheets.length, 1);
  const [{ name, project, count, mismatched }] = sheets;
  assert.equal(name, 'Table 8');
  assert.equal(project.title, 'FASA B PAGAR');
  assert.deepEqual(project.items.map(i => i.type ?? 'item'), ['collection', 'heading', 'note', 'item', 'heading', 'item', 'collection', 'item', 'collection']);
  assert.deepEqual(project.items[1], { type: 'heading', text: 'LONGKANG', textEn: '', numbered: true });
  assert.equal(project.items[2].text, 'Excavate commencing from level.');
  assert.deepEqual([project.items[3].unit, project.items[3].qty, project.items[3].rate], ['m³', 42.525, 52.32]);
  assert.deepEqual([project.items[5].unit, project.items[5].rate], ['SUM', 0]);
  assert.equal(project.items[7].unit, 'No');
  assert.equal(count, 3);
  assert.equal(mismatched, 1); // 2 × 10 bukan 25
});

test('a file exported by this tool comes back the same, cost build-up included', async () => {
  const items = [
    { type: 'heading', text: 'Longkang', textEn: '', numbered: true },
    { desc: 'Satu.', unit: 'm³', qty: 2, rate: 12, auto: true, build: { mat: 10, labour: 0, mc: 0, pct: 20 }, subQty: 2, subRate: 9 },
    { type: 'collection', text: 'TO COLLECTION' },
    { desc: 'Dua.', unit: 'SUM', rate: 5 },
  ];
  const source = { company: 'Syarikat', title: 'Telaga', client: 'Contoh', date: '2026-12-27', items };
  const [{ project }] = readWorkbook(await reload(await workbookBuffer(ExcelJS, source, 'full')));
  assert.deepEqual([project.company, project.title, project.client, project.date], ['Syarikat', 'Telaga', 'Contoh', '2026-12-27']);
  assert.deepEqual(project.items.map(i => i.type ?? i.desc), ['heading', 'Satu.', 'collection', 'Dua.', 'collection']);
  const first = project.items[1];
  assert.deepEqual([first.auto, first.build.mat, first.build.pct, first.subQty, first.subRate], [true, 10, 20, 2, 9]);
});

test('a saved project can be removed', () => {
  const data = new Map();
  const store = createStore({ getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) });
  store.save('A', { items: [] });
  store.save('B', { items: [] });
  store.remove('A');
  assert.deepEqual(store.list(), ['B']);
});
