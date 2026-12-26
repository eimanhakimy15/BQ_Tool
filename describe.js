// Enjin description tanpa AI: kenal ukuran, kuantiti, lokasi dan kata kunci
// daripada ayat ringkas, kemudian susun semula sebagai ayat BQ yang formal.
import { composeEnglish, translate, translatePlace } from './english.js';

const VERBS = [
  ['bekal(?:kan)? (?:dan )?pasang', 'membekal dan memasang'],
  ['mengorek|menggorek|gorek|korek|gali|menggali', 'mengorek'],
  ['menanam|tanam', 'menanam'],
  ['mengangkat|angkat', 'mengangkat'],
  ['mengalihkan|alihkan|alih|pindah(?:kan)?', 'mengalihkan'],
  ['membuang|buang', 'membuang'],
  ['membina|bina|buat', 'membina'],
  ['memasang|pasang', 'memasang'],
  ['mengecat|cat', 'mengecat'],
  ['membaiki|baiki|repair', 'membaiki'],
  ['menggantikan|gantikan|ganti|tukar', 'menggantikan'],
  ['membersihkan|bersihkan|cuci', 'membersihkan'],
  ['memotong|potong|tebas', 'memotong'],
  ['meroboh(?:kan)?|roboh(?:kan)?', 'merobohkan'],
  ['memecahkan|pecah(?:kan)?', 'memecahkan'],
  ['menurap|turap', 'menurap'],
  ['menambak|tambak', 'menambak'],
  ['meratakan|ratakan', 'meratakan'],
  ['membekal(?:kan)?|bekal(?:kan)?|supply', 'membekal'],
];

// Ejaan pasar/singkatan yang sentiasa dibaiki.
const SPELLING = {
  epoxy: 'epoksi', cement: 'simen', pipe: 'paip', lobang: 'lubang', dgn: 'dengan', utk: 'untuk',
  yg: 'yang', dlm: 'dalam', jln: 'jalan', rmh: 'rumah', bsi: 'besi', sblh: 'sebelah', dpn: 'depan', dkt: 'dekat',
};

const VOCAB = new Set(('parit tanah longkang batu tepi kubur lubang telaga air rumput pagar tiang keluli besi rantai plastik '
  + 'jalan sedia ada rumah dinding lantai bumbung pintu tingkap paip simen konkrit pasir kayu kawasan cerun bersaiz turfing '
  + 'spot culvert sampah pokok dahan semak kolam tangki tandas bilik dapur atap siling jubin cat epoksi wayar lampu papan tanda '
  + 'penghadang pembatas sempadan benteng tangga lorong tar premix berongga kaki tinggi dalam lebar panjang semua lama baru yang '
  + 'untuk dengan dan di ke dari pada atas bawah sekitar tapak utama belakang hadapan sebelah besar kecil satu dua rosak kotor '
  + 'pecah tersumbat kerb bata blok ubin aspal gril pam motor suis soket sinki secara keadaan mencerun lebih lebihan').split(' '));

// Kerja sampingan yang disebut user.
const EXTRAS = [
  ['tanah', /\b(?:(?:buang|angkat|alihkan|alih|kat|bawa keluar)\s+)?(?:semua\s+)?tanah\s+(?:yang\s+)?(?:lebihan|lebih|baki)\b/, 'mengalihkan tanah lebihan', 'removal of surplus soil'],
  ['kambus', /\b(?:mengambus|kambus|ambus|timbus)(?:\s+(?:semula|balik))?(?:\s+tanah)?\b/, 'mengambus semula tanah', 'backfilling of soil'],
  ['trim', /\b(?:trimming|trim|memperkemaskan|memperkemas|kemaskan)\b/, 'memperkemas (trimming)', 'trimming'],
  ['epoksi', /\b(?:kemasan\s+)?(?:cat\s+epoksi|epoksi(?:\s+cat)?)\b/, 'kemasan cat epoksi', 'epoxy paint finish'],
  ['padat', /\b(?:memadatkan|memadat|padatkan|padat)(?:\s+tanah)?\b/, 'memadatkan tanah', 'compaction of soil'],
  ['bersih', /\b(?:membersihkan|bersihkan|cuci|bersih)\s+(?:kawasan\s+)?(?:tapak|tempat)\b/, 'membersihkan kawasan tapak selepas kerja siap', 'site clearance upon completion of works'],
  ['konkrit', /(?:,|\bdan\b|\bsekali\b|\bkerja\b)\s*(?:kerja\s+)?konkrit\b/, 'kerja konkrit', 'concrete works'],
  ['cat', /(?:,|\bdan\b|\bsekali\b|\bkerja\b)\s*(?:kerja\s+)?(?:mengecat|cat)\b/, 'kerja mengecat', 'painting works'],
];

