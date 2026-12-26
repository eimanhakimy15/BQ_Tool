import test from 'node:test';
import assert from 'node:assert/strict';
import { analyse, suggest } from '../describe.js';

const en = (t, id = 'ringkas', o = {}) => suggest(t, { ...o, lang: 'en' }).find(s => s.id === id).text;

test('trench with location and spoil', () => {
  assert.equal(en('korek parit tanah 19x1.2x1 depan jalan, buang tanah lebih'),
    'Excavation of earth drain measuring 19.0 m (length) × 1.2 m (width) × 1.0 m (depth) in front of the road, including removal of surplus soil.');
});

test('standard says "existing" and adds scope', () => {
  assert.equal(en('korek parit tanah 19x1.2x1 depan jalan', 'standard'),
    'Excavation of earth drain measuring 19.0 m (length) × 1.2 m (width) × 1.0 m (depth) in front of the existing road, including trimming of the drain, removal of surplus soil and site clearance upon completion of works.');
});

test('count, relocation and finish', () => {
  assert.equal(en('angkat longkang batu 6 biji letak tepi kubur cat epoxy'),
    'Lifting of stone drain (6 units) and placing beside the grave, including epoxy paint finish.');
});

test('posts and chain read as English', () => {
  assert.equal(en('bina pagar tiang keluli rantai plastik tepi kubur'),
    'Construction of fence with steel posts and plastic chain beside the grave.');
});

test('material and condition move in front of the noun', () => {
  assert.equal(en('ganti paip besi lama'), 'Replacement of old iron pipe.');
});

test('full version', () => {
  assert.equal(en('cat pagar', 'lengkap'),
    'Supply of labour and equipment for painting of fence, including surface cleaning before painting and site clearance upon completion of works, all to completion.');
});

test('untranslated words are kept, listed, and can be taught', () => {
  assert.deepEqual(analyse('pasang grating longkang').unknownEn, ['grating']);
  assert.match(en('pasang grating longkang'), /grating/);
  assert.equal(en('pasang grating longkang', 'ringkas', { dictionaryEn: { grating: 'steel grating' } }),
    'Installation of steel grating drain.');
});

test('Malay output is unchanged by default', () => {
  assert.equal(suggest('cat pagar')[0].text, 'Kerja-kerja mengecat pagar.');
});
