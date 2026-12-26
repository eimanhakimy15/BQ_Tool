// Susun ayat BQ dalam English daripada hasil analisis ayat Melayu.
// Terjemahan ikut kamus: perkataan yang tiada kekal dan dilaporkan.

const VERB_EN = {
  mengorek: 'Excavation of', menanam: 'Planting of', mengangkat: 'Lifting of', mengalihkan: 'Relocation of',
  membuang: 'Disposal of', membina: 'Construction of', memasang: 'Installation of',
  'membekal dan memasang': 'Supply and installation of', mengecat: 'Painting of', membaiki: 'Repair of',
  menggantikan: 'Replacement of', membersihkan: 'Cleaning of', memotong: 'Cutting of', merobohkan: 'Demolition of',
  memecahkan: 'Breaking up of', menurap: 'Paving of', menambak: 'Backfilling of', meratakan: 'Levelling of', membekal: 'Supply of',
};

// Frasa didahulukan yang paling panjang.
const PHRASES = {
  'lubang telaga air': 'water sump pit', 'telaga air': 'water sump pit', 'parit tanah': 'earth drain',
  'longkang batu': 'stone drain', 'tiang keluli berongga rantai plastik': 'with hollow steel posts and plastic chain',
  'tiang keluli rantai plastik': 'with steel posts and plastic chain', 'tiang keluli berongga': 'hollow steel post',
  'tiang keluli': 'steel post', 'rantai plastik': 'plastic chain', 'spot turfing': 'spot turfing', 'pipe culvert': 'pipe culvert',
  'sedia ada': 'existing', 'kaki tinggi': 'feet high', 'papan tanda': 'signboard',
};

const WORDS = {
  parit: 'drain', tanah: 'soil', longkang: 'drain', batu: 'stone', tepi: 'edge of', kubur: 'grave', lubang: 'hole',
  telaga: 'well', air: 'water', rumput: 'grass', pagar: 'fence', tiang: 'post', jalan: 'road', rumah: 'house', dinding: 'wall',
  lantai: 'floor', bumbung: 'roof', pintu: 'door', tingkap: 'window', paip: 'pipe', pasir: 'sand', kawasan: 'area', cerun: 'slope',
  culvert: 'culvert', sampah: 'rubbish', pokok: 'tree', dahan: 'branch', semak: 'bushes', kolam: 'pond', tangki: 'tank',
  tandas: 'toilet', bilik: 'room', dapur: 'kitchen', atap: 'roofing', siling: 'ceiling', jubin: 'tile', cat: 'paint', wayar: 'wiring',
  lampu: 'light', penghadang: 'barrier', pembatas: 'barrier', sempadan: 'boundary', benteng: 'embankment', tangga: 'staircase',
  lorong: 'alley', gril: 'grille', pam: 'pump', motor: 'motor', suis: 'switch', soket: 'socket', sinki: 'sink', kerb: 'kerb',
  bata: 'brick', blok: 'block', tapak: 'site', turfing: 'turfing', spot: 'spot', tar: 'tar', premix: 'premix', aspal: 'asphalt',
  dan: 'and', dengan: 'with', untuk: 'for', di: 'at', ke: 'to', dari: 'from', semua: 'all', atas: 'top', bawah: 'bottom',
  sekitar: 'surrounding', depan: 'front', hadapan: 'front', belakang: 'rear', sebelah: 'side', secara: 'by', dalam: 'inside',
  satu: 'one', dua: 'two',
};

// Sifat dan bahan: dalam Melayu di belakang kata nama, dalam English di depan.
const MODIFIERS = {
  besi: 'iron', kayu: 'timber', simen: 'cement', konkrit: 'concrete', keluli: 'steel', plastik: 'plastic', lama: 'old',
  baru: 'new', rosak: 'damaged', kotor: 'dirty', tersumbat: 'blocked', pecah: 'broken', utama: 'main', besar: 'large',
  kecil: 'small', berongga: 'hollow', mencerun: 'sloping', epoksi: 'epoxy',
};

