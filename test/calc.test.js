import test from 'node:test';
import assert from 'node:assert/strict';
import { rateOf, amountOf, subAmountOf, totals } from '../calc.js';

const build = { mat: 15, labour: 0.6, mc: 9, pct: 20 };

test('rate comes from the build-up when auto, else the typed rate', () => {
  assert.equal(rateOf({ auto: true, rate: 30, build }), 29.52);
  assert.equal(rateOf({ auto: false, rate: 30, build }), 30);
});

test('amount is qty x rate, and lump sum is the typed figure', () => {
  assert.equal(amountOf({ unit: 'm³', qty: 22.8, rate: 40 }), 912);
  assert.equal(amountOf({ unit: 'SUM', qty: null, rate: 2900 }), 2900);
  assert.equal(amountOf({ unit: 'No', qty: null, rate: 90 }), 0);
});

test('subcontractor amount uses its own qty when given', () => {
  assert.equal(subAmountOf({ unit: 'm²', qty: 81, subQty: 200, subRate: 8 }), 1600);
  assert.equal(subAmountOf({ unit: 'm²', qty: 81, subRate: 10 }), 810);
  assert.equal(subAmountOf({ unit: 'm²', qty: 81 }), null);
});

test('comparison only counts items priced on both sides', () => {
  const t = totals([
    { unit: 'No', qty: 3, rate: 90, subRate: 50 },
    { unit: 'SUM', rate: 0, subRate: 2900 },
  ]);
  assert.deepEqual(t, { total: 270, sub: 3050, compared: 1, ours: 270, theirs: 150, diff: 120, unpriced: 1 });
});