const UNIT = '(mm|cm|meter|kaki|ft|m)';
const NUM = '(\\d+(?:\\.\\d+)?)';
const END = '(?![a-z0-9²³])';
const DIM = `${NUM}\\s*(?:${UNIT}${END})?`;
const CHAIN = new RegExp(`${DIM}\\s*(?:x|×|\\*)\\s*${DIM}(?:\\s*(?:x|×|\\*)\\s*${DIM})?`);
const LABEL = '(panjang|lebar|kedalaman|sedalam|dalam|setinggi|tinggi|tebal)';
const LABELLED = new RegExp(`\\b${LABEL}\\s*:?\\s*${DIM}`, 'g');
const SINGLE = new RegExp(`${NUM}\\s*${UNIT}${END}`, 'g');
const COUNT = /\b(\d+)\s*(biji|bji|nos|no|unit|keping|kpg|lubang|buah|bh|batang|btg|pokok)\b/;
const COUNT_UNIT = { keping: 'keping', kpg: 'keping', lubang: 'lubang', batang: 'batang', btg: 'batang', pokok: 'pokok' };
const LOCATION = /\b(?:di|kat|dekat|depan|belakang|tepi|sebelah|berhadapan|kawasan)\b.*$/;

const unitName = u => (u === 'meter' ? 'm' : u === 'ft' ? 'kaki' : u);
const labelName = l => (l === 'sedalam' || l === 'kedalaman' ? 'dalam' : l === 'setinggi' ? 'tinggi' : l);
const inMetres = d => d.value * ({ mm: 0.001, cm: 0.01, kaki: 0.3048 }[d.unit] ?? 1);
const tidy = s => s.replace(/\(\s*(?:dalam|panjang|lebar|tinggi)?\s*\)/g, ' ').replace(/\s+/g, ' ').trim();
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function takeDims(text) {
  const dims = [];
  const chain = text.match(CHAIN);
  if (chain) {
    const pairs = [[chain[1], chain[2]], [chain[3], chain[4]], [chain[5], chain[6]]].filter(p => p[0]);
    pairs.forEach(([value, unit], i) => {
      const inherited = unit ?? pairs.slice(i + 1).find(p => p[1])?.[1] ?? pairs.slice(0, i).reverse().find(p => p[1])?.[1] ?? 'm';
      dims.push({ value: Number(value), unit: unitName(inherited), label: null });
    });
    text = text.replace(CHAIN, ' ');
  } else {
    text = text.replace(LABELLED, (_, label, value, unit) => {
      dims.push({ value: Number(value), unit: unitName(unit ?? 'm'), label: labelName(label) });
      return ' ';
    });
    if (!dims.length) {
      text = text.replace(SINGLE, (match, value, unit, offset, whole) => {
        const before = whole.slice(0, offset).match(new RegExp(`${LABEL}\\s*$`))?.[1];
        dims.push({ value: Number(value), unit: unitName(unit), label: before ? labelName(before) : null });
        return ' ';
      });
    }
  }
  return { dims, text };
}

function takeVerb(clause) {
  for (const [pattern, formal] of VERBS) {
    const re = new RegExp(`^(?:${pattern})\\b`);
    if (re.test(clause)) return { verb: formal, rest: clause.replace(re, '').trim() };
  }
  return { verb: null, rest: clause };
}

function formalLocation(raw) {
  return raw
    .replace(/^(?:di|kat|dekat)\s+(?=(?:depan|hadapan|belakang|tepi|sebelah|kawasan)\b)/, 'di ')
    .replace(/^(?:kat|dekat)\b/, 'di')
    .replace(/^di depan\b/, 'di hadapan')
    .replace(/^depan\b/, 'di hadapan')
    .replace(/^(?=(?:belakang|tepi|sebelah|kawasan)\b)/, 'di ');
}

