// Kiraan BQ. Dikongsi oleh browser dan export Excel.
const has = v => v !== undefined && v !== null && v !== '';
// Tiada pembundaran; hanya buang hingar titik apung (0.1 × 3 = 0.30000000000000004).
export const exact = n => Math.round(n * 1e8) / 1e8;
export const isLump = item => item.unit === 'SUM';

export function buildRate(build = {}) {
  const { mat = 0, labour = 0, mc = 0, pct = 0 } = build;
  return exact((Number(mat) + Number(labour) + Number(mc)) * (1 + Number(pct) / 100));
}

export function rateOf(item) {
  return item.auto ? buildRate(item.build) : Number(item.rate) || 0;
}

export function amountOf(item) {
  const rate = rateOf(item);
  return exact(isLump(item) ? rate : (Number(item.qty) || 0) * rate);
}

export function subAmountOf(item) {
  if (!has(item.subRate)) return null;
  if (isLump(item)) return exact(Number(item.subRate));
  const qty = has(item.subQty) ? item.subQty : item.qty;
  return exact((Number(qty) || 0) * Number(item.subRate));
}

export function totals(items) {
  const t = { total: 0, sub: 0, compared: 0, ours: 0, theirs: 0, diff: 0, unpriced: 0 };
  for (const item of items) {
    const ours = amountOf(item), theirs = subAmountOf(item);
    t.total = exact(t.total + ours);
    if (theirs === null) continue;
    t.sub = exact(t.sub + theirs);
    if (ours > 0) {
      t.compared++;
      t.ours = exact(t.ours + ours);
      t.theirs = exact(t.theirs + theirs);
    } else t.unpriced++;
  }
  t.diff = exact(t.ours - t.theirs);
  return t;
}

// Baris tajuk element ('heading') dan nota bahagian ('note') tiada harga.
export const isItem = row => !row.type || row.type === 'item';

const letter = i => (i < 26 ? '' : letter(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));

// Huruf item bermula semula di bawah setiap element dan setiap page (To collection).
export function labels(rows) {
  let next = 0;
  return rows.map(row => {
    if ((row.type === 'heading' && row.numbered) || row.type === 'collection') next = 0;
    return isItem(row) ? letter(next++) : '';
  });
}

export function headingText(rows, index, lang = 'ms') {
  const row = rows[index];
  const title = ((lang === 'en' && row.textEn) || row.text).toUpperCase();
  if (!row.numbered) return title;
  const number = rows.slice(0, index + 1).filter(r => r.type === 'heading' && r.numbered).length;
  return `ELEMENT NO. ${number} - ${title}`;
}

// Susunan baris BQ ikut page. Baris 'collection' tutup page dengan jumlahnya;
// page seterusnya ulang tajuk element, dan page terakhir ditutup automatik.
// start/end = kedudukan dalam `lines`.
export function layout(items) {
  const lines = [], pages = [];
  if (!items.some(row => row.type === 'collection')) {
    return { lines: items.map((_, index) => ({ kind: 'row', index })), pages };
  }
  let start = 0, amount = 0, priced = false, element = null;
  const close = index => {
    const closer = { kind: 'closer', index, page: pages.length + 1, amount, start, end: lines.length };
    lines.push(closer);
    pages.push(closer);
    start = lines.length; amount = 0; priced = false;
  };
  items.forEach((row, index) => {
    if (row.type === 'collection') {
      if (priced) close(index);
      else lines.push({ kind: 'row', index }); // tiada item di atas: sekadar tajuk
      return;
    }
    const heading = row.type === 'heading' && row.numbered;
    if (lines.length === start && pages.length && element !== null && !heading) lines.push({ kind: 'repeat', index: element });
    if (heading) element = index;
    lines.push({ kind: 'row', index });
    if (isItem(row)) { priced = true; amount = exact(amount + amountOf(row)); }
  });
  if (priced && pages.length) close(null);
  return { lines, pages };
}
