// ───────────────────────── 폴더 고르기·읽기 ─────────────────────────
// 크롬·엣지: showDirectoryPicker 로 고른 폴더 손잡이 → 찾을 때마다 다시 읽을 수 있고, 최근 폴더로 기억한다.
// 그 밖의 브라우저: <input webkitdirectory> 로 그때의 파일 목록을 받는다(바뀌면 다시 골라야 한다).
let rootSeq = 0;
const MAX_ENTRIES = 300000;
const canPickDir = typeof window.showDirectoryPicker === 'function';

function skipRule() {
  const names = new Set(S.prefs.skip.split(/[,\n]/).map(s => s.trim().toLowerCase()).filter(Boolean));
  return name => (S.prefs.skipDot && name[0] === '.') || names.has(name.toLowerCase());
}

function mkEntry(root, path, get, file) {
  const i = path.lastIndexOf('/');
  const name = path.slice(i + 1);
  const e = { root, id: root.id + ':' + path, path, name, dir: path.slice(0, i + 1), ext: extOf(name), get, file: null, size: 0, mtime: 0, key: '' };
  if (file) setFile(e, file);
  return e;
}
function setFile(e, f) {
  e.file = f; e.size = f.size; e.mtime = f.lastModified || 0;
  e.key = e.id + '|' + e.size + '|' + e.mtime;
}

// 폴더 손잡이를 너비 우선으로(폴더 여덟 개씩 함께) 읽는다
function walkHandle(root, prog, stop) {
  const skip = skipRule(), out = [], errs = [];
  const queue = [{ h: root.handle, p: '', d: 0 }];
  let active = 0, idx = 0, top = true;
  return new Promise(resolve => {
    const pump = () => {
      if (stop()) { if (!active) resolve({ out, errs }); return; }
      if (idx >= queue.length && !active) return resolve({ out, errs });
      while (active < 8 && idx < queue.length) {
        const job = queue[idx++];
        active++;
        (async () => {
          try {
            for await (const [name, ch] of job.h.entries()) {
              if (stop()) break;
              if (ch.kind === 'directory') { if (job.d < 60 && !skip(name)) queue.push({ h: ch, p: job.p + name + '/', d: job.d + 1 }); }
              else {
                out.push(mkEntry(root, job.p + name, () => ch.getFile()));
                if (out.length >= MAX_ENTRIES) { root.partial = true; root.stopWalk = true; break; }
              }
            }
          } catch (e) {
            if (job.d === 0 && top) root.topError = e;
            errs.push({ path: job.p || '(맨 위 폴더)', msg: e.message || e.name });
          }
          top = false;
          active--;
          prog(out.length);
          pump();
        })();
      }
    };
    pump();
  });
}

// 끌어다 놓은 폴더(옛 방식 FileSystemEntry: 파이어폭스·사파리)
function readAllEntries(dir) {
  return new Promise((res, rej) => {
    const rd = dir.createReader(), all = [];
    const more = () => rd.readEntries(b => { if (!b.length) res(all); else { all.push(...b); more(); } }, rej);
    more();
  });
}
async function walkEntry(root, prog, stop) {
  const skip = skipRule(), out = [], errs = [];
  const queue = [{ en: root.entry, p: '', d: 0 }];
  while (queue.length && !stop()) {
    const job = queue.shift();
    try {
      for (const ch of await readAllEntries(job.en)) {
        if (ch.isDirectory) { if (job.d < 60 && !skip(ch.name)) queue.push({ en: ch, p: job.p + ch.name + '/', d: job.d + 1 }); }
        else out.push(mkEntry(root, job.p + ch.name, () => new Promise((res, rej) => ch.file(res, rej))));
      }
    } catch (e) { errs.push({ path: job.p || '(맨 위 폴더)', msg: e.message || e.name }); }
    prog(out.length);
  }
  return { out, errs };
}
function walkFiles(root) {
  const skip = skipRule(), out = [];
  for (const f of root.files) {
    let p = f.webkitRelativePath || f.name;
    if (f.webkitRelativePath) p = p.split('/').slice(1).join('/');
    if (p.split('/').slice(0, -1).some(skip)) continue;
    out.push(mkEntry(root, p, () => Promise.resolve(f), f));
  }
  return { out, errs: [] };
}

async function walkRoot(root) {
  root.state = 'walking'; root.partial = false; root.topError = null; root.walkStart = Date.now();
  renderRoots();
  renderResults();
  const stop = () => root.stopWalk || !S.roots.includes(root);
  let last = 0;
  const prog = n => { const t = performance.now(); if (t - last > 120) { last = t; walkStatus(root, n); } };
  let r;
  try {
    if (root.kind === 'handle') r = await walkHandle(root, prog, stop);
    else if (root.kind === 'entry') r = await walkEntry(root, prog, stop);
    else r = walkFiles(root);
  } catch (e) { r = { out: [], errs: [{ path: '', msg: e.message || String(e) }] }; }
  if (root.stopWalk && !root.partial && S.roots.includes(root)) root.partial = true;
  root.stopWalk = false;
  root.entries = r.out; root.errs = r.errs; root.walkedAt = Date.now();
  root.state = root.topError ? 'gone' : 'ok';
  root.walkEnd = Date.now();
  renderRoots();
}