function measureOf(dims, count) {
  if (count) return { unit: 'No', qty: count.n };
  if (!dims.length) return { unit: 'SUM', qty: null };
  const qty = Math.round(dims.reduce((p, d) => p * inMetres(d), 1) * 1000) / 1000;
  return { unit: ['m', 'm²', 'm³'][dims.length - 1], qty };
}

function additionsFor(verb, object, typed) {
  const list = [];
  const add = (key, phrase, en) => list.push({ key, phrase, en });
  if (verb === 'mengorek') {
    const what = /parit/.test(object) ? 'parit' : /lubang|telaga/.test(object) ? 'lubang' : 'kawasan korekan';
    const whatEn = { parit: 'drain', lubang: 'pit' }[what] ?? 'excavated area';
    add('trim', `memperkemas (trimming) ${what}`, `trimming of the ${whatEn}`);
    add('tanah', 'mengalihkan tanah lebihan', 'removal of surplus soil');
  } else if (/rumput/.test(object)) {
    add('tapaksedia', 'menyediakan permukaan tanah', 'ground surface preparation');
    add('siram', 'menyiram rumput', 'watering of the grass');
  } else if (verb === 'mengecat') {
    add('sedia', 'membersihkan permukaan sebelum mengecat', 'surface cleaning before painting');
  } else if (/pagar|tiang|pembatas/.test(object)) {
    if (!typed.includes('konkrit')) add('asas', 'menanam tiang dengan asas konkrit', 'setting posts in concrete footings');
    add('kemas', 'memasang dengan kemas', 'neat installation');
  }
  add('bersih', 'membersihkan kawasan tapak selepas kerja siap', 'site clearance upon completion of works');
  return list.filter(a => !typed.includes(a.key));
}

export function analyse(input, { dictionary = {}, dictionaryEn = {} } = {}) {
  let text = ` ${String(input ?? '').toLowerCase()} `;
  const spelling = { ...SPELLING, ...dictionary };
  for (const [from, to] of Object.entries(spelling)) {
    if (from.trim()) text = text.replace(new RegExp(`(?<![a-z])${escape(from.toLowerCase())}(?![a-z])`, 'g'), to);
  }
  text = text.replace(/\b(?:nak|tolong|buat kerja|kerja[- ]kerja|lah|la|je|ja)\b/g, ' ').replace(/^\s*kerja\b/, ' ');
  text = text.replace(/\s+/g, ' ').trim();

  const taken = takeDims(text);
  const dims = taken.dims;
  text = taken.text;

  let count = null;
  const counted = text.match(COUNT);
  if (counted) {
    count = { n: Number(counted[1]), unit: COUNT_UNIT[counted[2]] ?? 'unit' };
    text = text.replace(COUNT, ' ');
  }
  text = text.replace(/\b(?:berukuran|ukuran|ukur|saiz|bersaiz|sedalam|sebanyak)\b/g, ' ').replace(/\s+/g, ' ').trim();

  const lead = takeVerb(text);
  text = lead.rest;

  const extras = [];
  for (const [key, re, phrase, en] of EXTRAS) {
    if (re.test(text)) {
      extras.push({ key, phrase, en, at: text.search(re) });
      text = text.replace(re, ' , ');
    }
  }
  extras.sort((a, b) => a.at - b.at);

  const clauses = tidy(text.replace(/\bkerja\b/g, ' '))
    .split(/[,;\n]|\.(?!\d)|\bdan\b|\bserta\b|\blepas ?tu\b|\bkemudian\b|\btermasuk\b|\bsekali\b|(?=\bletak)/)
    .map(c => c.trim()).filter(Boolean);

  let object = '', location = '', placed = '';
  const more = [];
  clauses.forEach(clause => {
    const put = clause.match(/^(?:letak(?:kan)?|taruh|susun)\b\s*(?:di\s+|ke\s+)?(.*)$/);
    if (put) {
      const where = put[1].trim();
      placed = where ? `meletakkannya ${formalLocation(/^(?:di|kat|dekat|depan)\b/.test(where) ? where : `di ${where}`)}` : 'meletakkannya';
      return;
    }
    const { verb, rest } = takeVerb(clause);
    const loc = rest.match(LOCATION);
    const thing = (loc ? rest.slice(0, loc.index) : rest).trim();
    if (loc) location = `${location} ${formalLocation(loc[0].trim())}`.trim();
    if (verb) more.push({ key: verb, phrase: `${verb} ${thing}`.trim(), verb, thing });
    else if (thing) object = object ? `${object} dan ${thing}` : thing;
  });

  const typed = [...more, ...extras];
  const verb = lead.verb;
  const warnings = dims
    .filter(d => d.unit === 'm' && d.value >= 100 && dims.some(o => o !== d && inMetres(o) < 10))
    .map(d => `${d.value} m nampak terlalu besar. Maksud awak ${d.value} mm?`);

  const known = new Set([...VOCAB, ...Object.values(spelling).flatMap(v => String(v).toLowerCase().split(' '))]);
  const unknown = [...new Set(object.split(/[^a-z-]+/).filter(w => w.length > 1 && !known.has(w)))];

  const where = placed.replace(/^meletakkannya\s*/, '');
  const unknownEn = [...new Set([
    ...[object, ...more.map(m => m.thing)].flatMap(t => translate(t, dictionaryEn).unknown),
    ...[location, where].filter(Boolean).flatMap(t => translatePlace(t, dictionaryEn).unknown),
  ])];

  return {
    verb, object, dims, count, location, placed, unknown, unknownEn, warnings,
    extras: typed.map(({ at, ...entry }) => entry),
    additions: additionsFor(verb, object, typed.map(e => e.key)),
    measure: measureOf(dims, count),
    empty: !(verb || object || dims.length || typed.length),
  };
}

