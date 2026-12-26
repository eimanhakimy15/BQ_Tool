import { analyse, suggest, dimensionLabels } from './describe.js';
import { amountOf, buildRate, subAmountOf, rateOf, totals, isLump, isItem, labels, headingText, layout } from './calc.js';
import { createStore } from './store.js';
import { workbookBuffer } from './excel.js';
import { readWorkbook } from './importer.js';

const $ = id => document.getElementById(id);
const money = n => n.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// Qty dan rate: tunjuk perpuluhan sebenar, jangan bundarkan.
const precise = n => n.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 8 });
const META = ['company', 'title', 'client', 'date'];

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(c => c !== null && c !== undefined && c !== false));
  return node;
}

const blank = () => ({ name: '', items: [], company: localStorage.getItem('bq.company') ?? '', title: '', client: '', date: new Date().toLocaleDateString('en-CA'), dirty: false });
let project = { ...blank(), ...JSON.parse(localStorage.getItem('bq.draft') ?? 'null') };
const store = createStore(localStorage);
let library = { items: [], dictionary: {} };
let choice = 'standard', off = [], editing = null;
// Description item yang sedang disunting, satu untuk setiap bahasa.
let wording = { ms: '', en: '' };
const lang = () => (project.lang === 'en' ? 'en' : 'ms');
const shown = item => (lang() === 'en' && item.descEn) || item.desc;
const unitLabel = unit => (lang() === 'en' && unit === 'keping' ? 'pcs' : unit);

function say(message, action) {
  $('status').replaceChildren(message, action ? el('button', { textContent: action.label, onclick: action.run, type: 'button' }) : '');
}
const fail = error => say(`Tak berjaya: ${error.message}`);

function keepDraft(dirty = true) {
  project.dirty = dirty;
  localStorage.setItem('bq.draft', JSON.stringify(project));
  localStorage.setItem('bq.company', project.company);
}

/* ---------- Composer ---------- */

function draft() {
  const unit = $('unit').value;
  wording[lang()] = $('desc').value;
  return {
    raw: $('raw').value, desc: (wording.ms || wording.en).trim(), descEn: wording.en.trim(), unit,
    qty: unit === 'SUM' || $('qty').value === '' ? null : Number($('qty').value),
    rate: Number($('rate').value) || 0,
    auto: $('auto').checked,
    build: { mat: Number($('mat').value) || 0, labour: Number($('labour').value) || 0, mc: Number($('mc').value) || 0, pct: Number($('pct').value) || 0 },
    subQty: $('subQty').value === '' ? null : Number($('subQty').value),
    subRate: $('subRate').value === '' ? null : Number($('subRate').value),
  };
}

function price() {
  const lump = $('unit').value === 'SUM';
  $('qty-field').style.visibility = lump ? 'hidden' : 'visible';
  $('subQty').disabled = lump;
  $('rate-label').textContent = lump ? 'Harga lump sum (RM)' : 'Rate (RM)';
  $('subrate-label').textContent = lump ? 'Harga subkon (RM)' : 'Rate subkon (RM)';
  const item = draft();
  $('built').textContent = `RM ${precise(buildRate(item.build))}`;
  $('rate').readOnly = item.auto;
  if (item.auto) $('rate').value = buildRate(item.build);
  $('amount').textContent = `RM ${money(amountOf(draft()))}`;
}

