import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { workbookBuffer } from '../excel.js';

const project = {
  company: 'Syarikat Contoh', title: 'Kerja contoh', client: 'Client Contoh', date: '2026-12-26',
  items: [
    { desc: 'Kerja-kerja mengorek parit.', unit: 'm³', qty: 22.8, rate: 40, subRate: 50 },
    { desc: 'Kerja-kerja menanam rumput.', unit: 'm²', qty: 81, auto: true, build: { mat: 15, labour: 0.6, mc: 9, pct: 20 } },
    { desc: 'Kerja-kerja membina pagar.', unit: 'SUM', rate: 1100 },
  ],
};
const open = async mode => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await workbookBuffer(ExcelJS, project, mode));
  return wb;
};

test('client file has only the BQ sheet, live formulas and no internal cost', async () => {
  const wb = await open('client');
  assert.deepEqual(wb.worksheets.map(w => w.name), ['BQ']);
  const ws = wb.getWorksheet('BQ');
  assert.deepEqual(ws.getCell('F6').value, { formula: 'ROUND(D6*E6,2)', result: 912 });
  assert.equal(ws.getCell('E7').value, 29.52);
  assert.equal(ws.getCell('D8').value, null);
  assert.equal(ws.getCell('F8').value, 1100);
  assert.equal(ws.getCell('B9').value, 'JUMLAH (RM)');
  assert.deepEqual(ws.getCell('F9').value, { formula: 'SUM(F6:F8)', result: 4403.12 });
  assert.equal(ws.getCell('D6').numFmt, '#,##0.00');
  assert.equal(ws.pageSetup.fitToWidth, 1);
  assert.equal(ws.pageSetup.paperSize, 9);
});

test('full file links auto rates to the cost sheet', async () => {
  const wb = await open('full');
  assert.deepEqual(wb.worksheets.map(w => w.name), ['BQ', 'Kos Dalaman']);
  assert.deepEqual(wb.getWorksheet('BQ').getCell('E7').value, { formula: "'Kos Dalaman'!G3", result: 29.52 });
  const kos = wb.getWorksheet('Kos Dalaman');
  assert.deepEqual(kos.getCell('G3').value, { formula: 'ROUND((C3+D3+E3)*(1+F3/100),2)', result: 29.52 });
  assert.equal(kos.getCell('J2').value.result, 1140);
});

test('English file uses the English descriptions and headings', async () => {
  const data = { title: 'T', date: '2026-12-27', items: [
    { desc: 'Kerja-kerja mengecat pagar.', descEn: 'Painting of fence.', unit: 'keping', qty: 2, rate: 5 },
    { desc: 'Kerja lain.', unit: 'SUM', rate: 10 },
  ] };
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await workbookBuffer(ExcelJS, { ...data, lang: 'en' }, 'client'));
  const ws = wb.getWorksheet('BQ');
  assert.equal(ws.getCell('B6').value, 'Painting of fence.');
  assert.equal(ws.getCell('C6').value, 'pcs');
  assert.equal(ws.getCell('B7').value, 'Kerja lain.');
  assert.equal(ws.getCell('B8').value, 'TOTAL (RM)');
  assert.match(ws.getCell('A3').value, /Date: 2026-12-27/);
});
