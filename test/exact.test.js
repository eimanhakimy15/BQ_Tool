import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { amountOf, totals, buildRate, layout } from '../calc.js';
import { analyse } from '../describe.js';
import { workbookBuffer } from '../excel.js';

const items = [
  { desc: 'a', unit: 'm³', qty: 42.525, rate: 52.32 },
  { desc: 'b', unit: 'm³', qty: 2.36925, rate: 52.32 },
];

test('amounts and totals keep every decimal, without float noise', () => {
  assert.equal(amountOf(items[0]), 2224.908);
  assert.equal(totals(items).total, 2348.86716);
  assert.equal(buildRate({ mat: 10.555, pct: 10 }), 11.6105);
  assert.equal(amountOf({ unit: 'm', qty: 3, rate: 0.1 }), 0.3);
  assert.equal(layout([...items, { type: 'collection', text: 'TO COLLECTION' }]).pages[0].amount, 2348.86716);
});

test('quantity worked out from dimensions is not cut to 3 decimals', () => {
  assert.equal(analyse('korek 1.35m x 1.35m x 1.3m').measure.qty, 2.36925);
});

test('Excel formulas do not ROUND and show the real quantity', async () => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await workbookBuffer(ExcelJS, { items: [{ ...items[0], auto: true, build: { mat: 10 } }, items[1]] }, 'full'));
  const all = [];
  wb.eachSheet(ws => ws.eachRow(row => row.eachCell(c => { if (c.formula) all.push(c.formula); })));
  assert.ok(all.length > 3);
  assert.ok(all.every(f => !f.includes('ROUND')), all.join(' | '));
  assert.equal(wb.getWorksheet('BQ').getCell('D7').numFmt, '#,##0.00####');
});