function drawing(a) {
  const figure = $('drawing');
  figure.hidden = !a.dims.length;
  if (figure.hidden) return;
  const d = dimensionLabels(a).map(x => `${x.label} ${x.text}`);
  const line = (x1, y1, x2, y2) => `<path d="M${x1} ${y1}L${x2} ${y2}" marker-start="url(#tick)" marker-end="url(#tick)" stroke="#f2b705"/>`;
  const shape = d.length === 3
    ? '<path d="M80 55H270L320 28H130ZM80 55V115H270V55M270 115L320 88V28"/>' + line(80, 132, 270, 132) + line(284, 122, 334, 95) + line(62, 55, 62, 115)
    : d.length === 2 ? '<path d="M70 95L130 40H330L270 95Z"/>' + line(70, 115, 270, 115) + line(52, 89, 112, 34)
    : line(70, 75, 330, 75);
  const at = d.length === 3 ? [[175, 150, 'middle'], [318, 120, 'start'], [54, 89, 'end']]
    : d.length === 2 ? [[170, 134, 'middle'], [74, 54, 'end']] : [[200, 100, 'middle']];
  // Nilai dalam teks hanya nombor dan label tetap daripada parser, bukan HTML user.
  figure.innerHTML = `<svg viewBox="-30 0 465 160" role="img" aria-label="Lakaran ukuran">
    <defs><marker id="tick" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M2 8L8 2" stroke="#f2b705" stroke-width="1.8"/></marker></defs>
    <g fill="none" stroke="#fff" stroke-width="1.6">${shape}</g>
    <g fill="#fff" font-size="13" font-weight="600">${d.map((t, i) => `<text x="${at[i][0]}" y="${at[i][1]}" text-anchor="${at[i][2]}">${t}</text>`).join('')}</g></svg>`;
  if (a.measure.qty !== null) figure.append(el('figcaption', { textContent: a.count ? `Bilangan: ${a.count.n} ${a.count.unit}` : `Kuantiti dikira: ${a.measure.qty} ${a.measure.unit}` }));
}

function notes(a) {
  const en = lang() === 'en';
  const list = a.warnings.map(w => el('p', { className: 'note', textContent: w }));
  for (const word of (en ? a.unknownEn : a.unknown).slice(0, 3)) {
    const input = el('input', { placeholder: en ? 'perkataan English' : 'ejaan atau perkataan formal', ariaLabel: `Ganti "${word}" dengan` });
    const teach = async () => {
      if (!input.value.trim()) return input.focus();
      const book = en ? (library.dictionaryEn ??= {}) : library.dictionary;
      book[word] = input.value.trim().toLowerCase();
      await saveLibrary().catch(fail);
      compose();
    };
    input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); teach(); } };
    const message = en ? `Saya tak tahu English untuk "${word}". Ia kekal dalam ayat. Ajar saya:` : `Saya tak kenal "${word}". Ia dikekalkan. Kalau salah eja, ajar saya:`;
    list.push(el('div', { className: 'note' }, message,
      el('div', { className: 'teach' }, input, el('button', { type: 'button', textContent: 'Tambah ke kamus', onclick: teach }))));
  }
  $('notes').replaceChildren(...list);
}

const suggestIn = (language, raw) => suggest(raw, { ...library, off, lang: language });

// Dipanggil bila ayat taip, pilihan cadangan atau skop berubah.
// overwrite = false bila hanya tukar paparan bahasa, supaya edit tangan tak hilang.
function compose(overwrite = true) {
  const raw = $('raw').value;
  const a = analyse(raw, library);
  drawing(a);
  notes(a);
  const options = suggestIn(lang(), raw);
  $('suggestions').replaceChildren(...options.map(o => el('button', {
    type: 'button', className: 'suggestion', role: 'radio', ariaChecked: String(o.id === choice),
    onclick: () => { choice = o.id; compose(); },
  }, el('b', {}, o.label, el('small', { textContent: o.hint })), o.text)));
  if (overwrite && options.length) {
    for (const language of ['ms', 'en']) wording[language] = suggestIn(language, raw).find(o => o.id === choice).text;
    $('desc').value = wording[lang()];
  }

  $('additions').hidden = !options.length || choice === 'ringkas';
  $('additions').querySelector('.chips').replaceChildren(...a.additions.map(x => el('label', {},
    el('input', { type: 'checkbox', checked: !off.includes(x.key), onchange: e => { off = e.target.checked ? off.filter(k => k !== x.key) : [...off, x.key]; compose(); } }),
    lang() === 'en' ? x.en : x.phrase)));
  return a;
}

// Item lama belum ada English: jana hanya kalau ayat BM-nya masih sama dengan cadangan asal.
function fillEnglish() {
  for (const item of project.items) {
    if (item.descEn || !item.raw) continue;
    const at = suggest(item.raw, library).findIndex(o => o.text === item.desc);
    if (at >= 0) item.descEn = suggest(item.raw, { ...library, lang: 'en' })[at].text;
  }
}

function showLanguage() {
  document.querySelectorAll('[data-lang]').forEach(b => { b.ariaPressed = String(b.dataset.lang === lang()); });
}