const activeRoots = () => S.roots.filter(r => r.state === 'ok' || r.state === 'walking');
function allEntries() { const out = []; for (const r of S.roots) if (r.state === 'ok' && r.entries) for (const e of r.entries) out.push(e); return out; }
function countExts() {
  const m = new Map();
  for (const e of allEntries()) m.set(e.ext, (m.get(e.ext) || 0) + 1);
  S.extCount = m;
}

// 손잡이로 고른 폴더를 다시 읽을 때: 다른 창에 다녀온 뒤 아직 안 읽었거나, Enter(읽은 지 30초 넘음), '다시 찾기' 단추(explicit === 'force')
const staleRoot = (r, explicit) => r.state === 'ok' && r.kind !== 'files' &&
  (explicit === 'force' || (r.walkStart || 0) < S.staleAt || (explicit && Date.now() - (r.walkEnd || 0) > 30000));
function rewalk(explicit) {
  if (S.walking) return S.walking;
  const roots = S.roots.filter(r => staleRoot(r, explicit));
  if (!roots.length) return Promise.resolve();
  S.walking = (async () => { for (const r of roots) if (S.roots.includes(r)) await walkRoot(r); countExts(); renderChips(); })()
    .finally(() => { S.walking = null; });
  return S.walking;
}

async function pickFolder() {
  if (!canPickDir) { $('#dirInput').click(); return; }
  let handle;
  try { handle = await window.showDirectoryPicker({ id: 'filefind', mode: 'read' }); }
  catch (e) {
    if (e && e.name === 'AbortError') return;
    if (e && e.name === 'SecurityError') { $('#dirInput').click(); return; }
    toast('폴더를 열지 못했습니다: ' + (e && e.message || e));
    return;
  }
  await addHandleRoot(handle);
}

async function addHandleRoot(handle) {
  for (const r of S.roots) {
    if (!r.handle) continue;
    let same = false;
    try { same = await r.handle.isSameEntry(handle); } catch (e) { same = false; }
    if (!same) continue;
    if (r.state === 'locked' || r.state === 'gone') { r.handle = handle; r.state = 'ok'; await walkRoot(r); rootsChanged(); }
    else toast(`‘${r.name}’ 폴더는 이미 골랐습니다`);
    return r;
  }
  const rec = await DB.remember(handle);
  const root = { id: rec ? 'd' + rec.id : 'h' + (++rootSeq), dbId: rec ? rec.id : null, name: handle.name, kind: 'handle', handle, realPath: rec && rec.realPath || '', state: 'ok', entries: [] };
  S.roots.push(root);
  await loadRecents();
  await walkRoot(root);
  rootsChanged();
  return root;
}
async function addEntryRoot(entry) {
  const root = { id: 'e' + (++rootSeq), name: entry.name, kind: 'entry', entry, realPath: '', state: 'ok', entries: [] };
  S.roots.push(root);
  await walkRoot(root);
  rootsChanged();
}
async function addFilesRoot(list, label) {
  const files = [...list];
  if (!files.length) return;
  const rel = files[0].webkitRelativePath;
  const name = rel ? rel.split('/')[0] : (label || `고른 파일 ${files.length}개`);
  const root = { id: 'f' + (++rootSeq), name, kind: 'files', files, realPath: '', state: 'ok', entries: [] };
  S.roots.push(root);
  await walkRoot(root);
  rootsChanged();
}