export function translate(text, dictionary = {}) {
  const phrases = { ...PHRASES, ...dictionary };
  const longest = Math.max(...Object.keys(phrases).map(k => k.split(' ').length));
  const words = String(text).split(/\s+/).filter(Boolean);
  const out = [], unknown = [];
  let noun = -1; // kedudukan kata nama terakhir, untuk letak sifat di depannya
  for (let i = 0; i < words.length;) {
    let n = Math.min(longest, words.length - i);
    while (n > 0 && !Object.hasOwn(phrases, words.slice(i, i + n).join(' '))) n--;
    if (n) {
      noun = out.push(phrases[words.slice(i, i + n).join(' ')]) - 1;
      i += n;
      continue;
    }
    const word = words[i++];
    if (Object.hasOwn(MODIFIERS, word)) {
      if (noun >= 0) out.splice(noun, 0, MODIFIERS[word]);
      else out.push(MODIFIERS[word]);
    } else if (Object.hasOwn(WORDS, word)) {
      const at = out.push(WORDS[word]) - 1;
      noun = /^(?:dan|dengan|untuk|di|ke|dari|secara)$/.test(word) ? -1 : at;
    } else {
      if (/^[a-z-]{2,}$/.test(word)) unknown.push(word);
      noun = out.push(word) - 1;
    }
  }
  return { text: out.join(' '), unknown };
}

const PLACES = [
  [/^di hadapan /, 'in front of the '], [/^di tepi /, 'beside the '], [/^di belakang /, 'behind the '],
  [/^di sebelah /, 'next to the '], [/^di kawasan /, 'in the area of the '], [/^berhadapan /, 'facing the '], [/^di /, 'at the '],
];

export function translatePlace(place, dictionary, existing = false) {
  const [pattern, lead] = PLACES.find(([p]) => p.test(place)) ?? [/^/, ''];
  let rest = place.replace(pattern, '');
  const old = /\bsedia ada$/.test(rest) || (existing && /\b(?:jalan|longkang|bangunan|pagar)$/.test(rest));
  rest = rest.replace(/\s*\bsedia ada$/, '');
  const t = translate(rest, dictionary);
  return { text: `${lead}${old ? 'existing ' : ''}${t.text}`.trim(), unknown: t.unknown };
}

const LABEL_EN = { panjang: 'length', lebar: 'width', dalam: 'depth', tinggi: 'height', tebal: 'thickness' };
const UNIT_EN = { kaki: 'ft' };
const COUNT_EN = { unit: ['unit', 'units'], keping: ['piece', 'pieces'], lubang: ['hole', 'holes'], batang: ['length', 'lengths'], pokok: ['tree', 'trees'] };

const join = list => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);
const lower = s => s.charAt(0).toLowerCase() + s.slice(1);
const upper = s => s.charAt(0).toUpperCase() + s.slice(1);

export function composeEnglish(a, labelled, { additions = [], existing = false, full = false, dictionary = {} } = {}) {
  const object = translate(a.object, dictionary).text;
  const parts = [a.verb ? `${VERB_EN[a.verb]} ${object}`.trim() : upper(object)];
  if (labelled.length) {
    parts.push(`measuring ${labelled.map(d => `${d.text.replace(/ (\S+)$/, (_, u) => ` ${UNIT_EN[u] ?? u}`)} (${LABEL_EN[d.label] ?? d.label})`).join(' × ')}`);
  }
  if (a.count) parts.push(`(${a.count.n} ${(COUNT_EN[a.count.unit] ?? COUNT_EN.unit)[a.count.n === 1 ? 0 : 1]})`);
  if (a.location) parts.push(translatePlace(a.location, dictionary, existing).text);
  if (a.placed) {
    const where = a.placed.replace(/^meletakkannya\s*/, '');
    parts.push(`and placing ${where ? translatePlace(where, dictionary).text : 'it in position'}`);
  }
  let text = parts.filter(Boolean).join(' ');
  if (full) text = `Supply of labour and equipment for ${lower(text)}`;
  const scope = [...a.extras, ...additions].map(e => e.en ?? `${lower(VERB_EN[e.verb])} ${translate(e.thing, dictionary).text}`.trim());
  if (scope.length) text += `, including ${join(scope)}`;
  if (full) text += `${scope.length ? ',' : ''} all to completion`;
  return `${upper(text)}.`;
}
