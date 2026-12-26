// Baca BQ daripada workbook ExcelJS: fail buatan tangan atau export BQ Tool sendiri.
import { amountOf, round2, isItem } from './calc.js';

const UNITS = { M3: 'm³', 'M³': 'm³', M2: 'm²', 'M²': 'm²', M: 'm', NO: 'No', NOS: 'No', UNIT: 'unit', KG: 'kg', KEPING: 'keping', PCS: 'keping', SUM: 'SUM', LS: 'SUM', 'L.S': 'SUM' };
const HEADERS = { desc: /^(DESCRIPTION|PENERANGAN|KETERANGAN)$/, unit: /^UNIT$/, qty: /^(QTY|KUANTITI|QUANTITY)/, rate: /^(RATE|KADAR)/, amount: /^(AMOUNT|JUMLAH|AMAUN)/ };

const value = cell => {
  const v = cell.value;
  if (v && typeof v === 'object') {
    if (v.richText) return v.richText.map(part => part.text).join('');
    if ('formula' in v || 'sharedFormula' in v) return v.result ?? null;
    return v.text ?? null;
  }
  return v;
};
const text = cell => String(value(cell) ?? '').replace(/[^\S\n]+/g, ' ').trim();
// Buang ekor pecahan daripada kiraan Excel (10.559999999999999 → 10.56).
const tidy = n => (n === null ? null : Math.round(n * 1e6) / 1e6);
const number = cell => {
  const v = value(cell);
  if (v === null || v === undefined || v === '') return null;
  const n = Number(typeof v === 'string' ? v.replace(/,/g, '') : v);
  return Number.isFinite(n) ? tidy(n) : null;
};
// Sel gabungan ulang nilai sel utama; baca sekali sahaja.
const spill = cell => cell.isMerged && cell.master.address !== cell.address;

function findHeader(ws) {
  for (let r = 1; r <= Math.min(ws.rowCount, 30); r++) {
    const at = {};
    ws.getRow(r).eachCell((cell, c) => {
      const label = text(cell).toUpperCase();
      for (const [key, pattern] of Object.entries(HEADERS)) if (!at[key] && pattern.test(label)) at[key] = c;
    });
    if (at.desc && at.qty) return { row: r, at };
  }
  return null;
}

function meta(ws, headerRow) {
  const above = [];
  for (let r = 1; r < headerRow; r++) {
    const cell = ws.getRow(r).getCell(1);
    if (text(cell)) above.push(text(cell));
  }
  const info = above.find(line => /(Client|Tarikh|Date):/.test(line));
  if (info) {
    const rest = above.filter(line => line !== info);
    return {
      company: rest[0] ?? '', title: rest[1] ?? '',
      client: info.match(/Client:\s*(.*?)(?=\s*(?:Tarikh|Date):|$)/)?.[1].trim() ?? '',
      date: info.match(/(?:Tarikh|Date):\s*(\d{4}-\d{2}-\d{2})/)?.[1] ?? '',
      english: /Date:/.test(info),
    };
  }
  const tagged = above.find(line => /^TAJUK\s*:/i.test(line));
  return tagged
    ? { title: tagged.replace(/^TAJUK\s*:\s*/i, ''), company: above.find(line => line !== tagged) ?? '' }
    : { title: above[0] ?? '' };
}