// 지난번에 열려 있던 폴더: 읽기 허락이 남아 있으면 바로, 아니면 잠긴 채로 보여 주고 누르면 다시 묻는다
async function restoreRoots() {
  await loadRecents();
  const recs = S.recents.filter(r => r.on && r.handle).sort((a, b) => a.used - b.used);
  for (const rec of recs) {
    let st = 'prompt';
    try { st = await rec.handle.queryPermission({ mode: 'read' }); } catch (e) { st = 'prompt'; }
    S.roots.push({ id: 'd' + rec.id, dbId: rec.id, name: rec.name, kind: 'handle', handle: rec.handle, realPath: rec.realPath || '', state: st === 'granted' ? 'ok' : 'locked', entries: [] });
  }
  renderRoots();
  const ok = S.roots.filter(r => r.state === 'ok');
  for (const r of ok) await walkRoot(r);
  return ok.length;
}
async function unlockRoot(root) {
  let st = 'denied';
  try { st = await root.handle.requestPermission({ mode: 'read' }); } catch (e) { st = 'denied'; }
  if (st !== 'granted') { toast(`‘${root.name}’ 폴더를 읽도록 허락해야 그 안에서 찾을 수 있습니다`); return false; }
  root.state = 'ok';
  if (root.dbId != null) DB.patch(root.dbId, { used: Date.now(), on: true });
  await walkRoot(root);
  rootsChanged();
  return true;
}
// 잠긴 폴더 모두 다시 열기(허락을 차례로 묻는다)
async function unlockAll() {
  for (const r of S.roots.filter(x => x.state === 'locked')) {
    let st = 'denied';
    try { st = await r.handle.requestPermission({ mode: 'read' }); } catch (e) { st = 'denied'; }
    if (st === 'granted') { r.state = 'ok'; if (r.dbId != null) DB.patch(r.dbId, { used: Date.now(), on: true }); }
  }
  renderRoots();
  for (const r of S.roots.filter(x => x.state === 'ok' && !x.walkedAt)) await walkRoot(r);
  rootsChanged();
}
async function openRecent(rec) {
  for (const r of S.roots) {
    let same = false;
    try { same = r.handle && await r.handle.isSameEntry(rec.handle); } catch (e) { same = false; }
    if (same) { if (r.state === 'locked') return unlockRoot(r); toast(`‘${r.name}’ 폴더는 이미 열려 있습니다`); return; }
  }
  let st = 'denied';
  try { st = await rec.handle.requestPermission({ mode: 'read' }); } catch (e) { st = 'denied'; }
  if (st !== 'granted') { toast(`‘${rec.name}’ 폴더를 읽도록 허락해야 그 안에서 찾을 수 있습니다`); return; }
  await DB.patch(rec.id, { used: Date.now(), on: true });
  const root = { id: 'd' + rec.id, dbId: rec.id, name: rec.name, kind: 'handle', handle: rec.handle, realPath: rec.realPath || '', state: 'ok', entries: [] };
  S.roots.push(root);
  await loadRecents();
  await walkRoot(root);
  rootsChanged();
}
async function forgetRecent(rec) {
  await DB.del(rec.id);
  await loadRecents();
  renderResults();
}
async function loadRecents() { S.recents = (await DB.all()).filter(r => r.handle).sort((a, b) => b.used - a.used); }

function removeRoot(root) {
  root.stopWalk = true;
  S.roots = S.roots.filter(r => r !== root);
  if (root.dbId != null) DB.patch(root.dbId, { on: false });
  if (S.V && S.V.e.root === root) closeViewer();
  rootsChanged();
}

// 폴더가 늘거나 줄었을 때
function rootsChanged() {
  countExts();
  renderRoots();
  renderChips();
  runSearch(false);
}

// ───────── 끌어다 놓기 ─────────
function setupDrop() {
  let depth = 0;
  const over = h('div.dropover', { hidden: true }, h('div.dropover__box', null, icon('folder', 44), h('b', { text: '여기에 놓으면 이 폴더에서 찾습니다' })));
  document.body.append(over);
  const isFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  addEventListener('dragenter', e => { if (!isFiles(e)) return; e.preventDefault(); depth++; over.hidden = false; });
  addEventListener('dragover', e => { if (!isFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
  addEventListener('dragleave', e => { if (!isFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) over.hidden = true; });
  addEventListener('drop', e => {
    if (!isFiles(e)) return;
    e.preventDefault(); depth = 0; over.hidden = true;
    const items = [...e.dataTransfer.items].filter(i => i.kind === 'file');
    // 손잡이·항목은 놓는 그 순간에 받아 두어야 한다
    const hs = items.map(i => { try { return i.getAsFileSystemHandle ? i.getAsFileSystemHandle() : null; } catch (err) { return null; } });
    const ens = items.map(i => { try { return i.webkitGetAsEntry ? i.webkitGetAsEntry() : null; } catch (err) { return null; } });
    const loose = [...e.dataTransfer.files];
    handleDrop(hs, ens, loose);
  });
}
async function handleDrop(hs, ens, loose) {
  const files = [];
  for (let i = 0; i < Math.max(hs.length, loose.length); i++) {
    let hd = null;
    try { hd = hs[i] ? await hs[i] : null; } catch (e) { hd = null; }
    if (hd && hd.kind === 'directory') { await addHandleRoot(hd); continue; }
    if (hd && hd.kind === 'file') { try { files.push(await hd.getFile()); } catch (e) { /* 못 읽음 */ } continue; }
    const en = ens[i];
    if (en && en.isDirectory) { await addEntryRoot(en); continue; }
    if (loose[i]) files.push(loose[i]);
  }
  if (files.length) addFilesRoot(files, `끌어 놓은 파일 ${files.length}개`);
}

// 경로 복사: 실제 위치를 적어 두었으면 그 아래 전체 경로(윈도우면 \), 아니면 고른 폴더부터
function fullPath(e) {
  const base = (e.root.realPath || '').trim();
  if (!base) return e.root.name + '/' + e.path;
  const win = /\\/.test(base) || /^[A-Za-z]:/.test(base);
  const sep = win ? '\\' : '/';
  return base.replace(/[\\/]+$/, '') + sep + (win ? e.path.replace(/\//g, '\\') : e.path);
}
