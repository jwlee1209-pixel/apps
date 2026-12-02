// ───────────────────────── 최근 폴더(IndexedDB) ─────────────────────────
// 크롬·엣지는 고른 폴더의 손잡이(FileSystemDirectoryHandle)를 저장해 두었다가 다음에 다시 열 수 있다(읽기 허락은 다시 묻는다).
// 기록: { id, name, handle, realPath(경로 복사에 쓸 실제 위치), used(마지막으로 쓴 때), on(지난번에 열려 있었나) }
const DB = {
  db: null,
  open() {
    return new Promise(res => {
      try {
        const r = indexedDB.open('filefind', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('roots', { keyPath: 'id', autoIncrement: true });
        r.onsuccess = () => { this.db = r.result; res(true); };
        r.onerror = () => res(false);
        r.onblocked = () => res(false);
      } catch (e) { res(false); }
    });
  },
  tx(mode, fn) {
    return new Promise(res => {
      if (!this.db) return res(null);
      try {
        const t = this.db.transaction('roots', mode), st = t.objectStore('roots');
        const out = fn(st);
        t.oncomplete = () => res(out && 'result' in out ? out.result : true);
        t.onerror = t.onabort = () => res(null);
      } catch (e) { res(null); }
    });
  },
  async all() { return (await this.tx('readonly', st => st.getAll())) || []; },
  async put(rec) { return this.tx('readwrite', st => st.put(rec)); },
  async del(id) { return this.tx('readwrite', st => st.delete(id)); },
  async clear() { return this.tx('readwrite', st => st.clear()); },
  // 같은 폴더 기록이 있으면 그것을(새로 쓴 때·열림으로), 없으면 새로 → 기록
  async remember(handle) {
    const list = await this.all();
    for (const r of list) {
      let same = false;
      try { same = await r.handle.isSameEntry(handle); } catch (e) { same = false; }
      if (same) { r.handle = handle; r.name = handle.name; r.used = Date.now(); r.on = true; await this.put(r); return r; }
    }
    const rec = { name: handle.name, handle, realPath: '', used: Date.now(), on: true };
    const id = await this.put(rec);
    if (id == null) return null;
    rec.id = typeof id === 'number' ? id : (await this.all()).slice(-1)[0].id;
    // 오래된 것은 12개까지만
    const all = (await this.all()).sort((a, b) => b.used - a.used);
    for (const r of all.slice(12)) await this.del(r.id);
    return rec;
  },
  async patch(id, fields) {
    const list = await this.all();
    const r = list.find(x => x.id === id);
    if (!r) return;
    Object.assign(r, fields);
    await this.put(r);
  },
};