function setLanguage(next) {
  if (next === lang()) return;
  wording[lang()] = $('desc').value;
  project.lang = next;
  if (next === 'en') fillEnglish();
  $('desc').value = wording[next];
  keepDraft(project.dirty);
  const picked = [...$('suggestions').children].some(b => b.ariaChecked === 'true');
  compose(false);
  if (!picked) $('suggestions').querySelectorAll('button').forEach(b => { b.ariaChecked = 'false'; });
  showLanguage();
  render();
}

function typed() {
  off = [];
  const a = compose();
  if (!a.empty) {
    $('unit').value = a.measure.unit;
    $('qty').value = a.measure.qty ?? '';
  }
  price();
}

function fill(item) {
  $('raw').value = item.raw ?? '';
  off = [];
  choice = 'standard';
  compose(false);
  // Guna description yang disimpan, bukan yang dijana semula.
  wording = { ms: item.desc ?? '', en: item.descEn ?? '' };
  $('desc').value = wording[lang()];
  $('suggestions').querySelectorAll('button').forEach(b => { b.ariaChecked = 'false'; });
  const unit = item.unit ?? 'SUM';
  // Unit daripada fail import mungkin tiada dalam senarai.
  if (![...$('unit').options].some(o => o.value === unit)) $('unit').add(new Option(unit));
  $('unit').value = unit;
  $('qty').value = item.qty ?? '';
  $('rate').value = item.rate || '';
  $('auto').checked = Boolean(item.auto);
  for (const key of ['mat', 'labour', 'mc']) $(key).value = item.build?.[key] || '';
  $('pct').value = item.build?.pct ?? 20;
  $('subQty').value = item.subQty ?? '';
  $('subRate').value = item.subRate ?? '';
  $('cost').open = Boolean(item.auto);
  $('subcon').open = item.subRate !== null && item.subRate !== undefined;
  price();
}

function reset() {
  editing = null;
  $('composer').reset();
  off = [];
  choice = 'standard';
  wording = { ms: '', en: '' };
  compose();
  price();
  $('composer-title').textContent = 'Item baru';
  $('add').textContent = 'Masukkan ke BQ';
  $('cancel').hidden = true;
}

/* ---------- Helaian BQ ---------- */

