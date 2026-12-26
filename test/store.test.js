import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../store.js';

const fake = () => {
  const map = new Map();
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
};

test('projects are saved, listed and reopened', () => {
  const store = createStore(fake());
  store.save(' Telaga Contoh ', { title: 'T', items: [] });
  assert.deepEqual(store.list(), ['Telaga Contoh']);
  assert.equal(store.load('Telaga Contoh').title, 'T');
  assert.equal(store.load('tiada'), null);
});

test('names like __proto__ are ordinary names', () => {
  const store = createStore(fake());
  store.save('__proto__', { title: 'P', items: [] });
  assert.deepEqual(store.list(), ['__proto__']);
  assert.equal(store.load('toString'), null);
});

test('library starts empty and persists', () => {
  const store = createStore(fake());
  assert.deepEqual(store.library(), { items: [], dictionary: {} });
  store.saveLibrary({ items: [{ desc: 'x' }], dictionary: { a: 'b' } });
  assert.deepEqual(store.library().dictionary, { a: 'b' });
});

test('a backup restores into an empty browser and keeps what is already there', () => {
  const a = createStore(fake());
  a.save('satu', { items: [] });
  a.saveLibrary({ items: [{ desc: 'x' }], dictionary: { a: 'b' } });
  const b = createStore(fake());
  b.save('dua', { items: [] });
  b.saveLibrary({ items: [{ desc: 'y' }, { desc: 'x' }], dictionary: {} });
  assert.equal(b.restore(a.backup()), 1);
  assert.deepEqual(b.list(), ['dua', 'satu']);
  assert.deepEqual(b.library().items.map(i => i.desc), ['y', 'x']);
  assert.deepEqual(b.library().dictionary, { a: 'b' });
});

test('a file that is not a backup is refused', () => {
  const store = createStore(fake());
  assert.throws(() => store.restore('{"hello":1}'), /bukan fail backup/);
  assert.throws(() => store.restore('rosak'), /bukan fail backup/);
});

test('English words travel with the backup', () => {
  const a = createStore(fake());
  a.saveLibrary({ items: [], dictionary: {}, dictionaryEn: { grating: 'grating' } });
  const b = createStore(fake());
  b.restore(a.backup());
  assert.deepEqual(b.library().dictionaryEn, { grating: 'grating' });
});
