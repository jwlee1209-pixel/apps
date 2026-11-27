// 기록 저장소: 이 휴대폰(브라우저)의 IndexedDB. 말(horses)·측정 기록(records)·설정(kv).
// IndexedDB 를 못 쓰면(일부 비공개 창) 메모리에만 두고 알린다.
const DB = (() => {
  let dbp = null, mem = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise(res => {
      let r;
      try { r = indexedDB.open('chego', 1); } catch (e) { mem = mem || { horses: new Map(), records: new Map(), kv: new Map(), seq: 1 }; res(null); return; }
      r.onupgradeneeded = () => {
        const db = r.result;
        db.createObjectStore('horses', { keyPath: 'id', autoIncrement: true }).createIndex('name', 'name');
        db.createObjectStore('records', { keyPath: 'id', autoIncrement: true }).createIndex('horseId', 'horseId');
        db.createObjectStore('kv', { keyPath: 'k' });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => { mem = mem || { horses: new Map(), records: new Map(), kv: new Map(), seq: 1 }; res(null); };
      r.onblocked = () => toast('다른 창에서 체고 측정기를 닫아 주세요');
    });
    return dbp;
  }
  const memory = () => !!mem;
  const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  async function store(name, mode = 'readonly') {
    const db = await open();
    if (!db) return null;
    return db.transaction(name, mode).objectStore(name);
  }
  async function all(name) {
    const st = await store(name);
    if (!st) return [...mem[name].values()].map(x => ({ ...x }));
    return req(st.getAll());
  }
  async function get(name, key) {
    const st = await store(name);
    if (!st) { const v = mem[name].get(key); return v ? { ...v } : undefined; }
    return req(st.get(key));
  }
  async function put(name, obj) {
    const st = await store(name, 'readwrite');
    if (!st) {
      const o = { ...obj };
      if (name !== 'kv' && o.id == null) o.id = mem.seq++;
      mem[name].set(name === 'kv' ? o.k : o.id, o);
      return name === 'kv' ? o.k : o.id;
    }
    const o = { ...obj };
    if (o.id == null) delete o.id;
    return req(st.put(o));
  }
  async function del(name, key) {
    const st = await store(name, 'readwrite');
    if (!st) { mem[name].delete(key); return; }
    return req(st.delete(key));
  }
  async function recordsOf(horseId) {
    const st = await store('records');
    if (!st) return [...mem.records.values()].filter(r => r.horseId === horseId).map(x => ({ ...x }));
    return req(st.index('horseId').getAll(horseId));
  }
  // 기록 정렬: 날짜 → 저장 시각
  const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.created < b.created ? -1 : a.created > b.created ? 1 : 0));
  return {
    open, memory, byDate,
    horses: () => all('horses'),
    horse: id => get('horses', id),
    async horseByName(name) { return (await all('horses')).find(x => x.name === name) || null; },
    async addHorse(name) { const o = { name, note: '', created: new Date().toISOString() }; o.id = await put('horses', o); return o; },
    saveHorse: o => put('horses', o),
    async deleteHorse(id) { for (const r of await recordsOf(id)) await del('records', r.id); await del('horses', id); },
    records: () => all('records'),
    recordsOf,
    record: id => get('records', id),
    async addRecord(r) { const o = { created: new Date().toISOString(), ...r }; o.id = await put('records', o); return o; },
    saveRecord: o => put('records', o),
    deleteRecord: id => del('records', id),
    async getKV(k, def) { const v = await get('kv', k); return v ? v.v : def; },
    setKV: (k, v) => put('kv', { k, v }),
  };
})();

// 설정(기본값)
const SET = { repeats: 3, arOffsetCm: 12, stickCm: 100, midCm: 50 };
async function loadSettings() { Object.assign(SET, await DB.getKV('settings', {})); }
async function saveSettings() { await DB.setKV('settings', { ...SET }); }

// CSV: 엑셀에서 한글이 깨지지 않게 UTF-8 BOM, 줄바꿈 CRLF. 말은 가나다순, 기록은 날짜순.
function csvCell(v) {
  let t = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t)) t = "'" + t;   // 수식으로 읽히지 않게
  return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
}
function buildCsv(horses, records) {
  const rows = [['마명', '측정일', '체고(cm)', '측정 방법', '측정 횟수', '각 측정값(cm)', '메모', '저장 시각']];
  const hs = horses.slice().sort(byName);
  for (const hz of hs) {
    for (const r of records.filter(x => x.horseId === hz.id).sort(DB.byDate)) {
      const sm = (r.samples || []).map(fmtCm);
      rows.push([hz.name, r.date, fmtCm(r.cm), METHOD[r.method] || r.method, sm.length || 1, sm.join(' / '), r.memo || '', (r.created || '').replace('T', ' ').slice(0, 19)]);
    }
  }
  return '﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
// 백업(JSON): 다른 휴대폰으로 옮기거나 되살릴 때. 사진은 data URL 로 넣는다.
async function buildBackup() {
  const horses = await DB.horses(), records = await DB.records();
  const recs = [];
  for (const r of records) {
    const o = { ...r };
    if (r.photo instanceof Blob) o.photo = await blobToDataUrl(r.photo);
    recs.push(o);
  }
  return JSON.stringify({ format: 'chego-backup', version: 1, app: APP_VERSION, exported: new Date().toISOString(), settings: { ...SET }, horses, records: recs });
}
// 불러오기: 같은 마명은 합치고, 같은 기록(말·날짜·체고·저장 시각)은 건너뛴다. 돌려줌: { horses: 새 말 수, records: 새 기록 수 }
async function restoreBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch (e) { throw new Error('백업 파일이 아닙니다(JSON 아님).'); }
  if (!data || data.format !== 'chego-backup' || !Array.isArray(data.horses) || !Array.isArray(data.records)) throw new Error('체고 측정기 백업 파일이 아닙니다.');
  const idMap = new Map();
  let nh = 0, nr = 0;
  for (const hz of data.horses) {
    const name = String(hz.name || '').trim();
    if (!name) continue;
    let cur = await DB.horseByName(name);
    if (!cur) { cur = await DB.addHorse(name); if (hz.note) { cur.note = hz.note; await DB.saveHorse(cur); } nh++; }
    idMap.set(hz.id, cur.id);
  }
  const have = new Set((await DB.records()).map(r => `${r.horseId}|${r.date}|${r.cm}|${r.created}`));
  for (const r of data.records) {
    const horseId = idMap.get(r.horseId);
    if (horseId == null || !Number.isFinite(+r.cm)) continue;
    const key = `${horseId}|${r.date}|${+r.cm}|${r.created}`;
    if (have.has(key)) continue;
    const o = { ...r, horseId, cm: +r.cm };
    delete o.id;
    if (typeof o.photo === 'string' && o.photo.startsWith('data:image/')) o.photo = await dataUrlToBlob(o.photo); else o.photo = null;
    await DB.addRecord(o);
    have.add(key);
    nr++;
  }
  return { horses: nh, records: nr };
}
