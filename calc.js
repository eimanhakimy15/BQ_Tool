// Kiraan BQ. Dikongsi oleh browser dan export Excel.
const has = v => v !== undefined && v !== null && v !== '';
export const round2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
export const isLump = item => item.unit === 'SUM';

export function buildRate(build = {}) {
  const { mat = 0, labour = 0, mc = 0, pct = 0 } = build;
  return round2((Number(mat) + Number(labour) + Number(mc)) * (1 + Number(pct) / 100));
}

export function rateOf(item) {
  return item.auto ? buildRate(item.build) : Number(item.rate) || 0;
}

export function amountOf(item) {
  const rate = rateOf(item);
  return round2(isLump(item) ? rate : (Number(item.qty) || 0) * rate);
}

export function subAmountOf(item) {
  if (!has(item.subRate)) return null;
  if (isLump(item)) return round2(Number(item.subRate));
  const qty = has(item.subQty) ? item.subQty : item.qty;
  return round2((Number(qty) || 0) * Number(item.subRate));
}

export function totals(items) {
  const t = { total: 0, sub: 0, compared: 0, ours: 0, theirs: 0, diff: 0, unpriced: 0 };
  for (const item of items) {
    const ours = amountOf(item), theirs = subAmountOf(item);
    t.total = round2(t.total + ours);
    if (theirs === null) continue;
    t.sub = round2(t.sub + theirs);
    if (ours > 0) {
      t.compared++;
      t.ours = round2(t.ours + ours);
      t.theirs = round2(t.theirs + theirs);
    } else t.unpriced++;
  }
  t.diff = round2(t.ours - t.theirs);
  return t;
}