function render() {
  const names = labels(project.items);
  const itemRow = (item, i) => {
    const priced = isItem(item);
    const name = priced ? `Item ${names[i]}` : SECTION_NAMES[item.type];
    const tool = (text, run, className = '') => el('button', { type: 'button', textContent: text, onclick: run, className });
    const move = to => {
      project.items.splice(to, 0, ...project.items.splice(i, 1));
      if (editing !== null) reset();
      keepDraft(); render();
    };
    const edit = () => {
      if (!priced) return sectionForm(item.type, i);
      editing = i; fill(item);
      $('composer-title').textContent = `Edit item ${names[i]}`; $('add').textContent = 'Simpan perubahan'; $('cancel').hidden = false;
      render(); $('composer').scrollIntoView({ behavior: 'smooth' });
    };
    const tools = el('div', { className: 'tools' },
      tool('Edit', edit),
      tool('Salin', () => { project.items.splice(i + 1, 0, structuredClone(item)); reset(); keepDraft(); render(); }),
      i > 0 && tool('Naik', () => move(i - 1)),
      i < project.items.length - 1 && tool('Turun', () => move(i + 1)),
      tool('Padam', () => {
        const [gone] = project.items.splice(i, 1);
        reset(); keepDraft(); render();
        say(`${name} dipadam. `, { label: 'Undo', run: () => { project.items.splice(i, 0, gone); keepDraft(); render(); say('Dikembalikan.'); } });
      }, 'del'));
    const words = item.type === 'heading' ? headingText(project.items, i, lang())
      : item.type === 'note' ? (lang() === 'en' && item.textEn) || item.text
      : item.type === 'collection' ? ((lang() === 'en' && item.textEn) || item.text).toUpperCase()
      : shown(item);
    const missing = priced && lang() === 'en' && !item.descEn;
    const number = value => el('td', { className: 'n', textContent: value });
    return el('tr', { className: priced ? (editing === i ? 'editing' : '') : `row-${item.type}` },
      el('td', { textContent: names[i] }),
      el('td', {}, el('p', { textContent: words }),
        missing && el('p', { className: 'missing', textContent: 'Belum ada versi English. Tekan Edit untuk isi.' }),
        tools),
      el('td', { textContent: priced ? unitLabel(item.unit) : '' }),
      number(priced && !isLump(item) ? precise(item.qty ?? 0) : ''),
      number(priced && !isLump(item) ? precise(rateOf(item)) : ''),
      number(priced ? money(amountOf(item)) : ''));
  };

  // Baris automatik (rumusan, ulang tajuk, page terakhir) tiada butang.
  const autoRow = (className, words, amount) => el('tr', { className },
    el('td', {}), el('td', {}, el('p', { textContent: words })), el('td', {}), el('td', {}),
    el('td', { className: 'n', textContent: amount === undefined ? '' : 'RM' }),
    el('td', { className: 'n', textContent: amount === undefined ? '' : money(amount) }));
  const { lines, pages } = layout(project.items);
  const rows = lines.map(line => {
    if (line.kind === 'repeat') return autoRow('row-heading repeat', headingText(project.items, line.index, lang()));
    if (line.kind === 'row') return itemRow(project.items[line.index], line.index);
    if (line.index === null) return autoRow('row-collection', `TO COLLECTION/PAGE ${line.page}`, line.amount);
    const tr = itemRow(project.items[line.index], line.index);
    tr.cells[1].querySelector('p').textContent += `/PAGE ${line.page}`;
    tr.cells[4].textContent = 'RM';
    tr.cells[5].textContent = money(line.amount);
    return tr;
  });
  if (pages.length) {
    rows.push(autoRow('row-collection summary', lang() === 'en' ? 'SUMMARY' : 'RUMUSAN'),
      ...pages.map(page => autoRow('row-page', `PAGE ${page.page}`, page.amount)));
  }
  $('rows').replaceChildren(...rows);
  $('total-label').textContent = pages.length ? 'TO COLLECTION (RM)' : lang() === 'en' ? 'TOTAL (RM)' : 'Jumlah (RM)';
  $('empty').hidden = project.items.length > 0;
  const t = totals(project.items);
  $('total').textContent = money(t.total);

  const priced = project.items.some(item => subAmountOf(item) !== null);
  $('compare').hidden = !priced;
  if (priced) {
    const pair = (label, value) => [el('dt', { textContent: label }), el('dd', { textContent: `RM ${money(value)}` })];
    $('compare').replaceChildren(
      el('strong', { textContent: `Banding subkon (${t.compared} item ada dua-dua harga)` }),
      el('dl', {}, ...pair('Harga kita', t.ours), ...pair('Harga subkon', t.theirs), ...pair(t.diff >= 0 ? 'Kita lebih tinggi sebanyak' : 'Kita lebih rendah sebanyak', Math.abs(t.diff))),
      t.unpriced ? el('p', { className: 'note', textContent: `${t.unpriced} item ada harga subkon tapi harga kita masih kosong. Ia tak dikira dalam perbandingan.` }) : '');
  }
}

function loadMeta() {
  for (const key of META) $(key).value = project[key] ?? '';
  if (lang() === 'en') fillEnglish();
  showLanguage();
}

/* ---------- Simpan, buka, export ---------- */

const saveLibrary = async () => store.saveLibrary(library);

async function save() {
  const name = (project.name || prompt('Nama projek untuk disimpan:', project.title || 'Projek BQ') || '').trim();
  if (!name) return;
  if (!project.name && store.list().includes(name) && !confirm(`Projek "${name}" dah ada. Ganti?`)) return;
  const { dirty, ...data } = project;
  project.name = store.save(name, { ...data, name });
  keepDraft(false);
  say(`Disimpan dalam browser ni sebagai "${project.name}".`);
}

