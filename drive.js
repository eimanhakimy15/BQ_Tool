// Simpanan Google Drive: BQ TOOL / <nama projek> / <tarikh> / fail.
// Skop drive.file: app hanya nampak fail yang ia sendiri cipta.
import { totals, isItem } from './calc.js';

const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER = 'application/vnd.google-apps.folder';
const ROOT = 'BQ TOOL';
const LIBRARY = 'senarai-item.bq.json';
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const quote = s => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

export function createDrive({ getToken, fetch = (...args) => globalThis.fetch(...args) }) {
  async function call(url, options = {}) {
    const res = await fetch(url, { ...options, headers: { ...options.headers, Authorization: `Bearer ${await getToken()}` } });
    if (!res.ok) throw new Error(res.status === 401 ? 'Sesi Google dah tamat, log masuk semula' : `Google Drive balas ralat ${res.status}`);
    return res;
  }

  async function find({ name, parent, folder }) {
    const q = ['trashed = false', name !== undefined && `name = ${quote(name)}`, parent && `'${parent}' in parents`, folder && `mimeType = '${FOLDER}'`]
      .filter(Boolean).join(' and ');
    const files = [];
    let pageToken = '';
    do {
      const params = new URLSearchParams({ q, pageSize: '1000', fields: 'nextPageToken,files(id,name,appProperties)', ...(pageToken && { pageToken }) });
      const page = await (await call(`${API}?${params}`)).json();
      files.push(...page.files);
      pageToken = page.nextPageToken ?? '';
    } while (pageToken);
    return files;
  }

  async function ensureFolder(name, parent) {
    const [found] = await find({ name, parent, folder: true });
    if (found) return found.id;
    const res = await call(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, mimeType: FOLDER, parents: [parent ?? 'root'] }) });
    return (await res.json()).id;
  }

  async function write(name, parent, blob, type) {
    const [old] = await find({ name, parent });
    const meta = old ? { name } : { name, parents: [parent] };
    const edge = `bq${Math.random().toString(36).slice(2)}`;
    const body = new Blob([
      `--${edge}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(meta)}\r\n`,
      `--${edge}\r\nContent-Type: ${type}\r\n\r\n`, blob, `\r\n--${edge}--`,
    ]);
    await call(`${UPLOAD}${old ? `/${old.id}` : ''}?uploadType=multipart`, { method: old ? 'PATCH' : 'POST', headers: { 'Content-Type': `multipart/related; boundary=${edge}` }, body });
  }

  // Satu penulisan pada satu masa, supaya folder tak tercipta dua kali.
  let queue = Promise.resolve();
  const inTurn = task => (queue = queue.then(task, task));

  const projectFolder = async name => (await find({ name, parent: await ensureFolder(ROOT), folder: true }))[0];
  const dateFolder = async (name, date) => ensureFolder(date, await ensureFolder(name, await ensureFolder(ROOT)));
  const readJson = async id => (await call(`${API}/${id}?alt=media`)).json();

  return {
    async list() {
      const root = await ensureFolder(ROOT);
      return (await find({ parent: root, folder: true }))
        .map(f => ({ name: f.name, count: Number(f.appProperties?.count ?? 0), total: Number(f.appProperties?.total ?? 0), date: f.appProperties?.date ?? '' }))
        .sort((a, b) => a.name.localeCompare(b.name));
    },
    async load(name) {
      const folder = await projectFolder(name);
      if (!folder) return null;
      const dates = (await find({ parent: folder.id, folder: true })).sort((a, b) => b.name.localeCompare(a.name));
      for (const date of dates) {
        const [file] = await find({ name: `${name}.bq.json`, parent: date.id });
        if (file) return readJson(file.id);
      }
      return null;
    },
    save: (name, data, date) => inTurn(async () => {
      await write(`${name}.bq.json`, await dateFolder(name, date), new Blob([JSON.stringify(data)]), 'application/json');
      const items = data.items ?? [];
      const folder = await projectFolder(name);
      // Ringkasan pada folder supaya senarai tak perlu muat turun setiap projek.
      await call(`${API}/${folder.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appProperties: { count: String(items.filter(isItem).length), total: String(totals(items).total), date } }) });
    }),
    upload: (name, date, filename, blob) => inTurn(async () => write(filename, await dateFolder(name, date), blob, XLSX)),
    remove: name => inTurn(async () => {
      const folder = await projectFolder(name);
      // Ke Trash Drive, bukan dipadam terus.
      if (folder) await call(`${API}/${folder.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) });
    }),
    async loadLibrary() {
      const [file] = await find({ name: LIBRARY, parent: await ensureFolder(ROOT) });
      return file ? readJson(file.id) : null;
    },
    saveLibrary: value => inTurn(async () => write(LIBRARY, await ensureFolder(ROOT), new Blob([JSON.stringify(value)]), 'application/json')),
  };
}