function readSheet(ws, costs) {
  const header = findHeader(ws);
  if (!header) return null;
  const { at } = header;
  const { english = false, ...info } = meta(ws, header.row);
  let en = english;
  const items = [], elements = new Map(), seen = new Set();
  let summary = false, mismatched = 0, fileTotal = 0;
  const hasItems = () => items.some(isItem);
  // Dua penanda berturut-turut bermaksud page kosong; simpan satu sahaja.
  const closePage = () => { if (items.at(-1)?.type !== 'collection') items.push({ type: 'collection', text: 'TO COLLECTION', textEn: '' }); };
  const words = s => (en ? { text: s, textEn: s } : { text: s, textEn: '' });

  for (let r = header.row + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const cell = row.getCell(at.desc);
    const desc = spill(cell) ? '' : text(cell);
    if (!desc) continue;
    const upper = desc.toUpperCase();
    const unit = at.unit ? text(row.getCell(at.unit)).toUpperCase().replace(/\.$/, '') : '';
    const qty = number(row.getCell(at.qty));
    const rate = at.rate ? number(row.getCell(at.rate)) : null;
    const amount = at.amount ? number(row.getCell(at.amount)) : null;

    if (/^PAGE \d+$/.test(upper)) { summary = true; continue; }
    if (/^(RUMUSAN|SUMMARY)$/.test(upper)) { if (upper === 'SUMMARY') en = true; summary = true; continue; }
    if (/^(TOTAL|JUMLAH)\b/.test(upper) && !unit) { if (upper.startsWith('TOTAL (')) en = true; continue; }
    if (/^TO COLLECTION\s*\/\s*PAGE/.test(upper)) { closePage(); continue; }
    if (/^(TO COLLECTION|PENGUMPULAN)$/.test(upper)) {
      if (!summary && !hasItems()) items.push({ type: 'collection', text: desc, textEn: '' });
      continue;
    }

    const element = desc.match(/^ELEMENT?\s*NO\.?\s*(\d+)\s*[-–:]?\s*(.+)$/i);
    if (element) {
      const [, no, title] = element;
      // Tajuk yang diulang di page baru tak perlu disimpan; tool ulang sendiri.
      if (!elements.has(no)) {
        elements.set(no, title.toUpperCase());
        items.push({ type: 'heading', ...words(title), numbered: true });
      } else if (elements.get(no) !== title.toUpperCase() && !seen.has(upper) && !summary) {
        seen.add(upper);
        items.push({ type: 'heading', ...words(desc), numbered: false });
      }
      continue;
    }

    if (!unit && qty === null && amount === null) {
      const font = cell.font ?? cell.value?.richText?.[0]?.font ?? {};
      items.push(font.italic ? { type: 'note', ...words(desc) } : { type: 'heading', ...words(desc), numbered: false });
      continue;
    }

    // Harga bulat tanpa qty × rate dikira sebagai lump sum.
    const lump = (UNITS[unit] ?? unit) === 'SUM' || (qty === null && rate === null && amount !== null);
    const item = {
      raw: '', desc, descEn: en ? desc : '',
      unit: lump ? 'SUM' : UNITS[unit] ?? (unit.toLowerCase() || 'No'),
      qty: lump ? null : qty,
      rate: (lump ? amount ?? rate : rate) ?? 0,
      auto: false, build: { mat: 0, labour: 0, mc: 0, pct: 20 }, subQty: null, subRate: null,
    };
    if (costs) readCost(item, costs.getRow(r - 4), row.getCell(lump ? at.amount : at.rate ?? at.amount));
    if (amount !== null) {
      fileTotal = round2(fileTotal + amount);
      if (Math.abs(amountOf(item) - amount) > 0.011) mismatched++;
    }
    items.push(item);
  }

  const count = items.filter(isItem).length;
  if (!count) return null;
  const project = { ...info, items, ...(en ? { lang: 'en' } : {}) };
  for (const key of Object.keys(project)) if (project[key] === '') delete project[key];
  const total = round2(items.reduce((sum, item) => sum + (isItem(item) ? amountOf(item) : 0), 0));
  return { name: ws.name, project, count, total, fileTotal, mismatched };
}

// Sheet 'Kos Dalaman' export penuh: baris BQ ke-r ada di baris r - 4.
function readCost(item, row, priceCell) {
  const [mat, labour, mc, pct] = [3, 4, 5, 6].map(c => number(row.getCell(c)));
  if (pct !== null) item.build = { mat: mat ?? 0, labour: labour ?? 0, mc: mc ?? 0, pct };
  item.auto = String(priceCell.value?.formula ?? '').includes('Kos Dalaman');
  const subRate = number(row.getCell(9));
  if (item.unit === 'SUM') item.subRate = number(row.getCell(10));
  else if (subRate !== null) { item.subQty = number(row.getCell(8)); item.subRate = subRate; }
}

// Pulangkan satu entri bagi setiap sheet yang ada item.
export function readWorkbook(wb) {
  const costs = wb.getWorksheet('Kos Dalaman');
  return wb.worksheets
    .filter(ws => ws !== costs)
    .map(ws => readSheet(ws, ws.name === 'BQ' ? costs : null))
    .filter(Boolean);
}
