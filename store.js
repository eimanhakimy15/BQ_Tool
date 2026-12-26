// Simpanan dalam browser (localStorage). Gantian server untuk versi statik.
const PROJECTS = 'bq.projects';
const LIBRARY = 'bq.library';

export function createStore(storage) {
  const read = (key, fallback) => {
    const raw = storage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  };
  const write = (key, value) => storage.setItem(key, JSON.stringify(value));
  // Map elak nama macam "__proto__" jadi masalah.
  const projects = () => new Map(Object.entries(read(PROJECTS, {})));
  const writeProjects = map => write(PROJECTS, Object.fromEntries(map));
  const library = () => read(LIBRARY, { items: [], dictionary: {} });

  return {
    list: () => [...projects().keys()].sort(),
    load: name => projects().get(name) ?? null,
    save(name, data) {
      const clean = name.trim().slice(0, 80);
      if (!clean) throw new Error('Nama projek kosong');
      writeProjects(projects().set(clean, data));
      return clean;
    },
    remove(name) {
      const map = projects();
      map.delete(name);
      writeProjects(map);
    },
    library,
    saveLibrary: value => write(LIBRARY, value),
    backup: () => JSON.stringify({ app: 'bq-tool', projects: Object.fromEntries(projects()), library: library() }, null, 2),
    // Projek nama sama diganti; item dan kamus digabung. Pulangkan bilangan projek dibaca.
    restore(text) {
      let data;
      try { data = JSON.parse(text); } catch { data = null; }
      if (data?.app !== 'bq-tool') throw new Error('Ini bukan fail backup BQ Tool');
      const incoming = Object.entries(data.projects ?? {});
      writeProjects(new Map([...projects(), ...incoming]));
      const mine = library(), theirs = data.library ?? {};
      const known = new Set(mine.items.map(i => i.desc));
      write(LIBRARY, {
        items: [...mine.items, ...(theirs.items ?? []).filter(i => !known.has(i.desc))],
        dictionary: { ...mine.dictionary, ...theirs.dictionary },
        dictionaryEn: { ...mine.dictionaryEn, ...theirs.dictionaryEn },
      });
      return incoming.length;
    },
  };
}