const metres = v => (Number.isInteger(v) ? v.toFixed(1) : String(v));

export function dimensionLabels({ dims, verb }) {
  const third = verb === 'mengorek' ? 'dalam' : 'tinggi';
  return dims.map((d, i) => ({
    ...d,
    label: d.label ?? ['panjang', 'lebar', third][i],
    text: `${d.unit === 'm' ? metres(d.value) : d.value} ${d.unit}`,
  }));
}

const join = (list, last) => (list.length < 2 ? list.join('')
  : list.length === 2 ? list.join(' dan ')
  : `${list.slice(0, -1).join(', ')} ${last} ${list.at(-1)}`);

export function compose(a, { additions = [], existing = false, full = false } = {}) {
  const parts = [full ? 'Menyediakan tenaga kerja dan peralatan untuk kerja-kerja' : 'Kerja-kerja'];
  if (a.verb) parts.push(a.verb);
  if (a.object) parts.push(a.object);
  if (a.dims.length) parts.push(`berukuran ${dimensionLabels(a).map(d => `${d.text} (${d.label})`).join(' × ')}`);
  if (a.count) parts.push(`sebanyak ${a.count.n} ${a.count.unit}`);
  if (a.location) {
    const old = existing && /\b(?:jalan|longkang|bangunan|pagar)$/.test(a.location);
    parts.push(old ? `${a.location} sedia ada` : a.location);
  }
  if (a.placed) parts.push(`dan ${a.placed}`);
  let text = parts.join(' ');
  const scope = [...a.extras, ...additions].map(e => e.phrase);
  if (scope.length) text += `, termasuk ${join(scope, 'serta')}`;
  if (full) text += `${scope.length ? ',' : ''} hingga siap dengan sempurna`;
  return `${text}.`;
}

export function suggest(input, { dictionary, dictionaryEn, off = [], lang = 'ms' } = {}) {
  const a = analyse(input, { dictionary, dictionaryEn });
  if (a.empty) return [];
  const additions = a.additions.filter(x => !off.includes(x.key));
  const write = options => (lang === 'en'
    ? composeEnglish(a, dimensionLabels(a), { ...options, dictionary: dictionaryEn })
    : compose(a, options));
  return [
    { id: 'ringkas', label: 'Ringkas', hint: 'Hanya apa yang awak taip', text: write({}) },
    { id: 'standard', label: 'Standard', hint: 'Dengan skop tambahan yang ditanda', text: write({ additions, existing: true }) },
    { id: 'lengkap', label: 'Lengkap', hint: 'Termasuk tenaga kerja dan peralatan', text: write({ additions, existing: true, full: true }) },
  ];
}