function saveFile(blob, filename) {
  const link = el('a', { href: URL.createObjectURL(blob), download: filename });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

async function download(mode) {
  if (!project.items.length) return say('BQ masih kosong. Masukkan sekurang-kurangnya satu item.');
  if (!window.ExcelJS) throw new Error('Komponen Excel belum siap dimuatkan. Cuba sekali lagi');
  const names = labels(project.items);
  const untranslated = lang() === 'en' ? project.items.map((item, i) => (isItem(item) && !item.descEn ? names[i] : null)).filter(Boolean) : [];
  if (untranslated.length && !confirm(`Item ${untranslated.join(', ')} belum ada versi English dan akan keluar dalam Bahasa Melayu. Teruskan?`)) return;
  const buffer = await workbookBuffer(window.ExcelJS, project, mode);
  const stem = (project.title || 'BQ').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'BQ';
  const filename = `${stem}${lang() === 'en' ? ' (EN)' : ''}${mode === 'full' ? ' (DALAMAN)' : ''}.xlsx`;
  saveFile(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename);
  say(`Excel dimuat turun: ${filename}`);
}

function show(title, ...content) {
  $('dialog-title').textContent = title;
  $('dialog-body').replaceChildren(...content);
  if (!$('dialog').open) $('dialog').showModal();
}

/* ---------- Skrin menu ---------- */

function screen(home) {
  $('home').hidden = !home;
  document.querySelector('main').hidden = home;
  document.body.classList.toggle('at-home', home);
  window.scrollTo(0, 0);
}

const okToReplace = () => !project.dirty || !project.items.length || confirm('Kerja yang belum disimpan akan hilang. Teruskan?');

function openProject(next, message) {
  project = next;
  keepDraft(next.dirty);
  reset(); loadMeta(); render();
  $('dialog').close();
  screen(false);
  say(message);
}

function showHome() {
  const count = items => items.filter(isItem).length;
  $('resume').hidden = !project.items.length;
  $('resume-info').textContent = `${project.name || project.title || 'Belum disimpan'} · ${count(project.items)} item`;
  const names = store.list();
  $('projects').replaceChildren(...names.map(name => {
    const data = store.load(name);
    const items = data.items ?? [];
    return el('li', {},
      el('b', { textContent: name }),
      el('strong', { textContent: `RM ${money(totals(items).total)}` }),
      el('small', { textContent: `${count(items)} item${data.date ? ` · ${data.date}` : ''}` }),
      el('div', {},
        el('button', { type: 'button', textContent: 'Buka', onclick: () => { if (okToReplace()) openProject({ ...blank(), ...data, name }, `Dibuka: ${name}`); } }),
        el('button', { type: 'button', textContent: 'Padam', className: 'del', onclick: () => {
          if (!confirm(`Padam projek "${name}"? Tak boleh undo.`)) return;
          store.remove(name);
          if (project.name === name) { project.name = ''; keepDraft(); }
          showHome();
          say(`Projek "${name}" dipadam.`);
        } })));
  }));
  if (!names.length) $('projects').append(el('li', { className: 'none', textContent: 'Belum ada projek disimpan. Tekan "Simpan" dalam projek, nanti ia muncul di sini.' }));
  screen(true);
}

function useSheet(sheet) {
  if (!okToReplace()) return;
  const note = sheet.mismatched ? ` Awas: ${sheet.mismatched} item punya amount dalam fail tak sama dengan qty × rate, tool guna qty × rate.` : '';
  openProject({ ...blank(), ...sheet.project, dirty: true }, `Dibaca ${sheet.count} item daripada "${sheet.name}". Semak, lepas tu tekan Simpan.${note}`);
}

async function importExcel(file) {
  if (!window.ExcelJS) throw new Error('Komponen Excel belum siap dimuatkan. Cuba sekali lagi');
  const wb = new window.ExcelJS.Workbook();
  try { await wb.xlsx.load(await file.arrayBuffer()); } catch { throw new Error('Fail tak boleh dibaca. Pastikan format .xlsx (bukan .xls)'); }
  const sheets = readWorkbook(wb);
  if (!sheets.length) throw new Error('Tak jumpa BQ dalam fail ni. Perlu ada baris tajuk Description (atau Penerangan) dan Qty (atau Kuantiti)');
  // Tajuk projek kosong: guna nama fail.
  for (const sheet of sheets) sheet.project.title ||= file.name.replace(/\.xlsx$/i, '');
  if (sheets.length === 1) return useSheet(sheets[0]);
  show('Pilih sheet', el('ul', { className: 'list' }, ...sheets.map(sheet => el('li', {},
    el('span', { textContent: `${sheet.name}: ${sheet.count} item, RM ${money(sheet.total)}` }),
    el('button', { type: 'button', textContent: 'Guna', onclick: () => useSheet(sheet) })))));
}

// Teks standard yang selalu diletakkan sebelum item korekan.
const EXCAVATION = {
  text: 'Mengorek bermula dari aras formasi, mengeluarkan tanah, mengambus semula sebahagiannya, menimbus dan memadat, melonggok dan meratakan untuk membentuk aras di tempat yang diarahkan dalam kawasan tapak, dan selebihnya dimuat serta diangkut keluar dari tapak.',
  textEn: 'Excavate commencing from formation level, get out, part return, fill in and ram, deposit and spread in making up level where directed within the site and remainder load and cart away from site.',
};

const SECTION_NAMES = { heading: 'Tajuk element', note: 'Description bahagian', collection: 'To collection' };

function sectionForm(type, index = null) {
  const heading = type !== 'note'; // satu baris pendek: tajuk atau To collection
  const numbering = type === 'heading';
  const fresh = type === 'collection' ? { text: 'TO COLLECTION' } : { numbered: true };
  const row = index === null ? fresh : project.items[index];
  const field = (value, placeholder) => el(heading ? 'input' : 'textarea', { value: value ?? '', placeholder, ...(heading ? {} : { rows: 5 }) });
  const ms = field(row.text, heading ? 'cth: Longkang' : 'Taip description untuk bahagian ni');
  const en = field(row.textEn, 'Pilihan. Kalau kosong, guna teks Bahasa Melayu.');
  const numbered = el('input', { type: 'checkbox', checked: Boolean(row.numbered) });
  ms.required = true;
  const form = el('form', {},
    type === 'collection' ? el('p', { className: 'note', textContent: 'Letak di hujung setiap page. Jumlah page, tajuk di page seterusnya dan rumusan di page akhir dibuat automatik.' }) : '',
    heading ? '' : el('button', { type: 'button', textContent: 'Guna teks standard korekan', onclick: () => { ms.value = EXCAVATION.text; en.value = EXCAVATION.textEn; } }),
    el('label', {}, heading ? 'Tajuk (Bahasa Melayu)' : 'Description (Bahasa Melayu)', ms),
    el('label', {}, heading ? 'Tajuk (English)' : 'Description (English)', en),
    numbering ? el('label', { className: 'check' }, numbered, 'Letak "ELEMENT NO." automatik') : '',
    el('button', { type: 'submit', className: 'go', textContent: index === null ? 'Masukkan ke BQ' : 'Simpan perubahan' }));
  form.onsubmit = e => {
    e.preventDefault();
    const text = ms.value.trim();
    if (!text) return ms.focus();
    const textEn = en.value.trim();
    const next = { type, text, textEn, ...(numbering ? { numbered: numbered.checked } : {}) };
    if (index === null) project.items.push(next);
    else project.items[index] = next;
    reset(); keepDraft(); render();
    $('dialog').close();
    say(`${SECTION_NAMES[type]} disimpan.`);
  };
  show(SECTION_NAMES[type], form);
  ms.focus();
}

function libraryList(filter = '') {
  const found = library.items.filter(item => shown(item).toLowerCase().includes(filter.toLowerCase()));
  const items = el('ul', { className: 'list' }, ...found.map(item => el('li', {},
    el('span', { textContent: `${shown(item)} (${unitLabel(item.unit)}, RM ${precise(rateOf(item))})` }),
    el('div', {},
      el('button', { textContent: 'Guna', onclick: () => { reset(); fill(item); $('dialog').close(); } }),
      el('button', { textContent: 'Buang', onclick: async () => { library.items.splice(library.items.indexOf(item), 1); await saveLibrary(); libraryList(filter); } })))));
  if (!found.length) items.append(el('li', { textContent: library.items.length ? 'Tak jumpa.' : 'Senarai kosong. Isi satu item, lepas tu tekan "Simpan ke senarai item".' }));
  const words = ['dictionary', 'dictionaryEn'].flatMap(book => Object.entries(library[book] ?? {}).map(([from, to]) => ({ book, from, to })));
  const search = el('input', { type: 'search', placeholder: 'Cari description', value: filter, ariaLabel: 'Cari', oninput: e => { libraryList(e.target.value); $('dialog-body').querySelector('input').focus(); } });
  show('Senarai item', search, items,
    words.length ? el('h2', { textContent: 'Kamus saya' }) : '',
    el('ul', { className: 'list' }, ...words.map(({ book, from, to }) => el('li', {}, el('span', { textContent: `${from} → ${to}${book === 'dictionaryEn' ? ' (English)' : ''}` }),
      el('button', { textContent: 'Buang', onclick: async () => { delete library[book][from]; await saveLibrary(); libraryList(filter); } })))));
}

/* ---------- Sambungan ---------- */

$('raw').oninput = typed;
$('composer').addEventListener('input', e => { if (e.target.id !== 'raw') price(); });
$('composer').onsubmit = e => {
  e.preventDefault();
  const item = draft();
  if (!item.desc) { $('desc').focus(); return say('Description masih kosong.'); }
  const at = editing ?? project.items.length;
  project.items.splice(at, editing === null ? 0 : 1, item);
  reset(); keepDraft(); render();
  say(`Item ${labels(project.items)[at]} disimpan dalam BQ.`);
  $('raw').focus();
};
$('keep').onclick = async () => {
  const item = draft();
  if (!item.desc) return say('Description masih kosong.');
  library.items = [...library.items.filter(x => x.desc !== item.desc), item];
  await saveLibrary().then(() => say('Disimpan dalam senarai item.'), fail);
};
$('cancel').onclick = () => { reset(); render(); };
for (const key of META) $(key).oninput = () => { project[key] = $(key).value; keepDraft(); };
$('menu').onclick = () => { try { showHome(); } catch (error) { fail(error); } };
$('resume').onclick = () => screen(false);
$('new').onclick = () => { if (okToReplace()) openProject(blank(), 'Projek baru.'); };
$('import').onclick = () => $('excel-file').click();
$('excel-file').onchange = async () => {
  const [file] = $('excel-file').files;
  $('excel-file').value = '';
  if (file) await importExcel(file).catch(fail);
};
// Tarik dan lepas fail Excel di mana-mana pada skrin menu.
$('home').ondragover = e => { e.preventDefault(); $('home').classList.add('dragging'); };
$('home').ondragleave = e => { if (!$('home').contains(e.relatedTarget)) $('home').classList.remove('dragging'); };
$('home').ondrop = async e => {
  e.preventDefault();
  $('home').classList.remove('dragging');
  const [file] = e.dataTransfer.files;
  if (file) await importExcel(file).catch(fail);
};
$('backup').onclick = () => saveFile(new Blob([store.backup()], { type: 'application/json' }), `bq-backup-${new Date().toLocaleDateString('en-CA')}.json`);
$('restore').onclick = () => $('backup-file').click();
$('backup-file').onchange = async () => {
  const [file] = $('backup-file').files;
  $('backup-file').value = '';
  if (!file) return;
  try {
    const count = store.restore(await file.text());
    library = store.library();
    compose(); showHome();
    say(`Backup dimuatkan: ${count} projek.`);
  } catch (error) { fail(error); }
};
$('save').onclick = () => save().catch(fail);
$('library').onclick = () => libraryList();
$('export-client').onclick = () => download('client').catch(fail);
$('export-full').onclick = () => download('full').catch(fail);
$('close').onclick = () => $('dialog').close();
$('add-heading').onclick = () => sectionForm('heading');
$('add-note').onclick = () => sectionForm('note');
$('add-collection').onclick = () => sectionForm('collection');
document.querySelectorAll('[data-lang]').forEach(b => { b.onclick = () => setLanguage(b.dataset.lang); });

$('examples').replaceChildren(...[
  ['Parit', 'korek parit tanah 19m x 1.2m x 1.0 depan jalan, buang tanah lebih'],
  ['Telaga', 'korek lubang telaga air 600mm x 600mm x 1.5m 3 lubang'],
  ['Rumput', 'tanam rumput 45m x 1.8m kat tepi longkang'],
  ['Longkang', 'angkat longkang batu 6 biji letak tepi kubur cat epoxy'],
  ['Pagar', 'bina pagar tiang keluli rantai plastik tepi kubur, cat dan konkrit'],
].map(([name, text]) => el('button', { type: 'button', textContent: name, onclick: () => { $('raw').value = text; choice = 'standard'; typed(); } })));

loadMeta();
reset();
render();
try { library = store.library(); compose(); showHome(); } catch (error) { fail(error); }
