import test from 'node:test';
import assert from 'node:assert/strict';
import { analyse, compose, suggest } from '../describe.js';

const ringkas = (t, o) => suggest(t, o).find(s => s.id === 'ringkas').text;
const standard = (t, o) => suggest(t, o).find(s => s.id === 'standard').text;

test('ringkas holds only what the user typed, formally', () => {
  assert.equal(ringkas('korek parit tanah 19.0m x 1.2m x 1.0'),
    'Kerja-kerja mengorek parit tanah berukuran 19.0 m (panjang) × 1.2 m (lebar) × 1.0 m (dalam).');
});

test('location and spoil clauses', () => {
  assert.equal(ringkas('korek parit 19x1.2x1 depan jalan, buang tanah lebih'),
    'Kerja-kerja mengorek parit berukuran 19.0 m (panjang) × 1.2 m (lebar) × 1.0 m (dalam) di hadapan jalan, termasuk mengalihkan tanah lebihan.');
});

test('"kat tanah lebih" is read as removing spoil, not as a location', () => {
  assert.equal(ringkas('kerja korek parit tanah ukur 19.0m x 1.2 m x 1.0 kat tanah lebih'),
    'Kerja-kerja mengorek parit tanah berukuran 19.0 m (panjang) × 1.2 m (lebar) × 1.0 m (dalam), termasuk mengalihkan tanah lebihan.');
});

test('standard adds suitable scope and "sedia ada"', () => {
  assert.equal(standard('korek parit tanah 19x1.2x1 depan jalan, buang tanah lebih'),
    'Kerja-kerja mengorek parit tanah berukuran 19.0 m (panjang) × 1.2 m (lebar) × 1.0 m (dalam) di hadapan jalan sedia ada, termasuk mengalihkan tanah lebihan, memperkemas (trimming) parit serta membersihkan kawasan tapak selepas kerja siap.');
});

test('switched-off additions disappear', () => {
  const s = standard('korek parit 19x1.2x1', { off: ['trim', 'bersih', 'tanah'] });
  assert.equal(s, 'Kerja-kerja mengorek parit berukuran 19.0 m (panjang) × 1.2 m (lebar) × 1.0 m (dalam).');
});

test('count, move-and-place and epoxy finish', () => {
  assert.equal(ringkas('angkat longkang batu 6 biji letak tepi kubur cat epoxy'),
    'Kerja-kerja mengangkat longkang batu sebanyak 6 unit dan meletakkannya di tepi kubur, termasuk kemasan cat epoksi.');
});

test('millimetres stay millimetres; suspicious "600m" is flagged', () => {
  const a = analyse('korek lubang telaga air 600mm x 600m x 1.5m 3 lubang');
  assert.equal(a.warnings.length, 1);
  assert.match(a.warnings[0], /600 m/);
  const b = analyse('tanam rumput 300mm x 600mm 200 keping');
  assert.deepEqual(b.dims.map(d => [d.value, d.unit]), [[300, 'mm'], [600, 'mm']]);
  assert.deepEqual(b.count, { n: 200, unit: 'keping' });
});

test('labelled dimensions', () => {
  const a = analyse('korek parit panjang 19m lebar 1.2 dalam 1');
  assert.deepEqual(a.dims.map(d => [d.label, d.value]), [['panjang', 19], ['lebar', 1.2], ['dalam', 1]]);
});

test('suggested unit and quantity', () => {
  assert.deepEqual(analyse('korek parit 19x1.2x1').measure, { unit: 'm³', qty: 22.8 });
  assert.deepEqual(analyse('tanam rumput 45m x 1.8m').measure, { unit: 'm²', qty: 81 });
  assert.deepEqual(analyse('korek lubang 600mm x 600mm x 1.5m 3 lubang').measure, { unit: 'No', qty: 3 });
  assert.deepEqual(analyse('pasang pagar').measure, { unit: 'SUM', qty: null });
});

test('unknown words are kept and listed; user dictionary replaces them', () => {
  const a = analyse('pasang grating longkang');
  assert.deepEqual(a.unknown, ['grating']);
  assert.match(ringkas('pasang grating longkang'), /grating/);
  assert.equal(ringkas('pasang grating longkang', { dictionary: { grating: 'jeriji besi' } }),
    'Kerja-kerja memasang jeriji besi longkang.');
});

test('empty input gives no suggestions', () => {
  assert.deepEqual(suggest('   '), []);
});
