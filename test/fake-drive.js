// Drive tiruan dalam memori: cukup untuk panggilan yang drive.js buat.
export function fakeDrive() {
  const files = new Map();
  let next = 1;
  const json = body => ({ ok: true, status: 200, json: async () => body });

  async function fetch(url, { method = 'GET', headers = {}, body } = {}) {
    if (headers.Authorization !== 'Bearer token') return { ok: false, status: 401 };
    const u = new URL(url);
    const id = u.pathname.match(/\/files\/([^/]+)$/)?.[1];
    if (u.pathname.startsWith('/upload/')) {
      // Dua bahagian multipart: metadata, kemudian isi fail.
      const [meta, content] = [...(await body.text()).matchAll(/\r\n\r\n([\s\S]*?)\r\n--/g)].map(m => m[1]);
      const file = id ? files.get(id) : { id: String(next++) };
      Object.assign(file, JSON.parse(meta), { content });
      files.set(file.id, file);
      return json({ id: file.id });
    }
    if (method === 'POST') {
      const file = { id: String(next++), ...JSON.parse(body) };
      files.set(file.id, file);
      return json({ id: file.id });
    }
    if (method === 'PATCH') { Object.assign(files.get(id), JSON.parse(body)); return json({ id }); }
    if (id) return { ok: true, status: 200, json: async () => JSON.parse(files.get(id).content) };
    const q = u.searchParams.get('q');
    const name = q.match(/name = '((?:\\.|[^'])*)'/)?.[1].replace(/\\(.)/g, '$1');
    const parent = q.match(/'([^']+)' in parents/)?.[1];
    return json({ files: [...files.values()].filter(f => !f.trashed
      && (name === undefined || f.name === name)
      && (!parent || f.parents.includes(parent))
      && (!q.includes('mimeType =') || f.mimeType === 'application/vnd.google-apps.folder')) });
  }

  const path = f => (f.parents[0] === 'root' ? f.name : `${path(files.get(f.parents[0]))}/${f.name}`);
  return { fetch, files, paths: () => [...files.values()].filter(f => !f.trashed && !f.mimeType).map(path).sort() };
}
